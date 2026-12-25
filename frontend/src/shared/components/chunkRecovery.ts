const RELOAD_STAMP_KEY = 'lwent_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 15_000;

/** Detects Vite/ESM dynamic-import failures caused by a fresh deploy replacing old hashed chunks. */
export function isChunkLoadError(error: unknown): boolean {
  const text = error instanceof Error
    ? `${error.name} ${error.message}`
    : typeof error === 'string'
      ? error
      : '';
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk|ChunkLoadError|Unable to preload CSS|Expected a JavaScript-or-Wasm module script/i.test(text);
}

/** Reloads the page at most once per cooldown window so stale deployments self-heal without reload loops. */
export function reloadForStaleChunk(): boolean {
  try {
    const now = Date.now();
    const last = Number(sessionStorage.getItem(RELOAD_STAMP_KEY) || '0');
    if (Number.isFinite(last) && now - last < RELOAD_COOLDOWN_MS) {
      return false;
    }
    sessionStorage.setItem(RELOAD_STAMP_KEY, String(now));
  } catch {
    // Private browsing or blocked storage: still attempt a reload once.
  }
  window.location.reload();
  return true;
}
