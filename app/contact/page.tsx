import { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import ContactContent from './ContactContent';

export const metadata: Metadata = pageMetadata({
  title: 'Kontakt',
  description: 'Kontaktirajte Pluteo - vaš online parfumerijski shop za arapske i nišne parfeme u Hrvatskoj. Odgovaramo u kratkom roku.',
  path: '/contact',
});

export default function ContactPage() {
  return <ContactContent />;
}
