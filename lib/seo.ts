import type { Metadata } from 'next';
import { absoluteUrl } from '@/lib/urls';

export const SITE_NAME = 'Pluteo';

/**
 * The site-wide share image (app/opengraph-image.tsx), for pages without a picture of their
 * own. Named explicitly because Next.js only adds that file to pages in its own folder
 * that don't set openGraph themselves; every other page used to go out without an image.
 */
const DEFAULT_SHARE_IMAGE = {
  url: absoluteUrl('/opengraph-image'),
  width: 1200,
  height: 630,
  alt: 'Pluteo - arapski parfemi i oud mirisi',
  type: 'image/png',
};

interface PageMetadataInput {
  /** The page's title. The root layout's template adds " | Pluteo" in the tab. */
  title: string;
  /** For a title that already names the shop (the home page): used as is, without the suffix. */
  absoluteTitle?: boolean;
  description: string;
  /** The path of the page's canonical URL, e.g. '/about'. Leave out for pages without one. */
  path?: string;
  /** Pictures for link previews, e.g. a product's photos. Defaults to the site-wide image. */
  images?: { url: string; alt?: string }[];
  robots?: Metadata['robots'];
}

/**
 * Title, description, canonical, Open Graph and Twitter for one page, built the same way
 * everywhere.
 *
 * Next.js merges metadata only one level deep: a page that sets `openGraph` replaces the
 * root layout's `openGraph` whole, and the same goes for `twitter`. So type, site name,
 * locale, image and card type are set here on every page, not just once in the layout.
 */
export function pageMetadata({
  title,
  absoluteTitle = false,
  description,
  path,
  images,
  robots,
}: PageMetadataInput): Metadata {
  const shareTitle = absoluteTitle ? title : `${title} | ${SITE_NAME}`;
  const url = path ? absoluteUrl(path) : undefined;
  const shareImages = images?.length ? images : [DEFAULT_SHARE_IMAGE];

  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    ...(url && { alternates: { canonical: url } }),
    ...(robots && { robots }),
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      locale: 'hr_HR',
      title: shareTitle,
      description,
      ...(url && { url }),
      images: shareImages,
    },
    twitter: {
      card: 'summary_large_image',
      title: shareTitle,
      description,
      images: shareImages.map((image) => image.url),
    },
  };
}
