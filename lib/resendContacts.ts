import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function splitName(fullName: string): { firstName?: string; lastName?: string } {
  const [first, ...rest] = fullName.trim().split(/\s+/).filter(Boolean);
  return { firstName: first || undefined, lastName: rest.join(' ') || undefined };
}

interface ResendResult<T> {
  data: T | null;
  error: { message: string; statusCode: number | null; name: string } | null;
}

const RETRY_DELAYS_MS = [1000, 2000, 4000, 8000];

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Resend's default limit is a couple of requests per second; back off and retry on 429
// instead of failing the whole flow (the SDK returns errors rather than throwing).
async function call<T>(fn: () => Promise<ResendResult<T>>): Promise<ResendResult<T>> {
  let result = await fn();
  for (const delay of RETRY_DELAYS_MS) {
    if (result.error?.name !== 'rate_limit_exceeded') break;
    await sleep(delay);
    result = await fn();
  }
  return result;
}

function fail(action: string, error: { message: string; name: string }): never {
  throw new Error(`Resend ${action} failed (${error.name}): ${error.message}`);
}

export interface ResendContact {
  id: string;
  email: string;
  unsubscribed: boolean;
}

async function getExactContact(email: string): Promise<ResendContact | null> {
  const { data, error } = await call(() => resend.contacts.get(email));
  if (error) {
    if (error.name === 'not_found') return null;
    fail('contacts.get', error);
  }
  return data ? { id: data.id, email: data.email, unsubscribed: data.unsubscribed } : null;
}

// Resend treats emails case-sensitively ("Ana@x.com" and "ana@x.com" are two contacts,
// and a lowercase lookup does not find the first). Older contacts were stored exactly as
// typed, usually with the first letter auto-capitalised by a phone keyboard, so before
// creating anything we also probe the address as typed and first-letter-capitalised.
// Returns the canonical (lowercase) contact first when both exist.
export async function getContactByEmail(email: string): Promise<ResendContact | null> {
  const lower = normalizeEmail(email);
  const variants = [...new Set([lower, email.trim(), lower.charAt(0).toUpperCase() + lower.slice(1)])];
  for (const variant of variants) {
    const contact = await getExactContact(variant);
    if (contact) return contact;
  }
  return null;
}

export async function listAllContacts(): Promise<
  { id: string; email: string; unsubscribed: boolean }[]
> {
  const all: { id: string; email: string; unsubscribed: boolean }[] = [];
  let after: string | undefined;
  for (;;) {
    const { data, error } = await call(() =>
      resend.contacts.list({ limit: 100, ...(after ? { after } : {}) })
    );
    if (error) fail('contacts.list', error);
    const page = data?.data ?? [];
    all.push(...page.map((c) => ({ id: c.id, email: c.email, unsubscribed: c.unsubscribed })));
    if (!data?.has_more || page.length === 0) break;
    after = page[page.length - 1].id;
    await sleep(600);
  }
  return all;
}

export async function listSegmentMemberEmails(segmentId: string): Promise<Set<string>> {
  const members = new Set<string>();
  let after: string | undefined;
  for (;;) {
    const { data, error } = await call(() =>
      resend.contacts.list({ segmentId, limit: 100, ...(after ? { after } : {}) })
    );
    if (error) fail('contacts.list(segment)', error);
    const page = data?.data ?? [];
    page.forEach((c) => members.add(normalizeEmail(c.email)));
    if (!data?.has_more || page.length === 0) break;
    after = page[page.length - 1].id;
    await sleep(600);
  }
  return members;
}

// The "Newsletter" segment (env name kept from when it was an audience). Members are people
// who asked for the newsletter (popup, product page) and buyers who did not tick "I don't
// want offers". Weekly broadcasts go to this segment.
function newsletterSegmentId(): string {
  const id = process.env.RESEND_AUDIENCE_ID;
  if (!id) throw new Error('RESEND_AUDIENCE_ID (Newsletter segment) is not set');
  return id;
}

async function addToSegment(contactId: string, segmentId: string, label: string): Promise<void> {
  const { error } = await call(() => resend.contacts.segments.add({ contactId, segmentId }));
  if (error) fail(`contacts.segments.add(${label})`, error);
}

async function removeFromSegment(contactId: string, segmentId: string, label: string): Promise<void> {
  const { error } = await call(() => resend.contacts.segments.remove({ contactId, segmentId }));
  // Not being a member already is the outcome we want.
  if (error && error.name !== 'not_found') fail(`contacts.segments.remove(${label})`, error);
}

export type NewsletterOutcome = 'added' | 'removed_opt_out' | 'skipped_unsubscribed';

export interface KupciOutcome {
  contact: 'created' | 'existing';
  unsubscribedSet: boolean;
  newsletter: NewsletterOutcome;
}

