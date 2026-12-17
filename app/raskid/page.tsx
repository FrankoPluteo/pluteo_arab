import { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { WITHDRAWAL_PATH } from '@/lib/returnPolicy';
import RaskidContent from './RaskidContent';

export const metadata: Metadata = pageMetadata({
  title: 'Raskid ugovora',
  description:
    'Raskinite ugovor o kupnji online u roku od 14 dana od primitka robe, bez navođenja razloga. Potvrdu o primitku izjave odmah šaljemo e-poštom.',
  path: WITHDRAWAL_PATH,
});

interface RaskidPageProps {
  searchParams: Promise<{ narudzba?: string | string[] }>;
}

export default async function RaskidPage({ searchParams }: RaskidPageProps) {
  // Links from the order confirmation email carry the order number, so it is already filled in.
  const { narudzba } = await searchParams;
  const orderNumber = typeof narudzba === 'string' ? narudzba.slice(0, 60) : '';
  return <RaskidContent initialOrderNumber={orderNumber} />;
}
