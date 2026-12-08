import { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import LegalContent from './LegalContent';

export const metadata: Metadata = pageMetadata({
  title: 'Pravne informacije - dostava, povrat i podaci o tvrtki',
  description: 'Uvjeti dostave, politika povrata i podaci o tvrtki za Pluteo. Poslujemo kao Vonta Grupa d.o.o. u Hrvatskoj. GLS dostava, fiksna naknada 4,99 €.',
  path: '/legal',
});

export default function LegalPage() {
  return <LegalContent />;
}
