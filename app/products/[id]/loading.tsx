import styles from '@/styles/productdetails.module.css';

/**
 * Shown the moment a product card is tapped, until the product page arrives. Product pages
 * are cached, but the first visit after a change (or a cold database) can take a few seconds,
 * and without this a tap looked like it did nothing (PostHog dead clicks on card images).
 * Same layout as the page: photo on the left (on top on phones), details beside it.
 */
export default function ProductLoading() {
  return (
    <div className={styles.productContainer} role="status" aria-live="polite">
      <span className="sr-only">Učitavanje parfema…</span>
      <div className={styles.breadcrumbs} aria-hidden="true">
        <div className={`${styles.skeleton} ${styles.skeletonBreadcrumbs}`} />
      </div>
      <div className={styles.productLayout} aria-hidden="true">
        <div className={styles.imageSection}>
          <div className={`${styles.skeleton} ${styles.skeletonImage}`} />
        </div>
        <div className={styles.detailsSection}>
          <div className={`${styles.skeleton} ${styles.skeletonLine}`} style={{ width: '30%' }} />
          <div className={`${styles.skeleton} ${styles.skeletonTitle}`} />
          <div className={`${styles.skeleton} ${styles.skeletonLine}`} style={{ width: '45%' }} />
          <div className={`${styles.skeleton} ${styles.skeletonPrice}`} />
          <div className={`${styles.skeleton} ${styles.skeletonButton}`} />
          <div className={`${styles.skeleton} ${styles.skeletonLine}`} />
          <div className={`${styles.skeleton} ${styles.skeletonLine}`} style={{ width: '85%' }} />
        </div>
      </div>
    </div>
  );
}
