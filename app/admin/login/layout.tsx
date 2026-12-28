import type { Metadata } from 'next';

// The page itself is a client component, so its title and noindex live here.
export const metadata: Metadata = {
  title: 'Prijava za administratore',
  robots: { index: false, follow: false },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
