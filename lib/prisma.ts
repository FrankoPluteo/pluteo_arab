import { PrismaClient } from '@prisma/client';
import { SHOW_REVIEWS } from '@/lib/reviews';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Neon's free tier suspends the database after 5 idle minutes, and waking it can take
 * longer than Prisma's default 5 s connect timeout ("Can't reach database server").
 * Give the first connection 15 s unless the URL already sets its own timeout.
 */
function databaseUrl(): string | undefined {
  const raw = process.env.DATABASE_URL;
  if (!raw) return undefined;
  try {
    const url = new URL(raw);
    if (!url.searchParams.has('connect_timeout')) url.searchParams.set('connect_timeout', '15');
    return url.toString();
  } catch {
    return raw;
  }
}

export const prisma = globalForPrisma.prisma ?? new PrismaClient({ datasourceUrl: databaseUrl() });

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

// P1001: can't reach the server (Neon still waking up). P2024: timed out waiting for a
// free connection from the pool. Both fail before anything is written, so the whole
// operation (a transaction included) can safely run again.
const TRANSIENT_DB_CODES = new Set(['P1001', 'P2024']);
const DB_RETRY_DELAYS_MS = [500, 1500];

function isTransientDbError(error: unknown): boolean {
  const e = error as { code?: unknown; errorCode?: unknown; message?: unknown } | null;
  const code = e?.code ?? e?.errorCode;
  if (typeof code === 'string' && TRANSIENT_DB_CODES.has(code)) return true;
  const message = typeof e?.message === 'string' ? e.message : '';
  return (
    message.includes("Can't reach database server") ||
    message.includes('Timed out fetching a new connection from the connection pool')
  );
}

/** Runs `fn`, retrying it twice (after 0.5 s, then 1.5 s) on a cold-start or pool timeout. */
export async function withDbRetry<T>(fn: () => Promise<T>, label = 'db'): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (error) {
      const delay = DB_RETRY_DELAYS_MS[attempt];
      if (delay === undefined || !isTransientDbError(error)) throw error;
      console.warn(`[${label}] transient database error, retry ${attempt + 1} in ${delay} ms`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

export async function withReviewAggregates<T extends { id: string }>(products: T[]) {
  // With reviews switched off every product reads as unrated, so no card shows stars.
  if (products.length === 0 || !SHOW_REVIEWS) {
    return products.map((p) => ({ ...p, reviewCount: 0, averageRating: 0 }));
  }

  const ids = products.map((p) => p.id);
  const aggregates = await prisma.review.groupBy({
    by: ['productId'],
    where: { productId: { in: ids } },
    _avg: { rating: true },
    _count: { rating: true },
  });

  const map = new Map(aggregates.map((a) => [a.productId, a]));

  return products.map((p) => ({
    ...p,
    averageRating: map.get(p.id)?._avg.rating ?? 0,
    reviewCount: map.get(p.id)?._count.rating ?? 0,
  }));
}
