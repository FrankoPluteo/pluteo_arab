'use client';

import { useState, useEffect, useRef } from 'react';
import { useLanguage } from '@/lib/languageContext';
import { captureEmail, dismissPopup, popupAnswered, type CaptureResult } from '@/lib/emailCapture';
import { NEWSLETTER_PROMO_CODE } from '@/lib/newsletterPromo';
import { track } from '@/lib/analytics';
import styles from '@/styles/emailmodal.module.css';

export default function EmailModal() {
  const [visible, setVisible] = useState(false);
  const [email, setEmail] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  // Honeypot: hidden from people, filled in by bots (see /api/emails).
  const [website, setWebsite] = useState('');
  // A cold database can make the signup take a few seconds; people clicked NASTAVI again
  // and every click sent (and counted) another signup. One request at a time.
  const inFlight = useRef(false);
  const { t } = useLanguage();

  useEffect(() => {
    if (!popupAnswered()) {
      const timer = setTimeout(() => setVisible(true), 800);
      return () => clearTimeout(timer);
    }
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email || inFlight.current) return;
    inFlight.current = true;
    setSending(true);
    setError('');

    let result: CaptureResult;
    try {
      result = await captureEmail(email, 'popup', website);
    } catch {
      result = 'error';
    }
    inFlight.current = false;
    setSending(false);

    if (result !== 'ok') {
      // Keep the form open so the address can be corrected or sent again.
      setError(
        result === 'invalid'
          ? t.product.newsletterInvalid
          : result === 'limited'
            ? t.product.newsletterLimited
            : t.product.newsletterError
      );
      return;
    }
    // Counted once, and only when the server has saved the address.
    track('newsletter_signup', { source: 'popup' });
    setSubmitted(true);
  }

  function handleDismiss() {
    dismissPopup();
    setVisible(false);
  }

  if (!visible) return null;

  return (
    <div className={styles.overlay} onClick={handleDismiss}>
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <button className={styles.closeBtn} onClick={handleDismiss}>×</button>

        {submitted ? (
          <div className={styles.thankYouWrap}>
            <p className={styles.thankYou}>{t.emailModal.thankYou}</p>
            <p className={styles.codeLabel}>{t.emailModal.codeLabel}</p>
            <p className={styles.promoCode}>{NEWSLETTER_PROMO_CODE}</p>
          </div>
        ) : (
          <>
            <p className={styles.eyebrow}>{t.emailModal.eyebrow}</p>
            <h2 className={styles.heading}>{t.emailModal.heading}</h2>
            <p className={styles.subtext}>{t.emailModal.subtext}</p>
            <form onSubmit={handleSubmit} className={styles.form}>
              <input
                type="email"
                required
                placeholder="your@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={styles.input}
              />
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, opacity: 0 }}
              />
              <button type="submit" className={styles.submitBtn} disabled={sending} aria-busy={sending}>
                {sending ? '…' : t.emailModal.submit}
              </button>
            </form>
            {error && (
              <p className={styles.subtext} role="alert">
                {error}
              </p>
            )}
            <button className={styles.skipBtn} onClick={handleDismiss}>
              {t.emailModal.noThanks}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