// Puts a buyer into the "Kupci" segment and decides Newsletter membership.
//
//   opt-out NOT ticked: missing contact -> created subscribed, in Kupci and Newsletter.
//                       existing subscribed contact -> added to Kupci and Newsletter.
//                       existing UNSUBSCRIBED contact -> added to Kupci only and left
//                       unsubscribed: a purchase never reverses an unsubscribe.
//   opt-out ticked:     missing contact -> created unsubscribed, in Kupci only.
//                       existing contact -> set unsubscribed, added to Kupci, removed
//                       from Newsletter.
//
// Throws on unexpected Resend errors; callers (webhook, backfill) catch and log.
export async function addBuyerToKupci(opts: {
  email: string;
  fullName?: string;
  optOut?: boolean;
  // Backfill already holds every contact in memory, so it passes the match (or null for
  // "known missing") instead of paying for lookups. undefined means "look it up".
  knownContact?: ResendContact | null;
}): Promise<KupciOutcome> {
  const kupciId = process.env.RESEND_SEGMENT_KUPCI_ID;
  if (!kupciId) throw new Error('RESEND_SEGMENT_KUPCI_ID is not set');
  const newsletterId = newsletterSegmentId();

  const email = normalizeEmail(opts.email);
  const optOut = opts.optOut === true;
  const { firstName, lastName } = splitName(opts.fullName ?? '');

  let contact = opts.knownContact !== undefined ? opts.knownContact : await getContactByEmail(opts.email);

  if (!contact) {
    const { error } = await call(() =>
      resend.contacts.create({
        email,
        firstName,
        lastName,
        unsubscribed: optOut,
        segments: optOut ? [{ id: kupciId }] : [{ id: kupciId }, { id: newsletterId }],
      })
    );
    if (!error) {
      return { contact: 'created', unsubscribedSet: optOut, newsletter: optOut ? 'removed_opt_out' : 'added' };
    }

    // Two webhooks for the same buyer can race; if the contact appeared meanwhile,
    // fall through to the existing-contact path instead of failing.
    contact = await getContactByEmail(opts.email);
    if (!contact) fail('contacts.create', error);
  }

  const id = contact.id;
  let unsubscribedSet = false;
  if (optOut && !contact.unsubscribed) {
    const { error } = await call(() => resend.contacts.update({ id, unsubscribed: true }));
    if (error) fail('contacts.update', error);
    unsubscribedSet = true;
  }

  await addToSegment(id, kupciId, 'Kupci');

  let newsletter: NewsletterOutcome;
  if (optOut) {
    await removeFromSegment(id, newsletterId, 'Newsletter');
    newsletter = 'removed_opt_out';
  } else if (contact.unsubscribed) {
    newsletter = 'skipped_unsubscribed';
  } else {
    await addToSegment(id, newsletterId, 'Newsletter');
    newsletter = 'added';
  }

  return { contact: 'existing', unsubscribedSet, newsletter };
}

// An explicit signup (popup or product page form) is fresh consent: the contact is
// created or resubscribed, even after an earlier unsubscribe or checkout opt-out, and put
// in the Newsletter segment. Throws on Resend errors; the caller logs them.
export async function subscribeToNewsletter(email: string): Promise<'created' | 'resubscribed' | 'existing'> {
  const normalized = normalizeEmail(email);
  const newsletterId = newsletterSegmentId();

  let contact = await getContactByEmail(normalized);
  if (!contact) {
    const { error } = await call(() =>
      resend.contacts.create({ email: normalized, unsubscribed: false, segments: [{ id: newsletterId }] })
    );
    if (!error) return 'created';
    contact = await getContactByEmail(normalized);
    if (!contact) fail('contacts.create', error);
  }

  const id = contact.id;
  const wasUnsubscribed = contact.unsubscribed;
  if (wasUnsubscribed) {
    const { error } = await call(() => resend.contacts.update({ id, unsubscribed: false }));
    if (error) fail('contacts.update', error);
  }
  await addToSegment(id, newsletterId, 'Newsletter');
  return wasUnsubscribed ? 'resubscribed' : 'existing';
}

// Global marketing opt out: the Resend contact's unsubscribed flag is the single source of
// truth, and the contact also leaves the Newsletter segment.
//
// createIfMissing (default, used by the unsubscribe link): an address with no contact yet
// is created already unsubscribed, so a later Kupci sync can't subscribe it. The checkout
// opt-out passes false: an address that was never in Resend needs no record there.
export async function unsubscribeContact(email: string, opts: { createIfMissing?: boolean } = {}): Promise<void> {
  const normalized = normalizeEmail(email);
  const contact = await getContactByEmail(normalized);

  if (!contact) {
    if (opts.createIfMissing === false) return;
    const { error } = await call(() => resend.contacts.create({ email: normalized, unsubscribed: true }));
    if (error) fail('contacts.create', error);
    return;
  }

  if (!contact.unsubscribed) {
    const { error } = await call(() => resend.contacts.update({ id: contact.id, unsubscribed: true }));
    if (error) fail('contacts.update', error);
  }
  if (process.env.RESEND_AUDIENCE_ID) {
    await removeFromSegment(contact.id, process.env.RESEND_AUDIENCE_ID, 'Newsletter');
  }
}
