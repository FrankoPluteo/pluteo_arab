import { revalidatePath, revalidateTag } from 'next/cache';

/**
 * How long the storefront's cached pages and the catalog cache (lib/catalog.ts) are kept
 * before the next visit re-reads the database: 15 minutes.
 *
 * Neon's free plan suspends the database after 5 idle minutes. With the old 60 s, crawlers
 * alone kept waking it (and costing compute hours) all day. Admin edits don't wait for this:
 * every admin route that changes what the shop shows calls revalidateStorefront().
 *
 * Route segment configs (`export const revalidate = 900`) must be literal numbers, so the
 * pages repeat the value instead of importing this constant; keep them in step.
 *
 * Nothing that takes money relies on these caches: add to cart reserves stock in
 * /api/cart/reserve and /api/checkout re-reads prices, stock and codes from the database.
 */
export const STOREFRONT_REVALIDATE_SECONDS = 900;

/** The unstable_cache tag of the whole product catalog (lib/catalog.ts). */
export const CATALOG_TAG = 'catalog';

/** The unstable_cache tag of the discovery sets shown in shop lists (lib/testerData.ts getShopSets). */
export const TESTER_SETS_TAG = 'tester-sets';

/**
 * Drops every cached copy of what the shop shows about products: the catalog cache and the
 * pages that render products, prices, stock or brand logos. The next visit to each reads
 * the database again, so an admin edit shows straight away.
 */
export function revalidateStorefront() {
  revalidateTag(CATALOG_TAG, { expire: 0 });
  // A fixed set lists its perfumes by name, so a product edit can change a set too.
  revalidateTag(TESTER_SETS_TAG, { expire: 0 });
  revalidatePath('/');
  revalidatePath('/products');
  revalidatePath('/products/[slug]', 'page');
  revalidatePath('/poklon/[recipient]', 'page');
  revalidatePath('/testeri');
  revalidatePath('/setovi');
  revalidatePath('/setovi/[slug]', 'page');
}
