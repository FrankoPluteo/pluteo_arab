/**
 * Boundary checks for lib/performance-rating.ts. Run: npx tsx scripts/test-performance-rating.ts
 * Exits non-zero on the first wrong rating.
 *
 * With --catalogue it also reads every product's duration/projection from the database
 * (read only) and prints how many land on each level, failing if any product is red.
 */
import assert from 'node:assert/strict';
import { getDurationRating, getProjectionRating } from '../lib/performance-rating';

const duration: [number, string][] = [
  [1, 'short'],
  [29, 'short'],
  [30, 'solid'],
  [54, 'solid'],
  [55, 'good'],
  [64, 'good'],
  [65, 'veryGood'],
  [74, 'veryGood'],
  [75, 'excellent'],
  [100, 'excellent'],
];

const projection: [number, string][] = [
  [1, 'barely'],
  [24, 'barely'],
  [25, 'soft'],
  [39, 'soft'],
  [40, 'moderate'],
  [49, 'moderate'],
  [50, 'noticeable'],
  [59, 'noticeable'],
  [60, 'strong'],
  [100, 'strong'],
];

for (const [value, key] of duration) {
  assert.equal(getDurationRating(value).key, key, `duration ${value}`);
}
for (const [value, key] of projection) {
  assert.equal(getProjectionRating(value).key, key, `projection ${value}`);
}

console.log(`OK: ${duration.length} duration and ${projection.length} projection boundaries`);

async function checkCatalogue() {
  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient();
  try {
    const products = await prisma.product.findMany({ select: { duration: true, projection: true } });
    const count = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, 0])) as Record<string, number>;
    const d = count(['excellent', 'veryGood', 'good', 'solid', 'short']);
    const p = count(['strong', 'noticeable', 'moderate', 'soft', 'barely']);
    for (const product of products) {
      if (product.duration !== null) d[getDurationRating(product.duration).key]++;
      if (product.projection !== null) p[getProjectionRating(product.projection).key]++;
    }
    console.log(`Catalogue (${products.length} products)`);
    console.log('  duration:  ', d);
    console.log('  projection:', p);
    assert.equal(d.short, 0, 'a product rates Short (red)');
    assert.equal(p.barely, 0, 'a product rates Barely noticeable (red)');
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv.includes('--catalogue')) {
  checkCatalogue().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
