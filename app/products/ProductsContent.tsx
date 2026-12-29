'use client';

import { useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { CardProduct } from '@/types';
import ProductCard from '@/components/ProductCard';
import SetProductCard from '@/components/SetProductCard';
import type { PublicTesterSet } from '@/lib/testers';
import Pagination from '@/components/Pagination';
import ProductFilters from '@/components/ProductFilters';
import SearchBar from '@/components/SearchBar';
import Footer from '@/components/Footer';
import { useLanguage } from '@/lib/languageContext';
import { brandList, trackSearch } from '@/lib/analytics';
import { brandPath, genderPath, shopPath } from '@/lib/urls';
import { isSeasonSlug } from '@/lib/seasons';
import styles from '@/styles/products.module.css';
import logoIcon from '@/public/Pluteo Logo Icon.svg';

// 3 columns above 1024px, 2 below; the image is 80% of the card.
const PRODUCTS_GRID_SIZES = '(max-width: 1024px) 42vw, 26vw';

interface FilterOptions {
  brands: string[];
  concentrations: string[];
  fragranceProfiles: string[];
}

/** One card of the listing: a perfume, or a discovery set (after all the perfumes). */
export type ListingItem = { type: 'product'; product: CardProduct } | { type: 'set'; set: PublicTesterSet };

interface ProductsContentProps {
  /** The H1, from lib/listingText.ts (the same function as the tab title). */
  heading: string;
  /** This page's cards. */
  items: ListingItem[];
  /** Cards on all pages together, sets included. */
  totalProducts: number;
  currentPage: number;
  totalPages: number;
  skip: number;
  filterOptions: FilterOptions;
  searchParams: Record<string, string | undefined>;
  search?: string;
  /** Bestsellers to show when a search found nothing. */
  suggestions?: CardProduct[];
}

export default function ProductsContent({
  heading,
  items,
  totalProducts,
  currentPage,
  totalPages,
  skip,
  filterOptions,
  searchParams,
  search,
  suggestions = [],
}: ProductsContentProps) {
  const { t } = useLanguage();
  const ITEMS_PER_PAGE = 12;

  // A submitted search (navbar Enter, "view all", the search bar here) lands on this page.
  useEffect(() => {
    if (search) trackSearch(search, totalProducts, 'results_page');
  }, [search, totalProducts]);

  const brandFilter = searchParams.brand;
  const genderFilter = searchParams.gender;
  const seasonFilter = isSeasonSlug(searchParams.season) ? searchParams.season : undefined;

  // Analytics list name; a search wins over filters, then brand, then gender.
  const list = search
    ? 'search'
    : brandFilter
      ? brandList(brandFilter)
      : genderFilter
        ? `gender-${genderFilter}`
        : seasonFilter
          ? `season-${seasonFilter}`
          : 'catalog';

  return (
    <div className={styles.productsContainer}>
      <div className={styles.logoContainer}>
        <Image src={logoIcon} alt="" width={60} height={60} />
      </div>
      <h1 className={styles.pageTitle}>{heading}</h1>

      <SearchBar initialValue={search || ''} />

      {/* Plain links to every brand and to men's/women's: the way in for search engines,
          which don't use the filter form below. */}
      <nav className={styles.quickLinks} aria-label={t.products.quickLinksLabel}>
        <Link href={shopPath()} aria-current={!brandFilter && !genderFilter && !search ? 'page' : undefined}>
          {t.products.allPerfumes}
        </Link>
        <Link href={genderPath('male')} aria-current={genderFilter === 'male' && !brandFilter ? 'page' : undefined}>
          {t.products.forHim}
        </Link>
        <Link href={genderPath('female')} aria-current={genderFilter === 'female' && !brandFilter ? 'page' : undefined}>
          {t.products.forHer}
        </Link>
        {filterOptions.brands.map((brand) => (
          <Link
            key={brand}
            href={brandPath(brand)}
            aria-current={brandFilter === brand && !genderFilter ? 'page' : undefined}
          >
            {brand}
          </Link>
        ))}
      </nav>

      {/* Keyed on the URL so the form starts from the current filters after a link is followed */}
      <ProductFilters key={JSON.stringify(searchParams)} options={filterOptions} />

      {search && (
        <p className={styles.searchInfo}>{t.products.searchInfo(search)}</p>
      )}

      {items.length > 0 ? (
        <>
          <div className={styles.productsGrid}>
            {items.map((item, index) =>
              item.type === 'product' ? (
                <ProductCard
                  key={item.product.id}
                  product={item.product}
                  list={list}
                  position={skip + index}
                  // First row (3 across on desktop, 2 on phones) holds the largest paint; only
                  // the first card's image gets high priority.
                  eager={index < 3}
                  priority={index === 0}
                  sizes={PRODUCTS_GRID_SIZES}
                />
              ) : (
                <SetProductCard
                  key={item.set.id}
                  set={item.set}
                  list={list}
                  position={skip + index}
                  eager={index < 3}
                  sizes={PRODUCTS_GRID_SIZES}
                />
              )
            )}
          </div>

          {totalPages > 1 && (
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              searchParams={searchParams}
            />
          )}

          <p className={styles.pageInfo}>
            {t.products.pageInfo(
              skip + 1,
              Math.min(skip + ITEMS_PER_PAGE, totalProducts),
              totalProducts
            )}
          </p>
        </>
      ) : search ? (
        <div className={styles.noResults}>
          <p className={styles.noResultsHeading}>{t.products.noProductsSearch(search)}</p>
          <p className={styles.noResultsHint}>{t.products.noProductsSearchHint}</p>
          {suggestions.length > 0 && (
            <>
              <p className={styles.noResultsSuggestionsLabel}>{t.products.searchSuggestions}</p>
              <div className={styles.productsGrid}>
                {suggestions.map((product, index) => (
                  <ProductCard key={product.id} product={product} list="search-no-results" position={index} />
                ))}
              </div>
            </>
          )}
        </div>
      ) : (
        <div className={styles.noProducts}>{t.products.noProductsFilter}</div>
      )}
    </div>
  );
}
