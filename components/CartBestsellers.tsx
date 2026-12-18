'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { CardProduct } from '@/types';
import { useLanguage } from '@/lib/languageContext';
import { shopPath } from '@/lib/urls';
import ProductCard from './ProductCard';
import styles from '@/styles/cart.module.css';

// Two cards per row on phones, three from 769px; the image is inset inside its card.
const CARD_SIZES = '(max-width: 768px) 45vw, 300px';

/**
 * Bestsellers with price and add to cart, under an empty cart that holds a code. Adding one
 * turns the page into the full cart, with the code applied. Shows only the link to the shop
 * until the products arrive, and if they can't be loaded.
 */
export default function CartBestsellers() {
  const { t } = useLanguage();
  const [products, setProducts] = useState<CardProduct[]>([]);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/products/bestsellers')
      .then((res) => (res.ok ? res.json() : []))
      .then((data: unknown) => {
        if (!cancelled && Array.isArray(data)) setProducts(data as CardProduct[]);
      })
      .catch(() => {
        // Offline or the server is down: the link below still leads to the shop.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section
      className={styles.codeSavedProducts}
      aria-labelledby={products.length > 0 ? 'cart-bestsellers-heading' : undefined}
    >
      {products.length > 0 && (
        <>
          <h2 id="cart-bestsellers-heading" className={styles.codeSavedProductsHeading}>
            {t.cart.codeSaved.bestsellers}
          </h2>
          <div className={styles.codeSavedGrid}>
            {products.map((product, index) => (
              <ProductCard
                key={product.id}
                product={product}
                list="cart-code-saved"
                position={index}
                sizes={CARD_SIZES}
              />
            ))}
          </div>
        </>
      )}
      <Link href={shopPath()} className={styles.codeSavedViewAll}>
        {t.cart.codeSaved.viewAll} →
      </Link>
    </section>
  );
}
