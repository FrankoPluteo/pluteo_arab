import type { Metadata } from 'next';
import { getPublicSets, getTesterOptions, getTesterSettings } from '@/lib/testerData';
import { discoverySetsPath } from '@/lib/urls';
import { pageMetadata } from '@/lib/seo';
import Footer from '@/components/Footer';
import SetsContent from './SetsContent';

// Cached like /testeri, refreshed right away after an admin edit.
export const revalidate = 900;

const TITLE = 'Discovery setovi - 5 testera parfema od 5 ml';
const DESCRIPTION =
  'Discovery setovi arapskih parfema: pet testera od 5 ml za njega, za nju, gourmand, mystery ili po tvom izboru.';

// Kept out of search results while testers are "coming soon" (admin "Go live" switch):
// the page has nothing to buy yet. Going live revalidates the page, which drops the noindex.
export async function generateMetadata(): Promise<Metadata> {
  const settings = await getTesterSettings();
  return pageMetadata({
    title: TITLE,
    description: DESCRIPTION,
    path: discoverySetsPath(),
    ...(!settings.isLive && { robots: { index: false, follow: true } }),
  });
}

export default async function DiscoverySetsPage() {
  const settings = await getTesterSettings();
  const [sets, options] = await Promise.all([getPublicSets('discovery'), getTesterOptions(settings)]);

  return (
    <>
      <SetsContent sets={sets} options={options} comingSoon={!settings.isLive} />
      <Footer />
    </>
  );
}
