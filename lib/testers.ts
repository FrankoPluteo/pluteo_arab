/**
 * 5 ml testers and tester sets: prices, cart lines and order lines. Shared by the browser
 * (cart, product page) and the server (checkout, emails, Minimax), so no database here;
 * the database side is lib/testerData.ts.
 */

/** Bottles under this regular price have the cheaper tester. */
export const TESTER_PRICE_THRESHOLD = 45;
export const TESTER_PRICE_LOW = 4.9;
export const TESTER_PRICE_HIGH = 5.9;
export const TESTER_SIZE_ML = 5;

/** Most of one tester or set a single order may hold. */
export const MAX_EXTRA_QUANTITY = 20;

/** Minimax catalog items these lines are invoiced as. They must exist in Minimax. */
export const TESTER_MINIMAX_SKU = 'TESTER-5ML';
export const TESTER_SET_MINIMAX_SKU = 'TESTER-SET';
export const DISCOVERY_SET_MINIMAX_SKU = 'DISCOVERY-SET';

/** By the bottle's regular price, not a sale price, so a discount never moves it. */
export function testerPrice(product: { price: number }): number {
  return product.price < TESTER_PRICE_THRESHOLD ? TESTER_PRICE_LOW : TESTER_PRICE_HIGH;
}

export type TesterSetKind = 'fixed' | 'mystery' | 'choice';
export type TesterSetPage = 'testers' | 'discovery';

/** A tester set as the storefront shows it. */
export interface PublicTesterSet {
  id: string;
  slug: string;
  page: TesterSetPage;
  kind: TesterSetKind;
  name: string;
  nameHr: string | null;
  description: string;
  descriptionHr: string | null;
  images: string[];
  price: number;
  slotCount: number;
  /** Fixed sets only: what is inside. Empty for mystery and choice sets. */
  contents: (TesterPick & { slug: string })[];
}

/** A perfume as a tester, enough to show it and pick it. */
export interface TesterPick {
  id: string;
  name: string;
  brandName: string;
  image: string | null;
}

/** A perfume that offers a tester, for pickers and tester cards. */
export interface TesterOption extends TesterPick {
  /** Address of the perfume's page (lib/urls.ts productPath). */
  slug: string;
  price: number;
  gender: string;
}

/**
 * A tester or set in the browser cart. Only ids and the customer's picks are trusted by
 * the server; names, images and prices are for display and are re-read at checkout.
 */
export type CartExtra =
  | {
      lineId: string;
      type: 'tester';
      productId: string;
      name: string;
      brandName: string;
      image: string | null;
      price: number;
      quantity: number;
    }
  | {
      lineId: string;
      type: 'set';
      setId: string;
      kind: TesterSetKind;
      name: string;
      nameHr: string | null;
      image: string | null;
      price: number;
      quantity: number;
      /** Choice sets: the customer's picks. Fixed sets: the contents, for display. */
      picks: TesterPick[];
    }
  | {
      lineId: string;
      /** A gift card (lib/giftCards.ts); price is its amount. */
      type: 'giftcard';
      amount: number;
      image: string | null;
      price: number;
      quantity: number;
    };

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** A new tester or set line, before it has a line id and quantity. */
export type NewCartExtra = DistributiveOmit<CartExtra, 'lineId' | 'quantity'>;

/** The same choice set with the same perfumes is one cart line with a quantity. */
export function extraLineKey(extra: NewCartExtra): string {
  if (extra.type === 'tester') return `tester:${extra.productId}`;
  if (extra.type === 'giftcard') return `giftcard:${extra.amount}`;
  const picks = extra.kind === 'choice' ? extra.picks.map((p) => p.id).sort().join(',') : '';
  return `set:${extra.setId}:${picks}`;
}

/** The set's name in the shop's language; English when no Croatian name is set. */
export function setName(set: { name: string; nameHr: string | null }, language: string): string {
  return language === 'hr' && set.nameHr ? set.nameHr : set.name;
}

/** A tester or set line as stored on the order (Order.extraItems), priced by the server. */
export interface ExtraOrderLine {
  type: 'tester' | 'set' | 'giftcard';
  /** Croatian label for the invoice, Stripe and the shop's own email. */
  label: string;
  quantity: number;
  unitPrice: number;
  sku: string;
  /** Tester lines: the perfume. */
  product?: { id: string; name: string; brandName: string; concentration: string };
  /** Set lines. */
  set?: { id: string; slug: string; kind: TesterSetKind; name: string; nameHr: string | null };
  /** What to pack. For a mystery set the customer never sees these. Empty: we choose when packing. */
  picks?: { id: string; name: string; brandName: string }[];
  /** Gift card lines: the amount, and once paid the codes made for it (one per card). */
  giftCard?: { amount: number; codes?: { code: string; expiresAt: string }[] };
  /** A free gift from a promotion (unitPrice 0): never invoiced, never re-priced. */
  freeGift?: boolean;
}

/** Reads Order.extraItems, which is stored as a JSON string like Order.items. */
export function parseExtraItems(value: unknown): ExtraOrderLine[] {
  if (!value) return [];
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    return Array.isArray(parsed) ? (parsed as ExtraOrderLine[]) : [];
  } catch {
    return [];
  }
}

export function extraLinesTotal(lines: ExtraOrderLine[]): number {
  return lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
}
