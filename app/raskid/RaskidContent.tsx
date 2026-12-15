'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import Footer from '@/components/Footer';
import { useLanguage } from '@/lib/languageContext';
import { COMPANY } from '@/lib/company';
import { RETURNS_PATH, WITHDRAWAL_DAYS } from '@/lib/returnPolicy';
import styles from '@/styles/staticpage.module.css';
import logoIcon from '@/public/Pluteo Logo Icon.svg';

/*
 * The withdrawal function of čl. 81.a ZZP (see lib/withdrawal.ts): the form asks for the name,
 * the order and the email the receipt goes to, and a separate "Potvrdi raskid ugovora" button sends it.
 * The receipt shown after sending is the same one that goes out by email.
 */

const TEXT = {
  hr: {
    title: 'Raskid ugovora',
    lead: `Ugovor o kupnji možete raskinuti u roku od ${WITHDRAWAL_DAYS} dana od primitka robe, bez navođenja razloga. Ispunite obrazac i potvrdite raskid: potvrdu o primitku izjave odmah ćemo vam poslati e-poštom.`,
    name: 'Ime i prezime',
    orderNumber: 'Broj narudžbe',
    orderHint: 'Nalazi se u e-mailu s potvrdom narudžbe, npr. PLA-1733…',
    email: 'E-pošta',
    emailHint: 'Na ovu adresu šaljemo potvrdu o primitku izjave.',
    wholeOrder: 'Raskidam ugovor za cijelu narudžbu',
    products: 'Proizvodi',
    productsHint: 'Navedite proizvode za koje raskidate ugovor (naziv i količina).',
    statementPreview: 'Vaša izjava',
    statementPrefix: 'Ovim izjavljujem da jednostrano raskidam ugovor o prodaji sljedeće robe:',
    wholeOrderValue: 'cijela narudžba',
    confirm: 'Potvrdi raskid ugovora',
    sending: 'Šaljem…',
    genericError: `Izjavu nismo uspjeli poslati. Pokušajte ponovno ili je pošaljite e-poštom na ${COMPANY.email}.`,
    receiptTitle: 'Izjava o raskidu je zaprimljena',
    receiptBody: (email: string) => `Potvrdu o primitku poslali smo na ${email}. Ako je ne vidite, provjerite mapu neželjene pošte.`,
    statement: 'Izjava',
    submittedAt: 'Datum i vrijeme podnošenja',
    reference: 'Broj zaprimanja',
    nextSteps: 'Upute za vraćanje robe i povrat novca nalaze se u e-mailu i na stranici',
    policyLink: 'Povrat robe i raskid ugovora',
    otherWays: 'Raskid možete prijaviti i putem',
    contactForm: 'kontakt forme',
    orEmail: 'ili e-poštom na',
    required: 'obavezno',
  },
  en: {
    title: 'Withdraw from contract',
    lead: `You may withdraw from your purchase within ${WITHDRAWAL_DAYS} days of receiving the goods, without giving any reason. Fill in the form and confirm: we immediately email you an acknowledgement of receipt.`,
    name: 'Full name',
    orderNumber: 'Order number',
    orderHint: 'It is in your order confirmation email, e.g. PLA-1733…',
    email: 'Email',
    emailHint: 'We send the acknowledgement of receipt to this address.',
    wholeOrder: 'I withdraw from the whole order',
    products: 'Products',
    productsHint: 'List the products you are withdrawing from (name and quantity).',
    statementPreview: 'Your statement',
    statementPrefix: 'I hereby give notice that I withdraw from my contract of sale of the following goods:',
    wholeOrderValue: 'the whole order',
    confirm: 'Confirm withdrawal from contract',
    sending: 'Sending…',
    genericError: `We couldn't send your statement. Please try again or send it by email to ${COMPANY.email}.`,
    receiptTitle: 'Your withdrawal has been received',
    receiptBody: (email: string) => `We have sent the acknowledgement of receipt to ${email}. If you can't see it, check your spam folder.`,
    statement: 'Statement',
    submittedAt: 'Submitted on',
    reference: 'Reference',
    nextSteps: 'How to send the goods back and how refunds work is in the email and on the page',
    policyLink: 'Returns and withdrawal',
    otherWays: 'You can also withdraw through the',
    contactForm: 'contact form',
    orEmail: 'or by email to',
    required: 'required',
  },
};

interface Receipt {
  reference: string;
  submittedAt: string;
  statement: string;
  email: string;
}

