/**
 * Slugs for product URLs: /products/lattafa-angham. A slug is made once, when a product is
 * created, and never changes afterwards, not even when the product is renamed: search
 * engines, emails and shared links all point at it.
 */

/** Letters that Unicode decomposition doesn't turn into a plain letter plus an accent. */
const SPECIAL_LETTERS: Record<string, string> = { đ: 'd', ø: 'o', ł: 'l', ß: 'ss', æ: 'ae', œ: 'oe' };

/** Lower case, no accents, anything else that isn't a letter or digit becomes a hyphen. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    // "Women's" is "womens"; any other apostrophe separates words: "D´Emotion" is "d-emotion".
    .replace(/['’‘`´]s\b/g, 's')
    .replace(/[đøłßæœ]/g, (letter) => SPECIAL_LETTERS[letter])
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

interface SlugSource {
  name: string;
  brandName: string;
  concentration: string;
  size: number;
}

/**
 * The first free slug for a product: brand and name, then with the concentration, then with
 * the size as well, then numbered.
 */
export function pickProductSlug(product: SlugSource, isTaken: (slug: string) => boolean): string {
  const base = slugify(`${product.brandName} ${product.name}`) || 'parfem';
  const withConcentration = slugify(`${base} ${product.concentration}`);
  const withSize = `${withConcentration}-${product.size}ml`;
  for (const candidate of [base, withConcentration, withSize]) {
    if (!isTaken(candidate)) return candidate;
  }
  for (let n = 2; ; n++) {
    const candidate = `${withSize}-${n}`;
    if (!isTaken(candidate)) return candidate;
  }
}
