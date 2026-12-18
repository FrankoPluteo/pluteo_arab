import type { Metadata } from 'next';
import { getPublicSets, getTesterOptions, getTesterSettings } from '@/lib/testerData';
import { testersPath } from '@/lib/urls';
import { pageMetadata } from '@/lib/seo';
import Footer from '@/components/Footer';
import TestersContent from './TestersContent';

// Like the gift pages: cached, refreshed at most every 15 minutes (lib/storefrontCache.ts),
// and right away after an admin edit (revalidateTesterPages). Prices are re-read at checkout either way.
export const revalidate = 900;

const TITLE = 'Testeri parfema 5 ml - isprobaj prije kupnje';
const DESCRIPTION =
  'Testeri od 5 ml za svaki arapski parfem: Lattafa, Armaf, French Avenue i drugi. Isprobaj miris prije nego što kupiš cijelu bočicu.';

// Kept out of search results while testers are "coming soon" (admin "Go live" switch):
// the page has nothing to buy yet. Going live revalidates the page, which drops the noindex.
export async function generateMetadata(): Promise<Metadata> {
  const settings = await getTesterSettings();
  return pageMetadata({
    title: TITLE,
    description: DESCRIPTION,
    path: testersPath(),
    ...(!settings.isLive && { robots: { index: false, follow: true } }),
  });
}

export default async function TestersPage() {
  const settings = await getTesterSettings();
  const [options, sets] = await Promise.all([getTesterOptions(settings), getPublicSets('testers')]);

  // The admin's picks in their order, leaving out any that no longer offer a tester.
  const byId = new Map(options.map((o) => [o.id, o]));
  const recommended = settings.recommendedIds.flatMap((id) => {
    const option = byId.get(id);
    return option ? [option] : [];
  });

  return (
    <>
      <TestersContent
        recommended={recommended}
        sets={sets}
        options={options}
        bottleImage={settings.bottleImage}
        comingSoon={!settings.isLive}
      />
      <Footer />
    </>
  );
}
