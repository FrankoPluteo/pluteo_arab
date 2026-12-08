import { Metadata } from 'next';
import { notFound, permanentRedirect, unstable_rethrow } from 'next/navigation';
import Footer from '@/components/Footer';
import { getCatalog, searchSuggestions } from '@/lib/catalog';
import { searchProducts } from '@/lib/search';
import { absoluteUrl, brandPath, genderPath, listingPagePath, shopPath } from '@/lib/urls';
import { shortConcentration } from '@/lib/productText';
import { matchesListingFilters } from '@/lib/listingFilter';
import { listingText } from '@/lib/listingText';
import { pageMetadata } from '@/lib/seo';
import ProductsContent from './ProductsContent';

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

/**
 * The brand in the URL as it is stored. A brand the shop doesn't sell goes to the 404 page
 * instead of an empty listing titled with whatever was typed. The right brand in another
 * case or with spaces (?brand=lattafa) moves permanently to the stored spelling, the other
 * parameters kept, so each brand has one URL.
 */
function resolveBrand(params: ListingParams, brands: string[]): string | undefined {
  const requested: unknown = params.brand;
  if (requested === undefined || requested === '') return undefined;
  // ?brand=a&brand=b arrives as a list: not a page of ours
  if (typeof requested !== 'string') notFound();

  const wanted = requested.trim().toLowerCase();
  const brand = brands.find((name) => name.toLowerCase() === wanted);
  if (!brand) notFound();

  if (brand !== requested) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (typeof value === 'string') query.set(key, key === 'brand' ? brand : value);
    }
    permanentRedirect(`${shopPath()}?${query.toString()}`);
  }
  return brand;
}

/**
 * Everything a listing shows, for the page and its metadata alike. Throws Next.js's
 * not-found or redirect for a URL that isn't a listing of ours: an unknown brand, or a
 * page number past the last page.
 */
async function loadListing(params: ListingParams) {
  // One cached read of the whole catalog (lib/catalog.ts); filters run in memory.
  const { products: catalog, brandNames } = await getCatalog();

  // Only brands with perfumes in the shop have a listing.
  const stocked = new Set(catalog.map((p) => p.brand.name));
  const brands = brandNames.filter((name) => stocked.has(name));
  const brand = resolveBrand(params, brands);
  const filters = { ...params, brand };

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

  const currentPage = Math.max(1, parseInt(params.page || '1') || 1);
  const totalPages = Math.ceil(filtered.length / ITEMS_PER_PAGE);
  // Page 1 always exists (it says when nothing matches); later pages only while they have products.
  if (currentPage > 1 && currentPage > totalPages) notFound();

  // The canonical listing (brand and gender only) has no perfumes, e.g. a brand with no
  // women's scents: nothing there for a searcher.
  const canonicalEmpty = !catalog.some((p) => matchesListingFilters(p, { brand, gender: params.gender }));

  return { catalog, brands, brand, search, filtered, currentPage, totalPages, canonicalEmpty };
}

export async function generateMetadata({ searchParams }: ProductsPageProps): Promise<Metadata> {
  const params = await searchParams;

  try {
    const { brand, search, currentPage, canonicalEmpty } = await loadListing(params);
    const text = listingText({ brand, gender: params.gender, season: params.season, search });

    // Later pages get their own title so they don't read as duplicates of page 1.
    const title = currentPage > 1 ? `${text.title} - stranica ${currentPage}` : text.title;

    return pageMetadata({
      title,
      description: text.description,
      // Canonical keeps what makes a listing its own page (brand, gender, page number) and
      // drops sorting and the other filters, which only reorder or narrow the same products.
      path: listingPagePath({ brand, gender: params.gender }, currentPage),
      // Search result pages are thin/duplicate content, and an empty listing has nothing to
      // offer: keep both out of the index.
      ...((search || canonicalEmpty) && { robots: { index: false, follow: true } }),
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
  const { catalog, brands, brand, search, filtered, currentPage, totalPages } = listing;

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
  const totalProducts = filtered.length;
  const products = filtered.slice(skip, skip + ITEMS_PER_PAGE);
  // Nothing found: show bestsellers rather than an empty page
  const suggestions = search && totalProducts === 0 ? searchSuggestions(catalog, 4) : [];

  const { heading } = listingText({ brand, gender: params.gender, season: params.season, search });

  const genderCrumb =
    params.gender === 'male'
      ? { name: 'Muški parfemi', gender: 'male' as const }
      : params.gender === 'female'
        ? { name: 'Ženski parfemi', gender: 'female' as const }
        : null;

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
        products={products}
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
