import { NextResponse } from 'next/server';
import { getCatalog } from '@/lib/catalog';

/**
 * GET /api/products/resolve?param=… — the slug of the product with this slug or id, or null.
 * For middleware.ts, which answers unknown product addresses. Read from the cached catalog
 * (dropped on every admin edit), so made-up addresses don't wake the database.
 */
export async function GET(request: Request) {
  const param = new URL(request.url).searchParams.get('param') ?? '';
  try {
    const { products } = await getCatalog();
    const product = products.find((p) => p.slug === param) ?? products.find((p) => p.id === param);
    return NextResponse.json({ slug: product?.slug ?? null });
  } catch (error) {
    console.error('Product address lookup failed:', error);
    return NextResponse.json({ error: 'Lookup failed' }, { status: 503 });
  }
}
