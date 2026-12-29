import type { Metadata } from 'next';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { getDiscoverySets, getTesterOptions } from '@/lib/testerData';
import { ORGANIZATION_ID } from '@/lib/company';
import { merchantReturnPolicyJsonLd } from '@/lib/returnPolicy';
import { absoluteUrl, discoverySetsPath, setPath } from '@/lib/urls';
import { pageMetadata } from '@/lib/seo';
import Footer from '@/components/Footer';
import SetDetailContent from './SetDetailContent';

interface SetPageProps {
  params: Promise<{ slug: string }>;
}

// Like the product pages: rendered on the first visit, then cached for up to 15 minutes and
// refreshed right away after an admin edit (revalidateTesterPages). The price and contents are
// read again at checkout (priceExtras), so the cache never decides what is charged.
export const revalidate = 900;

export async function generateStaticParams() {
  return [];
}

/** An active discovery set by its slug, and whether sets can be bought yet. */
const getSet = cache(async (slug: string) => {
  const { sets, isLive } = await getDiscoverySets();
  return { set: sets.find((s) => s.slug === slug) ?? null, isLive };
});

function setHeading(set: { name: string; nameHr: string | null }) {
  return set.nameHr || set.name;
}

function setDescription(set: { description: string; descriptionHr: string | null; slotCount: number }) {
  const text = (set.descriptionHr || set.description).replace(/\s+/g, ' ').trim();
  if (!text) return `Discovery set: ${set.slotCount} testera arapskih parfema od 5 ml u jednom setu.`;
  return text.length > 155 ? `${text.slice(0, 152).trimEnd()}…` : text;
}

export async function generateMetadata({ params }: SetPageProps): Promise<Metadata> {
  const { slug } = await params;
  const { set, isLive } = await getSet(slug);
  // The 404 page carries Next.js's own "noindex".
  if (!set) return { title: 'Set nije pronađen' };

  const heading = setHeading(set);
  return pageMetadata({
    title: `${heading} - discovery set ${set.slotCount} × 5 ml`,
    description: setDescription(set),
    path: setPath(set),
    images: set.images.map((url) => ({ url, alt: heading })),
    // Out of search results while sets are "coming soon", like /setovi.
    ...(!isLive && { robots: { index: false, follow: true } }),
  });
}

export default async function SetPage({ params }: SetPageProps) {
  const { slug } = await params;
  const { set, isLive } = await getSet(slug);
  if (!set) notFound();

  // Only a choice set needs the perfumes to pick from.
  const options = set.kind === 'choice' ? await getTesterOptions() : [];

  const heading = setHeading(set);
  const url = absoluteUrl(setPath(set));

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: `Pluteo ${heading} - discovery set`,
    description: setDescription(set),
    url,
    image: set.images.length ? set.images : undefined,
    brand: { '@type': 'Brand', name: 'Pluteo' },
    sku: `set-${set.slug}`,
    category: 'Health & Beauty > Personal Care > Cosmetics > Perfume & Cologne',
    // No offer while sets can't be bought yet.
    ...(isLive && {
      offers: {
        '@type': 'Offer',
        url,
        priceCurrency: 'EUR',
        price: set.price.toFixed(2),
        availability: 'https://schema.org/InStock',
        itemCondition: 'https://schema.org/NewCondition',
        seller: { '@id': ORGANIZATION_ID },
        hasMerchantReturnPolicy: merchantReturnPolicyJsonLd(),
      },
    }),
  };

  // Same trail as the visible breadcrumbs in SetDetailContent.
  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { name: 'Početna', item: absoluteUrl('/') },
      { name: 'Discovery setovi', item: absoluteUrl(discoverySetsPath()) },
      { name: heading, item: url },
    ].map((crumb, index) => ({ '@type': 'ListItem', position: index + 1, ...crumb })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }} />
      <SetDetailContent set={set} options={options} comingSoon={!isLive} />
      <Footer />
    </>
  );
}
