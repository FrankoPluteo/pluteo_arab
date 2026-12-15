/**
 * Company details shown on the legal page and in the Organization JSON-LD. One place, so
 * the site, structured data and (later) Merchant Center all say the same thing.
 *
 * Only facts the owner has confirmed go here. `null` means "not provided yet": the field is
 * left out of the page and the JSON-LD instead of being guessed.
 */
import { SITE_URL } from '@/lib/urls';

export const COMPANY = {
  /** Shop name customers know. */
  brandName: 'Pluteo',
  /** Registered company name, already shown on /legal before this change. */
  legalName: 'Vonta Grupa d.o.o.',
  email: 'pluteoinfo@gmail.com',
  /** Registered office (sjedište). Returns sent by post or courier go here. */
  address: {
    street: 'Drežnik 6',
    postalCode: '10257',
    city: 'Drežnik Brezovički',
    country: 'Hrvatska',
  } as null | { street: string; postalCode: string; city: string; country: string },
  oib: '87510848203' as string | null,
  /**
   * Court register entry (sudski registar). Fill both in once known: until then neither is
   * shown on /povrat, /legal or in the JSON-LD.
   * mbs: matični broj subjekta, e.g. '081234567'.
   * registryCourt: the court that keeps the entry, e.g. 'Trgovački sud u Zagrebu'.
   */
  mbs: null as string | null,
  registryCourt: null as string | null,
  /** Customer service phone, as written for people; telHref() gives the dialable form. */
  phone: '+385 95 581 8048' as string | null,
  /** The shop's own profiles: linked in the footer and listed as sameAs in the JSON-LD. */
  socialProfiles: [
    { name: 'Instagram', url: 'https://www.instagram.com/pluteoperfumes/' },
    { name: 'TikTok', url: 'https://www.tiktok.com/@pluteoperfumes' },
  ],
} as const;

/** The phone number for a tel: link (no spaces). */
export function telHref(phone: string): string {
  return `tel:${phone.replace(/\s+/g, '')}`;
}

/** One-line registered address, e.g. for the footer and emails. */
export function companyAddressLine(): string | null {
  const a = COMPANY.address;
  return a ? `${a.street}, ${a.postalCode} ${a.city}, ${a.country}` : null;
}

export const ORGANIZATION_ID = `${SITE_URL}/#organization`;

/** The site's single Organization node; other JSON-LD refers to it by ORGANIZATION_ID. */
export function organizationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': ORGANIZATION_ID,
    name: COMPANY.brandName,
    legalName: COMPANY.legalName,
    url: SITE_URL,
    logo: `${SITE_URL}/pluteo-logo-email.png`,
    description: 'Pluteo - arapski i orijentalni parfemi uz dostavu diljem Hrvatske.',
    email: COMPANY.email,
    ...(COMPANY.phone && { telephone: COMPANY.phone }),
    ...(COMPANY.oib && { taxID: COMPANY.oib }),
    ...(COMPANY.address && {
      address: {
        '@type': 'PostalAddress',
        streetAddress: COMPANY.address.street,
        postalCode: COMPANY.address.postalCode,
        addressLocality: COMPANY.address.city,
        addressCountry: 'HR',
      },
    }),
    ...(COMPANY.mbs && {
      identifier: {
        '@type': 'PropertyValue',
        propertyID: 'MBS',
        value: COMPANY.mbs,
        ...(COMPANY.registryCourt && { description: `Sudski registar: ${COMPANY.registryCourt}` }),
      },
    }),
    ...(COMPANY.socialProfiles.length > 0 && { sameAs: COMPANY.socialProfiles.map((profile) => profile.url) }),
    contactPoint: {
      '@type': 'ContactPoint',
      email: COMPANY.email,
      ...(COMPANY.phone && { telephone: COMPANY.phone }),
      contactType: 'customer service',
      areaServed: 'HR',
      availableLanguage: ['Croatian', 'English'],
    },
  };
}
