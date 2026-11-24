'use client';

import { captureError, type AnalyticsProps } from '@/lib/analytics';
import { isChunkLoadError } from '@/lib/chunkError';

export { isChunkLoadError };

/**
 * After a deploy, an open tab can ask for chunks that no longer exist (lib/chunkError.ts).
 * A full page load fetches the current build, so the page reloads itself once. The
 * sessionStorage flag then stays set for the rest of the tab's session: a chunk that fails
 * again after the reload shows the error page instead of looping.
 */
const RELOAD_FLAG_KEY = 'pluteo-chunk-reload';

/** Sets the flag if it wasn't set yet. Without sessionStorage it never allows a reload. */
function claimReload(): boolean {
  try {
    if (sessionStorage.getItem(RELOAD_FLAG_KEY)) return false;
    sessionStorage.setItem(RELOAD_FLAG_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

/**
 * Reports a chunk load error with auto_reloaded (true when this call reloads the page) and
 * reloads once. Returns whether it reloaded. The report goes first: PostHog sends what is
 * queued when the page unloads.
 */
export function handleChunkLoadError(error: unknown, properties?: AnalyticsProps): boolean {
  const reload = claimReload();
  captureError(error, { ...properties, auto_reloaded: reload });
  if (reload) window.location.reload();
  return reload;
}
