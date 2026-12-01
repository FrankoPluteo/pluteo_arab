import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { revalidateTesterPages } from '@/lib/testerData';
import { parseTesterSetInput, slugify } from '@/lib/testerSetInput';

// POST /api/admin/tester-sets — a new set, switched off until it has a price (and contents).
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const input = parseTesterSetInput({ page: 'discovery', kind: 'fixed', ...body });
    if (typeof input === 'string') return NextResponse.json({ error: input }, { status: 400 });
    if (!input.name) return NextResponse.json({ error: 'The name is required.' }, { status: 400 });

    // A free slug: "za-njega", then "za-njega-2", ...
    const base = slugify(input.nameHr || input.name);
    const taken = new Set(
      (await prisma.testerSet.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map(
        (s) => s.slug
      )
    );
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;

    const { _max } = await prisma.testerSet.aggregate({ _max: { sortOrder: true } });
    const set = await prisma.testerSet.create({
      data: {
        slug,
        page: input.page!,
        kind: input.kind!,
        name: input.name,
        nameHr: input.nameHr ?? null,
        description: input.description ?? '',
        descriptionHr: input.descriptionHr ?? null,
        images: input.images ?? [],
        price: input.price ?? 0,
        slotCount: input.slotCount ?? (input.page === 'testers' ? 3 : 5),
        productIds: input.productIds ?? [],
        isActive: false,
        sortOrder: input.sortOrder ?? (_max.sortOrder ?? 0) + 1,
      },
    });

    revalidateTesterPages();
    return NextResponse.json(set, { status: 201 });
  } catch (error) {
    console.error('Admin tester set POST error:', error);
    return NextResponse.json({ error: 'Failed to create the set.' }, { status: 500 });
  }
}
