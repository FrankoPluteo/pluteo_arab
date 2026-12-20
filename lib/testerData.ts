import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getCatalog } from '@/lib/catalog';
import {
  DISCOVERY_SET_MINIMAX_SKU,
  MAX_EXTRA_QUANTITY,
  TESTER_MINIMAX_SKU,
  TESTER_SET_MINIMAX_SKU,
  TESTER_SIZE_ML,
  testerPrice,
  type ExtraOrderLine,
  type PublicTesterSet,
  type TesterOption,
  type TesterPick,
  type TesterSetKind,
  type TesterSetPage,
} from '@/lib/testers';
import { giftCardOrderLine, isGiftCardAmount } from '@/lib/giftCards';

/** Database side of testers and tester sets. Server only. */

export interface TesterSettingsData {
  /** Off: everything tester related shows "coming soon" and checkout refuses it. */
  isLive: boolean;
  bottleImage: string | null;
  recommendedIds: string[];
  disabledIds: string[];
}

const SETTINGS_ID = 'default';

export async function getTesterSettings(): Promise<TesterSettingsData> {
  const row = await prisma.testerSettings.findUnique({ where: { id: SETTINGS_ID } });
  return {
    isLive: row?.isLive ?? false,
    bottleImage: row?.bottleImage ?? null,
    recommendedIds: row?.recommendedIds ?? [],
    disabledIds: row?.disabledIds ?? [],
  };
}

export async function saveTesterSettings(data: Partial<TesterSettingsData>) {
  return prisma.testerSettings.upsert({
    where: { id: SETTINGS_ID },
    update: data,
    create: { id: SETTINGS_ID, recommendedIds: [], disabledIds: [], ...data },
  });
}

export function isTesterOffered(productId: string, settings: TesterSettingsData): boolean {
  return !settings.disabledIds.includes(productId);
}

/** Every perfume that offers a tester, in shop order (from the cached catalog). */
export async function getTesterOptions(settings?: TesterSettingsData): Promise<TesterOption[]> {
  const [{ products }, s] = await Promise.all([getCatalog(), settings ?? getTesterSettings()]);
  return products
    .filter((p) => isTesterOffered(p.id, s))
    .map((p) => ({
      id: p.id,
      name: p.name,
      brandName: p.brand.name,
      image: p.images[0] ?? null,
      price: testerPrice(p),
      gender: p.gender,
    }));
}

function toPick(p: { id: string; name: string; brandName: string; image: string | null }): TesterPick {
  return { id: p.id, name: p.name, brandName: p.brandName, image: p.image };
}

