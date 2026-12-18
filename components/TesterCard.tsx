'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useCart } from '@/lib/store';
import { useLanguage } from '@/lib/languageContext';
import { track } from '@/lib/analytics';
import { productPath } from '@/lib/urls';
import type { TesterOption } from '@/lib/testers';
import styles from '@/styles/testers.module.css';

interface TesterCardProps {
  tester: TesterOption;
  /** Photo of the empty 5 ml tester bottle (admin → Testers). Without it the card shows the perfume alone. */
  bottleImage: string | null;
  position: number;
  sizes?: string;
  /** Not on sale yet: the button reads "coming soon" and does nothing. */
  comingSoon?: boolean;
}

const ADDED_MS = 1200;

/** A perfume's 5 ml tester: the perfume and the tester bottle split along the diagonal. */
export default function TesterCard({
  tester,
  bottleImage,
  position,
  sizes = '(max-width: 900px) 30vw, 18vw',
  comingSoon = false,
}: TesterCardProps) {
  const addExtra = useCart((state) => state.addExtra);
  const { t } = useLanguage();
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function handleAdd() {
    if (added || comingSoon) return;
    addExtra({
      type: 'tester',
      productId: tester.id,
      name: tester.name,
      brandName: tester.brandName,
      image: tester.image,
      price: tester.price,
    });
    track('add_to_cart', {
      product_id: tester.id,
      name: tester.name,
      brand: tester.brandName,
      // Perfumes have no item_type; testers and sets say which they are.
      item_type: 'tester',
      price: tester.price,
      variant: 'tester_5ml',
      quantity: 1,
      source: 'testers_page',
      position,
    });
    setAdded(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), ADDED_MS);
  }

  const alt = `${tester.brandName} ${tester.name} tester 5 ml`;

  return (
    <div className={styles.testerCard}>
      <Link href={productPath(tester)} className={styles.testerLink}>
        <div className={styles.split}>
          {bottleImage ? (
            <>
              <div className={`${styles.half} ${styles.halfBottle}`}>
                {tester.image && (
                  <div className={styles.halfImage}>
                    <Image src={tester.image} alt={alt} fill style={{ objectFit: 'contain' }} sizes={sizes} loading="lazy" />
                  </div>
                )}
              </div>
              <div className={`${styles.half} ${styles.halfTester}`}>
                {/* Plain <img>: the tester photo URL is pasted in the admin and may be on any host */}
                <img src={bottleImage} alt="" className={styles.halfImage} loading="lazy" />
              </div>
              <span className={styles.diagonal} aria-hidden="true" />
            </>
          ) : (
            tester.image && (
              <div className={styles.single}>
                <Image src={tester.image} alt={alt} fill style={{ objectFit: 'contain' }} sizes={sizes} loading="lazy" />
              </div>
            )
          )}
          {!bottleImage && <span className={styles.sizeTag}>5 ml</span>}
        </div>

        <div className={styles.cardInfo}>
          <p className={styles.cardBrand}>{tester.brandName}</p>
          <h3 className={styles.cardName}>{tester.name}</h3>
          <p className={styles.cardMeta}>{t.testers.testerLabel}</p>
          <p className={styles.cardPrice}>€{tester.price.toFixed(2)}</p>
        </div>
      </Link>

      <button
        type="button"
        className={`${styles.addBtn} ${added ? styles.addBtnAdded : ''}`}
        onClick={handleAdd}
        disabled={comingSoon}
        aria-live="polite"
      >
        {comingSoon ? t.testers.comingSoon : added ? t.product.addedToCart : t.product.addToCart}
      </button>
    </div>
  );
}
