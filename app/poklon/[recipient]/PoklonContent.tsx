'use client';

import Link from 'next/link';
import type { CardProduct } from '@/types';
import ProductCard from '@/components/ProductCard';
import SetProductCard from '@/components/SetProductCard';
import type { PublicTesterSet } from '@/lib/testers';
import Footer from '@/components/Footer';
import { useLanguage } from '@/lib/languageContext';
import styles from '@/styles/poklon.module.css';

// 4 columns on desktop, 3 up to 1200px, 2 up to 900px; the image is 80% of the card.
const GIFT_GRID_SIZES = '(max-width: 900px) 42vw, (max-width: 1200px) 28vw, 21vw';

interface PoklonContentProps {
  recipient: 'her' | 'him';
  products: CardProduct[];
  /** Discovery sets for this recipient (lib/setPlacements.ts): after the perfumes in stock. */
  sets: PublicTesterSet[];
}

export default function PoklonContent({ recipient, products, sets }: PoklonContentProps) {
  const { t } = useLanguage();
  const forHer = recipient === 'her';

  const gender = forHer ? 'female' : 'male';
  const otherHref = forHer ? '/poklon/za-njega' : '/poklon/za-nju';
  const list = forHer ? 'gift-her' : 'gift-him';
  // Products come in-stock first; the sets go after those and before any sold-out perfume.
  const inStockCount = products.filter((p) => p.stock > 0).length;
  const itemCount = products.length + sets.length;
  // The label counts perfumes ("8 mirisa"); a set is not one fragrance, so it is left out.

  function renderProduct(product: CardProduct, index: number) {
    return (
      <ProductCard
        key={product.id}
        product={product}
        giftBow
        list={list}
        position={index}
        // Phones show two cards above the fold: load those right away, and give the
        // first one (the largest paint) high priority. The rest load lazily.
        eager={index < 2}
        priority={index === 0}
        sizes={GIFT_GRID_SIZES}
      />
    );
  }

  return (
    <>
      <div className={styles.page}>
        <nav className={styles.breadcrumbs} aria-label={t.product.breadcrumbLabel}>
          <ol>
            <li><Link href="/">{t.product.breadcrumbHome}</Link></li>
            <li aria-current="page">{forHer ? t.footer.giftForHer : t.footer.giftForHim}</li>
          </ol>
        </nav>

        <header className={styles.header}>
          <h1 className={styles.title}>
            {t.gift.label} {forHer ? t.gift.forHer : t.gift.forHim}
          </h1>
          <p className={styles.intro}>{forHer ? t.gift.introHer : t.gift.introHim}</p>
        </header>

        {/* ── Gift selection ─────────────────────────────── */}
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <span className={styles.sectionLabel}>{t.gift.count(products.length)}</span>
            <Link href={otherHref} className={styles.switchLink}>
              {forHer ? t.gift.switchToHim : t.gift.switchToHer}
              <span className={styles.switchArrow} aria-hidden="true" />
            </Link>
          </div>

          {itemCount > 0 ? (
            <div className={styles.productsGrid}>
              {products.slice(0, inStockCount).map((product, index) => renderProduct(product, index))}
              {sets.map((set, index) => (
                <SetProductCard
                  key={set.id}
                  set={set}
                  giftBow
                  list={list}
                  position={inStockCount + index}
                  eager={inStockCount + index < 2}
                  sizes={GIFT_GRID_SIZES}
                />
              ))}
              {products
                .slice(inStockCount)
                .map((product, index) => renderProduct(product, inStockCount + sets.length + index))}
            </div>
          ) : (
            <div className={styles.empty}>
              <p className={styles.emptyText}>{t.gift.empty}</p>
              <Link href={`/products?gender=${gender}`} className={styles.emptyCta}>
                {t.gift.browseAll}
              </Link>
            </div>
          )}
        </section>
      </div>
      <Footer />
    </>
  );
}
