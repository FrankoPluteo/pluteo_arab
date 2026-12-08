/**
 * The brands we sell, for links on pages that must not read the database: the 404 page
 * (Next.js renders it as the fallback of every route, so any cached data read there gives
 * every static page, cart and checkout included, a revalidation timer) and the footer
 * (on almost every page). Add a brand here when one is added in the admin.
 */
export const SHOP_BRANDS = ['Lattafa', 'Armaf', 'French Avenue', 'Ahmed Al Maghribi', 'Riiffs'] as const;
