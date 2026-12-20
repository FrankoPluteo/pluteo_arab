/**
 * Turns the 1–100 duration and projection scores (Product.duration / Product.projection,
 * entered as numbers in /admin/products) into the word and colour the product page shows.
 * All thresholds live here; each step's lower bound is inclusive.
 *
 * Deliberately generous: every real perfume should read as solid or better, and red is kept
 * for a truly poor score (nothing in the catalogue comes close). Mostly green and warm tones.
 * The word is 13px text on white, so each colour keeps at least 4.5:1 contrast (WCAG AA).
 */

export type DurationRatingKey = 'excellent' | 'veryGood' | 'good' | 'solid' | 'short';
export type ProjectionRatingKey = 'strong' | 'noticeable' | 'moderate' | 'soft' | 'barely';

export interface PerformanceRating<K extends string> {
  /** Translation key under t.product.durationRatings / t.product.projectionRatings. */
  key: K;
  color: string;
}

export const RATING_COLORS = {
  green: '#15803d', // 5.0:1 on white
  limeGreen: '#4d7c0f', // 5.0:1
  oliveGold: '#8a6d03', // 4.9:1
  softAmber: '#a16207', // 4.9:1
  red: '#b91c1c', // 6.5:1, bottom level only
} as const;

type Step<K extends string> = { min: number } & PerformanceRating<K>;

// Highest first; the first step whose min the value reaches wins.
const DURATION_STEPS: Step<DurationRatingKey>[] = [
  { min: 75, key: 'excellent', color: RATING_COLORS.green },
  { min: 65, key: 'veryGood', color: RATING_COLORS.limeGreen },
  { min: 55, key: 'good', color: RATING_COLORS.oliveGold },
  { min: 30, key: 'solid', color: RATING_COLORS.softAmber },
  { min: -Infinity, key: 'short', color: RATING_COLORS.red },
];

const PROJECTION_STEPS: Step<ProjectionRatingKey>[] = [
  { min: 60, key: 'strong', color: RATING_COLORS.green },
  { min: 50, key: 'noticeable', color: RATING_COLORS.limeGreen },
  { min: 40, key: 'moderate', color: RATING_COLORS.oliveGold },
  { min: 25, key: 'soft', color: RATING_COLORS.softAmber },
  { min: -Infinity, key: 'barely', color: RATING_COLORS.red },
];

function rate<K extends string>(steps: Step<K>[], value: number): PerformanceRating<K> {
  const step = steps.find((s) => value >= s.min) ?? steps[steps.length - 1];
  return { key: step.key, color: step.color };
}

export function getDurationRating(value: number): PerformanceRating<DurationRatingKey> {
  return rate(DURATION_STEPS, value);
}

export function getProjectionRating(value: number): PerformanceRating<ProjectionRatingKey> {
  return rate(PROJECTION_STEPS, value);
}
