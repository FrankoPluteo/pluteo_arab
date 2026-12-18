import { NextResponse } from 'next/server';
import { getCatalog, searchSuggestions } from '@/lib/catalog';
import { toCardProduct } from '@/lib/cardProduct';

const COUNT = 6;

/**
 * GET /api/products/bestsellers — up to 6 perfumes in stock, bestsellers first (the same
 * picks as an empty search), as card data. Shown on an empty cart that already holds a
 * code, e.g. after a newsletter link to /cart?promo=… with no product in it.
 *
 * Read from the cached catalog, so it doesn't open a database connection while the cache
 * is warm. Stock shown here can lag; add to cart reserves it live.
 */
export async function GET() {
  try {
    const { products } = await getCatalog();
    return NextResponse.json(searchSuggestions(products, COUNT).map(toCardProduct));
  } catch (error) {
    console.error('Bestsellers read failed:', error);
    // The cart still works without suggestions: the browser just doesn't show them.
    return NextResponse.json([], { status: 503 });
  }
}
