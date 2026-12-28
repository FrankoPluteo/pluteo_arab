import type { CardProduct } from '@/types';

type CardSource = {
  id: string;
  slug: string;
  name: string;
  size: number;
  price: number;
  images: string[];
  concentration: string;
  discountAmount: number;
  stock: number;
  reviewCount?: number;
  averageRating?: number;
  brand: { name: string; logoUrl: string | null };
};

/**
 * Only what a product card shows (and the cart keeps when the card adds it), for lists of
 * cards sent to the browser: home rows, listings, gift pages, "similar scents". Searching,
 * filtering and sorting run on the server on the full products before this.
 */
export function toCardProduct(product: CardSource): CardProduct {
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    size: product.size,
    price: product.price,
    // The card and the cart show only the first photo
    images: product.images.slice(0, 1),
    concentration: product.concentration,
    discountAmount: product.discountAmount,
    stock: product.stock,
    reviewCount: product.reviewCount ?? 0,
    averageRating: product.averageRating ?? 0,
    brand: { name: product.brand.name, logoUrl: product.brand.logoUrl },
  };
}
