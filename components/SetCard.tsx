'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useCart } from '@/lib/store';
import { useLanguage } from '@/lib/languageContext';
import { track } from '@/lib/analytics';
import { productPath } from '@/lib/urls';
import { setName, TESTER_SIZE_ML, type PublicTesterSet, type TesterOption, type TesterPick } from '@/lib/testers';
import TesterPicker from './TesterPicker';
import styles from '@/styles/testers.module.css';

interface SetCardProps {
  set: PublicTesterSet;
  /** Perfumes a "choice" set can be filled with. */
  options: TesterOption[];
  /** Photo beside the text instead of above it (the one set on /testeri). */
  wide?: boolean;
  position: number;
  /** Not on sale yet: the button reads "coming soon" and does nothing. */
  comingSoon?: boolean;
}

const ADDED_MS = 1500;
/** A horizontal finger movement at least this long (and mostly sideways) changes the photo. */
const SWIPE_MIN_PX = 40;

/** A tester set: photos, description, what is inside, and add to cart (or choose first). */
export default function SetCard({ set, options, wide = false, position, comingSoon = false }: SetCardProps) {
  const addExtra = useCart((state) => state.addExtra);
  const { t, language } = useLanguage();
  const [imageIndex, setImageIndex] = useState(0);
  // The dots over the photo read as a carousel, so on phones people swipe it (PostHog dead
  // swipes on /testeri and /setovi): a sideways swipe moves to the next or previous photo.
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const photoCount = set.images.length;
  function onTouchStart(e: React.TouchEvent) {
    const touch = e.touches[0];
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  }
  function onTouchEnd(e: React.TouchEvent) {
    const start = touchStart.current;
    const touch = e.changedTouches[0];
    touchStart.current = null;
    if (!start || !touch || photoCount < 2) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    setImageIndex((i) => Math.min(photoCount - 1, Math.max(0, i + (dx < 0 ? 1 : -1))));
  }
  const [pickerOpen, setPickerOpen] = useState(false);
  const [added, setAdded] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  // Stable, so the open picker doesn't re-run its setup (focus, scroll lock) on each render.
  const closePicker = useCallback(() => setPickerOpen(false), []);

  const name = setName(set, language);
  const description = language === 'hr' && set.descriptionHr ? set.descriptionHr : set.description;
  const isChoice = set.kind === 'choice';
  // A choice set needs enough perfumes to pick from; a fixed one needs its contents.
  const unavailable = isChoice ? options.length < set.slotCount : set.kind === 'fixed' && set.contents.length === 0;

  function add(picks: TesterPick[]) {
    addExtra({
      type: 'set',
      setId: set.id,
      kind: set.kind,
      name: set.name,
      nameHr: set.nameHr,
      // The set's photo, or the first perfume in it until the set has one.
      image: set.images[0] ?? picks[0]?.image ?? null,
      price: set.price,
      picks,
    });
    track('add_to_cart', {
      product_id: `set:${set.slug}`,
      name: set.name,
      // item_type and set_slug: break add_to_cart down into perfumes, testers and sets.
      item_type: 'set',
      set_slug: set.slug,
      price: set.price,
      variant: `tester_set_${set.kind}`,
      quantity: 1,
      source: set.page === 'discovery' ? 'discovery_sets_page' : 'testers_page',
      position,
    });
    setAdded(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setAdded(false), ADDED_MS);
  }

  function handleButton() {
    if (added || unavailable || comingSoon) return;
    if (isChoice) {
      setPickerOpen(true);
      return;
    }
    // Fixed: the contents travel along for display (the server reads its own). Mystery: none.
    add(set.kind === 'fixed' ? set.contents : []);
  }

  return (
    <article className={`${styles.setCard} ${wide ? styles.setCardWide : ''}`}>
      <div
        className={`${styles.setGallery} ${photoCount > 1 ? styles.setGallerySwipe : ''}`}
        onTouchStart={photoCount > 1 ? onTouchStart : undefined}
        onTouchEnd={photoCount > 1 ? onTouchEnd : undefined}
      >
        {set.images.length > 0 ? (
          <>
            {/* Plain <img>: set photos are added in the admin and may be on any host */}
            <img src={set.images[imageIndex] ?? set.images[0]} alt={name} loading={position < 2 ? 'eager' : 'lazy'} />
            {set.images.length > 1 && (
              <div className={styles.setThumbs}>
                {set.images.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    className={`${styles.setThumb} ${i === imageIndex ? styles.setThumbActive : ''}`}
                    onClick={() => setImageIndex(i)}
                    aria-label={`${name}, ${i + 1} / ${set.images.length}`}
                    aria-pressed={i === imageIndex}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          <span className={styles.setPlaceholder}>Pluteo</span>
        )}
      </div>

      <div className={styles.setBody}>
        <span className={styles.setKind}>
          {set.slotCount} × {TESTER_SIZE_ML} ml
        </span>
        <h2 className={styles.setName}>{name}</h2>
        {description && <p className={styles.setDescription}>{description}</p>}

        {set.kind === 'fixed' && set.contents.length > 0 && (
          <div>
            <p className={styles.contentsLabel}>{t.testers.inThisSet}</p>
            <ul className={styles.contents}>
              {set.contents.map((p) => (
                <li key={p.id}>
                  <Link href={productPath(p)}>{p.name}</Link>
                  <span className={styles.contentsBrand}>{p.brandName}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {set.kind === 'mystery' && <p className={styles.setDescription}>{t.testers.mysteryNote}</p>}

        <div className={styles.setFooter}>
          <span className={styles.setPrice}>€{set.price.toFixed(2)}</span>
          <button
            type="button"
            className={`${styles.addBtn} ${added ? styles.addBtnAdded : ''}`}
            onClick={handleButton}
            disabled={unavailable || comingSoon}
            aria-live="polite"
          >
            {comingSoon
              ? t.testers.comingSoon
              : unavailable
              ? t.testers.setUnavailable
              : added
                ? t.product.addedToCart
                : isChoice
                  ? t.testers.choose(set.slotCount)
                  : t.product.addToCart}
          </button>
        </div>
      </div>

      {pickerOpen && (
        <TesterPicker
          title={`${name} · ${t.testers.choose(set.slotCount)}`}
          count={set.slotCount}
          options={options}
          onClose={closePicker}
          onConfirm={(picks) => {
            setPickerOpen(false);
            add(picks);
          }}
        />
      )}
    </article>
  );
}
