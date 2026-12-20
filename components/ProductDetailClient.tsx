'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import type { CardProduct, Product } from '@/types';
import { useCart } from '@/lib/store';
import { useLanguage } from '@/lib/languageContext';
import { productProps, track } from '@/lib/analytics';
import { SHOW_REVIEWS } from '@/lib/reviews';
import { normalizeGender, productHeading } from '@/lib/productText';
import { SEASON_SLUGS } from '@/lib/seasons';
import { TESTER_SIZE_ML } from '@/lib/testers';
import { getDurationRating, getProjectionRating } from '@/lib/performance-rating';
import { brandPath, seasonPath, shopPath } from '@/lib/urls';
import ReviewSummary from './ReviewSummary';
import ProductCard from './ProductCard';
import NewsletterDiscount from './NewsletterDiscount';
import styles from '@/styles/productdetails.module.css';

interface ProductDetailClientProps {
  product: Product;
  /** Similar perfumes in stock; for a sold-out product these are the alternatives. */
  /** "Similar scents" cards: card fields only (lib/cardProduct.ts). */
  related?: CardProduct[];
  /** The 5 ml tester, when this perfume offers one (set in /admin/testers). */
  /** comingSoon: shown greyed out as "coming soon", can't be chosen (admin → Testers, live switch). */
  tester?: { price: number; comingSoon?: boolean } | null;
}

// One gallery for every screen: a swipe row on phones, one photo plus thumbnails on wider
// screens (see .gallery in productdetails.module.css). Each photo is in the page once.
const PRODUCT_IMAGE_SIZES = '(max-width: 768px) 70vw, (max-width: 1024px) 60vw, 30vw';

// 4 across on desktop, 2 on phones, like the other product grids.
const RELATED_GRID_SIZES = '(max-width: 768px) 42vw, (max-width: 1200px) 22vw, 260px';

const RELATED_ID = 'slicni-mirisi';

// After an add the button reads "✓ Added" and stays locked this long. A customer unsure
// whether the first tap worked added the same perfume 5 times, then tapped − 9 times.
const ADDED_LOCK_MS = 2000;

/** One spray of perfume, for the price-per-spray stat. */
const SPRAY_ML = 0.1;

/** Euros per spray: tenths of a cent below 10 cents (0.040 €), else cents (0.12 €). */
function formatPerSpray(price: number, ml: number): string | null {
  if (!(price > 0) || !(ml > 0)) return null;
  const perSpray = price / (ml / SPRAY_ML);
  return perSpray < 0.1 ? perSpray.toFixed(3) : perSpray.toFixed(2);
}

/** A 1–100 rating (duration, projection), or null when it isn't set or is out of range. */
function ratingValue(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  if (value < 1 || value > 100) return null;
  return Math.round(value);
}

/**
 * One performance row: the row name, then the rating word in its colour. The score itself
 * is not shown, only given to screen readers and the hover title.
 */
function RatingRow({ label, value, word, color }: { label: string; value: number; word: string; color: string }) {
  const full = `${label}: ${value}/100`;
  return (
    <div className={styles.ratingRow}>
      <span className={styles.ratingLabel}>{label}</span>
      <span className={styles.ratingWord} style={{ color }} title={full} aria-label={`${full}, ${word}`}>
        <span className={styles.ratingDot} aria-hidden="true" />
        {word}
      </span>
    </div>
  );
}

