import { Pool } from '@neondatabase/serverless';
import { PrismaNeon } from '@prisma/adapter-neon';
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

const CONNECT_TIMEOUT_MS = 15_000;

/**
 * Prisma talks to Neon through Neon's serverless driver (WebSockets) instead of its own TCP
 * pool. Each connection is opened when a query needs it and closed after 10 idle seconds, so
 * no pooled connection is still open when Neon suspends, to fail on the next query with
 * "Server has closed the connection" (P1017). Interactive transactions work as before.
 *
 * Same DATABASE_URL (pooled or direct). DATABASE_DRIVER=tcp switches back to Prisma's own
 * TCP connection without a code change, as does a runtime without a global WebSocket
 * (Node < 22).
 */
function createPrismaClient(): PrismaClient {
  const connectionString = process.env.DATABASE_URL;
  const useNeonDriver =
    process.env.DATABASE_DRIVER !== 'tcp' && Boolean(connectionString) && typeof WebSocket !== 'undefined';

  if (!useNeonDriver) {
    return new PrismaClient({ datasourceUrl: databaseUrl() });
  }

  const pool = new Pool({
    connectionString,
    // Prisma's TCP pool had 5 connections per instance; keep the same ceiling on Neon.
    max: 5,
    connectionTimeoutMillis: CONNECT_TIMEOUT_MS,
    idleTimeoutMillis: 10_000,
  });
  // A connection dropped while idle in the pool (Neon suspending) must not crash the
  // process; the pool discards it and the next query opens a new one.
  pool.on('error', (error) => console.warn('[db] idle connection closed:', error.message));

  return new PrismaClient({ adapter: new PrismaNeon(pool) });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;

// P1001: can't reach the server (Neon still waking up). P2024: timed out waiting for a
// free connection from the pool. Both fail before anything is written, so the whole
// operation (a transaction included) can safely run again.
const TRANSIENT_DB_CODES = new Set(['P1001', 'P2024']);
// P1017: the server closed the connection. Mostly a pooled connection that Neon dropped
// while suspending, found dead by the next query, before anything ran. It can also happen
// after a COMMIT was sent but before its answer came back, so a write that isn't safe to
// apply twice opts out (withDbRetry's `retryClosedConnection: false`).
const CLOSED_CONNECTION_CODE = 'P1017';
const DB_RETRY_DELAYS_MS = [500, 1500];

function isTransientDbError(error: unknown, retryClosedConnection: boolean): boolean {
  const e = error as { code?: unknown; errorCode?: unknown; message?: unknown } | null;
  const code = e?.code ?? e?.errorCode;
  if (typeof code === 'string' && TRANSIENT_DB_CODES.has(code)) return true;
  if (retryClosedConnection && code === CLOSED_CONNECTION_CODE) return true;
  const message = typeof e?.message === 'string' ? e.message : '';
  return (
    message.includes("Can't reach database server") ||
    message.includes('Timed out fetching a new connection from the connection pool') ||
    (retryClosedConnection && message.includes('Server has closed the connection'))
  );
}

/**
 * Runs `fn`, retrying it twice (after 0.5 s, then 1.5 s) on a cold start, a pool timeout or
 * a closed connection. Pass `retryClosedConnection: false` for a write that must not run
 * twice (see P1017 above).
 */
export async function withDbRetry<T>(
  fn: () => Promise<T>,
  label = 'db',
  { retryClosedConnection = true }: { retryClosedConnection?: boolean } = {}
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (error) {
      const delay = DB_RETRY_DELAYS_MS[attempt];
      if (delay === undefined || !isTransientDbError(error, retryClosedConnection)) throw error;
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
