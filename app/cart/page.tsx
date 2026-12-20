'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useCart, useCartHydrated } from '@/lib/store';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import styles from '@/styles/cart.module.css';
import { calculateShipping, FREE_SHIPPING_THRESHOLD, isFreeShippingEligible } from '@/lib/shipping';
import Footer from '@/components/Footer';
import TesterModal from '@/components/TesterModal';
import CartBestsellers from '@/components/CartBestsellers';
import { useLanguage } from '@/lib/languageContext';
import { useCartPrefill, codeProblemKey, noticeForProblem, type CodeNotice } from '@/lib/cartPrefill';
import { productProps, track, trackPromo } from '@/lib/analytics';
import { normalizeCode } from '@/lib/promoCode';
import { setName } from '@/lib/testers';
import { discountableSubtotal, isGiftCardOnly } from '@/lib/giftCards';
import FreeSetPromoNote from '@/components/FreeSetPromoNote'; // FREE-SET-PROMO

/** 6,00 € in Croatian, €6.00 in English. */
function formatEuro(amount: number, language: string): string {
  return new Intl.NumberFormat(language === 'hr' ? 'hr-HR' : 'en-IE', {
    style: 'currency',
    currency: 'EUR',
  }).format(amount);
}

function formatTime(ms: number): string {
  if (ms <= 0) return '00:00';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export default function CartPage() {
  const {
    items,
    extras,
    updateExtraQuantity,
    removeExtra,
    cartSessionId,
    updateQuantity,
    removeItem,
    clearCart,
    getTotalPrice,
    promoCode,
    promoDiscount,
    promoFreeShipping,
    promoPercent,
    applyPromo,
    removePromo,
    affiliateCode,
    affiliateDiscountRate,
    applyAffiliate,
    removeAffiliate,
    setTester,
  } = useCart();
  const router = useRouter();

  const { t, language } = useLanguage();
  const [codeInput, setCodeInput] = useState('');
  const [codeStatus, setCodeStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [codeError, setCodeError] = useState('');
  // Neutral note about a code the customer didn't type (see CodeNotice); wins over the link's.
  const [codeNotice, setCodeNotice] = useState<CodeNotice | null>(null);
  const [linkNoticeHidden, setLinkNoticeHidden] = useState(false);
  const [stockError, setStockError] = useState('');
  const [showTesterModal, setShowTesterModal] = useState(false);
  const [codeFormOpen, setCodeFormOpen] = useState(false);
  const codeInputRef = useRef<HTMLInputElement>(null);

  const [cartExpiresAt, setCartExpiresAt] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const hasFetched = useRef(false);
  // Server clock minus this device's clock. Hold expiries are server timestamps; a phone
  // whose clock runs a few minutes fast would otherwise see a fresh hold as expired.
  const clockOffsetRef = useRef(0);
  const confirmingExpiry = useRef(false);

  // False on the server and while React hydrates: the saved cart is only in this browser.
  const hydrated = useCartHydrated();

  // Applies /cart?add=<productId>&promo=<code> share links before the reservation
  // sync below runs, so a link's items are reserved exactly once.
  const prefill = useCartPrefill(setCartExpiresAt);

  /**
   * When this cart's stock holds end, by the server. null = no live holds left.
   * Throws when the server can't tell (offline, database hiccup), which is never expiry.
   */
  async function fetchHoldExpiry(): Promise<number | null> {
    const res = await fetch(`/api/cart/reserve?cartSessionId=${encodeURIComponent(cartSessionId)}`);
    if (!res.ok) throw new Error(`reserve GET ${res.status}`);
    const data = await res.json();
    if (typeof data.now === 'number') clockOffsetRef.current = data.now - Date.now();
    return typeof data.expiresAt === 'number' ? data.expiresAt : null;
  }

  // On mount: fetch existing reservation expiry, or create reservations if none exist.
  // Depends on cartSessionId + items.length so it re-runs after Zustand hydrates
  // from localStorage (first render always has items = [] and a random cartSessionId).
  useEffect(() => {
    // Wait for a share link to finish adding its items, otherwise this effect would
    // reserve the same products a second time.
    if (prefill.pending) return;
    if (!cartSessionId || items.length === 0 || hasFetched.current) return;
    hasFetched.current = true;

    async function syncReservations() {
      // 1. Check if active reservations already exist
      const existingExpiry = await fetchHoldExpiry();
      if (existingExpiry) {
        setCartExpiresAt(existingExpiry);
        return;
      }

      // 2. No reservations found (e.g. added via ProductCard before fix, or expired).
      //    Attempt to create a reservation for each item now.
      let latestExpiresAt: number | null = null;
      const toRemove: string[] = [];

      for (const item of items) {
        const res = await fetch('/api/cart/reserve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            cartSessionId,
            productId: item.product.id,
            delta: item.quantity,
          }),
        });
        const data = await res.json();

        if (res.ok && data.expiresAt) {
          latestExpiresAt = data.expiresAt;
        } else if (data.error === 'Not enough stock available' || data.error === 'Product not found') {
          // No longer in stock — remove from cart. Any other failure (a server hiccup)
          // keeps the item: checkout re-reserves and checks stock again anyway.
          toRemove.push(item.product.id);
        }
      }

      toRemove.forEach((id) => removeItem(id));

      if (latestExpiresAt) {
        setCartExpiresAt(latestExpiresAt);
      }
    }

    syncReservations().catch(() => {});
  }, [cartSessionId, items.length, prefill.pending]); // eslint-disable-line react-hooks/exhaustive-deps

  // Countdown ticker. Background tabs throttle timers, so the time left is always worked
  // out from the expiry time, never by counting ticks.
  useEffect(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);

    if (!cartExpiresAt || items.length === 0) {
      setTimeLeft(null);
      return;
    }

    function tick() {
      const remaining = cartExpiresAt! - (Date.now() + clockOffsetRef.current);
      if (remaining <= 0) {
        setTimeLeft(0);
        if (intervalRef.current) clearInterval(intervalRef.current);
        confirmExpiry();
        return;
      }
      setTimeLeft(remaining);
    }

    tick();
    intervalRef.current = setInterval(tick, 1000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [cartExpiresAt, items.length]); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * The countdown reached zero on this device. Empty the cart only when the server agrees
   * the holds are gone: a hold extended from another tab, or a device clock that is off,
   * must not wipe a cart that is still reserved.
   */
  async function confirmExpiry() {
    if (confirmingExpiry.current) return;
    confirmingExpiry.current = true;
    try {
      const expiry = await fetchHoldExpiry();
      if (expiry && expiry > Date.now() + clockOffsetRef.current) {
        setCartExpiresAt(expiry);
        return;
      }
    } catch {
      // Can't reach the server: keep the cart. Checkout re-reserves and checks stock.
      return;
    } finally {
      confirmingExpiry.current = false;
    }

    fetch('/api/cart/reserve', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cartSessionId }),
    })
      // The holds have expired anyway; a failed release only matters to the server.
      .catch(() => {})
      .finally(() => {
        clearCart();
        setCartExpiresAt(null);
      });
  }

  // Back on the tab: re-read the expiry (it may have been extended in another tab) instead
  // of trusting a countdown the browser paused or slowed in the background. This only
  // updates the timer; it never empties or re-renders the cart as empty.
  useEffect(() => {
    if (!cartExpiresAt) return;
    function handleVisibility() {
      if (document.visibilityState !== 'visible') return;
      fetchHoldExpiry()
        .then((expiry) => {
          if (expiry && expiry !== cartExpiresAt) setCartExpiresAt(expiry);
        })
        // Offline or a hiccup: the countdown carries on as it was.
        .catch(() => {});
    }
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [cartExpiresAt]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleRemoveItem(productId: string, quantity: number) {
    setStockError('');
    try {
      await fetch('/api/cart/reserve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cartSessionId, productId, delta: -quantity }),
      });
    } catch {
      // Remove it from the cart anyway: an unreleased hold expires on its own.
    }
    const removed = items.find((i) => i.product.id === productId);
    if (removed) track('remove_from_cart', { ...productProps(removed.product), quantity, source: 'cart' });
    removeItem(productId);
    if (items.length <= 1) {
      setCartExpiresAt(null);
    }
  }

  async function handleQuantityChange(productId: string, newQty: number) {
    setStockError('');
    const currentItem = items.find((i) => i.product.id === productId);
    if (!currentItem) return;

    if (newQty <= 0) {
      await handleRemoveItem(productId, currentItem.quantity);
      return;
    }

    const delta = newQty - currentItem.quantity;
    if (delta === 0) return;

    let res: Response;
    let data;
    try {
      res = await fetch('/api/cart/reserve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cartSessionId, productId, delta }),
      });
      data = await res.json();
    } catch {
      setStockError(t.cart.somethingWentWrong);
      return;
    }

    if (!res.ok) {
      setStockError(data.error || t.cart.notEnoughStock);
      return;
    }

    updateQuantity(productId, newQty);
    track(delta > 0 ? 'add_to_cart' : 'remove_from_cart', {
      ...productProps(currentItem.product),
      quantity: Math.abs(delta),
      source: 'cart',
    });
    if (data.expiresAt) {
      setCartExpiresAt(data.expiresAt);
    }
  }

  const subtotal = getTotalPrice();
  // Gift cards never count towards codes, free shipping or promos; the server does the same.
  const discountable = discountableSubtotal(subtotal, extras);
  const giftCardOnly = isGiftCardOnly(items.length, extras);
  const affiliateDiscount = parseFloat(
    Math.max(0, Math.min(discountable * affiliateDiscountRate, discountable - promoDiscount)).toFixed(2)
  );
  const baseShipping = calculateShipping('boxnow');
  const autoFreeShipping = isFreeShippingEligible(discountable, 'boxnow');
  // Only gift cards: delivered by email, nothing to ship.
  const shippingCost = (giftCardOnly || promoFreeShipping || autoFreeShipping) ? 0 : baseShipping;
  const total = subtotal - promoDiscount - affiliateDiscount + shippingCost;
  const freeShippingRemaining = Math.max(0, FREE_SHIPPING_THRESHOLD - discountable);
  const freeShippingProgress = Math.min(100, (discountable / FREE_SHIPPING_THRESHOLD) * 100);

  /** Gift-card-only carts skip the free tester offer: nothing ships to put it in. */
  function goToCheckout() {
    if (giftCardOnly) {
      setTester(null);
      router.push('/checkout');
      return;
    }
    setShowTesterModal(true);
  }

  const itemsSignature = items.map((i) => `${i.product.id}:${i.quantity}`).join('|');

  // A percent code's discount depends on the subtotal, but the store keeps the number it was
  // computed with when the code was applied (possibly on an empty cart, via an emailed link).
  // Re-check the saved code whenever the cart changes so the shown discount is always right,
  // and drop it with a message if it has since expired, been used up, or no longer fits.
  useEffect(() => {
    if (!promoCode || prefill.pending) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/promo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: promoCode,
            subtotal: discountable,
            cartItems: items.map((item) => ({ product: { name: item.product.name } })),
          }),
        });
        const data = await res.json();
        if (cancelled) return;
        if (data.valid) {
          if (
            data.discountAmount !== promoDiscount ||
            data.freeShipping !== promoFreeShipping ||
            (data.percent ?? null) !== (promoPercent ?? null)
          ) {
            applyPromo(data.code, data.discountAmount, data.freeShipping, data.percent);
          }
          return;
        }
        const problem = codeProblemKey(data.reason);
        // With an empty cart, minimum order / product rules can't be judged yet: keep the code.
        if (problem === 'notApplicable' && items.length === 0) return;
        trackPromo({
          code: promoCode,
          code_type: 'promo',
          source: 'recheck',
          success: false,
          reason: 'revalidation_dropped',
          server_reason: data.reason || 'not_found',
          handled: 'silent',
        });
        removePromo();
        setCodeNotice(noticeForProblem(problem));
      } catch {
        // Offline or a server hiccup: keep what we have; checkout re-validates server side.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [promoCode, discountable, itemsSignature, prefill.pending]); // eslint-disable-line react-hooks/exhaustive-deps

  const notice = codeNotice ?? (linkNoticeHidden ? null : prefill.codeNotice);
  const codeNoticeText =
    notice?.kind === 'fallback'
      ? t.cart.fallbackApplied(notice.code)
      : notice?.kind === 'notApplicable'
        ? t.cart.codeProblems.notApplicable
        : notice?.kind === 'gone'
          ? t.cart.codeGone
          : null;
  // Neutral grey, never red: the customer didn't type this code.
  const codeNoticeLine = codeNoticeText ? (
    <div className={styles.codeNotice} role="status">{codeNoticeText}</div>
  ) : null;

  // Open by request, or by itself when a code just failed and none is applied, so another
  // can be tried. With a code already applied the field stays tucked away.
  const linkCodeFailed = notice?.kind === 'gone' || notice?.kind === 'notApplicable';
  const showCodeForm =
    codeFormOpen || codeStatus === 'error' || (linkCodeFailed && !promoCode && !affiliateCode);

  function openCodeForm() {
    setCodeFormOpen(true);
    // Focus only when the customer asked for the field, after it has rendered.
    requestAnimationFrame(() => codeInputRef.current?.focus());
  }

  function handleRemovePromo() {
    if (promoCode) track('promo_removed', { code: promoCode, code_type: 'promo' });
    removePromo();
  }

  function handleRemoveAffiliate() {
    if (affiliateCode) track('promo_removed', { code: affiliateCode, code_type: 'affiliate' });
    removeAffiliate();
  }

  async function handleApplyCode(e: React.FormEvent) {
    e.preventDefault();
    setCodeNotice(null);
    setLinkNoticeHidden(true);
    const code = normalizeCode(codeInput);
    if (!code) return;
    setCodeStatus('loading');
    setCodeError('');
    try {
      // 1. Try as promo code first
      const promoRes = await fetch('/api/promo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          subtotal: discountable,
          cartItems: items.map((item) => ({ product: { name: item.product.name } })),
        }),
      });
      const promoData = await promoRes.json();
      if (promoData.valid) {
        applyPromo(promoData.code, promoData.discountAmount, promoData.freeShipping, promoData.percent);
        trackPromo({ code: promoData.code, code_type: 'promo', source: 'manual', success: true, discount: promoData.discountAmount });
        setCodeStatus('idle');
        setCodeInput('');
        // Close the field (and with it the keyboard): the green line takes its place.
        setCodeFormOpen(false);
        return;
      }

      // 2. Try as affiliate code
      const affRes = await fetch('/api/affiliates/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const affData = await affRes.json();
      if (affData.valid) {
        applyAffiliate(code, affData.name);
        trackPromo({ code, code_type: 'affiliate', source: 'manual', success: true });
        setCodeStatus('idle');
        setCodeInput('');
        setCodeFormOpen(false);
        return;
      }

      // 3. Neither matched
      // Typed by hand: say exactly what is wrong, in red.
      const reason: string = promoData.reason || 'not_found';
      trackPromo({ code, code_type: 'promo', source: 'manual', success: false, reason, handled: 'shown' });
      setCodeStatus('error');
      setCodeError(reason === 'not_found' ? t.cart.invalidCode : t.cart.codeProblems[codeProblemKey(reason)]);
    } catch {
      setCodeStatus('error');
      setCodeError(t.cart.somethingWentWrong);
    }
  }

  // Same placeholder on the server and in the browser until the saved cart can be shown:
  // never "your cart is empty" for a cart that isn't.
  if (!hydrated) {
    return (
      <div>
        <Navbar />
        <div className={styles.cartContainer} aria-busy="true">
          <h1 className={styles.pageTitle}>{t.cart.title}</h1>
          <div className={styles.cartLayout}>
            <div className={styles.cartItems}>
              <div className={styles.skeletonItem} />
              <div className={styles.skeletonItem} />
            </div>
            <div className={`${styles.orderSummary} ${styles.skeletonSummary}`} />
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0 && extras.length === 0 && prefill.pending) {
    return (
      <div>
        <Navbar />
        <div className={styles.cartContainer}>
          <div className={styles.emptyCart}>
            <h2>{t.cart.preparingCart}</h2>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0 && extras.length === 0) {
    // A code is saved but there is nothing to apply it to (often a newsletter link to
    // /cart?promo=… with no product): say the code is kept, then offer bestsellers to add
    // right here. Adding one turns this into the full cart with the code applied.
    const savedCode = promoCode || affiliateCode;
    if (savedCode) {
      return (
        <div>
          <Navbar />
          <div className={`${styles.cartContainer} ${styles.codeSavedContainer}`}>
            {prefill.error && <div className={styles.stockError}>{prefill.error}</div>}
            {codeNoticeLine}
            <div className={styles.codeSavedCard} role="status">
              <div className={styles.codeSavedTicket}>{savedCode}</div>
              <p className={styles.codeSavedBody}>✓ {t.cart.codeSaved.line(savedCode)}</p>
              <button
                type="button"
                className={styles.codeSavedRemove}
                onClick={promoCode ? handleRemovePromo : handleRemoveAffiliate}
              >
                {t.cart.codeSaved.removeCode}
              </button>
            </div>
            <CartBestsellers />
          </div>
        </div>
      );
    }

    return (
      <div>
        <Navbar />
        <div className={styles.cartContainer}>
          {prefill.error && <div className={styles.stockError}>{prefill.error}</div>}
          {codeNoticeLine}
          <div className={styles.emptyCart}>
            <h2>{t.cart.empty.heading}</h2>
            <p>{t.cart.empty.subheading}</p>
            <Link href="/products" className={styles.continueShoppingLink}>
              {t.cart.empty.continueShopping}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <Navbar />

      <div className={styles.cartContainer}>
        <h1 className={styles.pageTitle}>{t.cart.title}</h1>

        {timeLeft !== null && timeLeft > 0 && (
          <div className={styles.reservationTimer}>
            <span>&#x23F1; {t.cart.itemsReservedFor} <strong>{formatTime(timeLeft)}</strong></span>
          </div>
        )}

        {(stockError || prefill.error) && (
          <div className={styles.stockError}>{stockError || prefill.error}</div>
        )}

        {codeNoticeLine}

        <div className={styles.cartLayout}>
          <div className={styles.cartItems}>
            {items.map((item) => {
              const price = item.product.price - item.product.discountAmount;
              return (
                <div key={item.product.id} className={styles.cartItem}>
                  <div className={styles.itemImage}>
                    {item.product.images[0] && (
                      <img src={item.product.images[0]} alt={item.product.name} />
                    )}
                  </div>

                  <div className={styles.itemDetails}>
                    <div>
                      <p className={styles.itemBrand}>{item.product.brand.name}</p>
                      <h3 className={styles.itemName}>{item.product.name}</h3>
                      <p className={styles.itemMeta}>
                        {item.product.concentration} • {item.product.size}ml
                      </p>
                    </div>
                    <div>
                      <p className={styles.itemPrice}>€{price.toFixed(2)}</p>
                    </div>
                  </div>

                  <div className={styles.itemControls}>
                    <button
                      onClick={() => handleRemoveItem(item.product.id, item.quantity)}
                      className={styles.removeButton}
                    >
                      {t.cart.remove}
                    </button>

                    <div className={styles.quantityControl}>
                      <button
                        onClick={() => handleQuantityChange(item.product.id, item.quantity - 1)}
                        className={styles.quantityButton}
                      >
                        -
                      </button>
                      <span className={styles.quantity}>{item.quantity}</span>
                      <button
                        onClick={() => handleQuantityChange(item.product.id, item.quantity + 1)}
                        className={styles.quantityButton}
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}

            {/* Paid 5 ml testers and tester sets: no stock hold, so no reservation calls */}
            {extras.map((extra) => (
              <div key={extra.lineId} className={styles.cartItem}>
                <div className={styles.itemImage}>
                  {extra.image && (
                    <img
                      src={extra.image}
                      alt={extra.type === 'giftcard' ? t.giftCards.cardName(extra.amount) : extra.name}
                      // A gift card photo is landscape: wider than the bottle photos
                      style={extra.type === 'giftcard' ? { width: '88%' } : undefined}
                    />
                  )}
                </div>

                <div className={styles.itemDetails}>
                  <div>
                    {extra.type === 'giftcard' ? (
                      <>
                        <p className={styles.itemBrand}>{t.giftCards.kind}</p>
                        <h3 className={styles.itemName}>{t.giftCards.cardName(extra.amount)}</h3>
                        <p className={styles.itemMeta}>{t.giftCards.deliveredByEmail}</p>
                      </>
                    ) : extra.type === 'tester' ? (
                      <>
                        <p className={styles.itemBrand}>{extra.brandName}</p>
                        <h3 className={styles.itemName}>{extra.name}</h3>
                        <p className={styles.itemMeta}>{t.testers.testerLabel}</p>
                      </>
                    ) : (
                      <>
                        <p className={styles.itemBrand}>{t.testers.setMeta(extra)}</p>
                        <h3 className={styles.itemName}>{setName(extra, language)}</h3>
                        {extra.kind !== 'mystery' && extra.picks.length > 0 && (
                          <p className={styles.itemMeta}>
                            {extra.picks.map((p) => `${p.brandName} ${p.name}`).join(', ')}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                  <div>
                    <p className={styles.itemPrice}>€{extra.price.toFixed(2)}</p>
                  </div>
                </div>

                <div className={styles.itemControls}>
                  <button onClick={() => removeExtra(extra.lineId)} className={styles.removeButton}>
                    {t.cart.remove}
                  </button>

                  <div className={styles.quantityControl}>
                    <button
                      onClick={() => updateExtraQuantity(extra.lineId, extra.quantity - 1)}
                      className={styles.quantityButton}
                    >
                      -
                    </button>
                    <span className={styles.quantity}>{extra.quantity}</span>
                    <button
                      onClick={() => updateExtraQuantity(extra.lineId, extra.quantity + 1)}
                      className={styles.quantityButton}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className={styles.orderSummary}>
            <h2>{t.cart.orderSummary}</h2>

            <FreeSetPromoNote discountableSubtotal={discountable} variant="cart" /> {/* FREE-SET-PROMO */}

            {!promoFreeShipping && !giftCardOnly && (
              <div className={styles.freeShippingBar}>
                <p className={styles.freeShippingText}>
                  {autoFreeShipping
                    ? t.cart.freeShippingUnlocked
                    : t.cart.freeShippingProgress(freeShippingRemaining)}
                </p>
                <div className={styles.progressBarBg}>
                  <div
                    className={styles.progressBarFill}
                    style={{ width: `${freeShippingProgress}%` }}
                  />
                </div>
              </div>
            )}

            <div className={styles.summaryRow}>
              <span className={styles.summaryLabel}>{t.cart.subtotal}</span>
              <span className={styles.summaryValue}>€{subtotal.toFixed(2)}</span>
            </div>

            {/* Applied codes: one green line each with what it saves, and a small "ukloni" */}
            {promoCode && (
              <div className={styles.promoApplied} role="status">
                <span className={styles.promoAppliedText}>
                  <strong>{promoCode}</strong>
                  {promoPercent ? ` −${promoPercent}%` : ''}
                  {' · '}
                  {promoDiscount > 0
                    ? t.cart.youSaved(formatEuro(promoDiscount, language))
                    : promoFreeShipping
                      ? t.cart.freeShippingCode
                      : t.cart.discountApplied}
                </span>
                <button type="button" onClick={handleRemovePromo} className={styles.promoRemove}>
                  {t.cart.removeCode}
                </button>
              </div>
            )}

            {affiliateCode && (
              <div className={styles.promoApplied} role="status">
                <span className={styles.promoAppliedText}>
                  <strong>{affiliateCode}</strong>
                  {affiliateDiscountRate > 0 ? ` −${Math.round(affiliateDiscountRate * 100)}%` : ''}
                  {' · '}
                  {affiliateDiscount > 0
                    ? t.cart.youSaved(formatEuro(affiliateDiscount, language))
                    : t.cart.discountApplied}
                </span>
                <button type="button" onClick={handleRemoveAffiliate} className={styles.promoRemove}>
                  {t.cart.removeCode}
                </button>
              </div>
            )}

            {/* The code field stays behind a small link so it doesn't compete with checkout.
                It opens by itself when a typed code failed or a link's code was dropped. */}
            {showCodeForm ? (
              <form onSubmit={handleApplyCode} className={styles.promoForm}>
                <input
                  ref={codeInputRef}
                  type="text"
                  placeholder={t.cart.codePlaceholder ?? 'Promo or affiliate code'}
                  value={codeInput}
                  // Codes never contain spaces: "petra 15" is entered as PETRA15.
                  onChange={(e) => { setCodeInput(normalizeCode(e.target.value)); setCodeStatus('idle'); }}
                  className={styles.promoInput}
                  aria-label={t.cart.codePlaceholder}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  autoComplete="off"
                  spellCheck={false}
                  enterKeyHint="done"
                />
                <button
                  type="submit"
                  className={styles.promoBtn}
                  disabled={codeStatus === 'loading'}
                >
                  {codeStatus === 'loading' ? '...' : t.cart.apply}
                </button>
                {codeStatus === 'error' && (
                  <p className={styles.promoError} role="alert">{codeError}</p>
                )}
              </form>
            ) : (
              <button type="button" className={styles.promoToggle} onClick={openCodeForm} aria-expanded={false}>
                {t.cart.haveCode}
              </button>
            )}

            {promoDiscount > 0 && (
              <div className={styles.summaryRow}>
                <span className={styles.summaryLabel}>{t.cart.discount}</span>
                <span className={`${styles.summaryValue} ${styles.discountValue}`}>
                  -€{promoDiscount.toFixed(2)}
                </span>
              </div>
            )}

            {affiliateDiscount > 0 && (
              <div className={styles.summaryRow}>
                <span className={styles.summaryLabel}>
                  {affiliateCode ? `Partnerski popust (${affiliateCode})` : 'Partnerski popust'}
                </span>
                <span className={`${styles.summaryValue} ${styles.discountValue}`}>
                  -€{affiliateDiscount.toFixed(2)}
                </span>
              </div>
            )}

            <div className={styles.summaryRow}>
              <span className={styles.summaryLabel}>
                {giftCardOnly ? t.giftCards.emailDelivery : `${t.checkout.shipping} (BOX NOW)`}
              </span>
              <span className={`${styles.summaryValue} ${(giftCardOnly || promoFreeShipping || autoFreeShipping) ? styles.discountValue : ''}`}>
                {(giftCardOnly || promoFreeShipping || autoFreeShipping)
                  ? t.checkout.free
                  : `€${shippingCost.toFixed(2)}`}
              </span>
            </div>

            <hr className={styles.summaryDivider} />

            <div className={`${styles.summaryRow} ${styles.totalRow}`}>
              <span className={styles.summaryLabel}>{t.cart.total}</span>
              <span className={styles.summaryValue}>€{total.toFixed(2)}</span>
            </div>

            <button
              className={`${styles.checkoutButton} ${styles.summaryCheckoutButton}`}
              onClick={goToCheckout}
              type="button"
            >
              {t.cart.proceedToCheckout}
            </button>

            <Link href="/products" className={styles.continueShoppingLink}>
              {t.cart.continueShopping}
            </Link>
          </div>
        </div>
      </div>

      {/* Phones: total and checkout always in reach at the bottom of the screen */}
      <div className={styles.mobileCheckoutBar}>
        <div className={styles.mobileCheckoutTotal}>
          <span>{t.cart.total}</span>
          <strong>€{total.toFixed(2)}</strong>
        </div>
        <button
          type="button"
          className={styles.mobileCheckoutButton}
          onClick={goToCheckout}
        >
          {t.cart.proceedToCheckout}
        </button>
      </div>

      {showTesterModal && (
        <TesterModal onClose={() => setShowTesterModal(false)} />
      )}
    </div>
  );
}
