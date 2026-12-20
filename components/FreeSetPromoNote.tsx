'use client';

/**
 * TEMPORARY PROMO: the free mystery set line in the cart and checkout summaries.
 * See lib/freeSetPromo.ts for what it is and how to remove it.
 */
import { useLanguage } from '@/lib/languageContext';
import { FREE_SET_COPY, FREE_SET_PROMO_ENABLED, FREE_SET_THRESHOLD, qualifiesForFreeSet } from '@/lib/freeSetPromo';

function formatEuro(amount: number, language: string): string {
  return new Intl.NumberFormat(language === 'hr' ? 'hr-HR' : 'en-IE', { style: 'currency', currency: 'EUR' }).format(amount);
}

/**
 * discountableSubtotal: products without gift cards (lib/giftCards.ts), the same amount
 * the server checks. "cart" also shows how much is left to the threshold; "checkout" only
 * shows the free line once it applies.
 */
export default function FreeSetPromoNote({
  discountableSubtotal,
  variant,
}: {
  discountableSubtotal: number;
  variant: 'cart' | 'checkout';
}) {
  const { language } = useLanguage();
  if (!FREE_SET_PROMO_ENABLED) return null;

  const copy = language === 'hr' ? FREE_SET_COPY.hr : FREE_SET_COPY.en;
  const qualifies = qualifiesForFreeSet(discountableSubtotal);

  if (variant === 'checkout') {
    if (!qualifies) return null;
    return (
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '10px 0', fontSize: 13 }}>
        <span>
          🎁 {copy.name}
          <span style={{ display: 'block', fontSize: 11, color: '#888888', marginTop: 2 }}>{copy.lineMeta}</span>
        </span>
        <span style={{ color: '#2A7A50', fontWeight: 500, whiteSpace: 'nowrap' }}>{copy.free}</span>
      </div>
    );
  }

  // Nothing to nudge in a cart with no products (e.g. only gift cards).
  if (discountableSubtotal <= 0) return null;

  return (
    <p
      role="status"
      style={{
        margin: '0 0 16px',
        padding: '10px 12px',
        fontSize: 12,
        lineHeight: 1.5,
        color: qualifies ? '#1f5c3c' : '#555555',
        background: qualifies ? '#EEF6F1' : '#F5F5F5',
      }}
    >
      {qualifies ? copy.unlocked : copy.progress(formatEuro(FREE_SET_THRESHOLD - discountableSubtotal, language))}
    </p>
  );
}
