'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useLanguage } from '@/lib/languageContext';
import { setPath } from '@/lib/urls';
import { setName, type PublicTesterSet } from '@/lib/testers';
import SetBuyButton from './SetBuyButton';
import styles from '@/styles/productcard.module.css';
import giftBow from '../public/gift-bow.svg';

interface SetProductCardProps {
  set: PublicTesterSet;
  /** Gift pages: tie a bow on the top-right corner of the image, like ProductCard. */
  giftBow?: boolean;
  /** Where the card is shown, for analytics, e.g. "homepage-bestsellers". */
  list: string;
  /** 0-based index in that list. */
  position: number;
  eager?: boolean;
  /** The image's rendered width per breakpoint, matching the grid the card sits in. */
  sizes?: string;
}

const DEFAULT_SIZES = '(max-width: 768px) 45vw, (max-width: 1200px) 30vw, 25vw';

/** next/image only serves the hosts in next.config.ts; set photos added by link may be elsewhere. */
function isOptimizable(url: string) {
  return url.startsWith('https://res.cloudinary.com/');
}

/**
 * A discovery set in a grid of perfumes (/products, home rows, gift pages): looks like a
 * ProductCard and links to the set's own page. It stays a tester set, not a Product: it goes
 * into the cart as a set (no bottle stock), and a choice set's button leads to its page,
 * where the perfumes are picked.
 */
export default function SetProductCard({
  set,
  giftBow: showGiftBow = false,
  list,
  position,
  eager = false,
  sizes = DEFAULT_SIZES,
}: SetProductCardProps) {
  const { t, language } = useLanguage();
  const name = setName(set, language);
  const image = set.images[0];

  return (
    <div
      className={`${styles.productCard} ${showGiftBow ? styles.giftCard : ''}`}
      // Same click attributes as a perfume card (lib/analyticsProps.ts), ids as in add_to_cart.
      data-ph-capture-attribute-product-id={`set:${set.slug}`}
      data-ph-capture-attribute-product-name={set.name}
      data-ph-capture-attribute-price={String(set.price)}
      data-ph-capture-attribute-list={list}
      data-ph-capture-attribute-position={String(position)}
    >
      {showGiftBow && <Image src={giftBow} alt="" aria-hidden="true" className={styles.giftBow} />}

      <Link href={setPath(set)} className={styles.productLink}>
        <div className={styles.productImage}>
          {image ? (
            <div className={styles.productImageWrap}>
              {isOptimizable(image) ? (
                <Image
                  src={image}
                  alt={`Pluteo ${name} – discovery set`}
                  fill
                  style={{ objectFit: 'contain' }}
                  loading={eager ? 'eager' : 'lazy'}
                  sizes={sizes}
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={image}
                  alt={`Pluteo ${name} – discovery set`}
                  loading={eager ? 'eager' : 'lazy'}
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              )}
            </div>
          ) : (
            <div className={styles.noImage}>{t.product.noImage}</div>
          )}
        </div>

        <div className={styles.productInfo}>
          <p className={styles.productBrand}>{t.testers.discoverySet}</p>
          <h3 className={styles.productName}>{name}</h3>
          <p className={styles.productDetails}>{t.testers.setContents(set.slotCount)}</p>
          <div className={styles.productPricing}>
            <span className={styles.finalPrice}>€{set.price.toFixed(2)}</span>
          </div>
        </div>
      </Link>

      {/* No perfume list here (it would make every list page heavier): a choice set's
          button links to its page, which has the picker. */}
      <SetBuyButton
        set={set}
        className={styles.addToCartBtn}
        addedClassName={styles.addedToCart}
        source="card"
        list={list}
        position={position}
      />
    </div>
  );
}
