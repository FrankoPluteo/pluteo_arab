// One-off backfill: every subscriber address into Resend, in the segments its source calls
// for, plus the EmailCapture source/consent fields.
//
//   npx tsx --env-file=.env scripts/backfill-newsletter.ts         -> read-only report
//   npx tsx --env-file=.env scripts/backfill-newsletter.ts --run   -> write
//
// Source of each address (from the data we have):
//   popup     the row was not created by a checkout: popup, /ljeto, /jesen (they all posted
//             to /api/emails and can't be told apart), product page
//   buyer     created by a checkout that was paid (then or later), or any paid order
//   checkout  created by a checkout that was never paid
// "opt-out" = "I don't want offers" ticked on any order.
//
// Target in Resend:
//   popup without opt-out                -> Newsletter
//   buyer without opt-out                -> Kupci + Newsletter
//   buyer with opt-out                   -> Kupci only, unsubscribed
//   checkout never paid                  -> contact only, no segment; unsubscribed if opt-out
//   test addresses (@example.com)        -> left out
//
// Safety: nothing is deleted in Resend, nobody leaves Kupci, an unsubscribed contact stays
// unsubscribed and is not put in Newsletter, nobody is resubscribed. At most 5 requests
// per second. Database: emails lowercased, case duplicates merged into the oldest row.
import { Resend } from 'resend';
import { prisma } from '../lib/prisma';
import { listAllContacts, listSegmentMemberEmails, normalizeEmail, sleep, type ResendContact } from '../lib/resendContacts';

const RUN = process.argv.includes('--run');
const MIN_GAP_MS = 220; // < 5 requests per second
const CHECKOUT_WINDOW_MS = 10 * 60 * 1000; // checkout writes the row right after the order
const CONTACT_LIMIT = 1000;

const resend = new Resend(process.env.RESEND_API_KEY);
const NEWSLETTER = process.env.RESEND_AUDIENCE_ID!;
const KUPCI = process.env.RESEND_SEGMENT_KUPCI_ID!;

let lastRequest = 0;
async function throttled<T extends { error: { name: string; message: string } | null }>(fn: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const wait = lastRequest + MIN_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    lastRequest = Date.now();
    const result = await fn();
    if (result.error?.name === 'rate_limit_exceeded' && attempt < 4) {
      await sleep(1000 * 2 ** attempt);
      continue;
    }
    return result;
  }
}

function check(action: string, result: { error: { name: string; message: string } | null }) {
  if (result.error) throw new Error(`${action} (${result.error.name}): ${result.error.message}`);
}

type Source = 'popup' | 'buyer' | 'checkout';
interface Plan {
  email: string;
  source: Source;
  paid: boolean;
  optOut: boolean;
  test: boolean;
  fullName: string;
  contact: ResendContact | null;
  // targets
  newsletter: boolean;
  kupci: boolean;
  setUnsubscribed: boolean; // existing subscribed contact that must be unsubscribed
  consent: boolean | null;
}

