/**
 * Gift cards (poklon bonovi): sold on /poklon-bon as cart extras, delivered by email as a
 * one-time code worth the card's amount. Shared by the browser and the server, so no
 * database here; the codes are made in lib/giftCardCodes.ts once the order is paid.
 *
 * Gift card lines never count towards anything a code or threshold is based on (promo and
 * partner discounts, free shipping, the free set promo): otherwise a 20% code would sell a
 * 100 € card for 80 €. A cart of only gift cards ships nothing and pays no shipping.
 */
import type { CartExtra, ExtraOrderLine } from '@/lib/testers';

export const GIFT_CARD_AMOUNTS = [10, 30, 50, 100] as const;
export type GiftCardAmount = (typeof GIFT_CARD_AMOUNTS)[number];

/**
 * Card photos (Cloudinary), one per amount. null shows a drawn placeholder card until the
 * photo is added here.
 */
export const GIFT_CARD_IMAGES: Record<GiftCardAmount, string | null> = {
  10: null,
  30: null,
  50: null,
  100: null,
};

/** How long a gift card's code works after the purchase. */
export const GIFT_CARD_VALID_MONTHS = 12;

/** Minimax catalog item gift cards are invoiced as. It must exist in Minimax. */
export const GIFT_CARD_MINIMAX_SKU = 'POKLON-BON';

/** Order.shippingMethod of an order with only gift cards: nothing to ship. */
export const EMAIL_DELIVERY = 'email';

export function isGiftCardAmount(value: unknown): value is GiftCardAmount {
  return typeof value === 'number' && (GIFT_CARD_AMOUNTS as readonly number[]).includes(value);
}

/** "Poklon bon 50 €": the Croatian label for the invoice, Stripe and the shop's email. */
export function giftCardLabel(amount: number): string {
  return `Poklon bon ${amount} €`;
}

/** A gift card line as stored on the order (Order.extraItems). */
export function giftCardOrderLine(amount: GiftCardAmount, quantity: number): ExtraOrderLine {
  return {
    type: 'giftcard',
    label: giftCardLabel(amount),
    quantity,
    unitPrice: amount,
    sku: GIFT_CARD_MINIMAX_SKU,
    giftCard: { amount },
  };
}

type PricedLine = { type: string; quantity: number } & ({ unitPrice: number } | { price: number });

/** What the gift card lines of a cart (CartExtra) or an order (ExtraOrderLine) add up to. */
export function giftCardTotal(lines: readonly PricedLine[]): number {
  return lines.reduce((sum, line) => {
    if (line.type !== 'giftcard') return sum;
    const unit = 'unitPrice' in line ? line.unitPrice : line.price;
    return sum + unit * line.quantity;
  }, 0);
}

/** True when everything in the cart is a gift card: no bottles, testers or sets to ship. */
export function isGiftCardOnly(bottleCount: number, extras: readonly { type: string }[]): boolean {
  return bottleCount === 0 && extras.length > 0 && extras.every((e) => e.type === 'giftcard');
}

/** The cart's subtotal without gift cards: what codes, free shipping and promos are based on. */
export function discountableSubtotal(subtotal: number, extras: readonly CartExtra[] | readonly ExtraOrderLine[]): number {
  return Math.max(0, subtotal - giftCardTotal(extras as readonly PricedLine[]));
}

/** Code expiry for a card bought at `from`: the same day GIFT_CARD_VALID_MONTHS later, end of day. */
export function giftCardExpiry(from: Date): Date {
  const expiry = new Date(from);
  expiry.setMonth(expiry.getMonth() + GIFT_CARD_VALID_MONTHS);
  expiry.setHours(23, 59, 59, 999);
  return expiry;
}
