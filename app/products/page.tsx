import { Metadata } from 'next';
import { notFound, permanentRedirect, unstable_rethrow } from 'next/navigation';
import Footer from '@/components/Footer';
import { getCatalog, searchSuggestions } from '@/lib/catalog';
import { searchProducts } from '@/lib/search';
import { absoluteUrl, brandPath, genderPath, listingPagePath, shopPath, type GenderSlug } from '@/lib/urls';
import { shortConcentration } from '@/lib/productText';
import { matchesListingFilters } from '@/lib/listingFilter';
import { listingText } from '@/lib/listingText';
import { pageMetadata } from '@/lib/seo';
import { toCardProduct } from '@/lib/cardProduct';
import { getShopSets } from '@/lib/testerData';
import ProductsContent, { type ListingItem } from './ProductsContent';

const ITEMS_PER_PAGE = 12;

type ListingParams = Awaited<ProductsPageProps['searchParams']>;

/**
 * Sorts in place. The default ('brand-order', shown as "Recommended") keeps the catalog's
 * own order, which is the one set in /admin/products/order (lib/productOrder.ts).
 */
function sortProducts<T extends { name: string; price: number; createdAt: Date }>(
  products: T[],
  sortBy: string | undefined
) {
  const [field, direction] = (sortBy && sortBy !== 'brand-order' ? sortBy : '').split('-');
  const sign = direction === 'desc' ? -1 : 1;
  if (field === 'price') {
    products.sort((a, b) => sign * (a.price - b.price));
  } else if (field === 'name') {
    products.sort((a, b) => sign * a.name.localeCompare(b.name, 'hr'));
  } else if (field === 'createdAt') {
    products.sort((a, b) => sign * (a.createdAt.getTime() - b.createdAt.getTime()));
  }
}

/** Spellings of a gender filter that mean one of the two listings; the value is its URL form. */
const GENDER_ALIASES: Record<string, GenderSlug> = {
  male: 'male',
  men: 'male',
  man: 'male',
  female: 'female',
  women: 'female',
  woman: 'female',
};

/**
 * The listing's brand and gender as the shop writes them. A brand the shop doesn't sell or
 * a gender other than men's or women's goes to the 404 page, instead of an empty or
 * duplicate listing titled with whatever was typed. The right value in another case, with
 * spaces or as an alias (?brand=lattafa, ?gender=Men) moves permanently to the canonical
 * spelling, the other parameters kept, so each listing has one URL.
 */
function resolveFilters(
  params: ListingParams,
  brands: string[]
): { brand: string | undefined; gender: GenderSlug | undefined } {
  const requestedBrand: unknown = params.brand;
  const requestedGender: unknown = params.gender;

  let brand: string | undefined;
  if (requestedBrand !== undefined && requestedBrand !== '') {
    // ?brand=a&brand=b arrives as a list: not a page of ours
    if (typeof requestedBrand !== 'string') notFound();
    const wanted = requestedBrand.trim().toLowerCase();
    brand = brands.find((name) => name.toLowerCase() === wanted);
    if (!brand) notFound();
  }

  let gender: GenderSlug | undefined;
  if (requestedGender !== undefined && requestedGender !== '') {
    if (typeof requestedGender !== 'string') notFound();
    gender = GENDER_ALIASES[requestedGender.trim().toLowerCase()];
    if (!gender) notFound();
  }

  if ((brand && brand !== requestedBrand) || (gender && gender !== requestedGender)) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (typeof value !== 'string') continue;
      query.set(key, key === 'brand' && brand ? brand : key === 'gender' && gender ? gender : value);
    }
    permanentRedirect(`${shopPath()}?${query.toString()}`);
  }
  return { brand, gender };
}

/**
 * Everything a listing shows, for the page and its metadata alike. Throws Next.js's
 * not-found or redirect for a URL that isn't a listing of ours: an unknown brand, or a
 * page number past the last page.
 */
