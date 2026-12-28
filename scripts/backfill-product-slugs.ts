/**
 * Gives every product without a slug one (lib/slug.ts), and writes the old-address list
 * that next.config.ts redirects from (lib/legacyProductIds.json: id -> slug). Existing slugs
 * are never changed, so running it again is safe.
 *
 *   npx tsx scripts/backfill-product-slugs.ts            only shows what it would do
 *   npx tsx scripts/backfill-product-slugs.ts --write    saves the slugs and the list
 *   npx tsx scripts/backfill-product-slugs.ts --check    fails if the list and the database differ
 */
import { readFileSync, writeFileSync } from 'fs';
import { PrismaClient } from '@prisma/client';
import { pickProductSlug } from '../lib/slug';

const prisma = new PrismaClient();
const LIST = 'lib/legacyProductIds.json';

async function main() {
  // Raw SQL: the column can still be nullable while this runs, which the client's types deny.
  const rows = await prisma.$queryRaw<
    { id: string; slug: string | null; name: string; brandName: string; concentration: string; size: number }[]
  >`SELECT p."id", p."slug", p."name", b."name" AS "brandName", p."concentration", p."size"
    FROM "Product" p JOIN "Brand" b ON b."id" = p."brandId" ORDER BY p."createdAt", p."id"`;

  if (process.argv.includes('--check')) {
    const list: Record<string, string> = JSON.parse(readFileSync(LIST, 'utf8'));
    const bySlugId = new Map(rows.map((r) => [r.id, r.slug]));
    const wrong = Object.entries(list).filter(([id, slug]) => bySlugId.get(id) !== slug);
    const missing = rows.filter((r) => !r.slug);
    console.log(`${rows.length} products, ${missing.length} without a slug, ${wrong.length} wrong redirects`);
    if (wrong.length || missing.length) process.exitCode = 1;
    return;
  }

  const taken = new Set(rows.flatMap((r) => (r.slug ? [r.slug] : [])));
  const added: { id: string; slug: string }[] = [];
  for (const row of rows) {
    if (row.slug) continue;
    row.slug = pickProductSlug(row, (slug) => taken.has(slug));
    taken.add(row.slug);
    added.push({ id: row.id, slug: row.slug });
  }
  for (const row of rows) console.log(`${row.slug}\t${row.id}\t${row.brandName} | ${row.name}`);
  console.log(`\n${rows.length} products, ${added.length} new slugs`);

  if (!process.argv.includes('--write')) return;
  // Raw SQL keeps updatedAt, the sitemap's lastmod, as it was.
  await prisma.$transaction(
    added.map(({ id, slug }) => prisma.$executeRaw`UPDATE "Product" SET "slug" = ${slug} WHERE "id" = ${id} AND "slug" IS NULL`)
  );
  writeFileSync(LIST, JSON.stringify(Object.fromEntries(rows.map((r) => [r.id, r.slug])), null, 2) + '\n');
  console.log(`Saved, ${LIST} written.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