export default function RaskidContent({ initialOrderNumber }: { initialOrderNumber: string }) {
  const { language } = useLanguage();
  const t = TEXT[language === 'en' ? 'en' : 'hr'];

  const [form, setForm] = useState({
    name: '',
    orderNumber: initialOrderNumber,
    email: '',
    wholeOrder: true,
    products: '',
    website: '',
  });
  const [status, setStatus] = useState<'idle' | 'sending' | 'error'>('idle');
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  const update = (field: keyof typeof form) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const value = e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('sending');
    setError('');
    try {
      const response = await fetch('/api/raskid', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, language }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.ok) {
        setError(typeof data.error === 'string' ? data.error : t.genericError);
        setStatus('error');
        return;
      }
      setReceipt({
        reference: data.reference,
        submittedAt: data.submittedAt,
        statement: data.statement,
        email: form.email.trim(),
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setError(t.genericError);
      setStatus('error');
    }
  };

  const sending = status === 'sending';
  const productsValue = form.wholeOrder ? t.wholeOrderValue : form.products.trim() || '…';

  return (
    <div>
      <div className={styles.pageContainer}>
        <div className={styles.logoContainer}>
          <Image src={logoIcon} alt="Pluteo" width={60} height={60} />
        </div>
        <h1 className={styles.pageTitle}>{t.title}</h1>

        <div className={styles.contentSection}>
          {receipt ? (
            <div className={`${styles.receipt} ${styles.withdrawalForm}`} role="status">
              <div className={styles.successMessage}>{t.receiptTitle}</div>
              <p className={styles.bodyText}>{t.receiptBody(receipt.email)}</p>
              <dl>
                <dt>{t.statement}</dt>
                <dd>{receipt.statement}</dd>
                <dt>{t.submittedAt}</dt>
                <dd>{receipt.submittedAt}</dd>
                <dt>{t.reference}</dt>
                <dd>{receipt.reference}</dd>
              </dl>
              <p className={styles.bodyText}>
                {t.nextSteps} <Link href={RETURNS_PATH}>{t.policyLink}</Link>.
              </p>
            </div>
          ) : (
            <div className={styles.withdrawalForm}>
              <p className={styles.leadText}>{t.lead}</p>

              {status === 'error' && error && (
                <div className={styles.errorMessage} role="alert">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="ph-no-capture">
                <div className={styles.formGroup}>
                  <label htmlFor="name">{t.name} *</label>
                  <input id="name" type="text" autoComplete="name" maxLength={120} value={form.name} onChange={update('name')} required disabled={sending} />
                </div>

                <div className={styles.formGroup}>
                  <label htmlFor="orderNumber">{t.orderNumber} *</label>
                  <input id="orderNumber" type="text" maxLength={60} value={form.orderNumber} onChange={update('orderNumber')} required disabled={sending} aria-describedby="orderHint" />
                  <p id="orderHint" className={styles.fieldHint}>{t.orderHint}</p>
                </div>

                <div className={styles.formGroup}>
                  <label htmlFor="email">{t.email} *</label>
                  <input id="email" type="email" autoComplete="email" maxLength={200} value={form.email} onChange={update('email')} required disabled={sending} aria-describedby="emailHint" />
                  <p id="emailHint" className={styles.fieldHint}>{t.emailHint}</p>
                </div>

                <label className={styles.checkboxRow}>
                  <input type="checkbox" checked={form.wholeOrder} onChange={update('wholeOrder')} disabled={sending} />
                  <span>{t.wholeOrder}</span>
                </label>

                {!form.wholeOrder && (
                  <div className={styles.formGroup}>
                    <label htmlFor="products">{t.products} *</label>
                    <textarea id="products" rows={4} maxLength={2000} value={form.products} onChange={update('products')} required disabled={sending} aria-describedby="productsHint" />
                    <p id="productsHint" className={styles.fieldHint}>{t.productsHint}</p>
                  </div>
                )}

                {/* Hidden from people; bots fill it in (see /api/raskid) */}
                <div className={styles.honeypot} aria-hidden="true">
                  <label htmlFor="website">Website</label>
                  <input id="website" type="text" tabIndex={-1} autoComplete="off" value={form.website} onChange={update('website')} />
                </div>

                <div className={styles.formGroup}>
                  <span className={styles.fieldHint}>{t.statementPreview}</span>
                  <p className={styles.bodyText}>
                    {t.statementPrefix} {productsValue}
                    {form.orderNumber.trim() && ` (${form.orderNumber.trim().toUpperCase()})`}.
                  </p>
                </div>

                <button type="submit" className={styles.submitButton} disabled={sending}>
                  {sending ? t.sending : t.confirm}
                </button>
              </form>

              <p className={styles.fieldHint} style={{ marginTop: 24 }}>
                {t.otherWays} <Link href="/contact">{t.contactForm}</Link> {t.orEmail}{' '}
                <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>.{' '}
                <Link href={RETURNS_PATH}>{t.policyLink}</Link>
              </p>
            </div>
          )}
        </div>
      </div>
      <Footer />
    </div>
  );
}
