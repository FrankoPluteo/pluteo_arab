/**
 * Chunk load failures happen when a tab opened before a deploy asks for a JS/CSS chunk
 * that the new deploy no longer serves. Kept free of imports so lib/analytics.ts can use it.
 */

// Turbopack: Error("Failed to load chunk /_next/static/chunks/… from module …").
// Webpack: ChunkLoadError("Loading chunk 123 failed.") and "Loading CSS chunk 123 failed.".
const CHUNK_ERROR_MESSAGE = /Failed to load chunk|Loading (CSS )?chunk \S+ failed/i;

/** For an Error, or for PostHog's { type, value } entries in $exception_list. */
export function isChunkLoadError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const { name, message, type, value } = error as Record<string, unknown>;
  const errorName = name ?? type;
  const errorMessage = message ?? value;
  return (
    errorName === 'ChunkLoadError' ||
    (typeof errorMessage === 'string' && CHUNK_ERROR_MESSAGE.test(errorMessage))
  );
}
