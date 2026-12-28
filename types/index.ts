export interface Product {
  id: string;
  /** The product's address, /products/<slug> (lib/slug.ts). */
  slug: string;
  name: string;
  brandId: string;
  brand: Brand;
  size: number;
  price: number;
  images: string[];
  concentration: string;
  gender: string;
  description: string;
  descriptionHr?: string | null;
  discountAmount: number;
  isFeatured: boolean;
  isBestSeller: boolean;
  isSpotlight: boolean;
  isGiftMen: boolean;
  isGiftWomen: boolean;
  stock: number;
  fragranceProfiles: string[];
  fragranceProfilesHr?: string[];
  topNotes: string[];
  topNotesHr?: string[];
  heartNotes: string[];
  heartNotesHr?: string[];
  baseNotes: string[];
  baseNotesHr?: string[];
  /** The original perfume this one is inspired by; null for an original scent. */
  inspiration?: string | null;
  /** Seasons the scent suits best: SPRING, SUMMER, AUTUMN, WINTER (see lib/seasons.ts). */
  season?: string[];
  /** How long the scent lasts, 1–100; null when not rated yet. */
  duration?: number | null;
  /** How far the scent projects, 1–100; null when not rated yet. */
  projection?: number | null;
  reviewCount?: number;
  averageRating?: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface Brand {
  id: string;
  name: string;
  description: string | null;
  websiteUrl: string | null;
  logoUrl: string | null;
}

/**
 * What a product card shows and the cart keeps of a product (lib/cardProduct.ts). Listings
 * send only this to the browser instead of the whole product (descriptions, notes...),
 * which made the page's inline data and hydration heavier than the cards need.
 */
export type CardProduct = Pick<
  Product,
  'id' | 'slug' | 'name' | 'size' | 'price' | 'images' | 'concentration' | 'discountAmount' | 'stock' | 'reviewCount' | 'averageRating'
> & {
  brand: Pick<Brand, 'name' | 'logoUrl'>;
};

export interface CartItem {
  /** A full Product (product page) or a card's CardProduct; the cart reads only CardProduct fields. */
  product: CardProduct;
  quantity: number;
}
