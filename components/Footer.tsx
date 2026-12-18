'use client';

import Link from 'next/link';
import Image from 'next/image';
import styles from '@/styles/footer.module.css';
import logoicon from '../public/pluteo_logo_short_white.svg';
import { useLanguage } from '@/lib/languageContext';
import { openConsentSettings } from '@/lib/consent';
import { COMPANY, companyAddressLine, telHref } from '@/lib/company';
import { RETURNS_PATH, WITHDRAWAL_PATH } from '@/lib/returnPolicy';
import { SHOP_BRANDS } from '@/lib/shopBrands';
import { brandPath, genderPath } from '@/lib/urls';

export default function Footer() {
  const { t } = useLanguage();

  return (
    <footer className={styles.footer}>
      <div className={styles.footerContent}>
        <div className={styles.footerSection}>
          <Link className={styles.logoiconimg} href="/">
            <Image src={logoicon} alt="Pluteo logo" width={100} height={57} />
          </Link>
          <p className={styles.footerDescription}>{t.footer.description}</p>
          {/* The same profiles are the sameAs of the Organization JSON-LD (lib/company.ts) */}
          <nav className={styles.footerSocial} aria-label={t.footer.followUs}>
            {COMPANY.socialProfiles.map((profile) => (
              <a key={profile.url} href={profile.url} target="_blank" rel="noopener noreferrer">
                {profile.name}
              </a>
            ))}
          </nav>
        </div>

        {/* Plain links to every brand and category, on every page with a footer */}
        <div className={styles.footerSection}>
          <h4 className={styles.footerHeading}>{t.footer.brands}</h4>
          <nav className={styles.footerNav}>
            {SHOP_BRANDS.map((brand) => (
              <Link key={brand} href={brandPath(brand)}>
                {brand}
              </Link>
            ))}
          </nav>
        </div>

        <div className={styles.footerSection}>
          <h4 className={styles.footerHeading}>{t.footer.perfumes}</h4>
          <nav className={styles.footerNav}>
            <Link href="/products">{t.footer.shopAll}</Link>
            <Link href={genderPath('male')}>{t.footer.mensPerfumes}</Link>
            <Link href={genderPath('female')}>{t.footer.womensPerfumes}</Link>
            <Link href="/poklon/za-nju">{t.footer.giftForHer}</Link>
            <Link href="/poklon/za-njega">{t.footer.giftForHim}</Link>
          </nav>
        </div>

        <div className={styles.footerSection}>
          <h4 className={styles.footerHeading}>{t.footer.quickLinks}</h4>
          <nav className={styles.footerNav}>
            <Link href="/about">{t.footer.aboutUs}</Link>
            <Link href="/contact">{t.footer.contact}</Link>
          </nav>
        </div>

        <div className={styles.footerSection}>
          <h4 className={styles.footerHeading}>{t.footer.customerService}</h4>
          <nav className={styles.footerNav}>
            <Link href="/contact">{t.footer.helpAndSupport}</Link>
            <Link href="/legal">{t.footer.legalAndShipping}</Link>
            <Link href={RETURNS_PATH}>{t.footer.returns}</Link>
            {/* The withdrawal function must be easy to find (čl. 81.a ZZP): linked on every page */}
            <Link href={WITHDRAWAL_PATH}>{t.footer.withdrawal}</Link>
            <Link href="/privatnost">{t.footer.privacy}</Link>
            <button type="button" className={styles.footerButton} onClick={openConsentSettings}>
              {t.footer.cookieSettings}
            </button>
            <span>Email: {COMPANY.email}</span>
            {COMPANY.phone && (
              <a href={telHref(COMPANY.phone)}>
                {t.footer.phone}: {COMPANY.phone}
              </a>
            )}
          </nav>
        </div>
      </div>

      <div className={styles.footerBottom}>
        {/* A page cached on 31 Dec and opened on 1 Jan renders a different year in the
            browser: the one place this text may differ, so React shouldn't report it. */}
        <p suppressHydrationWarning>
          &copy; {new Date().getFullYear()} Pluteo. {t.footer.allRightsReserved}
        </p>
        <p className={styles.footerCompany}>
          {COMPANY.legalName}
          {companyAddressLine() && ` · ${companyAddressLine()}`}
          {COMPANY.oib && ` · OIB: ${COMPANY.oib}`}
        </p>
      </div>
    </footer>
  );
}
