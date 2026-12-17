import { NextResponse } from 'next/server';
import { Resend } from 'resend';
import { prisma } from '@/lib/prisma';
import { normalizeEmail } from '@/lib/resendContacts';
import { EMAIL_PATTERN } from '@/lib/emailCapture';
import { checkNewsletterRateLimit, getClientIp } from '@/lib/rateLimit';

const resend = new Resend(process.env.RESEND_API_KEY);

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

  const record = await prisma.emailCapture.upsert({
    where: { email },
    update: {},
    create: { email },
  });

  // Fire-and-forget — a Resend failure must never break the user-facing response.
  // Run exactly once per email: skip if welcomeEmailSentAt is already set.
  if (!record.welcomeEmailSentAt) {
    if (process.env.RESEND_AUDIENCE_ID) {
      resend.contacts
        .create({ email, audienceId: process.env.RESEND_AUDIENCE_ID })
        .catch((err) => console.error('Resend audience add error:', err));
    }

    prisma.emailCapture
      .update({
        where: { email },
        data: { welcomeEmailSentAt: new Date() },
      })
      .catch((err) => console.error('EmailCapture update error:', err));
  }

  return NextResponse.json({ success: true });
}
