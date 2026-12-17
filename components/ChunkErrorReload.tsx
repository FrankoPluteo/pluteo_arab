'use client';

import { useEffect } from 'react';
import { handleChunkLoadError, isChunkLoadError } from '@/lib/chunkReload';

/**
 * Catches chunk load errors that no error boundary sees: a failed dynamic import()
 * (unhandled rejection) or a chunk that throws outside React rendering. Errors thrown while
 * rendering go to app/error.tsx or app/global-error.tsx, which do the same.
 */
export default function ChunkErrorReload() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      if (isChunkLoadError(event.error)) handleChunkLoadError(event.error, { source: 'window_error' });
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      if (isChunkLoadError(event.reason)) handleChunkLoadError(event.reason, { source: 'unhandled_rejection' });
    };
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  return null;
}