export default function ProductDetailClient({ product, related = [], tester = null }: ProductDetailClientProps) {
  const [selectedImage, setSelectedImage] = useState(0);
  const [isAdding, setIsAdding] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const addedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [addError, setAddError] = useState('');

  const addItem = useCart((state) => state.addItem);
  const addExtra = useCart((state) => state.addExtra);
  const cartSessionId = useCart((state) => state.cartSessionId);
  const { t, language } = useLanguage();

  // Keyed on the id so moving between products client side counts each view once.
  useEffect(() => {
    track('product_viewed', productProps(product));
  }, [product.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const finalPrice = product.price - product.discountAmount;
  const hasDiscount = product.discountAmount > 0;
  const images = product.images && Array.isArray(product.images) ? product.images : [];
  const hasImages = images.length > 0;
  const isLowStock = product.stock > 0 && product.stock <= 3;
  const isOutOfStock = product.stock === 0;

  // The bottle, or its 5 ml tester. A sold-out bottle opens on the tester, which has no stock.
  const testerBuyable = tester !== null && !tester.comingSoon;
  const [option, setOption] = useState<'bottle' | 'tester'>(isOutOfStock && testerBuyable ? 'tester' : 'bottle');
  const testerSelected = option === 'tester' && testerBuyable;
  const bottleUnavailable = !testerSelected && isOutOfStock;

  const displayDescription =
  language === 'hr' && product.descriptionHr
    ? product.descriptionHr
    : product.description;

  const displayTopNotes =
    language === 'hr' && product.topNotesHr?.length
      ? product.topNotesHr
      : product.topNotes;

  const displayHeartNotes =
    language === 'hr' && product.heartNotesHr?.length
      ? product.heartNotesHr
      : product.heartNotes;

  const displayBaseNotes =
    language === 'hr' && product.baseNotesHr?.length
      ? product.baseNotesHr
      : product.baseNotes;

  const displayFragranceProfiles =
    language === 'hr' && product.fragranceProfilesHr?.length
      ? product.fragranceProfilesHr
      : product.fragranceProfiles;

  useEffect(() => () => clearTimeout(addedTimer.current), []);

  function confirmAdded() {
    setJustAdded(true);
    clearTimeout(addedTimer.current);
    addedTimer.current = setTimeout(() => setJustAdded(false), ADDED_LOCK_MS);
  }

  async function handleAddToCart() {
    if (isAdding || justAdded) return;
    setAddError('');

    if (testerSelected && tester) {
      // Testers hold no stock: straight into the cart, the server prices it at checkout.
      addExtra({
        type: 'tester',
        productId: product.id,
        name: product.name,
        brandName: product.brand?.name || '',
        image: images[0] ?? null,
        price: tester.price,
      });
      track('add_to_cart', {
        ...productProps(product),
        item_type: 'tester',
        price: tester.price,
        variant: 'tester_5ml',
        quantity: 1,
        source: 'product_page',
      });
      confirmAdded();
      return;
    }

    setIsAdding(true);
    try {
      const res = await fetch('/api/cart/reserve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cartSessionId, productId: product.id, delta: 1 }),
      });
      const data = await res.json();

      if (!res.ok) {
        setAddError(data.error || t.product.couldNotAddToCart);
        return;
      }

      addItem(product);
      track('add_to_cart', { ...productProps(product), quantity: 1, source: 'product_page' });
      confirmAdded();
    } catch {
      // Network dropped or the reply wasn't JSON
      setAddError(t.product.couldNotAddToCart);
    } finally {
      setIsAdding(false);
    }
  }

  const brandName = product.brand?.name || '';
  const heading = productHeading({ name: product.name, brand: { name: brandName } });
  const gender = normalizeGender(product.gender);
  const genderText =
    gender === 'male' ? t.product.genderMale : gender === 'female' ? t.product.genderFemale : t.product.genderUnisex;
  // Spring to winter order, whatever order they were saved in.
  const seasons = SEASON_SLUGS.filter((slug) => product.season?.includes(slug.toUpperCase()));
  const duration = ratingValue(product.duration);
  const projection = ratingValue(product.projection);
  const durationRating = duration !== null ? getDurationRating(duration) : null;
  const projectionRating = projection !== null ? getProjectionRating(projection) : null;
  // Follows the chosen option: the bottle at its final price, or the 5 ml tester.
  const perSpray =
    testerSelected && tester
      ? formatPerSpray(tester.price, TESTER_SIZE_ML)
      : formatPerSpray(finalPrice, product.size);

  return (
    <div className={styles.productContainer}>
      <nav className={styles.breadcrumbs} aria-label={t.product.breadcrumbLabel}>
        <ol>
          <li><Link href="/">{t.product.breadcrumbHome}</Link></li>
          <li><Link href={shopPath()}>{t.product.breadcrumbShop}</Link></li>
          {brandName && <li><Link href={brandPath(brandName)}>{brandName}</Link></li>}
          <li aria-current="page">{product.name}</li>
        </ol>
      </nav>

      <div className={styles.productLayout}>
        {/* Image Section: one gallery, swiped on phones, photo + thumbnails above 768px */}
        <div className={styles.imageSection}>
          {hasImages ? (
            <div className={styles.gallery}>
              {images.map((img, index) => (
                <div
                  key={index}
                  className={`${styles.slide} ${selectedImage === index ? styles.slideActive : ''}`}
                >
                  <div className={styles.slideImageWrap}>
                    <Image
                      src={img}
                      alt={
                        index === 0
                          ? `${heading} ${product.concentration} ${product.size} ml`
                          : `${heading}, fotografija ${index + 1}`
                      }
                      fill
                      style={{ objectFit: 'contain' }}
                      // Only the first photo is the page's largest paint; the rest load when shown.
                      loading={index === 0 ? 'eager' : 'lazy'}
                      fetchPriority={index === 0 ? 'high' : 'auto'}
                      sizes={PRODUCT_IMAGE_SIZES}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className={styles.gallery}>
              <div className={`${styles.slide} ${styles.slideActive}`}>
                <div className={styles.noImage}>{t.product.noImageAvailable}</div>
              </div>
            </div>
          )}

          {hasImages && images.length > 1 && (
            <div className={styles.thumbnails}>
              {images.map((img, index) => (
                <button
                  type="button"
                  key={index}
                  className={`${styles.thumbnail} ${selectedImage === index ? styles.active : ''}`}
                  onClick={() => setSelectedImage(index)}
                  aria-label={`${t.product.showPhoto} ${index + 1}`}
                  aria-pressed={selectedImage === index}
                >
                  {/* The button's aria-label stays its accessible name; the alt describes the
                      photo for image search, the same way as the large photo above. */}
                  <Image
                    src={img}
                    alt={`${heading}, fotografija ${index + 1}`}
                    fill
                    style={{ objectFit: 'cover' }}
                    loading="lazy"
                    sizes="80px"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Details Section */}
        <div className={styles.detailsSection}>
          <div>
            {brandName && (
              <Link href={brandPath(brandName)} className={styles.brandHeader}>
                {product.brand?.logoUrl && (
                  <span className={styles.brandLogoContainer}>
                    {/* Plain <img>: brand logos may come from any host set in the admin */}
                    <img
                      src={product.brand.logoUrl}
                      alt=""
                      width={28}
                      height={28}
                      className={styles.brandLogoImage}
                    />
                  </span>
                )}
                <span className={styles.brandName}>{t.product.allBrandPerfumes(brandName)}</span>
              </Link>
            )}
            <div className={styles.productTitleRow}>
              <h1 className={styles.productName}>{heading}</h1>
              {product.inspiration && (
                <span className={styles.inspiration}>
                  {t.product.inspiration}: {product.inspiration}
                </span>
              )}
            </div>
            <p className={styles.productMeta}>
              {product.concentration} • {product.size} ml • {genderText}
            </p>
          </div>

          {tester && (
            <div className={styles.sizeOptions}>
              <div className={styles.sizeOptionsHeader}>
                <span className={styles.sizeLabel}>{t.testers.sizeLabel}</span>
                <span className={styles.tryFirst} aria-hidden="true">
                  {t.testers.tryFirst}
                  {/* Curves down onto the tester option below */}
                  <svg className={styles.tryFirstArrow} viewBox="0 0 26 22" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 3c9 0 15 4 16 15" />
                    <path d="M13.5 14.5 18 18.5l3.5-4.8" />
                  </svg>
                </span>
              </div>
              <div className={styles.sizeButtons} role="radiogroup" aria-label={t.testers.sizeLabel}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={option === 'bottle'}
                  className={`${styles.sizeButton} ${option === 'bottle' ? styles.sizeButtonActive : ''} ${isOutOfStock ? styles.sizeButtonDisabled : ''}`}
                  onClick={() => setOption('bottle')}
                >
                  <span className={styles.sizeName}>{t.testers.bottleOption(product.size)}</span>
                  <span className={styles.sizePrice}>
                    {isOutOfStock ? t.product.outOfStock : `${finalPrice.toFixed(2)} €`}
                  </span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={testerSelected}
                  aria-disabled={tester.comingSoon || undefined}
                  aria-label={
                    tester.comingSoon
                      ? `${t.testers.testerOption}, ${t.testers.comingSoon}`
                      : `${t.testers.testerOption}, ${tester.price.toFixed(2)} €. ${t.testers.tryFirst}`
                  }
                  className={`${styles.sizeButton} ${testerSelected ? styles.sizeButtonActive : ''} ${tester.comingSoon ? styles.sizeButtonComingSoon : ''}`}
                  onClick={() => {
                    if (!tester.comingSoon) setOption('tester');
                  }}
                >
                  <span className={styles.sizeName}>{t.testers.testerOption}</span>
                  <span className={styles.sizePrice}>
                    {tester.comingSoon ? t.testers.comingSoon : `${tester.price.toFixed(2)} €`}
                  </span>
                </button>
              </div>
              {testerSelected && <p className={styles.testerNote}>{t.testers.testerNote}</p>}
            </div>
          )}

          <div className={styles.priceSection}>
            {testerSelected && tester ? (
              <span className={styles.finalPrice}>{tester.price.toFixed(2)} &euro;</span>
            ) : (
              <>
                {hasDiscount && (
                  <span className={styles.originalPrice}>{product.price.toFixed(2)} &euro;</span>
                )}
                <span className={styles.finalPrice}>{finalPrice.toFixed(2)} &euro;</span>
                {hasDiscount && (
                  <span className={styles.discount}>
                    {t.product.save} {product.discountAmount.toFixed(2)} &euro;
                  </span>
                )}
              </>
            )}
            {perSpray && (
              <span className={styles.perSpray} title={t.product.perSprayNote}>
                <span className={styles.perSprayAmount}>{perSpray} &euro;</span> {t.product.perSpray}
                <span className={styles.perSprayNote}>{t.product.perSprayNote}</span>
              </span>
            )}
          </div>

          <NewsletterDiscount />

          {isLowStock && !testerSelected && (
            <div className={styles.lowStock}>
              <span className={styles.lowStockIcon}>&#9888;</span>
              <span className={styles.lowStockText}>
                {t.product.lowStockMessage(product.stock)}
              </span>
            </div>
          )}

          {isOutOfStock && !testerSelected && (
            <div className={styles.outOfStockBanner}>
              {t.product.outOfStockBanner}
              {related.length > 0 && (
                <>
                  {' · '}
                  <a href={`#${RELATED_ID}`} className={styles.outOfStockLink}>
                    {t.product.seeAlternatives}
                  </a>
                </>
              )}
            </div>
          )}

          {addError && (
            <p style={{ color: '#e63946', fontSize: '14px', marginTop: '8px' }}>{addError}</p>
          )}

          <button
            onClick={handleAddToCart}
            className={`${styles.addToCartButton} ${justAdded ? styles.addToCartAdded : ''}`}
            disabled={bottleUnavailable || isAdding || justAdded}
            aria-live="polite"
          >
            {bottleUnavailable
              ? t.product.outOfStock
              : isAdding
                ? t.product.adding
                : justAdded
                  ? t.product.addedToCart
                  : t.product.addToCart}
          </button>

          {(displayTopNotes?.length || displayHeartNotes?.length || displayBaseNotes?.length) && (
            <section className={styles.notesSection}>
              <h2 className={styles.sectionHeading}>{t.product.notes}</h2>
              {displayTopNotes && displayTopNotes.length > 0 && (
                <div className={styles.noteGroup}>
                  <h3>{t.product.topNotes}</h3>
                  <p>{displayTopNotes.join(', ')}</p>
                </div>
              )}
              {displayHeartNotes && displayHeartNotes.length > 0 && (
                <div className={styles.noteGroup}>
                  <h3>{t.product.heartNotes}</h3>
                  <p>{displayHeartNotes.join(', ')}</p>
                </div>
              )}
              {displayBaseNotes && displayBaseNotes.length > 0 && (
                <div className={styles.noteGroup}>
                  <h3>{t.product.baseNotes}</h3>
                  <p>{displayBaseNotes.join(', ')}</p>
                </div>
              )}
            </section>
          )}

          <section className={styles.description}>
            <h2 className={styles.sectionHeading}>{t.product.description}</h2>
            <p>{displayDescription}</p>
          </section>

          {displayFragranceProfiles && displayFragranceProfiles.length > 0 && (
            <section className={styles.description}>
              <h2 className={styles.sectionHeading}>{t.product.fragranceProfile}</h2>
              <p>{displayFragranceProfiles.join(', ')}</p>
            </section>
          )}

          {(duration !== null || projection !== null) && (
            <section className={styles.performance}>
              <h2 className={styles.sectionHeading}>{t.product.performance}</h2>
              {duration !== null && durationRating && (
                <RatingRow
                  label={t.product.duration}
                  value={duration}
                  word={t.product.durationRatings[durationRating.key]}
                  color={durationRating.color}
                />
              )}
              {projection !== null && projectionRating && (
                <RatingRow
                  label={t.product.projection}
                  value={projection}
                  word={t.product.projectionRatings[projectionRating.key]}
                  color={projectionRating.color}
                />
              )}
            </section>
          )}

          <div className={styles.productInfo}>
            <div className={styles.infoItem}>
              <span className={styles.infoLabel}>{t.product.gender}</span>
              <span className={styles.infoValue}>{genderText}</span>
            </div>
            {seasons.length > 0 && (
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>{t.product.season}</span>
                <span className={styles.infoValue}>
                  {seasons.map((slug, index) => (
                    <span key={slug}>
                      {index > 0 && ', '}
                      <Link href={seasonPath(slug)} className={styles.infoLink}>
                        {t.seasons[slug]}
                      </Link>
                    </span>
                  ))}
                </span>
              </div>
            )}
          </div>

          {SHOW_REVIEWS && (
            <ReviewSummary
              productId={product.id}
              initialAverage={product.averageRating}
              initialCount={product.reviewCount}
            />
          )}
        </div>
      </div>

      {related.length > 0 && (
        <section id={RELATED_ID} className={styles.related} aria-labelledby={`${RELATED_ID}-title`}>
          <h2 id={`${RELATED_ID}-title`} className={styles.relatedTitle}>
            {isOutOfStock ? t.product.alternativesTitle : t.product.similarTitle}
          </h2>
          <div className={styles.relatedGrid}>
            {related.map((p, index) => (
              <ProductCard
                key={p.id}
                product={p}
                list={isOutOfStock ? 'product-alternatives' : 'product-similar'}
                position={index}
                sizes={RELATED_GRID_SIZES}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