async function loadListing(params: ListingParams) {
  // One cached read of the whole catalog (lib/catalog.ts); filters run in memory.
  const [{ products: catalog, brandNames }, shopSets] = await Promise.all([getCatalog(), getShopSets()]);

  // Only brands with perfumes in the shop have a listing.
  const stocked = new Set(catalog.map((p) => p.brand.name));
  const brands = brandNames.filter((name) => stocked.has(name));
  const { brand, gender } = resolveFilters(params, brands);
  const filters = { ...params, brand, gender };

  // A search forgives typos, accents and brand misspellings (lib/search.ts) and comes
  // back best match first.
  const search = params.search?.trim() || undefined;
  const pool = search ? searchProducts(catalog, search) : catalog;
  // Same rules for every listing; see lib/listingFilter.ts.
  const filtered = pool.filter((p) => matchesListingFilters(p, filters));

  // Search results keep their relevance order unless a sort was picked
  if (!search || (params.sortBy && params.sortBy !== 'brand-order')) {
    sortProducts(filtered, params.sortBy);
  }

  // Discovery sets come after every perfume, on the plain listing only: they have no brand,
  // gender, season or notes to filter by. A sort reorders the perfumes; the sets stay last.
  const sets = !brand && !gender && !hasNarrowingFilter(params) ? shopSets : [];

  const currentPage = Math.max(1, parseInt(params.page || '1') || 1);
  const totalPages = Math.ceil((filtered.length + sets.length) / ITEMS_PER_PAGE);
  // Page 1 always exists (it says when nothing matches); later pages only while they have products.
  if (currentPage > 1 && currentPage > totalPages) notFound();

  // The canonical listing (brand and gender only) has no perfumes, e.g. a brand with no
  // women's scents: nothing there for a searcher.
  const canonicalEmpty = !catalog.some((p) => matchesListingFilters(p, { brand, gender }));

  return { catalog, brands, brand, gender, search, filtered, sets, currentPage, totalPages, canonicalEmpty };
}

/**
 * Filters that narrow or reorder a listing without making it a page of its own. Page 1 of such
 * a listing points its canonical at the plain brand/gender listing; later pages can't, because
 * page N of a filtered list shows different products from page N of the plain one.
 */
const NON_CANONICAL_FILTERS = [
  'season',
  'concentration',
  'fragranceProfile',
  'minPrice',
  'maxPrice',
  'inStock',
  'onSale',
  'sortBy',
  'search',
] as const;

/** A search or a filter that narrows the perfumes (sorting doesn't) is in use. */
function hasNarrowingFilter(params: ListingParams): boolean {
  return Object.keys(activeNonCanonicalFilters(params)).some((key) => key !== 'sortBy');
}

/** The non-canonical filters actually in use, in a fixed order ('brand-order' is the default sort). */
function activeNonCanonicalFilters(params: ListingParams): Record<string, string> {
  const active: Record<string, string> = {};
  for (const key of NON_CANONICAL_FILTERS) {
    const value = params[key];
    if (typeof value !== 'string' || value.trim() === '') continue;
    if (key === 'sortBy' && value === 'brand-order') continue;
    active[key] = value;
  }
  return active;
}

export async function generateMetadata({ searchParams }: ProductsPageProps): Promise<Metadata> {
  const params = await searchParams;

  try {
    const { brand, gender, search, currentPage, canonicalEmpty } = await loadListing(params);
    const text = listingText({ brand, gender, season: params.season, search });

    // Later pages get their own title so they don't read as duplicates of page 1.
    const title = currentPage > 1 ? `${text.title} - stranica ${currentPage}` : text.title;

    const filters = activeNonCanonicalFilters(params);
    const filteredLaterPage = currentPage > 1 && Object.keys(filters).length > 0;

    return pageMetadata({
      title,
      description: text.description,
      // Canonical keeps what makes a listing its own page (brand, gender, page number) and
      // drops sorting and the other filters, which only reorder or narrow the same products.
      // Later pages of a filtered listing are the exception: they point at themselves (and stay
      // out of the index, below) rather than at a page with other products on it.
      path: filteredLaterPage
        ? listingPagePath({ brand, gender, ...filters }, currentPage)
        : listingPagePath({ brand, gender }, currentPage),
      // Search result pages are thin/duplicate content, an empty listing has nothing to offer,
      // and later pages of a filtered listing duplicate the plain listing: keep them out of the
      // index, but let crawlers follow their links.
      ...((search || canonicalEmpty || filteredLaterPage) && { robots: { index: false, follow: true } }),
    });
  } catch (error) {
    unstable_rethrow(error);
    // The catalog couldn't be read: the page shows its error message; keep the metadata plain.
    const text = listingText({});
    return pageMetadata({ title: text.title, description: text.description, path: shopPath() });
  }
}

