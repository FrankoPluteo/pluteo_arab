/**
 * Where discovery sets show up as product cards, besides /setovi and their own page
 * (/setovi/<slug>). Keyed by the set's slug (TesterSet.slug, set once and never changed).
 *
 * - Every active discovery set is also listed on /products, after all the perfumes.
 * - The lists below add a set to a home row or a gift page, after the perfumes there.
 *
 * Kept in code for now, not in the database: switches for these in /admin/testers would
 * need four new TesterSet columns (a `prisma db push`). A slug that isn't an active
 * discovery set is simply skipped.
 */
export const SET_PLACEMENTS = {
  /** Home page, "Bestsellers" row. */
  bestSellers: ['po-tvom-izboru'],
  /** Home page, "Featured" row. */
  featured: ['mystery-set'],
  /** /poklon/za-nju */
  giftWomen: ['za-nju'],
  /** /poklon/za-njega */
  giftMen: ['za-njega'],
} as const satisfies Record<string, readonly string[]>;

export type SetPlacement = keyof typeof SET_PLACEMENTS;

/** The sets of one placement, in the order listed above. */
export function setsFor<T extends { slug: string }>(sets: T[], placement: SetPlacement): T[] {
  const slugs: readonly string[] = SET_PLACEMENTS[placement];
  return slugs.flatMap((slug) => sets.filter((set) => set.slug === slug));
}
