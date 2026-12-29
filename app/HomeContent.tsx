'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { CardProduct } from '@/types';
import ProductCard from '@/components/ProductCard';
import SetProductCard from '@/components/SetProductCard';
import type { PublicTesterSet } from '@/lib/testers';
import Footer from '@/components/Footer';
import BrandLogoTrack, { TrackBrand } from '@/components/BrandLogoTrack';
import { useLanguage } from '@/lib/languageContext';
import { HOME_SEASONAL } from '@/lib/seasons';
import { seasonPath } from '@/lib/urls';
import styles from '@/styles/home.module.css';
import logolong from '../public/Pluteo Logo Long.svg';
import wallpaperhome from '../public/homewallpapertest.webp';
import giftBow from '../public/gift-ribbon-bow.svg';
import signatureBg from '../public/signaturebg.png';

interface HomeContentProps {
  featuredProducts: CardProduct[];
  bestSellers: CardProduct[];
  /** Discovery sets shown at the end of each row (lib/setPlacements.ts). */
  featuredSets: PublicTesterSet[];
  bestSellerSets: PublicTesterSet[];
  /** Brands with a logo, for the swipeable logo track. */
  logoBrands: TrackBrand[];
}

export default function HomeContent({
  featuredProducts,
  bestSellers,
  featuredSets,
  bestSellerSets,
  logoBrands,
}: HomeContentProps) {
  const { t } = useLanguage();

  useEffect(() => {
    const els = document.querySelectorAll('[data-fade]');
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -40px 0px' }
    );
    els.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div>
      {/* ── Hero ──────────────────────────────────────────── */}
      <section className={styles.hero}>
        <div className={styles.heroMedia}>
          <div className={styles.heroImage}>
            <Image
              fill
              src={wallpaperhome}
              alt="Arapski parfemi i oud mirisi - Pluteo Hrvatska"
              priority
              quality={70}
              // Zoomed 1.35x on phones (see .heroImage), so fetch a wider image to stay sharp
              sizes="(max-width: 768px) 135vw, 50vw"
              style={{ objectFit: 'cover' }}
            />
          </div>
          <div className={styles.heroOverlay} />

          <div className={styles.heroContent}>
            <Image
              className={styles.heroLogo}
              src={logolong}
              alt="Pluteo"
              width={493}
              height={310}
              priority
            />
            {/* The page's H1 is visible text under the logo (it used to be the logo image alone). */}
            <h1 className={styles.heroTitle}>{t.home.heroHeading}</h1>
            <div className={styles.heroRule} />
            <Link href="/products" className={styles.heroCta}>{t.home.shop}</Link>
          </div>
        </div>

        {/* Gift panel — top of the right half on desktop, left half below the image on mobile */}
        <nav className={styles.giftPanel} aria-label={t.home.giftLabel}>
          {[
            { href: '/poklon/za-nju', label: t.home.giftForHer },
            { href: '/poklon/za-njega', label: t.home.giftForHim },
          ].map((gift) => (
            <Link key={gift.href} href={gift.href} className={styles.giftLink}>
              <span className={styles.giftTitle}>
                {t.home.giftLabel}
                <br />
                {gift.label}
              </span>
              <span className={styles.giftMore} aria-hidden="true">
                {t.home.giftCta}
              </span>
            </Link>
          ))}
          <div className={styles.giftRibbon} aria-hidden="true">
            <span className={styles.giftStripV} />
            <span className={styles.giftStripH} />
            <Image src={giftBow} alt="" className={styles.giftRibbonImage} priority />
          </div>
        </nav>

        {/* Seasonal box — under the gift panel on desktop, beside it on mobile. The season
            and its photo are set in lib/seasons.ts (HOME_SEASONAL). */}
        <Link
          href={seasonPath(HOME_SEASONAL.season)}
          className={`${styles.seasonal} ${HOME_SEASONAL.image ? styles.seasonalPhoto : ''}`}
        >
          {HOME_SEASONAL.image && (
            <Image
              fill
              src={HOME_SEASONAL.image}
              alt=""
              sizes="50vw"
              loading="eager"
              className={styles.seasonalImage}
            />
          )}
          <span className={styles.seasonalTitle}>{t.home.seasonalTitles[HOME_SEASONAL.season]}</span>
          <span className={styles.giftMore} aria-hidden="true">
            {t.home.giftCta}
          </span>
        </Link>
      </section>

      {/* ── Category strip ───────────────────────────────── */}
      <nav className={styles.categoryStrip} data-fade>
        <Link href="/products?gender=male" className={styles.categoryLink}>
          {t.home.mensPerfumes}
        </Link>
        <Link href="/products?gender=female" className={styles.categoryLink}>
          {t.home.womensPerfumes}
        </Link>
      </nav>

      {/* ── Brand logo track ─────────────────────────────── */}
      <BrandLogoTrack brands={logoBrands} />

      {/* ── Best sellers ─────────────────────────────────── */}
      {bestSellers.length + bestSellerSets.length > 0 && (
        <section className={styles.section} data-fade>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionLabel}>{t.home.bestSellers}</h2>
            <Link href="/products" className={styles.sectionViewAll}>{t.home.viewAll}</Link>
          </div>
          <div className={styles.productsGrid}>
            {bestSellers.map((product, index) => (
              <ProductCard key={product.id} product={product} list="homepage-bestsellers" position={index} />
            ))}
            {bestSellerSets.map((set, index) => (
              <SetProductCard
                key={set.id}
                set={set}
                list="homepage-bestsellers"
                position={bestSellers.length + index}
              />
            ))}
          </div>
        </section>
      )}

      {/* ── Featured products ────────────────────────────── */}
      {featuredProducts.length + featuredSets.length > 0 && (
        <section className={styles.section} data-fade>
          <div className={styles.sectionHeader}>
            <h2 className={styles.sectionLabel}>{t.home.featuredTitle}</h2>
            <Link href="/products" className={styles.sectionViewAll}>{t.home.viewAll}</Link>
          </div>
          <div className={styles.productsGrid}>
            {featuredProducts.map((product, index) => (
              <ProductCard key={product.id} product={product} list="homepage-featured" position={index} />
            ))}
            {featuredSets.map((set, index) => (
              <SetProductCard
                key={set.id}
                set={set}
                list="homepage-featured"
                position={featuredProducts.length + index}
              />
            ))}
          </div>
        </section>
      )}

      {/* ── Find your signature scent (AI recommendation) ── */}
      <section className={styles.scentCta} data-fade>
        <div className={styles.scentCtaMedia} aria-hidden="true">
          <Image
            fill
            src={signatureBg}
            alt=""
            // Full width on phones, an 880px box on desktop (see .scentCtaMedia)
            sizes="(min-width: 900px) 880px, 100vw"
            quality={70}
            placeholder="blur"
            className={styles.scentCtaImage}
          />
        </div>
        <div className={styles.scentCtaOverlay} aria-hidden="true" />
        <div className={styles.scentCtaInner}>
          <p className={styles.scentCtaLabel}>{t.home.scentCtaLabel}</p>
          <h2 className={styles.scentCtaTitle}>{t.home.scentCtaTitle}</h2>
          <p className={styles.scentCtaText}>{t.home.scentCtaText}</p>
          <Link href="/find-your-scent" className={styles.scentCtaBtn}>
            {t.home.scentCtaBtn}
          </Link>
        </div>
      </section>

      <Footer />
    </div>
  );
}
