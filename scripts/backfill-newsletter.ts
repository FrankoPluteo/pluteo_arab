// One-off backfill for the Resend "Newsletter" segment and the new EmailCapture fields.
//
//   npx tsx --env-file=.env scripts/backfill-newsletter.ts         -> read-only report
//   npx tsx --env-file=.env scripts/backfill-newsletter.ts --run   -> write
//
// Rules (the same ones the live code now applies):
//   source            popup        = signed up on the site (row not created by a checkout)
//                     buyer        = row created by a checkout that was paid (now or later)
//                     checkout     = row created by a checkout that was never paid
//   marketingConsent  false = ticked "I don't want offers" on any order, or unsubscribed in Resend
//                     true  = popup signup or buyer, without the above
//                     null  = checkout never paid (no consent was ever given)
//   Newsletter        every row with consent true (test addresses excluded)
//   Kupci             every buyer; an opted-out buyer is in Kupci but unsubscribed
//
// Database: emails are lowercased; case duplicates are merged into the oldest row.
// Resend: at most 5 requests per second. Nothing is deleted in Resend, nobody is
// resubscribed, and an unsubscribed contact is never added to Newsletter.
import { Resend } from 'resend';
import { prisma } from '../lib/prisma';
import { listAllContacts, normalizeEmail, sleep, type ResendContact } from '../lib/resendContacts';

const RUN = process.argv.includes('--run');
const MIN_GAP_MS = 220; // < 5 requests per second
const CHECKOUT_WINDOW_MS = 10 * 60 * 1000; // checkout writes the row right after the order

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
  consent: boolean | null;
  paid: boolean;
  optOut: boolean;
  fullName: string;
  test: boolean;
  contact: ResendContact | null;
}

