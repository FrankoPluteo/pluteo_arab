import type { Metadata } from 'next';
import { prisma, withReviewAggregates } from '@/lib/prisma';
import { SHOP_ORDER } from '@/lib/productOrder';
import { pageMetadata } from '@/lib/seo';
import { toCardProduct } from '@/lib/cardProduct';
import { getShopSets } from '@/lib/testerData';
import { setsFor } from '@/lib/setPlacements';
import HomeContent from './HomeContent';

// 15 minutes, as in lib/storefrontCache.ts (a literal: Next reads it at build time). Admin
// edits refresh this page right away (revalidateStorefront).
export const revalidate = 900;

// The home page targets the shop's name plus the main term; /products takes the buying
// queries (prices, ordering online), so the two don't compete for the same searches.
// "oud" stays until the owner decides on SEO-AUDIT.md question 13 (only 3 perfumes have oud).
const HOME_TITLE = 'Pluteo - Arapski parfemi i oud mirisi | Hrvatska';
const HOME_DESCRIPTION =
  'Arapski parfemi i oud mirisi uz dostavu diljem Hrvatske: Lattafa, Armaf, French Avenue, Ahmed Al Maghribi i Riiffs. Mirisi za nju i njega.';

// The home page's own canonical; it used to sit in the root layout and leak to other pages.
export const metadata: Metadata = pageMetadata({
  title: HOME_TITLE,
  absoluteTitle: true,
  description: HOME_DESCRIPTION,
  path: '/',
});

function HomeJsonLd() {
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Pluteo',
    url: 'https://www.pluteo.shop',
    description: HOME_DESCRIPTION,
    inLanguage: 'hr-HR',
    potentialAction: {
      '@type': 'SearchAction',
      target: 'https://www.pluteo.shop/products?search={search_term_string}',
      'query-input': 'required name=search_term_string',
    },
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
    />
  );
}

export default async function HomePage() {
  const [rawFeatured, rawBestSellers, logoBrands, shopSets] = await Promise.all([
    // Every product ticked in admin, in the shop order set in /admin/products/order.
    prisma.product.findMany({
      where: { isFeatured: true },
      include: { brand: true },
      orderBy: SHOP_ORDER,
    }),
    prisma.product.findMany({
      where: { isBestSeller: true },
      include: { brand: true },
      orderBy: SHOP_ORDER,
    }),
    // Logo track: brands we actually stock that have a logo, most products first.
    prisma.brand.findMany({
      where: { logoUrl: { not: null }, products: { some: {} } },
      select: { id: true, name: true, logoUrl: true },
      orderBy: [{ products: { _count: 'desc' } }, { name: 'asc' }],
    }),
    // Discovery sets placed in the two rows (lib/setPlacements.ts), shown after the perfumes.
    getShopSets(),
  ]);

  // In stock first: a sold-out perfume shouldn't lead the row.
  const inStockFirst = <T extends { stock: number }>(products: T[]) =>
    [...products].sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0));

  const [featuredProducts, bestSellers] = await Promise.all([
    withReviewAggregates(inStockFirst(rawFeatured)),
    withReviewAggregates(inStockFirst(rawBestSellers)),
  ]);

  return (
    <>
      <HomeJsonLd />
      {/* Card fields only: the whole products made the page's inline data twice as big */}
      <HomeContent
        featuredProducts={featuredProducts.map(toCardProduct)}
        bestSellers={bestSellers.map(toCardProduct)}
        featuredSets={setsFor(shopSets, 'featured')}
        bestSellerSets={setsFor(shopSets, 'bestSellers')}
        logoBrands={logoBrands.map((b) => ({ id: b.id, name: b.name, logoUrl: b.logoUrl! }))}
      />
    </>
  );
}
