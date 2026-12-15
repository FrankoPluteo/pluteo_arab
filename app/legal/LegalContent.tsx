'use client';

import Image from 'next/image';
import Link from 'next/link';
import Footer from '@/components/Footer';
import { useLanguage } from '@/lib/languageContext';
import { COMPANY, companyAddressLine, telHref } from '@/lib/company';
import { RETURNS_PATH, WITHDRAWAL_PATH } from '@/lib/returnPolicy';
import styles from '@/styles/staticpage.module.css';
import logoIcon from '@/public/Pluteo Logo Icon.svg';

export default function LegalContent() {
  const { t } = useLanguage();

  return (
    <div>

      <div className={styles.pageContainer}>
        <div className={styles.logoContainer}>
          <Image src={logoIcon} alt="Pluteo" width={60} height={60} />
        </div>
        <h1 className={styles.pageTitle}>{t.legal.pageTitle}</h1>

        <div className={styles.contentSection}>
          <p className={styles.leadText}>{t.legal.leadText}</p>

          <div className={styles.legalGrid}>
            <div className={styles.legalCard}>
              <h2 className={styles.sectionTitle}>{t.legal.shippingTitle}</h2>
              <p className={styles.bodyText}>{t.legal.shippingBody1}</p>
              <p className={styles.bodyText}>{t.legal.shippingBody2}</p>
            </div>

            {/* A summary; the full policy is on /povrat */}
            <div className={styles.legalCard}>
              <h2 className={styles.sectionTitle}>{t.legal.returnsTitle}</h2>
              <p className={styles.bodyText}>{t.legal.returnsBody1}</p>
              <p className={styles.bodyText}>
                <Link href={RETURNS_PATH}>{t.legal.returnsPolicyLink}</Link>
                {' · '}
                <Link href={WITHDRAWAL_PATH}>{t.legal.returnsWithdrawalLink}</Link>
              </p>
            </div>

            <div className={styles.legalCard}>
              <h2 className={styles.sectionTitle}>{t.legal.companyTitle}</h2>
              <p className={styles.bodyText}>{t.legal.companyIntro}</p>
              {/* Filled from lib/company.ts; a detail shows up here once it is filled in there. */}
              <ul className={styles.featureList}>
                <li><strong>{t.legal.companyNameLabel}</strong> {COMPANY.legalName}</li>
                {COMPANY.address ? (
                  <li>
                    <strong>{t.legal.companyAddressLabel}</strong> {companyAddressLine()}
                  </li>
                ) : (
                  <li><strong>{t.legal.companyLocationLabel}</strong> {t.legal.companyCountry}</li>
                )}
                {COMPANY.oib && <li><strong>{t.legal.companyOibLabel}</strong> {COMPANY.oib}</li>}
                {COMPANY.mbs && <li><strong>{t.legal.companyMbsLabel}</strong> {COMPANY.mbs}</li>}
                {COMPANY.registryCourt && <li><strong>{t.legal.companyCourtLabel}</strong> {COMPANY.registryCourt}</li>}
                {COMPANY.phone && (
                  <li>
                    <strong>{t.legal.companyPhoneLabel}</strong>{' '}
                    <a href={telHref(COMPANY.phone)}>{COMPANY.phone}</a>
                  </li>
                )}
                <li>
                  <strong>{t.legal.companyEmailLabel}</strong>{' '}
                  <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>
                </li>
              </ul>
            </div>

            <div className={styles.legalCard}>
              <h2 className={styles.sectionTitle}>{t.legal.contactTitle}</h2>
              <p className={styles.bodyText}>{t.legal.contactBody1}</p>
              <p className={styles.bodyText}>
                <strong>{t.legal.contactEmailLabel}</strong>{' '}
                <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>
              </p>
              <p className={styles.bodyText}>
                {t.legal.contactFormPrefix}{' '}
                <Link href="/contact">{t.legal.contactFormLink}</Link>{' '}
                {t.legal.contactFormSuffix}
              </p>
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
}
