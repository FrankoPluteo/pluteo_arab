/** Validates admin edits to a tester set (POST/PATCH /api/admin/tester-sets). Server only. */

const KINDS = ['fixed', 'mystery', 'choice'] as const;
const PAGES = ['testers', 'discovery'] as const;
const MAX_IMAGES = 8;
const MAX_SLOTS = 10;

export interface TesterSetInput {
  page?: string;
  kind?: string;
  name?: string;
  nameHr?: string | null;
  description?: string;
  descriptionHr?: string | null;
  images?: string[];
  price?: number;
  slotCount?: number;
  productIds?: string[];
  isActive?: boolean;
  sortOrder?: number;
}

/** "Za njega" → "za-njega", "Mystery Set!" → "mystery-set". */
export function slugify(value: string): string {
  return (
    value
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/gi, 'd')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'set'
  );
}

/** The fields present in `body`, checked. Returns an error message instead when one is wrong. */
export function parseTesterSetInput(body: Record<string, unknown>): TesterSetInput | string {
  const out: TesterSetInput = {};
  const optionalText = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

  if ('page' in body) {
    if (!PAGES.includes(body.page as (typeof PAGES)[number])) return 'Invalid page.';
    out.page = body.page as string;
  }
  if ('kind' in body) {
    if (!KINDS.includes(body.kind as (typeof KINDS)[number])) return 'Invalid set type.';
    out.kind = body.kind as string;
  }
  if ('name' in body) {
    if (typeof body.name !== 'string' || !body.name.trim()) return 'The name is required.';
    out.name = body.name.trim().slice(0, 120);
  }
  if ('nameHr' in body) out.nameHr = optionalText(body.nameHr)?.slice(0, 120) ?? null;
  if ('description' in body) {
    out.description = typeof body.description === 'string' ? body.description.trim().slice(0, 4000) : '';
  }
  if ('descriptionHr' in body) out.descriptionHr = optionalText(body.descriptionHr)?.slice(0, 4000) ?? null;
  if ('images' in body) {
    const images = body.images;
    if (
      !Array.isArray(images) ||
      images.length > MAX_IMAGES ||
      !images.every((u) => typeof u === 'string' && /^https:\/\/\S+$/.test(u))
    ) {
      return `Photos must be up to ${MAX_IMAGES} https:// links.`;
    }
    out.images = images as string[];
  }
  if ('price' in body) {
    const price = Number(body.price);
    if (!Number.isFinite(price) || price < 0 || price > 1000) return 'Invalid price.';
    out.price = Math.round(price * 100) / 100;
  }
  if ('slotCount' in body) {
    const n = Number(body.slotCount);
    if (!Number.isInteger(n) || n < 1 || n > MAX_SLOTS) return `Number of testers must be 1–${MAX_SLOTS}.`;
    out.slotCount = n;
  }
  if ('productIds' in body) {
    const ids = body.productIds;
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string' && id.length > 0)) {
      return 'Invalid perfume list.';
    }
    out.productIds = [...new Set(ids as string[])].slice(0, MAX_SLOTS);
  }
  if ('isActive' in body) out.isActive = body.isActive === true;
  if ('sortOrder' in body) {
    const n = Number(body.sortOrder);
    if (!Number.isInteger(n)) return 'Invalid position.';
    out.sortOrder = n;
  }
  return out;
}

/** A set can go live only when it can be sold as shown. Null when it can. */
export function activationProblem(set: { price: number; kind: string; productIds: string[]; slotCount: number }): string | null {
  if (set.price <= 0) return 'Set a price before switching the set on.';
  if (set.kind === 'fixed' && set.productIds.length === 0) return 'Choose the perfumes in this set before switching it on.';
  return null;
}
