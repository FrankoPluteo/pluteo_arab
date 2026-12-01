import type { Metadata } from 'next';
import { getPublicSets, getTesterOptions, getTesterSettings } from '@/lib/testerData';
import { absoluteUrl, discoverySetsPath } from '@/lib/urls';
import Footer from '@/components/Footer';
import SetsContent from './SetsContent';

// Cached like /testeri, refreshed right away after an admin edit.
export const revalidate = 60;

const TITLE = 'Discovery setovi - 5 testera parfema od 5 ml';
const DESCRIPTION =
  'Discovery setovi arapskih parfema: pet testera od 5 ml za njega, za nju, gourmand, mystery ili po tvom izboru.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: absoluteUrl(discoverySetsPath()) },
  openGraph: { title: `${TITLE} | Pluteo`, description: DESCRIPTION, url: absoluteUrl(discoverySetsPath()) },
};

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