interface ProductsPageProps {
  searchParams: Promise<{
    page?: string;
    gender?: string;
    brand?: string;
    concentration?: string;
    fragranceProfile?: string;
    minPrice?: string;
    maxPrice?: string;
    inStock?: string;
    sortBy?: string;
    search?: string;
    onSale?: string;
    season?: string;
  }>;
}

/** Shown when the catalog can't be read at all. */
function LoadError() {
  return (
    <div>
      <div style={{ padding: '120px 40px' }}>
        <p>Error loading products. Please try again later.</p>
      </div>
    </div>
  );
}

export default async function ProductsPage({ searchParams }: ProductsPageProps) {
  const params = await searchParams;

  let listing: Awaited<ReturnType<typeof loadListing>>;
  try {
    listing = await loadListing(params);
  } catch (error) {
    // notFound() and redirects are thrown; they must reach Next.js, not the message below.
    unstable_rethrow(error);
    console.error('Error loading products:', error);
    return <LoadError />;
  }
  const { catalog, brands, brand, gender, search, filtered, sets, currentPage, totalPages } = listing;

  const allProfiles = new Set<string>();
  const allConcentrations = new Set<string>();
  catalog.forEach((p) => {
    // "Eau de Parfum" and "EDP" are one option (scripts/normalize-product-data.ts makes
    // the data match; this keeps the list right before and after it runs).
    allConcentrations.add(shortConcentration(p.concentration));
    p.fragranceProfiles?.forEach((profile) => allProfiles.add(profile));
  });

  const filterOptions = {
    brands,
    concentrations: Array.from(allConcentrations).sort(),
    fragranceProfiles: Array.from(allProfiles).sort(),
  };

  const skip = (currentPage - 1) * ITEMS_PER_PAGE;
  const totalProducts = filtered.length + sets.length;
  // Search, filters and sorting ran on the full products above; the cards get only what they
  // show. The discovery sets follow the last perfume, so they fill the last page(s).
  const items: ListingItem[] = [
    ...filtered.map((product) => ({ type: 'product' as const, product })),
    ...sets.map((set) => ({ type: 'set' as const, set })),
  ]
    .slice(skip, skip + ITEMS_PER_PAGE)
    .map((item) => (item.type === 'product' ? { type: 'product', product: toCardProduct(item.product) } : item));
  // Nothing found: show bestsellers rather than an empty page
  const suggestions = search && totalProducts === 0 ? searchSuggestions(catalog, 4).map(toCardProduct) : [];

  const { heading } = listingText({ brand, gender, season: params.season, search });

  const genderCrumb = gender ? { name: gender === 'male' ? 'Muški parfemi' : 'Ženski parfemi', gender } : null;

  const breadcrumbItems: { name: string; item: string }[] = [
    { name: 'Početna', item: absoluteUrl('/') },
    { name: 'Parfemi', item: absoluteUrl(shopPath()) },
  ];
  if (brand) {
    breadcrumbItems.push({ name: brand, item: absoluteUrl(brandPath(brand)) });
    // Brand and gender: one more step, the combined listing itself.
    if (genderCrumb) {
      breadcrumbItems.push({
        name: genderCrumb.name,
        item: absoluteUrl(listingPagePath({ brand, gender: genderCrumb.gender }, 1)),
      });
    }
  } else if (genderCrumb) {
    breadcrumbItems.push({ name: genderCrumb.name, item: absoluteUrl(genderPath(genderCrumb.gender)) });
  }

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: breadcrumbItems.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: crumb.item,
    })),
  };

  return (
    <div>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <ProductsContent
        heading={heading}
        items={items}
        totalProducts={totalProducts}
        currentPage={currentPage}
        totalPages={totalPages}
        skip={skip}
        filterOptions={filterOptions}
        searchParams={params}
        search={search}
        suggestions={suggestions}
      />
      <Footer />
    </div>
  );
}