/** Active sets of one page, in admin order, with a fixed set's contents filled in. */
export async function getPublicSets(page: TesterSetPage): Promise<PublicTesterSet[]> {
  const [sets, { products }] = await Promise.all([
    prisma.testerSet.findMany({
      where: { page, isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    }),
    getCatalog(),
  ]);
  const byId = new Map(products.map((p) => [p.id, p]));

  return sets.map((set) => ({
    id: set.id,
    slug: set.slug,
    page: set.page as TesterSetPage,
    kind: set.kind as TesterSetKind,
    name: set.name,
    nameHr: set.nameHr,
    description: set.description,
    descriptionHr: set.descriptionHr,
    images: set.images,
    price: set.price,
    slotCount: set.slotCount,
    contents:
      set.kind === 'fixed'
        ? set.productIds.flatMap((id) => {
            const p = byId.get(id);
            return p ? [toPick({ id: p.id, name: p.name, brandName: p.brand.name, image: p.images[0] ?? null })] : [];
          })
        : [],
  }));
}

/** Tester pages, set pages and product pages show tester data: refresh them after an admin edit. */
export function revalidateTesterPages() {
  revalidatePath('/testeri');
  revalidatePath('/setovi');
  revalidatePath('/products/[id]', 'page');
}

// ─── Checkout ────────────────────────────────────────────────────────────────

/** What the browser sends for one tester or set line. Nothing else from it is trusted. */
interface RawExtra {
  type?: unknown;
  productId?: unknown;
  setId?: unknown;
  picks?: unknown;
  quantity?: unknown;
  /** Gift cards: the card's amount (lib/giftCards.ts GIFT_CARD_AMOUNTS). */
  amount?: unknown;
}

export interface PricedExtras {
  lines: ExtraOrderLine[];
  /** One message per line that can't be sold as sent (gone, switched off, wrong picks). */
  problems: string[];
}

function pickIds(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const ids = value.map((v) => (typeof v === 'string' ? v : (v as { id?: unknown })?.id));
  return ids.every((id): id is string => typeof id === 'string') ? ids : null;
}

/**
 * Prices the cart's testers, sets and gift cards: the tester price from the bottle, a set's
 * price and (fixed and mystery) contents from the set, a choice set's picks checked one by
 * one, and a gift card at its amount. Lines that fail are left out and named in `problems`.
 */
export async function priceExtras(raw: unknown): Promise<PricedExtras> {
  const lines: ExtraOrderLine[] = [];
  const problems: string[] = [];
  if (raw == null) return { lines, problems };
  if (!Array.isArray(raw)) return { lines, problems: ['Invalid tester lines.'] };

  // Gift cards first: they don't depend on the testers' live switch below.
  for (const e of raw as RawExtra[]) {
    if (e?.type !== 'giftcard') continue;
    const quantity = e.quantity;
    if (!isGiftCardAmount(e.amount)) {
      problems.push('This gift card is not available.');
    } else if (!Number.isInteger(quantity) || (quantity as number) < 1 || (quantity as number) > MAX_EXTRA_QUANTITY) {
      problems.push('Invalid quantity.');
    } else {
      lines.push(giftCardOrderLine(e.amount, quantity as number));
    }
  }

  const extras = (raw as RawExtra[]).filter((e) => e?.type !== 'giftcard');
  if (extras.length === 0) return { lines, problems };
  const settings = await getTesterSettings();
  if (!settings.isLive && extras.length > 0) {
    return { lines, problems: ['Testers and sets are not available yet.'] };
  }

  const setIds = [...new Set(extras.flatMap((e) => (typeof e?.setId === 'string' ? [e.setId] : [])))];
  const sets = setIds.length ? await prisma.testerSet.findMany({ where: { id: { in: setIds } } }) : [];
  const setById = new Map(sets.map((s) => [s.id, s]));

  const productIds = new Set<string>();
  for (const e of extras) {
    if (typeof e?.productId === 'string') productIds.add(e.productId);
    for (const id of pickIds(e?.picks) ?? []) productIds.add(id);
  }
  for (const s of sets) for (const id of s.productIds) productIds.add(id);
  const products = productIds.size
    ? await prisma.product.findMany({ where: { id: { in: [...productIds] } }, include: { brand: true } })
    : [];
  const productById = new Map(products.map((p) => [p.id, p]));

  for (const e of extras) {
    const quantity = e?.quantity;
    if (!Number.isInteger(quantity) || (quantity as number) < 1 || (quantity as number) > MAX_EXTRA_QUANTITY) {
      problems.push('Invalid quantity.');
      continue;
    }
    const qty = quantity as number;

    if (e.type === 'tester') {
      const p = typeof e.productId === 'string' ? productById.get(e.productId) : undefined;
      if (!p || !isTesterOffered(p.id, settings)) {
        problems.push(p ? `Tester "${p.name}" is no longer available.` : 'A tester is no longer available.');
        continue;
      }
      lines.push({
        type: 'tester',
        label: `Tester ${TESTER_SIZE_ML} ml – ${p.brand.name} ${p.name}`,
        quantity: qty,
        unitPrice: testerPrice(p),
        sku: TESTER_MINIMAX_SKU,
        product: { id: p.id, name: p.name, brandName: p.brand.name, concentration: p.concentration },
      });
      continue;
    }

    if (e.type === 'set') {
      const set = typeof e.setId === 'string' ? setById.get(e.setId) : undefined;
      if (!set || !set.isActive) {
        problems.push(set ? `"${set.nameHr || set.name}" is no longer available.` : 'A set is no longer available.');
        continue;
      }

      let ids: string[];
      if (set.kind === 'choice') {
        const picked = pickIds(e.picks);
        const valid =
          picked &&
          picked.length === set.slotCount &&
          new Set(picked).size === picked.length &&
          picked.every((id) => productById.has(id) && isTesterOffered(id, settings));
        if (!valid) {
          problems.push(`"${set.nameHr || set.name}": please choose ${set.slotCount} different perfumes again.`);
          continue;
        }
        ids = picked;
      } else {
        // We choose: the contents come from the set itself, never from the browser.
        ids = set.productIds.filter((id) => productById.has(id));
      }

      lines.push({
        type: 'set',
        label: set.nameHr || set.name,
        quantity: qty,
        unitPrice: set.price,
        sku: set.page === 'discovery' ? DISCOVERY_SET_MINIMAX_SKU : TESTER_SET_MINIMAX_SKU,
        set: { id: set.id, slug: set.slug, kind: set.kind as TesterSetKind, name: set.name, nameHr: set.nameHr },
        picks: ids.map((id) => {
          const p = productById.get(id)!;
          return { id: p.id, name: p.name, brandName: p.brand.name };
        }),
      });
      continue;
    }

    problems.push('Invalid tester line.');
  }

  return { lines, problems };
}

/** Stripe line items for priced tester, set and gift card lines (and a free promo set, at 0). */
export function extraStripeLineItems(lines: ExtraOrderLine[]) {
  return lines.map((line) => {
    const showPicks = line.type === 'set' && line.set?.kind !== 'mystery' && (line.picks?.length ?? 0) > 0;
    const description =
      line.type === 'giftcard'
        ? 'Kod stiže e-poštom nakon plaćanja'
        : line.type === 'tester'
        ? `${line.product?.concentration ?? ''} - ${TESTER_SIZE_ML}ml`.replace(/^ - /, '')
        : showPicks
          ? line.picks!.map((p) => `${p.brandName} ${p.name}`).join(', ')
          : '';
    return {
      price_data: {
        currency: 'eur',
        product_data: {
          name: line.label,
          // Stripe caps descriptions; a 5-perfume list fits comfortably.
          ...(description ? { description: description.slice(0, 480) } : {}),
        },
        unit_amount: Math.round(line.unitPrice * 100),
      },
      quantity: line.quantity,
    };
  });
}
