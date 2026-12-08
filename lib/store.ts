import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Product, CartItem, CardProduct } from '@/types';
import { AFFILIATE_DISCOUNT_RATE } from '@/lib/affiliateConfig';
import { CartExtra, extraLineKey, MAX_EXTRA_QUANTITY, NewCartExtra } from '@/lib/testers';

function generateSessionId(): string {
  return Math.random().toString(36).substring(2) + Date.now().toString(36);
}

interface CartStore {
  items: CartItem[];
  /**
   * Paid 5 ml testers and tester sets. Kept apart from `items`: they hold no stock
   * (testers are filled from opened bottles), so the reservation code never sees them.
   */
  extras: CartExtra[];
  cartSessionId: string;
  promoCode: string | null;
  promoDiscount: number;
  promoFreeShipping: boolean;
  /** The code's percentage for "PETRA15 −15%", or null for a fixed amount / not known yet. */
  promoPercent: number | null;
  affiliateCode: string | null;
  affiliateName: string | null;
  affiliateDiscountRate: number;
  selectedTester: Product | null;
  addItem: (product: CardProduct) => void;
  removeItem: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  applyPromo: (code: string, discount: number, freeShipping: boolean, percent?: number | null) => void;
  removePromo: () => void;
  applyAffiliate: (code: string, name: string) => void;
  removeAffiliate: () => void;
  getTotalPrice: () => number;
  getTotalItems: () => number;
  setTester: (product: Product | null) => void;
  /** Adds one; the same tester, or the same set with the same picks, just counts up. */
  addExtra: (extra: NewCartExtra) => void;
  updateExtraQuantity: (lineId: string, quantity: number) => void;
  removeExtra: (lineId: string) => void;
}

export const useCart = create<CartStore>()(
  persist(
    (set, get) => ({
      items: [],
      extras: [],
      cartSessionId: generateSessionId(),
      promoCode: null,
      promoDiscount: 0,
      promoFreeShipping: false,
      promoPercent: null,
      affiliateCode: null,
      affiliateName: null,
      affiliateDiscountRate: 0,
      selectedTester: null,

      addItem: (product) => {
        const items = get().items;
        const existingItem = items.find((item) => item.product.id === product.id);
        if (existingItem) {
          set({
            items: items.map((item) =>
              item.product.id === product.id
                ? { ...item, quantity: item.quantity + 1 }
                : item
            ),
          });
        } else {
          set({ items: [...items, { product, quantity: 1 }] });
        }
      },

      removeItem: (productId) => {
        set({ items: get().items.filter((item) => item.product.id !== productId) });
      },

      updateQuantity: (productId, quantity) => {
        if (quantity <= 0) {
          get().removeItem(productId);
          return;
        }
        set({
          items: get().items.map((item) =>
            item.product.id === productId ? { ...item, quantity } : item
          ),
        });
      },

      addExtra: (extra) => {
        const key = extraLineKey(extra);
        const extras = get().extras;
        const existing = extras.find((e) => e.lineId === key);
        if (existing) {
          set({
            extras: extras.map((e) =>
              e.lineId === key ? { ...e, quantity: Math.min(e.quantity + 1, MAX_EXTRA_QUANTITY) } : e
            ),
          });
        } else {
          set({ extras: [...extras, { ...extra, lineId: key, quantity: 1 } as CartExtra] });
        }
      },

      updateExtraQuantity: (lineId, quantity) => {
        if (quantity <= 0) {
          get().removeExtra(lineId);
          return;
        }
        const capped = Math.min(quantity, MAX_EXTRA_QUANTITY);
        set({ extras: get().extras.map((e) => (e.lineId === lineId ? { ...e, quantity: capped } : e)) });
      },

      removeExtra: (lineId) => {
        set({ extras: get().extras.filter((e) => e.lineId !== lineId) });
      },

      clearCart: () =>
        set({ items: [], extras: [], promoCode: null, promoDiscount: 0, promoFreeShipping: false, promoPercent: null, affiliateCode: null, affiliateName: null, affiliateDiscountRate: 0, selectedTester: null }),

      setTester: (product) => set({ selectedTester: product }),

      applyPromo: (code, discount, freeShipping, percent = null) =>
        set({ promoCode: code, promoDiscount: discount, promoFreeShipping: freeShipping, promoPercent: percent }),

      removePromo: () =>
        set({ promoCode: null, promoDiscount: 0, promoFreeShipping: false, promoPercent: null }),

      applyAffiliate: (code, name) => set({ affiliateCode: code, affiliateName: name, affiliateDiscountRate: AFFILIATE_DISCOUNT_RATE }),

      removeAffiliate: () => set({ affiliateCode: null, affiliateName: null, affiliateDiscountRate: 0 }),

      getTotalPrice: () => {
        const bottles = get().items.reduce((total, item) => {
          const price = item.product.price - item.product.discountAmount;
          return total + price * item.quantity;
        }, 0);
        return bottles + (get().extras ?? []).reduce((total, e) => total + e.price * e.quantity, 0);
      },

      getTotalItems: () => {
        const bottles = get().items.reduce((total, item) => total + item.quantity, 0);
        return bottles + (get().extras ?? []).reduce((total, e) => total + e.quantity, 0);
      },
    }),
    {
      name: 'cart-storage',
    }
  )
);

const subscribeToHydration = (onChange: () => void) => useCart.persist.onFinishHydration(onChange);

/**
 * Whether the cart may be rendered from its saved contents yet.
 *
 * The server has no localStorage, so it renders every cart as empty, while the browser
 * restores the saved cart before React hydrates. Rendering items (or "your cart is empty")
 * straight away makes the first browser render differ from the server HTML: React error
 * #418, and on a reload the server's "empty cart" flashes before the items appear.
 * This is false on the server and during hydration, and true from the first render after,
 * so pages render a neutral placeholder until then.
 */
export function useCartHydrated(): boolean {
  return useSyncExternalStore(
    subscribeToHydration,
    () => useCart.persist.hasHydrated(),
    () => false
  );
}
