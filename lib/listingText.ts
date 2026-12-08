import { SEASON_HEADINGS, isSeasonSlug } from '@/lib/seasons';

/**
 * Heading, title and description of a /products listing, from its filters. One function,
 * so the tab title and the visible H1 always describe the same listing.
 *
 * `brand` must be the brand's name as stored (the page resolves the URL's spelling first),
 * so nothing typed into the URL ends up in a title.
 */
export function listingText({
  brand,
  gender,
  season,
  search,
}: {
  brand?: string;
  gender?: string;
  season?: string;
  search?: string;
}): { heading: string; title: string; description: string } {
  const men = gender === 'male';
  const women = gender === 'female';

  if (brand && (men || women)) {
    const heading = `${brand} ${men ? 'muški' : 'ženski'} parfemi`;
    return {
      heading,
      title: `${heading} - cijene i kupnja online`,
      description: `${brand} ${men ? 'muški' : 'ženski'} i unisex parfemi s cijenama. Naručite online uz dostavu diljem Hrvatske, GLS-om na adresu ili u BOX NOW paketomat.`,
    };
  }
  if (brand) {
    const heading = `${brand} parfemi`;
    return {
      heading,
      title: `${heading} - cijene i kupnja online`,
      description: `${brand} parfemi: cijene i ponuda. Naručite online uz dostavu diljem Hrvatske, GLS-om na adresu ili u BOX NOW paketomat.`,
    };
  }
  if (men) {
    return {
      heading: 'Muški arapski parfemi',
      title: 'Muški arapski parfemi - cijene i kupnja online',
      description:
        'Muški i unisex arapski parfemi s cijenama: Lattafa, Armaf, French Avenue, Ahmed Al Maghribi i Riiffs. Naručite online uz dostavu diljem Hrvatske.',
    };
  }
  if (women) {
    return {
      heading: 'Ženski arapski parfemi',
      title: 'Ženski arapski parfemi - cijene i kupnja online',
      description:
        'Ženski i unisex arapski parfemi s cijenama: Lattafa, Armaf, French Avenue, Ahmed Al Maghribi i Riiffs. Naručite online uz dostavu diljem Hrvatske.',
    };
  }
  if (isSeasonSlug(season)) {
    // Not its own canonical page (page 1's canonical drops the season; later pages are
    // noindex with a self canonical), but a clear tab title
    return {
      heading: SEASON_HEADINGS[season],
      title: `${SEASON_HEADINGS[season]} - cijene i kupnja online`,
      description: `${SEASON_HEADINGS[season]} u ponudi s cijenama. Naručite online uz GLS dostavu ili BOX NOW paketomat.`,
    };
  }
  if (search) {
    return {
      heading: 'Svi parfemi',
      title: `Rezultati pretrage: "${search}"`,
      description: `Rezultati pretrage arapskih parfema za "${search}". Pronađite savršeni miris uz brzu dostavu diljem Hrvatske.`,
    };
  }
  return {
    heading: 'Svi parfemi',
    title: 'Svi parfemi - cijene i kupnja online',
    description:
      'Svi parfemi u ponudi s cijenama: Lattafa, Armaf, French Avenue, Ahmed Al Maghribi i Riiffs. Naručite online uz GLS dostavu ili BOX NOW paketomat.',
  };
}
