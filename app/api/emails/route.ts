import { NextResponse, after } from 'next/server';
import { normalizeEmail, subscribeToNewsletter } from '@/lib/resendContacts';
import { EMAIL_PATTERN } from '@/lib/emailCapture';
import { checkNewsletterRateLimit, getClientIp } from '@/lib/rateLimit';
import { SIGNUP_SOURCES, markSynced, recordSignup, reportSyncFailure, type SignupSource } from '@/lib/subscribers';

// Newsletter signup: the popup (EmailModal) and the product page block (NewsletterDiscount).
// Both show the subscriber code after a success, and the reply is the same whether or not the
// address was already subscribed, so it can't be used to find out who is on the list.
export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 });
  }

  // Honeypot: a field people never see. Anything in it came from a bot: answer as if it
  // worked and save nothing.
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    return NextResponse.json({ success: true });
  }

  if (await checkNewsletterRateLimit(getClientIp(request))) {
    return NextResponse.json({ error: 'Too many attempts.' }, { status: 429 });
  }

  // Resend treats "Ana@x.com" and "ana@x.com" as different contacts, so always store
  // the trimmed lowercase form to stop new duplicate contacts being created.
  const email = typeof body.email === 'string' ? normalizeEmail(body.email) : '';

  if (!email || !EMAIL_PATTERN.test(email)) {
    return NextResponse.json({ error: 'Invalid email.' }, { status: 400 });
  }

  const source: SignupSource = SIGNUP_SOURCES.includes(body.source as SignupSource)
    ? (body.source as SignupSource)
    : 'popup';

  await recordSignup(email, source);

  // Every explicit signup is synced, not only the first: it is fresh consent, so it also
  // lifts an earlier unsubscribe. In the background so the visitor never waits on Resend,
  // and every failure is logged, stored on the row and alerted (it used to fail silently).
  after(async () => {
    try {
      const outcome = await subscribeToNewsletter(email);
      await markSynced(email);
      if (outcome === 'resubscribed') console.log(`[resend-sync] ${source} signup resubscribed ${email}`);
    } catch (error) {
      await reportSyncFailure(`newsletter signup (${source})`, email, error);
    }
  });

  return NextResponse.json({ success: true });
}
