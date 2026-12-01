import type { Metadata } from 'next';
import { getPublicSets, getTesterOptions, getTesterSettings } from '@/lib/testerData';
import { absoluteUrl, testersPath } from '@/lib/urls';
import Footer from '@/components/Footer';
import TestersContent from './TestersContent';

// Like the gift pages: cached, refreshed at most once a minute, and right away after an
// admin edit (revalidateTesterPages). Prices are re-read at checkout either way.
export const revalidate = 60;

const TITLE = 'Testeri parfema 5 ml - isprobaj prije kupnje';
const DESCRIPTION =
  'Testeri od 5 ml za svaki arapski parfem: Lattafa, Armaf, French Avenue i drugi. Isprobaj miris prije nego što kupiš cijelu bočicu.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: absoluteUrl(testersPath()) },
  openGraph: { title: `${TITLE} | Pluteo`, description: DESCRIPTION, url: absoluteUrl(testersPath()) },
};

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