async function main() {
  if (!NEWSLETTER || !KUPCI) throw new Error('RESEND_AUDIENCE_ID and RESEND_SEGMENT_KUPCI_ID must be set');
  console.log(`Mode: ${RUN ? 'RUN (writes)' : 'REPORT (read-only)'}`);

  // ---- Database rows ------------------------------------------------------------------------
  const rows = await prisma.emailCapture.findMany({ select: { id: true, email: true, createdAt: true }, orderBy: { createdAt: 'asc' } });
  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    const k = normalizeEmail(r.email);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const toLowercase = rows.filter((r) => r.email !== normalizeEmail(r.email));
  const duplicates = [...groups.values()].filter((g) => g.length > 1);

  const orders = await prisma.order.findMany({
    select: { customerEmail: true, customerName: true, createdAt: true, paymentStatus: true, newsletterOptOut: true },
    orderBy: { createdAt: 'asc' },
  });
  const ordersBy = new Map<string, typeof orders>();
  for (const o of orders) {
    const k = normalizeEmail(o.customerEmail);
    ordersBy.set(k, [...(ordersBy.get(k) ?? []), o]);
  }

  // ---- Resend state -------------------------------------------------------------------------
  console.log('Reading Resend contacts and segment members...');
  const allContacts = await listAllContacts();
  const contacts = new Map(allContacts.map((c) => [normalizeEmail(c.email), c]));
  const kupciMembers = await listSegmentMemberEmails(KUPCI);
  const newsletterMembers = await listSegmentMemberEmails(NEWSLETTER);

  // ---- Plan ---------------------------------------------------------------------------------
  const plans: Plan[] = [];
  for (const [email, group] of groups) {
    const createdAt = group[0].createdAt;
    const os = ordersBy.get(email) ?? [];
    const paidOrders = os.filter((o) => o.paymentStatus === 'paid');
    const paid = paidOrders.length > 0;
    const fromCheckout = os.some((o) => Math.abs(o.createdAt.getTime() - createdAt.getTime()) < CHECKOUT_WINDOW_MS);
    const source: Source = !fromCheckout ? 'popup' : paid ? 'buyer' : 'checkout';
    const optOut = os.some((o) => o.newsletterOptOut);
    const test = /@example\.com$/.test(email);
    const contact = contacts.get(email) ?? null;
    const alreadyUnsubscribed = contact?.unsubscribed === true;
    const wantsNewsletter = !test && !optOut && (source === 'popup' || paid);
    plans.push({
      email,
      source,
      paid,
      optOut,
      test,
      fullName: (paidOrders.at(-1) ?? os.at(-1))?.customerName ?? '',
      contact,
      newsletter: wantsNewsletter && !alreadyUnsubscribed,
      kupci: paid && !test,
      setUnsubscribed: !test && optOut && !!contact && !contact.unsubscribed,
      consent: test || optOut || alreadyUnsubscribed ? false : wantsNewsletter ? true : null,
    });
  }
  // Buyers with no subscriber row (none expected, but never leave a buyer out of Kupci).
  const buyersWithoutRow = [...ordersBy.entries()].filter(([e, os]) => !groups.has(e) && os.some((o) => o.paymentStatus === 'paid'));

  const create = plans.filter((p) => !p.test && !p.contact);
  const existing = plans.filter((p) => p.contact);
  const addNewsletter = existing.filter((p) => p.newsletter && !newsletterMembers.has(p.email));
  const addKupci = existing.filter((p) => p.kupci && !kupciMembers.has(p.email));
  const unsubscribe = plans.filter((p) => p.setUnsubscribed);
  const n = (list: Plan[], f: (p: Plan) => boolean = () => true) => list.filter(f).length;

  console.log('\n=== Database ===');
  console.log(`rows ${rows.length}, distinct addresses ${groups.size}; lowercase ${toLowercase.length}, merge duplicates ${duplicates.length}`);
  console.log(`source: popup ${n(plans, (p) => p.source === 'popup')}, buyer ${n(plans, (p) => p.source === 'buyer')}, checkout ${n(plans, (p) => p.source === 'checkout')}`);
  console.log(`consent: true ${n(plans, (p) => p.consent === true)}, false ${n(plans, (p) => p.consent === false)}, null ${n(plans, (p) => p.consent === null)}`);
  console.log(`buyers with no subscriber row: ${buyersWithoutRow.length}`);

  console.log('\n=== Resend changes ===');
  console.log(`create contacts: ${create.length}`);
  console.log(`   popup -> Newsletter: ${n(create, (p) => p.source === 'popup' && !p.paid && p.newsletter)}`);
  console.log(`   buyer -> Kupci + Newsletter: ${n(create, (p) => p.paid && p.newsletter)}`);
  console.log(`   buyer with opt-out -> Kupci, unsubscribed: ${n(create, (p) => p.paid && p.optOut)}`);
  console.log(`   checkout never paid -> no segment: ${n(create, (p) => !p.paid && p.source === 'checkout')} (of which unsubscribed: ${n(create, (p) => !p.paid && p.source === 'checkout' && p.optOut)})`);
  console.log(`   popup with opt-out (not paid) -> no segment, unsubscribed: ${n(create, (p) => !p.paid && p.source === 'popup' && p.optOut)}`);
  console.log(`existing contacts -> add to Newsletter: ${addNewsletter.length}`);
  console.log(`existing contacts -> add to Kupci: ${addKupci.length}`);
  console.log(`existing subscribed contacts with opt-out -> unsubscribe: ${unsubscribe.length}`);
  unsubscribe.forEach((p) => console.log(`   source ${p.source}, paid ${p.paid}`));
  console.log(`existing UNSUBSCRIBED contacts whose source fits Newsletter (left out, status unchanged): ${n(existing, (p) => !p.newsletter && p.contact!.unsubscribed && !p.optOut && (p.source === 'popup' || p.paid))}`);
  console.log(`left out: test addresses ${n(plans, (p) => p.test)}`);

  const contactsAfter = allContacts.length + create.length;
  const newsletterAfter = new Set([...newsletterMembers, ...plans.filter((p) => p.newsletter).map((p) => p.email)]).size;
  const kupciAfter = new Set([...kupciMembers, ...plans.filter((p) => p.kupci).map((p) => p.email)]).size;
  const unsubscribedAfter =
    allContacts.filter((c) => c.unsubscribed).length + unsubscribe.length + n(create, (p) => p.optOut);
  const noSegment = plans.filter((p) => !p.test && !p.newsletter && !p.kupci && !kupciMembers.has(p.email) && !newsletterMembers.has(p.email)).length;
  console.log('\n=== After ===');
  console.log(`Newsletter: ${newsletterAfter} | Kupci: ${kupciAfter} | contacts in neither: ${noSegment}`);
  console.log(`contacts: ${allContacts.length} -> ${contactsAfter} of ${CONTACT_LIMIT} | unsubscribed: ${unsubscribedAfter}`);

  if (!RUN) {
    console.log('\nReport only. Run with --run to write.');
    return;
  }

  // ---- Database writes --------------------------------------------------------------------
  for (const group of duplicates) {
    const [, ...rest] = group; // oldest first is kept
    for (const r of rest) await prisma.emailCapture.delete({ where: { id: r.id } });
  }
  for (const group of groups.values()) {
    const lower = normalizeEmail(group[0].email);
    if (group[0].email !== lower) await prisma.emailCapture.update({ where: { id: group[0].id }, data: { email: lower } });
  }
  for (const p of plans) {
    await prisma.emailCapture.update({ where: { email: p.email }, data: { source: p.source, marketingConsent: p.consent } });
  }
  console.log('Database updated.');

  // ---- Resend writes ----------------------------------------------------------------------
  const failures: { email: string; action: string; error: string }[] = [];
  const synced = new Set<string>();
  const done = { created: 0, unsubscribed: 0, addedNewsletter: 0, addedKupci: 0 };
  const step = async (p: Plan, action: string, fn: () => Promise<void>) => {
    try {
      await fn();
      synced.add(p.email);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push({ email: p.email, action, error: message });
      synced.delete(p.email);
      console.error(`FAILED ${action} ${p.email}: ${message}`);
      await prisma.emailCapture
        .update({ where: { email: p.email }, data: { resendSyncError: `${new Date().toISOString()} backfill ${action}: ${message}` } })
        .catch(() => {});
    }
  };

  for (const p of unsubscribe) {
    await step(p, 'unsubscribe', async () => {
      check('contacts.update', await throttled(() => resend.contacts.update({ id: p.contact!.id, unsubscribed: true })));
      done.unsubscribed++;
    });
  }
  let i = 0;
  for (const p of create) {
    const segments = [...(p.kupci ? [{ id: KUPCI }] : []), ...(p.newsletter ? [{ id: NEWSLETTER }] : [])];
    const [firstName, ...rest] = p.fullName.trim().split(/\s+/);
    await step(p, 'create', async () => {
      check(
        'contacts.create',
        await throttled(() =>
          resend.contacts.create({
            email: p.email,
            ...(p.paid ? { firstName: firstName || undefined, lastName: rest.join(' ') || undefined } : {}),
            unsubscribed: p.optOut,
            ...(segments.length ? { segments } : {}),
          })
        )
      );
      done.created++;
    });
    if (++i % 25 === 0) console.log(`  created ${i}/${create.length}`);
  }
  for (const p of addKupci) {
    await step(p, 'add to Kupci', async () => {
      check('segments.add', await throttled(() => resend.contacts.segments.add({ contactId: p.contact!.id, segmentId: KUPCI })));
      done.addedKupci++;
    });
  }
  i = 0;
  for (const p of addNewsletter) {
    await step(p, 'add to Newsletter', async () => {
      check('segments.add', await throttled(() => resend.contacts.segments.add({ contactId: p.contact!.id, segmentId: NEWSLETTER })));
      done.addedNewsletter++;
    });
    if (++i % 50 === 0) console.log(`  added to Newsletter ${i}/${addNewsletter.length}`);
  }

  if (synced.size) {
    await prisma.emailCapture.updateMany({ where: { email: { in: [...synced] } }, data: { welcomeEmailSentAt: new Date(), resendSyncError: null } });
  }

  console.log('\n=== Done ===');
  console.log(done);
  console.log(`Failures: ${failures.length}`);
  failures.forEach((f) => console.log(`   ${f.action} ${f.email}: ${f.error}`));
}

main()
  .catch((err) => {
    console.error('Backfill failed:', err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
