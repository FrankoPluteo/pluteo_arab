'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useCart } from '@/lib/store';
import { useLanguage } from '@/lib/languageContext';
import { getAttribution } from '@/lib/attribution';
import { getAnalyticsContext, track } from '@/lib/analytics';
import styles from '@/styles/checkout.module.css';
import { RETURNS_PATH, WITHDRAWAL_PATH } from '@/lib/returnPolicy';
import { calculateShipping, isFreeShippingEligible, ShippingMethod } from '@/lib/shipping';
import { discountableSubtotal, isGiftCardOnly } from '@/lib/giftCards';

interface SelectedLocker {
  id: string;
  address: string;
  postalCode: string;
}

interface UnavailableLine {
  productId: string;
  available: number;
}

interface CheckoutFormProps {
  onShippingMethodChange: (method: ShippingMethod) => void;
  onRedirecting?: () => void;
}

export default function CheckoutForm({ onShippingMethodChange, onRedirecting }: CheckoutFormProps) {
  const { items, extras, cartSessionId, getTotalPrice, clearCart, promoCode, promoDiscount, promoFreeShipping, affiliateCode, affiliateDiscountRate, selectedTester } = useCart();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Cart lines whose stock is genuinely gone; shown with a link back to the cart
  const [unavailable, setUnavailable] = useState<UnavailableLine[]>([]);
  const reservationsRefreshed = useRef(false);
  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>('boxnow');
  const [selectedLocker, setSelectedLocker] = useState<SelectedLocker | null>(null);
  const [newsletterOptOut, setNewsletterOptOut] = useState(false);
  const { t, language } = useLanguage();

  // Keep a stable ref to the setter so the widget callback never goes stale
  const setSelectedLockerRef = useRef(setSelectedLocker);
  setSelectedLockerRef.current = setSelectedLocker;

  const subtotal = getTotalPrice();
  // Gift cards never count towards codes or free shipping (lib/giftCards.ts).
  const discountable = discountableSubtotal(subtotal, extras);
  // Only gift cards: the codes go out by email, so there is no delivery step at all.
  const giftCardOnly = isGiftCardOnly(items.length, extras);
  const affiliateDiscount = parseFloat(
    Math.max(0, Math.min(discountable * affiliateDiscountRate, discountable - promoDiscount)).toFixed(2)
  );
  const baseShipping = calculateShipping(shippingMethod);
  const autoFreeShipping = isFreeShippingEligible(discountable, shippingMethod);
  const shippingCost = (giftCardOnly || promoFreeShipping || autoFreeShipping) ? 0 : baseShipping;
  const total = subtotal - promoDiscount - affiliateDiscount + shippingCost;

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    zip: '',
    country: 'HR',
  });

  // The BoxNow map widget is a large third-party script. It used to load with the page and
  // slowed down every tap and keystroke on /checkout (INP ~440 ms), so it now loads only
  // when the customer goes for the locker button. The #boxnowmap div and the button must
  // be in the DOM when the script runs (it binds to them then), which is why they are
  // always rendered (hidden via CSS when GLS is selected).
  const boxnowState = useRef<'idle' | 'loading' | 'ready'>('idle');
  const boxnowOnReady = useRef<(() => void) | null>(null);
  const lockerButtonRef = useRef<HTMLButtonElement>(null);
  const [lockerWidgetLoading, setLockerWidgetLoading] = useState(false);

  function loadBoxnowWidget() {
    if (boxnowState.current !== 'idle') return;
    boxnowState.current = 'loading';

    (window as any)._bn_map_widget_config = {
      partnerId: 13783,
      parentElement: '#boxnowmap',
      type: 'popup',
      buttonSelector: '.boxnow-map-widget-button',
      afterSelect: function (selected: any) {
        // No locker details: which locker someone uses stays out of analytics.
        track('locker_selected', { shipping_method: 'boxnow' });
        setSelectedLockerRef.current({
          id: selected.boxnowLockerId,
          address: selected.boxnowLockerAddressLine1 || '',
          postalCode: selected.boxnowLockerPostalCode || '',
        });
      },
    };

    const script = document.createElement('script');
    script.src = 'https://widget-cdn.boxnow.hr/map-widget/client/v5.js';
    script.async = true;
    script.onload = () => {
      boxnowState.current = 'ready';
      const onReady = boxnowOnReady.current;
      boxnowOnReady.current = null;
      onReady?.();
    };
    script.onerror = () => {
      // Let the next press try again
      boxnowState.current = 'idle';
      setLockerWidgetLoading(false);
      track('checkout_error', { step: 'locker', message: 'boxnow_widget_failed' });
    };
    document.head.appendChild(script);
  }

  function handleLockerButtonClick(e: React.MouseEvent<HTMLButtonElement>) {
    if (boxnowState.current === 'ready') return; // the widget's own handler opens the map
    // First press: load the widget, then press the button again for the customer so the
    // map opens without a second tap.
    e.preventDefault();
    setLockerWidgetLoading(true);
    boxnowOnReady.current = () => {
      setLockerWidgetLoading(false);
      requestAnimationFrame(() => lockerButtonRef.current?.click());
    };
    loadBoxnowWidget();
  }

  // Refresh the cart's stock holds as the checkout opens: the 15-minute cart hold may
  // have lapsed on the way here. A lapsed hold is re-reserved silently while the stock
  // is there; /api/checkout does the same again on submit, so a long stay on this page
  // is fine too. Only stock that is genuinely gone is shown.
  useEffect(() => {
    if (reservationsRefreshed.current || !cartSessionId || items.length === 0) return;
    reservationsRefreshed.current = true;

    fetch('/api/cart/reserve', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cartSessionId,
        items: items.map((item) => ({ productId: item.product.id, quantity: item.quantity })),
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.unavailable?.length) setUnavailable(data.unavailable);
      })
      .catch(() => {});
  }, [cartSessionId, items]);

  const unavailableProducts = unavailable.map((line) => {
    const item = items.find((i) => i.product.id === line.productId);
    return {
      name: item ? `${item.product.brand.name} ${item.product.name}` : line.productId,
      available: line.available,
    };
  });

  const handleMethodChange = (method: ShippingMethod) => {
    setShippingMethod(method);
    onShippingMethodChange(method);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!giftCardOnly && shippingMethod === 'boxnow') {
      if (!selectedLocker) {
        track('checkout_error', { step: 'validation', message: 'locker_missing' });
        setError(t.checkout.selectLockerError);
        return;
      }
      if (!formData.phone) {
        track('checkout_error', { step: 'validation', message: 'phone_missing' });
        setError(t.checkout.phoneRequiredError);
        return;
      }
    }

    setLoading(true);
    setError('');
    setUnavailable([]);

    const funnelProps = {
      cart_value: Math.round(total * 100) / 100,
      item_count: items.reduce((sum, item) => sum + item.quantity, 0) + extras.reduce((sum, e) => sum + e.quantity, 0),
      promo_code: promoCode ?? null,
      affiliate_code: affiliateCode ?? null,
      shipping_method: giftCardOnly ? 'email' : shippingMethod,
    };
    track('checkout_started', funnelProps);

    try {
      // First-touch campaign params from the landing page, if still within 30 days
      const utmData = getAttribution() ?? {};

      const response = await fetch('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items,
          // Testers and sets: only ids, picks and quantities count; the server prices them.
          extras: extras.map((e) =>
            e.type === 'giftcard'
              ? { type: 'giftcard', amount: e.amount, quantity: e.quantity }
              : e.type === 'tester'
              ? { type: 'tester', productId: e.productId, quantity: e.quantity }
              : { type: 'set', setId: e.setId, picks: e.picks.map((p) => p.id), quantity: e.quantity }
          ),
          cartSessionId,
          tester: selectedTester && !giftCardOnly
            ? { product: selectedTester, quantity: 1, isTester: true }
            : null,
          promoCode: promoCode ?? undefined,
          affiliateCode: affiliateCode ?? undefined,
          utm: utmData,
          language,
          analytics: getAnalyticsContext(),
          customerInfo: {
            ...formData,
            newsletterOptOut,
            shippingMethod,
            boxnowLockerId: selectedLocker?.id ?? null,
            boxnowLockerAddress: selectedLocker
              ? `${selectedLocker.address}${selectedLocker.postalCode ? `, ${selectedLocker.postalCode}` : ''}`
              : null,
          },
        }),
      });

      const data = await response.json();

      if (data.code === 'stock_unavailable' && Array.isArray(data.unavailable)) {
        track('checkout_error', { step: 'stock', message: 'stock_unavailable' });
        setUnavailable(data.unavailable);
        setLoading(false);
        return;
      }

      if (!response.ok) {
        throw new Error(data.error || t.checkout.somethingWentWrong);
      }

      if (data.url) {
        onRedirecting?.();
        clearCart();
        window.location.href = data.url;
      } else {
        throw new Error(t.checkout.somethingWentWrong);
      }
    } catch (err: any) {
      console.error('Checkout error:', err);
      track('checkout_failed', { ...funnelProps, error: err.message || 'unknown' });
      // The server's message (or the network error); it never contains the customer's details.
      track('checkout_error', { step: 'payment', message: String(err.message || 'unknown').slice(0, 200) });
      setError(err.message || t.checkout.somethingWentWrong);
      setLoading(false);
    }
  };

  const boxnowHidden = giftCardOnly || shippingMethod !== 'boxnow';
  // Address fields only for a GLS delivery; a gift-card-only order has none.
  const showAddress = !giftCardOnly && shippingMethod === 'gls';
  // The phone is required for a BOX NOW locker; optional otherwise.
  const phoneRequired = !giftCardOnly && shippingMethod === 'boxnow';

  return (
    <form onSubmit={handleSubmit} className={styles.checkoutForm}>
      {giftCardOnly ? (
        <>
          <h2 className={styles.sectionTitle}>{t.giftCards.emailDelivery}</h2>
          <p className={styles.boxnowHint} style={{ marginBottom: 28 }}>{t.giftCards.emailDeliveryNote}</p>
        </>
      ) : (
      <>
      {/* ── Delivery method selection ── */}
      <h2 className={styles.sectionTitle}>{t.checkout.deliveryMethod}</h2>

      <div className={styles.deliveryMethods}>
        {/* BoxNow */}
        <label
          className={`${styles.deliveryCard} ${shippingMethod === 'boxnow' ? styles.deliveryCardActive : ''}`}
        >
          <input
            type="radio"
            name="shippingMethod"
            value="boxnow"
            checked={shippingMethod === 'boxnow'}
            onChange={() => handleMethodChange('boxnow')}
            className={styles.deliveryRadio}
          />
          <div className={styles.deliveryCardContent}>
            <div className={styles.deliveryCardTitle}>{t.checkout.boxnowTitle}</div>
            <div className={styles.deliveryCardDesc}>{t.checkout.boxnowDesc}</div>
          </div>
          <div className={styles.deliveryCardPrice}>
            {autoFreeShipping ? (
              <><s style={{ color: '#aaa', fontSize: '13px' }}>€2.69</s> {t.checkout.free}</>
            ) : '€2.69'}
          </div>
        </label>

        {/* GLS */}
        <label
          className={`${styles.deliveryCard} ${shippingMethod === 'gls' ? styles.deliveryCardActive : ''}`}
        >
          <input
            type="radio"
            name="shippingMethod"
            value="gls"
            checked={shippingMethod === 'gls'}
            onChange={() => handleMethodChange('gls')}
            className={styles.deliveryRadio}
          />
          <div className={styles.deliveryCardContent}>
            <div className={styles.deliveryCardTitle}>{t.checkout.glsTitle}</div>
            <div className={styles.deliveryCardDesc}>{t.checkout.glsDesc}</div>
          </div>
          <div className={styles.deliveryCardPrice}>€4.99</div>
        </label>
      </div>
      </>
      )}

      {/*
        ── BoxNow locker picker ──
        Always kept in the DOM so the widget script (loaded on mount) can
        attach its click handler to .boxnow-widget-button at initialisation.
        Visibility is toggled via the `hidden` style prop.
      */}
      <div className={styles.boxnowSection} style={{ display: boxnowHidden ? 'none' : 'flex' }}>
        {/* Widget renders content inside this div. ph-no-capture: the chosen locker
            (and the map around it) never reaches PostHog autocapture or session replay. */}
        <div id="boxnowmap" className="ph-no-capture" />

        <button
          ref={lockerButtonRef}
          type="button"
          className={`boxnow-map-widget-button ${styles.boxnowSelectBtn}`}
          // Start downloading as the finger/mouse goes down, a little before the click
          onPointerDown={loadBoxnowWidget}
          onClick={handleLockerButtonClick}
          aria-busy={lockerWidgetLoading}
        >
          {lockerWidgetLoading
            ? t.checkout.loadingLockers
            : selectedLocker
              ? t.checkout.changeLocker
              : t.checkout.selectLocker}
        </button>

        {selectedLocker ? (
          <div className={`${styles.selectedLockerInfo} ph-no-capture`}>
            <span className={styles.selectedLockerLabel}>{t.checkout.selectedLockerLabel}</span>
            <span>
              {selectedLocker.address}
              {selectedLocker.postalCode && `, ${selectedLocker.postalCode}`}
            </span>
          </div>
        ) : (
          <p className={styles.boxnowHint}>{t.checkout.boxnowHint}</p>
        )}
      </div>

      {/* ── Contact / shipping info ── */}
      <h2 className={styles.sectionTitle}>
        {showAddress ? t.checkout.shippingInfo : t.checkout.contactInfo}
      </h2>

      {error && <div className={styles.error}>{error}</div>}
      {unavailableProducts.length > 0 && (
        <div className={styles.error} role="alert">
          {t.checkout.stockGone(unavailableProducts)}{' '}
          <Link href="/cart">{t.checkout.backToCart}</Link>
        </div>
      )}

      <div className={`${styles.formGroup} ph-no-capture`}>
        <label htmlFor="name">{t.checkout.fullName} *</label>
        <input
          type="text"
          id="name"
          name="name"
          value={formData.name}
          onChange={handleChange}
          required
        />
      </div>

      <div className={`${styles.formGroup} ph-no-capture`}>
        <label htmlFor="email">{t.checkout.email} *</label>
        <input
          type="email"
          id="email"
          name="email"
          value={formData.email}
          onChange={handleChange}
          required
        />
      </div>

      <label className={styles.optOut}>
        <input
          type="checkbox"
          checked={newsletterOptOut}
          onChange={(e) => setNewsletterOptOut(e.target.checked)}
        />
        <span>{t.checkout.newsletterOptOut}</span>
      </label>

      <div className={`${styles.formGroup} ph-no-capture`}>
        <label htmlFor="phone">
          {t.checkout.phone}{' '}
          {phoneRequired ? (
            '*'
          ) : (
            <span style={{ color: '#999', fontWeight: 400 }}>{t.checkout.phoneOptional}</span>
          )}
        </label>
        <input
          type="tel"
          id="phone"
          name="phone"
          value={formData.phone}
          onChange={handleChange}
          required={phoneRequired}
          placeholder="+385..."
        />
        {phoneRequired && (
          <p style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
            {t.checkout.phoneHint}
          </p>
        )}
      </div>

      {/* Address fields — only for GLS */}
      {showAddress && (
        <>
          <div className={`${styles.formGroup} ph-no-capture`}>
            <label htmlFor="address">{t.checkout.address} *</label>
            <input
              type="text"
              id="address"
              name="address"
              value={formData.address}
              onChange={handleChange}
              required
              placeholder={t.checkout.streetPlaceholder}
            />
          </div>

          <div className={styles.formRow}>
            <div className={`${styles.formGroup} ph-no-capture`}>
              <label htmlFor="city">{t.checkout.city} *</label>
              <input
                type="text"
                id="city"
                name="city"
                value={formData.city}
                onChange={handleChange}
                required
              />
            </div>
            <div className={`${styles.formGroup} ph-no-capture`}>
              <label htmlFor="zip">{t.checkout.zipCode} *</label>
              <input
                type="text"
                id="zip"
                name="zip"
                value={formData.zip}
                onChange={handleChange}
                required
                placeholder="10000"
              />
            </div>
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="country">{t.checkout.country}</label>
            <select
              id="country"
              name="country"
              value={formData.country}
              onChange={handleChange}
              disabled
            >
              <option value="HR">Croatia 🇭🇷</option>
            </select>
            <p style={{ fontSize: '13px', color: '#666', marginTop: '8px' }}>
              {t.checkout.shipsWithin}
            </p>
          </div>
        </>
      )}

      {affiliateCode && (
        <p style={{ fontSize: '13px', color: '#2a9d5c' }}>
          🤝 Affiliate code <strong>{affiliateCode}</strong> applied
        </p>
      )}

      {/* Pre-contract information on withdrawal and where the withdrawal function is (ZZP) */}
      <p className={styles.withdrawalNotice}>
        {t.checkout.withdrawalNotice}{' '}
        <Link href={RETURNS_PATH} target="_blank">{t.checkout.returnsLink}</Link>
        {' · '}
        <Link href={WITHDRAWAL_PATH} target="_blank">{t.checkout.withdrawalLink}</Link>
      </p>

      <button type="submit" className={styles.submitButton} disabled={loading}>
        {loading ? t.checkout.processing : t.checkout.pay(total)}
      </button>

      <p className={styles.secureText}>{t.checkout.secureCheckout}</p>
    </form>
  );
}
