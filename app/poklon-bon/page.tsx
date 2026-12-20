import { giftCardsPath } from '@/lib/urls';
import { pageMetadata } from '@/lib/seo';
import Footer from '@/components/Footer';
import GiftCardsContent from './GiftCardsContent';

export const metadata = pageMetadata({
  title: 'Poklon bon za parfeme - 10, 30, 50 ili 100 €',
  description:
    'Poklon bon Pluteo: jednokratni kod od 10, 30, 50 ili 100 € za arapske parfeme, testere i setove. Stiže e-poštom odmah nakon plaćanja.',
  path: giftCardsPath(),
});

export default function GiftCardsPage() {
  return (
    <>
      <GiftCardsContent />
      <Footer />
    </>
  );
}
