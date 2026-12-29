/**
 * The one place that builds storefront URLs for the shop, brands, categories and products.
 * Pages, cards, breadcrumbs, JSON-LD and the sitemap all go through these, so the planned
 * move of brands and categories to keyword URLs (SEO-AUDIT.md, phase B) only has to change
 * this file (plus redirects).
 */

import type { SeasonSlug } from '@/lib/seasons';

export const SITE_URL ='https://www.pluteo.shop';

export type GenderSlug = 'male' | 'female';

/** The full shop listing. */
export function shopPath(): string {
  return '/products';
}

/**
 * Listing of one brand's perfumes. A space is written "+", as URLSearchParams does in every
 * canonical and filter link, so every link and canonical names the same address. "%20" also
 * opens the listing (Next.js reads both the same, so it can't redirect) with the "+" canonical.
 */
export function brandPath(brandName: string): string {
  return listingPagePath({ brand: brandName }, 1);
}

/** Listing of men's or women's perfumes (unisex ones are listed under both). */
export function genderPath(gender: GenderSlug): string {
  return `/products?gender=${gender}`;
}

/** Listing of the perfumes that suit one season (see lib/seasons.ts). */
export function seasonPath(season: SeasonSlug): string {
  return `/products?season=${season}`;
}

/** The 5 ml testers page. */
export function testersPath(): string {
  return '/testeri';
}

/** The discovery sets page. */
export function discoverySetsPath(): string {
  return '/setovi';
}

/** One discovery set's own page. */
export function setPath(set: { slug: string }): string {
  return `/setovi/${encodeURIComponent(set.slug)}`;
}

/** The gift cards page. */
export function giftCardsPath(): string {
  return '/poklon-bon';
}

/** One product's page. The old /products/<id> addresses redirect here (next.config.ts). */
export function productPath(product: { slug: string }): string {
  return `/products/${product.slug}`;
}

/** Page N of a listing; page 1 is the listing itself, without a page parameter. */
export function listingPagePath(params: Record<string, string | undefined>, page: number): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (key !== 'page' && value) query.set(key, value);
  }
  if (page > 1) query.set('page', String(page));
  const qs = query.toString();
  return qs ? `${shopPath()}?${qs}` : shopPath();
}

/** Absolute URL for canonicals, JSON-LD and the sitemap. The home page has no trailing slash. */
export function absoluteUrl(path: string): string {
  return path === '/' ? SITE_URL : `${SITE_URL}${path}`;
}
