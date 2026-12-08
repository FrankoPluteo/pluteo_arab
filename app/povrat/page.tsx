import { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { RETURNS_PATH } from '@/lib/returnPolicy';
import PovratContent from './PovratContent';

export const metadata: Metadata = pageMetadata({
  title: 'Povrat robe i raskid ugovora',
  description:
    'Pravo na raskid ugovora u roku od 14 dana bez navođenja razloga: kako prijaviti raskid, kako vratiti robu, troškovi povrata i povrat novca u Pluteo webshopu.',
  path: RETURNS_PATH,
});

export default function PovratPage() {
  return <PovratContent />;
}
