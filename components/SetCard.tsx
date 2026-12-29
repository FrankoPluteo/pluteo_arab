'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '@/lib/languageContext';
import { productPath, setPath } from '@/lib/urls';
import { setName, TESTER_SIZE_ML, type PublicTesterSet, type TesterOption } from '@/lib/testers';
import SetBuyButton from './SetBuyButton';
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

/** A horizontal finger movement at least this long (and mostly sideways) changes the photo. */
const SWIPE_MIN_PX = 40;

/** A tester set: photos, description, what is inside, and add to cart (or choose first). */
export default function SetCard({ set, options, wide = false, position, comingSoon = false }: SetCardProps) {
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

  const name = setName(set, language);
  const description = language === 'hr' && set.descriptionHr ? set.descriptionHr : set.description;
  // Discovery sets have a page of their own (/setovi/<slug>); the /testeri set doesn't.
  const href = set.page === 'discovery' ? setPath(set) : null;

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
        <h2 className={styles.setName}>
          {href ? (
            <Link href={href} className={styles.setNameLink}>
              {name}
            </Link>
          ) : (
            name
          )}
        </h2>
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
          <SetBuyButton
            set={set}
            options={options}
            comingSoon={comingSoon}
            className={styles.addBtn}
            addedClassName={styles.addBtnAdded}
            source={set.page === 'discovery' ? 'discovery_sets_page' : 'testers_page'}
            position={position}
          />
        </div>
      </div>
    </article>
  );
}
