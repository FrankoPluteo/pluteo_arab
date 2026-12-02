/**
 * Seasons a perfume suits best (Product.season in the database: SPRING, SUMMER, AUTUMN,
 * WINTER). URLs and the filter use the lowercase slug, e.g. /products?season=summer.
 */
export const SEASON_SLUGS = ['spring', 'summer', 'autumn', 'winter'] as const;

export type SeasonSlug = (typeof SEASON_SLUGS)[number];

export function isSeasonSlug(value: string | undefined): value is SeasonSlug {
  return SEASON_SLUGS.includes(value as SeasonSlug);
}

/**
 * The seasonal box in the home hero (under the gift panel on desktop, beside it on phones).
 * It links to that season's perfumes. `image` is its background photo: a path under
 * public/ (e.g. '/seasonal-winter.webp') or a res.cloudinary.com URL; null shows a plain
 * dark background with white text until the photo is ready. With a photo the text turns
 * dark and sits on the left, for a light photo with the perfumes in the bottom right.
 */
export const HOME_SEASONAL: { season: SeasonSlug; image: string | null } = {
  season: 'winter',
  image: '/seasonal-winter.webp',
};

/** Page heading (and title) of a listing filtered by one season only. */
export const SEASON_HEADINGS: Record<SeasonSlug, string> = {
  spring: 'Proljetni parfemi',
  summer: 'Ljetni parfemi',
  autumn: 'Jesenski parfemi',
  winter: 'Zimski parfemi',
};
