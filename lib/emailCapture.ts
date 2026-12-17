/**
 * Newsletter signup shared by the EmailModal popup and the product page block
 * (NewsletterDiscount). Both post to /api/emails, so they get the same validation,
 * EmailCapture row, Resend audience sync and duplicate handling.
 */

// /api/emails rejects anything that fails this, after trimming and lowercasing.
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * localStorage key: the address once someone has signed up, or 'dismissed' when they closed
 * the popup without signing up. Keeps the popup from showing again, and lets the product
 * page show the code straight away to someone who already signed up.
 */
const CAPTURED_KEY = 'email_captured';

// Private browsing and blocked storage throw on localStorage; the signup must still work.
function readFlag(): string | null {
  try {
    return localStorage.getItem(CAPTURED_KEY);
  } catch {
    return null;
  }
}

function writeFlag(value: string) {
  try {
    localStorage.setItem(CAPTURED_KEY, value);
  } catch {
    // Not remembered: the code is shown now, the popup may just come back next visit.
  }
}

/** Whether the popup was already answered here (signed up or dismissed). */
export function popupAnswered(): boolean {
  return readFlag() !== null;
}

/** Whether this browser has signed up to the newsletter. */
export function hasSignedUp(): boolean {
  const flag = readFlag();
  return flag !== null && flag !== 'dismissed';
}

export function dismissPopup() {
  writeFlag('dismissed');
}

/** 'ok' also covers an address that was already subscribed: the reply never tells them apart. */
export type CaptureResult = 'ok' | 'invalid' | 'limited' | 'error';

/**
 * Posts the address. `website` is the hidden honeypot field: people leave it empty.
 * Throws only when the network fails, so the caller can let the person send again.
 */
export async function captureEmail(
  email: string,
  source: 'popup' | 'product_page',
  website = ''
): Promise<CaptureResult> {
  const res = await fetch('/api/emails', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, source, website }),
  });

  if (res.ok) {
    writeFlag(email.trim().toLowerCase());
    return 'ok';
  }
  if (res.status === 400) return 'invalid';
  if (res.status === 429) return 'limited';
  return 'error';
}
