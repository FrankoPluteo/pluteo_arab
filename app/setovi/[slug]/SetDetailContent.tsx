'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useLanguage } from '@/lib/languageContext';
import { discoverySetsPath, productPath } from '@/lib/urls';
import { setName, type PublicTesterSet, type TesterOption } from '@/lib/testers';
import SetBuyButton from '@/components/SetBuyButton';
import styles from '@/styles/setdetail.module.css';

interface SetDetailContentProps {
  set: PublicTesterSet;
  /** Perfumes a choice set can be filled with (empty for other sets). */
  options: TesterOption[];
  /** Sets not on sale yet (admin live switch). */
  comingSoon: boolean;
}

/** The main photo is half the page on desktop, the full width on phones. */
const MAIN_SIZES = '(max-width: 900px) 100vw, 50vw';
/** A horizontal finger movement at least this long (and mostly sideways) changes the photo. */
const SWIPE_MIN_PX = 40;

/** next/image only serves the hosts in next.config.ts; set photos added by link may be elsewhere. */
function isOptimizable(url: string) {
  return url.startsWith('https://res.cloudinary.com/');
}

/** One discovery set's own page: photos, description, contents and add to cart. */
export default function SetDetailContent({ set, options, comingSoon }: SetDetailContentProps) {
  const { t, language } = useLanguage();
  const name = setName(set, language);
  const description = language === 'hr' && set.descriptionHr ? set.descriptionHr : set.description;
  const [imageIndex, setImageIndex] = useState(0);
  const image = set.images[imageIndex] ?? set.images[0];

  const touchStart = useRef<{ x: number; y: number } | null>(null);
  function onTouchStart(e: React.TouchEvent) {
    const touch = e.touches[0];
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  }
  function onTouchEnd(e: React.TouchEvent) {
    const start = touchStart.current;
    const touch = e.changedTouches[0];
    touchStart.current = null;
    if (!start || !touch || set.images.length < 2) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    setImageIndex((i) => Math.min(set.images.length - 1, Math.max(0, i + (dx < 0 ? 1 : -1))));
  }

  return (
    <div className={styles.page}>
      <nav className={styles.breadcrumbs} aria-label={t.product.breadcrumbLabel}>
        <ol>
          <li><Link href="/">{t.product.breadcrumbHome}</Link></li>
          <li><Link href={discoverySetsPath()}>{t.testers.setsTitle}</Link></li>
          <li aria-current="page">{name}</li>
        </ol>
      </nav>

      <div className={styles.layout}>
        <div className={styles.gallerySection}>
          <div
            className={styles.mainImage}
            onTouchStart={set.images.length > 1 ? onTouchStart : undefined}
            onTouchEnd={set.images.length > 1 ? onTouchEnd : undefined}
          >
            {image ? (
              isOptimizable(image) ? (
                <Image
                  key={image}
                  src={image}
                  alt={`Pluteo ${name} – discovery set`}
                  fill
                  style={{ objectFit: 'contain' }}
                  loading={imageIndex === 0 ? 'eager' : 'lazy'}
                  fetchPriority={imageIndex === 0 ? 'high' : 'auto'}
                  sizes={MAIN_SIZES}
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={image} alt={`Pluteo ${name} – discovery set`} className={styles.plainImage} />
              )
            ) : (
              <span className={styles.placeholder}>Pluteo</span>
            )}
          </div>

          {set.images.length > 1 && (
            <div className={styles.thumbnails}>
              {set.images.map((url, i) => (
                <button
                  key={`${url}-${i}`}
                  type="button"
                  className={`${styles.thumbnail} ${i === imageIndex ? styles.thumbnailActive : ''}`}
                  onClick={() => setImageIndex(i)}
                  aria-label={`${t.product.showPhoto} ${i + 1}`}
                  aria-pressed={i === imageIndex}
                >
                  {isOptimizable(url) ? (
                    <Image src={url} alt="" fill style={{ objectFit: 'cover' }} loading="lazy" sizes="80px" />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt="" className={styles.plainImage} loading="lazy" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={styles.details}>
          <p className={styles.kicker}>
            {t.testers.discoverySet} · {t.testers.setContents(set.slotCount)}
          </p>
          <h1 className={styles.name}>{name}</h1>
          <p className={styles.price}>€{set.price.toFixed(2)}</p>

          {description && <p className={styles.description}>{description}</p>}
          {set.kind === 'mystery' && <p className={styles.description}>{t.testers.mysteryNote}</p>}
          {set.kind === 'choice' && <p className={styles.description}>{t.testers.choiceNote(set.slotCount)}</p>}

          {set.kind === 'fixed' && set.contents.length > 0 && (
            <section className={styles.contents}>
              <h2 className={styles.sectionHeading}>{t.testers.inThisSet}</h2>
              <ul className={styles.contentsList}>
                {set.contents.map((p) => (
                  <li key={p.id}>
                    <Link href={productPath(p)} className={styles.contentsItem}>
                      <span className={styles.contentsThumb}>
                        {p.image && isOptimizable(p.image) ? (
                          <Image src={p.image} alt="" fill style={{ objectFit: 'contain' }} sizes="56px" />
                        ) : p.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.image} alt="" className={styles.plainImage} loading="lazy" />
                        ) : null}
                      </span>
                      <span className={styles.contentsText}>
                        <span className={styles.contentsName}>{p.name}</span>
                        <span className={styles.contentsBrand}>{p.brandName} · 5 ml</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {comingSoon && <p className={styles.comingSoon}>{t.testers.comingSoonNote}</p>}

          <SetBuyButton
            set={set}
            options={options}
            comingSoon={comingSoon}
            className={styles.buyButton}
            addedClassName={styles.buyButtonAdded}
            source="set_page"
          />

          <Link href={discoverySetsPath()} className={styles.allSets}>
            {t.testers.setsTitle} →
          </Link>
        </div>
      </div>
    </div>
  );
}
