import { unstable_cache } from 'next/cache';
import { prisma, withDbRetry, withReviewAggregates } from '@/lib/prisma';
import { CATALOG_TAG, STOREFRONT_REVALIDATE_SECONDS } from '@/lib/storefrontCache';
import { SHOP_ORDER } from '@/lib/productOrder';

/**
 * The whole product catalog (a few dozen perfumes), read from the database at most every
 * 15 minutes and shared by every visitor of /products, so browsing and filtering don't each
 * open a database connection. Same 15 minutes as the home and gift pages
 * (lib/storefrontCache.ts); an admin edit drops it at once (revalidateStorefront).
 *
 * Stock that changes through carts (reservations) can show up to 15 minutes late. Nothing
 * that takes money relies on this: add to cart reserves stock in /api/cart/reserve, and
 * /api/checkout re-reads prices, stock and codes from the database.
 */
export const CATALOG_REVALIDATE_SECONDS = STOREFRONT_REVALIDATE_SECONDS;

const readCatalog = unstable_cache(
  () =>
    withDbRetry(async () => {
      const [products, brands] = await Promise.all([
        // Already in shop order, so /products shows it as is when no other sort is picked.
        prisma.product.findMany({ include: { brand: true }, orderBy: SHOP_ORDER }),
        prisma.brand.findMany({ select: { name: true }, orderBy: { name: 'asc' } }),
      ]);
      return {
        products: await withReviewAggregates(products),
        brandNames: brands.map((brand) => brand.name),
      };
    }, 'catalog'),
  ['catalog-v4'],
  { revalidate: CATALOG_REVALIDATE_SECONDS, tags: [CATALOG_TAG] }
);

export type CatalogProduct = Awaited<ReturnType<typeof readCatalog>>['products'][number];

/**
 * The last catalog this server instance read successfully. When a stale entry fails to
 * revalidate in the background, Next already keeps serving the stale entry; this covers
 * the cases where there is no entry to fall back on (the 'catalog' tag was just expired
 * by an admin edit, or the entry was evicted), so a database outage there shows the
 * last good catalog instead of an error page.
 */
let lastGoodCatalog: Awaited<ReturnType<typeof readCatalog>> | undefined;

async function readCatalogOrLastGood() {
  try {
    lastGoodCatalog = await readCatalog();
    return lastGoodCatalog;
  } catch (error) {
    if (!lastGoodCatalog) throw error;
    console.error('Catalog read failed, serving the last good copy:', error);
    return lastGoodCatalog;
  }
}

export async function getCatalog() {
  const catalog = await readCatalogOrLastGood();
  // The cache stores JSON, so dates come back as strings.
  return {
    ...catalog,
    products: catalog.products.map((product) => ({
      ...product,
      createdAt: new Date(product.createdAt),
      updatedAt: new Date(product.updatedAt),
    })),
  };
}

/** Bestsellers in stock, then featured, then anything in stock: offered when a search finds nothing. */
export function searchSuggestions<T extends { stock: number; isBestSeller: boolean; isFeatured: boolean }>(
  products: T[],
  count: number
): T[] {
  const inStock = products.filter((product) => product.stock > 0);
  const ranked = [
    ...inStock.filter((product) => product.isBestSeller),
    ...inStock.filter((product) => product.isFeatured && !product.isBestSeller),
    ...inStock,
  ];
  return [...new Set(ranked)].slice(0, count);
}
