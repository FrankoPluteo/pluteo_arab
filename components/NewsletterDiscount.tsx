'use client';

import { useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/lib/languageContext';
import { EMAIL_PATTERN, captureEmail, hasSignedUp, type CaptureResult } from '@/lib/emailCapture';
import { NEWSLETTER_PROMO_CODE } from '@/lib/newsletterPromo';
import { track } from '@/lib/analytics';
import styles from '@/styles/productdetails.module.css';

/**
 * Product page: "10% off when you leave your email". Signing up goes through the same
 * /api/emails as the popup; after a success, or straight away for a browser that has
 * already signed up, it shows the subscriber code with a copy button.
 */
// The flag only changes through this component or the popup, which re-render anyway.
const noSubscription = () => () => {};

export default function NewsletterDiscount() {
  const { t } = useLanguage();
  // Signed up earlier in this browser (localStorage, read only on the client so the server
  // and the first client render match), or just now in this block.
  const signedUpBefore = useSyncExternalStore(noSubscription, hasSignedUp, () => false);
  const [signedUpNow, setSignedUp] = useState(false);
  const signedUp = signedUpBefore || signedUpNow;
  const [email, setEmail] = useState('');
  // Honeypot: hidden from people, filled in by bots (see /api/emails).
  const [website, setWebsite] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const inFlight = useRef(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inFlight.current) return;
    if (!EMAIL_PATTERN.test(email.trim().toLowerCase())) {
      setError(t.product.newsletterInvalid);
      return;
    }
    inFlight.current = true;
    setSending(true);
    setError('');

    let result: CaptureResult;
    try {
      result = await captureEmail(email, 'product_page', website);
    } catch {
      result = 'error';
    }
    inFlight.current = false;
    setSending(false);

    if (result === 'ok') {
      track('newsletter_signup', { source: 'product_page' });
      setSignedUp(true);
      return;
    }
    setError(
      result === 'invalid'
        ? t.product.newsletterInvalid
        : result === 'limited'
          ? t.product.newsletterLimited
          : t.product.newsletterError
    );
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(NEWSLETTER_PROMO_CODE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable: the code is on screen to copy by hand.
    }
  };

  if (signedUp) {
    return (
      <div className={styles.discountBanner} role="status">
        <p className={styles.discountBannerText}>
          {t.product.newsletterCodeLabel} <strong>{NEWSLETTER_PROMO_CODE}</strong>
        </p>
        <button type="button" onClick={copyCode} className={styles.discountBannerCopy}>
          {copied ? t.product.codeCopied : t.product.copyCode}
        </button>
      </div>
    );
  }

  return (
    <div className={`${styles.discountBanner} ${styles.newsletterBlock}`}>
      <p className={styles.newsletterTitle}>{t.product.newsletterTitle}</p>
      <form onSubmit={handleSubmit} className={`${styles.newsletterForm} ph-no-capture`} noValidate>
        <input
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          maxLength={200}
          placeholder={t.product.newsletterPlaceholder}
          aria-label={t.product.newsletterPlaceholder}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={styles.newsletterInput}
          disabled={sending}
        />
        <input
          type="text"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          aria-hidden="true"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
          className={styles.newsletterHoneypot}
        />
        <button type="submit" className={styles.newsletterButton} disabled={sending} aria-busy={sending}>
          {sending ? '…' : t.product.newsletterSubmit}
        </button>
      </form>
      {error && (
        <p className={styles.newsletterError} role="alert">
          {error}
        </p>
      )}
      <p className={styles.newsletterConsent}>
        {t.product.newsletterConsent} <Link href="/privatnost">{t.product.newsletterPrivacy}</Link>
      </p>
    </div>
  );
}