async function main() {
  if (!NEWSLETTER || !KUPCI) throw new Error('RESEND_AUDIENCE_ID and RESEND_SEGMENT_KUPCI_ID must be set');
  console.log(`Mode: ${RUN ? 'RUN (writes)' : 'REPORT (read-only)'} | Newsletter segment ${NEWSLETTER}`);

  // ---- Database: lowercase + merge case duplicates --------------------------------------
  const rows = await prisma.emailCapture.findMany({ select: { id: true, email: true, createdAt: true }, orderBy: { createdAt: 'asc' } });
  const groups = new Map<string, typeof rows>();
  for (const r of rows) {
    const k = normalizeEmail(r.email);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const toLowercase = rows.filter((r) => r.email !== normalizeEmail(r.email));
  const duplicates = [...groups.values()].filter((g) => g.length > 1);
  console.log(`\nEmailCapture rows: ${rows.length} | distinct addresses: ${groups.size}`);
  console.log(`Rows to lowercase: ${toLowercase.length} | case duplicates to merge: ${duplicates.length}`);

  // ---- Classify ---------------------------------------------------------------------------
  const orders = await prisma.order.findMany({
    select: { customerEmail: true, customerName: true, createdAt: true, paymentStatus: true, newsletterOptOut: true },
    orderBy: { createdAt: 'asc' },
  });
  const ordersBy = new Map<string, typeof orders>();
  for (const o of orders) {
    const k = normalizeEmail(o.customerEmail);
    ordersBy.set(k, [...(ordersBy.get(k) ?? []), o]);
  }

  console.log('Reading Resend contacts...');
  const contacts = new Map((await listAllContacts()).map((c) => [normalizeEmail(c.email), c]));

  const plans: Plan[] = [];
  for (const [email, group] of groups) {
    const createdAt = group[0].createdAt;
    const os = ordersBy.get(email) ?? [];
    const paidOrders = os.filter((o) => o.paymentStatus === 'paid');
    const fromCheckout = os.some((o) => Math.abs(o.createdAt.getTime() - createdAt.getTime()) < CHECKOUT_WINDOW_MS);
    const paid = paidOrders.length > 0;
    const optOut = os.some((o) => o.newsletterOptOut);
    const contact = contacts.get(email) ?? null;
    const source: Source = !fromCheckout ? 'popup' : paid ? 'buyer' : 'checkout';
    const test = /@example\.com$/.test(email);
    const consent: boolean | null =
      optOut || contact?.unsubscribed || test ? false : source === 'popup' || paid ? true : null;
    const fullName = (paidOrders.at(-1) ?? os.at(-1))?.customerName ?? '';
    plans.push({ email, source, consent, paid, optOut, fullName, test, contact });
  }

  const count = (f: (p: Plan) => boolean) => plans.filter(f).length;
  const markUnsub = plans.filter((p) => p.optOut && p.contact && !p.contact.unsubscribed);
  const buyersMissing = plans.filter((p) => p.paid && !p.contact);
  const newsletterExisting = plans.filter((p) => p.consent === true && p.contact);
  const newsletterNew = plans.filter((p) => p.consent === true && !p.contact && !p.paid);

  console.log('\n=== Plan ===');
  console.log(`source: popup ${count((p) => p.source === 'popup')}, buyer ${count((p) => p.source === 'buyer')}, checkout ${count((p) => p.source === 'checkout')}`);
  console.log(`consent: true ${count((p) => p.consent === true)}, false ${count((p) => p.consent === false)}, null ${count((p) => p.consent === null)}`);
  console.log(`Resend: mark unsubscribed (opt-out, still subscribed): ${markUnsub.length}`);
  console.log(`Resend: buyers with no contact -> create in Kupci (+Newsletter unless opted out): ${buyersMissing.length}`);
  console.log(`Resend: existing contacts -> add to Newsletter: ${newsletterExisting.length}`);
  console.log(`Resend: new contacts -> create in Newsletter: ${newsletterNew.length}`);
  const newContacts = buyersMissing.length + newsletterNew.length;
  console.log(`Contacts: ${contacts.size} now -> ${contacts.size + newContacts} after (plan limit 1000)`);
  const newsletterSize = newsletterExisting.length + newsletterNew.length + buyersMissing.filter((p) => !p.optOut).length;
  console.log(`Newsletter segment size after: ${newsletterSize}`);

  if (!RUN) {
    console.log('\nReport only. Run with --run to write.');
    return;
  }

  // ---- Database writes --------------------------------------------------------------------
  for (const group of duplicates) {
    const [keep, ...rest] = group; // oldest first
    for (const r of rest) await prisma.emailCapture.delete({ where: { id: r.id } });
    console.log(`merged ${rest.length} duplicate(s) into ${keep.id}`);
  }
  for (const group of groups.values()) {
    const keep = group[0];
    const lower = normalizeEmail(keep.email);
    if (keep.email !== lower) await prisma.emailCapture.update({ where: { id: keep.id }, data: { email: lower } });
  }
  for (const p of plans) {
    await prisma.emailCapture.update({ where: { email: p.email }, data: { source: p.source, marketingConsent: p.consent } });
  }
  console.log('Database updated.');

  // ---- Resend writes ----------------------------------------------------------------------
  const failures: { email: string; action: string; error: string }[] = [];
  const done = { unsubscribed: 0, buyersCreated: 0, addedExisting: 0, createdNew: 0 };
  const synced: string[] = [];
  const step = async (p: Plan, action: string, fn: () => Promise<void>) => {
    try {
      await fn();
      synced.push(p.email);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push({ email: p.email, action, error: message });
      console.error(`FAILED ${action} ${p.email}: ${message}`);
      await prisma.emailCapture
        .update({ where: { email: p.email }, data: { resendSyncError: `${new Date().toISOString()} backfill ${action}: ${message}` } })
        .catch(() => {});
    }
  };

  for (const p of markUnsub) {
    await step(p, 'unsubscribe', async () => {
      check('contacts.update', await throttled(() => resend.contacts.update({ id: p.contact!.id, unsubscribed: true })));
      const removed = await throttled(() => resend.contacts.segments.remove({ contactId: p.contact!.id, segmentId: NEWSLETTER }));
      if (removed.error && removed.error.name !== 'not_found') check('segments.remove', removed);
      done.unsubscribed++;
    });
  }
  for (const p of buyersMissing) {
    const [firstName, ...rest] = p.fullName.trim().split(/\s+/);
    await step(p, 'create buyer', async () => {
      check(
        'contacts.create',
        await throttled(() =>
          resend.contacts.create({
            email: p.email,
            firstName: firstName || undefined,
            lastName: rest.join(' ') || undefined,
            unsubscribed: p.optOut,
            segments: p.optOut ? [{ id: KUPCI }] : [{ id: KUPCI }, { id: NEWSLETTER }],
          })
        )
      );
      done.buyersCreated++;
    });
  }
  let i = 0;
  for (const p of newsletterExisting) {
    await step(p, 'add to Newsletter', async () => {
      check('segments.add', await throttled(() => resend.contacts.segments.add({ contactId: p.contact!.id, segmentId: NEWSLETTER })));
      done.addedExisting++;
    });
    if (++i % 50 === 0) console.log(`  added ${i}/${newsletterExisting.length}`);
  }
  for (const p of newsletterNew) {
    await step(p, 'create in Newsletter', async () => {
      check('contacts.create', await throttled(() => resend.contacts.create({ email: p.email, unsubscribed: false, segments: [{ id: NEWSLETTER }] })));
      done.createdNew++;
    });
  }

  if (synced.length) {
    await prisma.emailCapture.updateMany({ where: { email: { in: synced } }, data: { welcomeEmailSentAt: new Date(), resendSyncError: null } });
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
