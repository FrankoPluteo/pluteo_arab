import { Metadata } from 'next';
import { cache } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import type { Season } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { SHOW_REVIEWS } from '@/lib/reviews';
import { merchantReturnPolicyJsonLd } from '@/lib/returnPolicy';
import { getCatalog } from '@/lib/catalog';
import { ORGANIZATION_ID } from '@/lib/company';
import { BOXNOW_SHIPPING_COST, FREE_SHIPPING_THRESHOLD, GLS_SHIPPING_COST } from '@/lib/shipping';
import { absoluteUrl, brandPath, productPath, shopPath } from '@/lib/urls';
import { getTesterSettings, isTesterOffered } from '@/lib/testerData';
import { testerPrice } from '@/lib/testers';
import { SEASON_SLUGS } from '@/lib/seasons';
import { pageMetadata } from '@/lib/seo';
import { toCardProduct } from '@/lib/cardProduct';
import { translations } from '@/lib/translations';
import {
  genderLabelHr,
  productHeading,
  productMetaDescription,
  productTitle,
  similarProducts,
} from '@/lib/productText';
import Footer from '@/components/Footer';
import ProductDetailClient from '@/components/ProductDetailClient';

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

// Product pages are rendered on the first visit and then served from cache, refreshed at
// most every 15 minutes (lib/storefrontCache.ts; like the home and gift pages) and right away
// after an admin edit, instead of querying the database on every view. Stock and price are
// checked again at add to cart and at checkout.
export const revalidate = 900;

// No pages are built ahead; each product page is cached after its first visit.
export async function generateStaticParams() {
  return [];
}

// Shared by generateMetadata and the page, so one render reads the product once.
// An id in place of the slug moves permanently to the slug. The ids that were public addresses
// before slugs (lib/legacyProductIds.json) are already redirected in next.config.ts, query
// string included; this covers any other. There is deliberately no loading.tsx here: it would
// send the 200 status before the product is looked up, and a missing one could not be a 404.
const getProduct = cache(async (param: string) => {
  const product = await prisma.product.findUnique({ where: { slug: param }, include: { brand: true } });
  if (product) return product;
  const byId = await prisma.product.findUnique({ where: { id: param }, select: { slug: true } });
  if (byId) permanentRedirect(productPath(byId));
  return null;
});

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProduct(slug);

  if (!product) {
    // The 404 page carries Next.js's own "noindex".
    return { title: 'Parfem nije pronađen' };
  }

  const heading = productHeading(product);

  return pageMetadata({
    title: productTitle(product),
    description: productMetaDescription(product),
    path: productPath(product),
    // Without product photos, the site-wide share image is used
    images: product.images?.map((img) => ({ url: img, alt: heading })),
  });
}

