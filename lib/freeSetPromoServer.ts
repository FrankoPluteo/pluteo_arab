/**
 * TEMPORARY PROMO, server side: builds the free mystery set line for an order that
 * qualifies. See lib/freeSetPromo.ts for what it is and how to remove it.
 */
import { prisma } from '@/lib/prisma';
import { DISCOVERY_SET_MINIMAX_SKU, type ExtraOrderLine, type TesterSetKind } from '@/lib/testers';
import { FREE_SET_SLUG, qualifiesForFreeSet } from '@/lib/freeSetPromo';

/**
 * The free set as an order line (unitPrice 0, freeGift), or null when the order does not
 * qualify or the set is missing. A missing set never fails the checkout: the order just
 * goes through without the gift.
 */
export async function freeSetLine(discountableSubtotal: number): Promise<ExtraOrderLine | null> {
  if (!qualifiesForFreeSet(discountableSubtotal)) return null;

  const set = await prisma.testerSet.findUnique({ where: { slug: FREE_SET_SLUG } });
  if (!set) {
    console.error(`[free-set-promo] TesterSet "${FREE_SET_SLUG}" not found; order goes without the free set`);
    return null;
  }

  return {
    type: 'set',
    label: `GRATIS: ${set.nameHr || set.name}`,
    quantity: 1,
    unitPrice: 0,
    sku: DISCOVERY_SET_MINIMAX_SKU,
    set: { id: set.id, slug: set.slug, kind: set.kind as TesterSetKind, name: set.name, nameHr: set.nameHr },
    // Empty: we choose the testers when packing (a mystery set's contents stay hidden).
    picks: [],
    freeGift: true,
  };
}
