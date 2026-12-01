import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { SHOP_ORDER } from '@/lib/productOrder';
import { getTesterSettings, revalidateTesterPages, saveTesterSettings } from '@/lib/testerData';
import { testerPrice } from '@/lib/testers';

/** Admin → Testers. Behind the admin login (middleware.ts). */

const MAX_RECOMMENDED = 5;

// GET: settings, every set (active or not) and the perfumes to choose from.
export async function GET() {
  try {
    const [settings, sets, products] = await Promise.all([
      getTesterSettings(),
      prisma.testerSet.findMany({ orderBy: [{ page: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }] }),
      prisma.product.findMany({ include: { brand: true }, orderBy: SHOP_ORDER }),
    ]);

    return NextResponse.json({
      settings,
      sets,
      products: products.map((p) => ({
        id: p.id,
        name: p.name,
        brandName: p.brand.name,
        price: p.price,
        stock: p.stock,
        gender: p.gender,
        image: p.images[0] ?? null,
        testerPrice: testerPrice(p),
      })),
    });
  } catch (error) {
    console.error('Admin testers GET error:', error);
    return NextResponse.json({ error: 'Failed to load testers.' }, { status: 500 });
  }
}

function isIdList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string' && v.length > 0 && v.length < 100);
}

// PUT: any of bottleImage, recommendedIds, disabledIds.
export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const data: { isLive?: boolean; bottleImage?: string | null; recommendedIds?: string[]; disabledIds?: string[] } = {};

    if ('isLive' in body) data.isLive = body.isLive === true;

    if ('bottleImage' in body) {
      const url = typeof body.bottleImage === 'string' ? body.bottleImage.trim() : '';
      if (url && !/^https:\/\/\S+$/.test(url)) {
        return NextResponse.json({ error: 'The tester photo must be an https:// link.' }, { status: 400 });
      }
      data.bottleImage = url || null;
    }
    if ('recommendedIds' in body) {
      if (!isIdList(body.recommendedIds)) {
        return NextResponse.json({ error: 'Invalid recommended testers.' }, { status: 400 });
      }
      data.recommendedIds = [...new Set<string>(body.recommendedIds)].slice(0, MAX_RECOMMENDED);
    }
    if ('disabledIds' in body) {
      if (!isIdList(body.disabledIds)) {
        return NextResponse.json({ error: 'Invalid tester list.' }, { status: 400 });
      }
      data.disabledIds = [...new Set<string>(body.disabledIds)];
    }

    const saved = await saveTesterSettings(data);
    revalidateTesterPages();
    return NextResponse.json({
      settings: { isLive: saved.isLive, bottleImage: saved.bottleImage, recommendedIds: saved.recommendedIds, disabledIds: saved.disabledIds },
    });
  } catch (error) {
    console.error('Admin testers PUT error:', error);
    return NextResponse.json({ error: 'Failed to save.' }, { status: 500 });
  }
}
