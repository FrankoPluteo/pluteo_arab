/**
 * TEMPORARY PROMO (from 20 Dec 2026, until removed): a free mystery discovery set with
 * every order whose products come to FREE_SET_THRESHOLD or more.
 *
 * To switch it off: set FREE_SET_PROMO_ENABLED to false.
 * To remove it: delete this file, lib/freeSetPromoServer.ts and components/FreeSetPromoNote.tsx,
 * then delete every line marked FREE-SET-PROMO (`git grep FREE-SET-PROMO`). Nothing in the
 * database belongs to it: the free set is an ordinary extra line on the order.
 *
 * Shared by the browser and the server (no database here). The threshold uses the same
 * amount as free shipping: products after their own sale price, before discount codes,
 * gift cards not counted. The server decides; the cart only shows what it will get.
 */

export const FREE_SET_PROMO_ENABLED = true;

/** Products worth at least this much (EUR) get the free set. */
export const FREE_SET_THRESHOLD = 60;

/** The TesterSet given away: the discovery page's mystery set. */
export const FREE_SET_SLUG = 'mystery-set';

export function qualifiesForFreeSet(discountableSubtotal: number): boolean {
  return FREE_SET_PROMO_ENABLED && discountableSubtotal >= FREE_SET_THRESHOLD;
}

/** Kept here rather than in lib/translations.ts so removing the promo removes its words too. */
export const FREE_SET_COPY = {
  hr: {
    name: 'Mystery discovery set',
    unlocked: '🎁 Uz ovu narudžbu dobivaš gratis mystery discovery set (5 testera)!',
    progress: (remaining: string) => `Dodaj još ${remaining} i dobivaš gratis mystery discovery set!`,
    lineMeta: '5 testera po našem izboru',
    free: 'Gratis',
  },
  en: {
    name: 'Mystery discovery set',
    unlocked: '🎁 This order comes with a free mystery discovery set (5 testers)!',
    progress: (remaining: string) => `Add ${remaining} more for a free mystery discovery set!`,
    lineMeta: '5 testers of our choosing',
    free: 'Free',
  },
} as const;
