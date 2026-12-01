/**
 * One-time starting data for testers and tester sets. Creates only what is missing, so it
 * is safe to run again; nothing existing is changed.
 *
 *   npx tsx scripts/seed-testers.ts           # dry run: prints what it would create
 *   npx tsx scripts/seed-testers.ts --apply   # creates it
 *
 * - Settings: the 5 recommended testers start as the first 5 in-stock bestsellers in shop
 *   order; perfumes with no bottle in stock start with their tester switched off.
 * - "3 testers of your choice" (12.99 €) on /testeri, switched on.
 * - The 5 discovery sets, switched OFF with no price, photos or perfumes: fill them in at
 *   /admin/testers and switch them on.
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const apply = process.argv.includes('--apply');

const SETS = [
  { slug: '3-testera-po-izboru', page: 'testers', kind: 'choice', name: '3 testers of your choice', nameHr: '3 testera po izboru', price: 12.99, slotCount: 3, isActive: true, sortOrder: 1 },
  { slug: 'za-njega', page: 'discovery', kind: 'fixed', name: 'For him', nameHr: 'Za njega', price: 0, slotCount: 5, isActive: false, sortOrder: 1 },
  { slug: 'za-nju', page: 'discovery', kind: 'fixed', name: 'For her', nameHr: 'Za nju', price: 0, slotCount: 5, isActive: false, sortOrder: 2 },
  { slug: 'po-tvom-izboru', page: 'discovery', kind: 'choice', name: 'Your choice', nameHr: 'Po tvom izboru', price: 0, slotCount: 5, isActive: false, sortOrder: 3 },
  { slug: 'mystery-set', page: 'discovery', kind: 'mystery', name: 'Mystery set', nameHr: null, price: 0, slotCount: 5, isActive: false, sortOrder: 4 },
  { slug: 'gourmand-set', page: 'discovery', kind: 'fixed', name: 'Gourmand set', nameHr: null, price: 0, slotCount: 5, isActive: false, sortOrder: 5 },
];

async function main() {
  const products = await prisma.product.findMany({
    orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    select: { id: true, name: true, stock: true, isBestSeller: true },
  });

  const existingSettings = await prisma.testerSettings.findUnique({ where: { id: 'default' } });
  if (existingSettings) {
    console.log('Settings: already there, left as they are.');
  } else {
    const recommended = products.filter((p) => p.isBestSeller && p.stock > 0).slice(0, 5);
    const disabled = products.filter((p) => p.stock <= 0);
    console.log(`Settings: recommended = ${recommended.map((p) => p.name).join(', ')}`);
    console.log(`Settings: tester off for ${disabled.length} sold-out perfumes: ${disabled.map((p) => p.name).join(', ')}`);
    if (apply) {
      await prisma.testerSettings.create({
        data: { id: 'default', recommendedIds: recommended.map((p) => p.id), disabledIds: disabled.map((p) => p.id) },
      });
    }
  }

  for (const set of SETS) {
    const exists = await prisma.testerSet.findUnique({ where: { slug: set.slug } });
    if (exists) {
      console.log(`Set "${set.name}": already there.`);
      continue;
    }
    console.log(`Set "${set.name}" (${set.page}, ${set.kind}, ${set.price} €, ${set.isActive ? 'on' : 'off'}): create`);
    if (apply) await prisma.testerSet.create({ data: { ...set, images: [], productIds: [] } });
  }

  console.log(apply ? 'Done.' : 'Dry run. Run again with --apply to create.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
