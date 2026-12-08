import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';

// The page itself is a client component, so its metadata lives here. Its own canonical,
// instead of none (it used to inherit the home page's).
export const metadata: Metadata = pageMetadata({
  title: 'Affiliate program',
  description: 'Pluteo affiliate program: preporučite naše parfeme i zaradite proviziju na svaku narudžbu s vašim kodom.',
  path: '/affiliate',
});

export default function AffiliateLayout({ children }: { children: React.ReactNode }) {
  return children;
}
