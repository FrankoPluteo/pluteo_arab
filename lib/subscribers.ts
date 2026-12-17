import { prisma } from '@/lib/prisma';
import { sendInternalAlert } from '@/lib/email';
import { normalizeEmail, type NewsletterOutcome } from '@/lib/resendContacts';

/**
 * The EmailCapture table: one row per address (trimmed, lowercase), with where it came
 * from and whether it may get the newsletter. Resend holds the matching contact; these
 * helpers keep the two in step and record every failed sync, so a Resend problem is
 * never silent again (Vercel keeps runtime logs for an hour, the row keeps the error).
 */

export type SignupSource = 'popup' | 'product_page';
export const SIGNUP_SOURCES: readonly SignupSource[] = ['popup', 'product_page'];

// Explicit signup on the site: fresh consent, even after an earlier opt-out.
export async function recordSignup(email: string, source: SignupSource): Promise<void> {
  const now = new Date();
  await prisma.emailCapture.upsert({
    where: { email: normalizeEmail(email) },
    update: { source, marketingConsent: true, consentUpdatedAt: now },
    create: { email: normalizeEmail(email), source, marketingConsent: true, consentUpdatedAt: now },
  });
}

// Checkout (before payment). Ticking "I don't want offers" withdraws consent; otherwise an
// existing row is left alone and a new one starts with no consent recorded, because a
// checkout that is never paid is not a newsletter signup.
export async function recordCheckout(email: string, optOut: boolean): Promise<void> {
  const now = new Date();
  await prisma.emailCapture.upsert({
    where: { email: normalizeEmail(email) },
    update: optOut ? { marketingConsent: false, consentUpdatedAt: now } : {},
    create: {
      email: normalizeEmail(email),
      source: 'checkout',
      ...(optOut ? { marketingConsent: false, consentUpdatedAt: now } : {}),
    },
  });
}

// Paid order, after the Resend sync decided Newsletter membership.
export async function recordPurchase(email: string, newsletter: NewsletterOutcome): Promise<void> {
  const normalized = normalizeEmail(email);
  const now = new Date();
  const consent =
    newsletter === 'added'
      ? { marketingConsent: true, consentUpdatedAt: now }
      : { marketingConsent: false, consentUpdatedAt: now };
  const existing = await prisma.emailCapture.findUnique({ where: { email: normalized } });
  if (!existing) {
    await prisma.emailCapture.create({ data: { email: normalized, source: 'buyer', ...consent, welcomeEmailSentAt: now } });
    return;
  }
  await prisma.emailCapture.update({
    where: { email: normalized },
    data: {
      ...(existing.source === 'checkout' || !existing.source ? { source: 'buyer' } : {}),
      // Only "added" (the Resend contact is still subscribed) turns consent on, so a purchase
      // never overrides an unsubscribe.
      ...consent,
      welcomeEmailSentAt: now,
      resendSyncError: null,
    },
  });
}

// Unsubscribe link in a marketing email.
export async function recordUnsubscribe(email: string): Promise<void> {
  await prisma.emailCapture.updateMany({
    where: { email: normalizeEmail(email) },
    data: { marketingConsent: false, consentUpdatedAt: new Date() },
  });
}

export async function markSynced(email: string): Promise<void> {
  await prisma.emailCapture.updateMany({
    where: { email: normalizeEmail(email) },
    data: { welcomeEmailSentAt: new Date(), resendSyncError: null },
  });
}

// Logs a failed Resend sync, keeps the error on the row and alerts the shop inbox.
// Never throws: it runs in background work that must not fail the request.
export async function reportSyncFailure(context: string, email: string, error: unknown): Promise<void> {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[resend-sync] ${context} failed for ${email}: ${message}`);
  await prisma.emailCapture
    .updateMany({
      where: { email: normalizeEmail(email) },
      data: { resendSyncError: `${new Date().toISOString()} ${context}: ${message}`.slice(0, 1000) },
    })
    .catch((dbError) => console.error('[resend-sync] could not store the error:', dbError));
  await sendInternalAlert(
    `[NEWSLETTER] Resend sync failed: ${context}`,
    `${context} failed for ${email}: ${message}\n\nThe error is stored in EmailCapture.resendSyncError.`
  ).catch((alertError) => console.error('[resend-sync] alert failed:', alertError));
}
