import { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import RecommendationContent from './RecommendationContent';

export const metadata: Metadata = pageMetadata({
  title: 'Pronađi svoj arapski parfem - kviz',
  description: 'Odgovorite na kratki kviz i pronađite savršeni arapski parfem koji odgovara vašim preferencijama, prigodi i budžetu.',
  path: '/find-your-scent',
});

export default function FindYourScentPage() {
  return <RecommendationContent />;
}
