'use client';

import { useEffect, useRef, useState } from 'react';
import { useCart } from '@/lib/store';
import { useLanguage } from '@/lib/languageContext';
import { track } from '@/lib/analytics';
import { GIFT_CARD_IMAGES, type GiftCardAmount } from '@/lib/giftCards';
import styles from '@/styles/testers.module.css';
import gc from '@/styles/giftcards.module.css';

const ADDED_MS = 1500;

/** One gift card amount, shown like a product: photo, name, what it is, price, add to cart. */
export default function GiftCardCard({ amount, position }: { amount: GiftCardAmount; position: number }) {
  const addExtra = useCart((state) => state.addExtra);
  const { t } = useLanguage();
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const image = GIFT_CARD_IMAGES[amount];
  const name = t.giftCards.cardName(amount);

  function handleAdd() {
    if (added) return;
    addExtra({ type: 'giftcard', amount, image, price: amount });
    track('add_to_cart', {
      product_id: `giftcard:${amount}`,
      name: `Poklon bon ${amount} €`,
      item_type: 'giftcard',
      price: amount,
      variant: `giftcard_${amount}`,
      quantity: 1,
      source: 'gift_cards_page',
      position,
    });
    setAdded(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), ADDED_MS);
  }

  return (
    <article className={styles.setCard}>
      <div className={`${styles.setGallery} ${gc.gallery}`}>
        {image ? (
          // Plain <img>, like the set photos: a Cloudinary URL set in lib/giftCards.ts
          <img src={image} alt={name} className={gc.photo} loading={position < 2 ? 'eager' : 'lazy'} />
        ) : (
          <div className={gc.placeholder} role="img" aria-label={name}>
            <div className={gc.placeholderCard}>
              <span className={gc.placeholderBrand}>Pluteo</span>
              <div>
                <div className={gc.placeholderLabel}>{t.giftCards.kind}</div>
                <div className={gc.placeholderAmount}>{amount} €</div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className={styles.setBody}>
        <span className={styles.setKind}>{t.giftCards.deliveredByEmail}</span>
        <h2 className={styles.setName}>{name}</h2>
        <p className={styles.setDescription}>{t.giftCards.description(amount)}</p>

        <div className={`${styles.setFooter} ${gc.footer}`}>
          <span className={styles.setPrice}>€{amount.toFixed(2)}</span>
          <button
            type="button"
            className={`${styles.addBtn} ${added ? styles.addBtnAdded : ''}`}
            onClick={handleAdd}
            aria-live="polite"
          >
            {added ? t.product.addedToCart : t.product.addToCart}
          </button>
        </div>
      </div>
    </article>
  );
}
