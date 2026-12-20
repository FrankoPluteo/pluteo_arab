'use client';

import { useCart, useCartHydrated } from '@/lib/store';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import Navbar from '@/components/Navbar';
import CheckoutForm from '@/components/CheckoutForm';
import styles from '@/styles/checkout.module.css';
import { calculateShipping, isFreeShippingEligible, ShippingMethod } from '@/lib/shipping';
import { useLanguage } from '@/lib/languageContext';
import { setName } from '@/lib/testers';
import { discountableSubtotal, isGiftCardOnly } from '@/lib/giftCards';
import FreeSetPromoNote from '@/components/FreeSetPromoNote'; // FREE-SET-PROMO

export default function CheckoutPage() {
  const { items, extras, getTotalPrice, promoCode, promoDiscount, promoFreeShipping, affiliateCode, affiliateDiscountRate } = useCart();
  const { t, language } = useLanguage();
  const router = useRouter();
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>('boxnow');
  const [isRedirecting, setIsRedirecting] = useState(false);
  // The cart lives in localStorage: render nothing from it until React has hydrated, or
  // the browser's first render (with items) differs from the server's (without).
  const hydrated = useCartHydrated();

  useEffect(() => {
    if (hydrated && items.length === 0 && extras.length === 0 && !isRedirecting) {
      router.push('/cart');
    }
  }, [hydrated, items, extras, router, isRedirecting]);

  if (!hydrated) {
    return <Navbar />;
  }

  if (isRedirecting) {
    return (
      <div className={styles.redirectingOverlay}>
        <p className={styles.redirectingText}>Loading... please wait</p>
      </div>
    );
  }

  if (items.length === 0 && extras.length === 0) {
    return null;
  }

  const subtotal = getTotalPrice();
  // Gift cards never count towards codes or free shipping (lib/giftCards.ts).
  const discountable = discountableSubtotal(subtotal, extras);
  const giftCardOnly = isGiftCardOnly(items.length, extras);
  const affiliateDiscount = parseFloat(
    Math.max(0, Math.min(discountable * affiliateDiscountRate, discountable - promoDiscount)).toFixed(2)
  );
  const baseShipping = calculateShipping(shippingMethod);
  const autoFreeShipping = isFreeShippingEligible(discountable, shippingMethod);
  const shippingCost = (giftCardOnly || promoFreeShipping || autoFreeShipping) ? 0 : baseShipping;
  const total = subtotal - promoDiscount - affiliateDiscount + shippingCost;

  return (
    <div>
      <Navbar />

      {/* ph-mask: session replay shows no text from the checkout (contact details, locker) */}
      <div className={`${styles.checkoutContainer} ph-mask`}>
        <h1 className={styles.pageTitle}>{t.checkout.title}</h1>

        <div className={styles.checkoutLayout}>
          <div className={styles.formSection}>
            <CheckoutForm onShippingMethodChange={setShippingMethod} onRedirecting={() => setIsRedirecting(true)} />
          </div>

          <div className={styles.summarySection}>
            <h2 className={styles.sectionTitle}>{t.checkout.orderSummary}</h2>

            <div className={styles.orderItems}>
              {items.map((item) => {
                const price = item.product.price - item.product.discountAmount;
                return (
                  <div key={item.product.id} className={styles.summaryItem}>
                    <div className={styles.itemInfo}>
                      <p className={styles.itemName}>
                        {item.product.brand.name} - {item.product.name}
                      </p>
                      <p className={styles.itemMeta}>
                        {item.product.size}ml × {item.quantity}
                      </p>
                    </div>
                    <p className={styles.itemPrice}>€{(price * item.quantity).toFixed(2)}</p>
                  </div>
                );
              })}
              {extras.map((extra) => (
                <div key={extra.lineId} className={styles.summaryItem}>
                  <div className={styles.itemInfo}>
                    <p className={styles.itemName}>
                      {extra.type === 'giftcard'
                        ? t.giftCards.cardName(extra.amount)
                        : extra.type === 'tester'
                        ? `${extra.brandName} - ${extra.name}`
                        : setName(extra, language)}
                    </p>
                    <p className={styles.itemMeta}>
                      {extra.type === 'giftcard'
                        ? t.giftCards.deliveredByEmail
                        : extra.type === 'tester'
                        ? t.testers.testerLabel
                        : t.testers.setMeta(extra)}{' '}
                      × {extra.quantity}
                    </p>
                  </div>
                  <p className={styles.itemPrice}>€{(extra.price * extra.quantity).toFixed(2)}</p>
                </div>
              ))}
              <FreeSetPromoNote discountableSubtotal={discountable} variant="checkout" /> {/* FREE-SET-PROMO */}
            </div>

            <div className={styles.summaryTotals}>
              <div className={styles.totalRow}>
                <span>{t.checkout.subtotal}</span>
                <span>€{subtotal.toFixed(2)}</span>
              </div>
              {promoDiscount > 0 && (
                <div className={`${styles.totalRow} ${styles.discountRow}`}>
                  <span>{t.checkout.discount}{promoCode ? ` (${promoCode})` : ''}</span>
                  <span>−€{promoDiscount.toFixed(2)}</span>
                </div>
              )}
              {affiliateDiscount > 0 && (
                <div className={`${styles.totalRow} ${styles.discountRow}`}>
                  <span>{t.checkout.affiliateDiscount}{affiliateCode ? ` (${affiliateCode})` : ''}</span>
                  <span>−€{affiliateDiscount.toFixed(2)}</span>
                </div>
              )}
              <div className={styles.totalRow}>
                <span>
                  {giftCardOnly
                    ? t.giftCards.emailDelivery
                    : `${t.checkout.shipping} (${shippingMethod === 'boxnow' ? 'BOX NOW' : 'GLS'})`}
                </span>
                <span>
                  {giftCardOnly ? (
                    t.checkout.free
                  ) : (promoFreeShipping || autoFreeShipping) ? (
                    <><s style={{ color: '#aaa', marginRight: 4 }}>€{baseShipping.toFixed(2)}</s> {t.checkout.free}</>
                  ) : (
                    `€${shippingCost.toFixed(2)}`
                  )}
                </span>
              </div>
              <div className={`${styles.totalRow} ${styles.grandTotal}`}>
                <span>{t.checkout.total}</span>
                <span>€{total.toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
