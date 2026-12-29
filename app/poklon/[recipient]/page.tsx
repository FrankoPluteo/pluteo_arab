import type { Metadata } from 'next';
import { prisma, withReviewAggregates } from '@/lib/prisma';
import { SHOP_ORDER } from '@/lib/productOrder';
import { pageMetadata } from '@/lib/seo';
import { toCardProduct } from '@/lib/cardProduct';
import { absoluteUrl } from '@/lib/urls';
import { getShopSets } from '@/lib/testerData';
import { setsFor } from '@/lib/setPlacements';
import PoklonContent from './PoklonContent';

// 15 minutes, as in lib/storefrontCache.ts (a literal: Next reads it at build time). Admin
// edits refresh this page right away (revalidateStorefront).
export const revalidate = 900;

// Each gift page lists the products with its flag ticked in the admin (Stock & Price → Gift page).
const RECIPIENTS = {
  'za-nju': {
    recipient: 'her',
    flag: 'isGiftWomen',
    setPlacement: 'giftWomen',
    heading: 'Poklon za nju',
    title: 'Poklon za nju - arapski parfemi',
    description:
      'Odabrani arapski parfemi kao poklon za nju. Originalni Lattafa, Armaf i French Avenue mirisi uz brzu dostavu diljem Hrvatske.',
  },
  'za-njega': {
    recipient: 'him',
    flag: 'isGiftMen',
    setPlacement: 'giftMen',
    heading: 'Poklon za njega',
    title: 'Poklon za njega - arapski parfemi',
    description:
      'Odabrani arapski parfemi kao poklon za njega. Originalni Lattafa, Armaf i French Avenue mirisi uz brzu dostavu diljem Hrvatske.',
  },
} as const;

type Slug = keyof typeof RECIPIENTS;

export function generateStaticParams() {
  return Object.keys(RECIPIENTS).map((recipient) => ({ recipient }));
}

export const dynamicParams = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ recipient: string }>;
}): Promise<Metadata> {
  const { recipient } = await params;
  const page = RECIPIENTS[recipient as Slug];
  return pageMetadata({ title: page.title, description: page.description, path: `/poklon/${recipient}` });
}

export default async function PoklonPage({
  params,
}: {
  params: Promise<{ recipient: string }>;
}) {
  const { recipient } = await params;
  const page = RECIPIENTS[recipient as Slug];

  const [raw, shopSets] = await Promise.all([
    prisma.product.findMany({
      where: page.flag === 'isGiftWomen' ? { isGiftWomen: true } : { isGiftMen: true },
      include: { brand: true },
      orderBy: SHOP_ORDER,
    }),
    // Discovery sets placed on this page (lib/setPlacements.ts).
    getShopSets(),
  ]);

  // Sold-out gifts stay listed, but after everything that can be bought today.
  const products = (await withReviewAggregates(raw)).sort(
    (a, b) => Number(b.stock > 0) - Number(a.stock > 0)
  );

  // Same trail as the visible breadcrumbs in PoklonContent.
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { name: 'Početna', item: absoluteUrl('/') },
      { name: page.heading, item: absoluteUrl(`/poklon/${recipient}`) },
    ].map((crumb, index) => ({ '@type': 'ListItem', position: index + 1, ...crumb })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <PoklonContent
        recipient={page.recipient}
        products={products.map(toCardProduct)}
        sets={setsFor(shopSets, page.setPlacement)}
      />
    </>
  );
}
