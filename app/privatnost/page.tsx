import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import PrivacyContent from './PrivacyContent';

export const metadata: Metadata = pageMetadata({
  title: 'Politika privatnosti i kolačića',
  description: 'Kako Pluteo prikuplja i koristi osobne podatke, koje kolačiće koristimo i kako promijeniti postavke.',
  path: '/privatnost',
});

export default function PrivacyPage() {
  return <PrivacyContent />;
}