/** Delivery from the 1–2 day handling and 2–5 day transit stated on /legal. */
function shippingOption(rate: number, label: string) {
  return {
    '@type': 'OfferShippingDetails',
    shippingLabel: label,
    shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'HR' },
    shippingRate: { '@type': 'MonetaryAmount', value: rate.toFixed(2), currency: 'EUR' },
    deliveryTime: {
      '@type': 'ShippingDeliveryTime',
      handlingTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 2, unitCode: 'DAY' },
      transitTime: { '@type': 'QuantitativeValue', minValue: 2, maxValue: 5, unitCode: 'DAY' },
    },
  };
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = await getProduct(slug);

  if (!product) {
    notFound();
  }

  // Reviews switched off (lib/reviews.ts): no query, the product reads as unrated.
  const reviewStats = SHOW_REVIEWS
    ? await prisma.review.aggregate({
        where: { productId: product.id },
        _avg: { rating: true },
        _count: { rating: true },
      })
    : { _avg: { rating: null }, _count: { rating: 0 } };

  // "Similar scents" and, for a sold-out perfume, the alternatives: from the cached catalog.
  const [{ products: catalog }, testerSettings] = await Promise.all([getCatalog(), getTesterSettings()]);
  // The 5 ml tester option. Left out of the JSON-LD on purpose: Google keeps showing the
  // bottle's price, not "from 4.90 €".
  const tester = isTesterOffered(product.id, testerSettings)
    ? { price: testerPrice(product), comingSoon: !testerSettings.isLive }
    : null;
  // Cards only: send just what they show
  const related = similarProducts(product, catalog, 4).map(toCardProduct);

  const brandName = product.brand?.name || '';
  const heading = productHeading(product);
  const finalPrice = product.price - product.discountAmount;
  const productUrl = absoluteUrl(productPath(product));
  const seasonNamesHr = SEASON_SLUGS.filter((slug) => product.season.includes(slug.toUpperCase() as Season)).map(
    (slug) => translations.hr.seasons[slug]
  );

  // A single perfume over the threshold already ships free to a BOX NOW locker.
  const boxNowRate = finalPrice >= FREE_SHIPPING_THRESHOLD ? 0 : BOXNOW_SHIPPING_COST;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: heading,
    description: product.descriptionHr || product.description,
    url: productUrl,
    image: product.images?.length ? product.images : undefined,
    brand: { '@type': 'Brand', name: brandName },
    sku: product.id,
    category: 'Health & Beauty > Personal Care > Cosmetics > Perfume & Cologne',
    ...(SHOW_REVIEWS && reviewStats._count.rating > 0 && {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: (reviewStats._avg.rating ?? 0).toFixed(1),
        reviewCount: reviewStats._count.rating,
        bestRating: 5,
        worstRating: 1,
      },
    }),
    offers: {
      '@type': 'Offer',
      url: productUrl,
      priceCurrency: 'EUR',
      price: finalPrice.toFixed(2),
      availability: product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@id': ORGANIZATION_ID },
      shippingDetails: [
        shippingOption(GLS_SHIPPING_COST, 'GLS dostava na adresu'),
        shippingOption(boxNowRate, 'BOX NOW paketomat'),
      ],
      hasMerchantReturnPolicy: merchantReturnPolicyJsonLd(),
    },
    additionalProperty: [
      { '@type': 'PropertyValue', name: 'Koncentracija', value: product.concentration },
      { '@type': 'PropertyValue', name: 'Volumen', value: `${product.size} ml` },
      { '@type': 'PropertyValue', name: 'Spol', value: genderLabelHr(product.gender) },
      ...(product.topNotesHr?.length
        ? [{ '@type': 'PropertyValue', name: 'Prve note', value: product.topNotesHr.join(', ') }]
        : []),
      ...(product.heartNotesHr?.length
        ? [{ '@type': 'PropertyValue', name: 'Srednje note', value: product.heartNotesHr.join(', ') }]
        : []),
      ...(product.baseNotesHr?.length
        ? [{ '@type': 'PropertyValue', name: 'Bazne note', value: product.baseNotesHr.join(', ') }]
        : []),
      ...(seasonNamesHr.length
        ? [{ '@type': 'PropertyValue', name: 'Sezona', value: seasonNamesHr.join(', ') }]
        : []),
    ],
  };

  // Same trail as the visible breadcrumbs in ProductDetailClient.
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { name: 'Početna', item: absoluteUrl('/') },
      { name: 'Parfemi', item: absoluteUrl(shopPath()) },
      ...(brandName ? [{ name: brandName, item: absoluteUrl(brandPath(brandName)) }] : []),
      { name: heading, item: productUrl },
    ].map((crumb, index) => ({ '@type': 'ListItem', position: index + 1, ...crumb })),
  };

  // Serialize the product data for the client component
  // Review stats go with the product so the reviews block renders complete, no client fetch.
  const serializedProduct = JSON.parse(
    JSON.stringify({
      ...product,
      averageRating: reviewStats._avg.rating ?? 0,
      reviewCount: reviewStats._count.rating,
    })
  );

  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <ProductDetailClient
        product={serializedProduct}
        related={JSON.parse(JSON.stringify(related))}
        tester={tester}
      />
      <Footer />
    </div>
  );
}
