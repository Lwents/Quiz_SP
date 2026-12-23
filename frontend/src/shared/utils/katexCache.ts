import katex, { type KatexOptions } from 'katex';

const MAX_CACHE = 800;
const htmlCache = new Map<string, string>();
const strictCache = new Map<string, string | null>();

function putBounded<V>(map: Map<string, V>, key: string, value: V) {
  if (map.size >= MAX_CACHE) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
  map.set(key, value);
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

const DEFAULT_OPTIONS: KatexOptions = {
  throwOnError: false,
  trust: false,
  maxExpand: 100,
  maxSize: 12,
};

/** Render LaTeX to HTML with in-memory caching so re-renders skip repeated KaTeX parsing. */
export function renderKatexCached(formula: string, options?: KatexOptions): string {
  const displayMode = Boolean(options?.displayMode);
  const strict = options?.strict ?? 'warn';
  const output = options?.output ?? 'htmlAndMathml';
  const key = `${displayMode ? 'D' : 'I'}:${String(strict)}:${output}:${formula}`;
  const hit = htmlCache.get(key);
  if (hit !== undefined) return hit;
  let rendered: string;
  try {
    rendered = katex.renderToString(formula, { ...DEFAULT_OPTIONS, ...options });
  } catch {
    rendered = escapeHtml(formula);
  }
  putBounded(htmlCache, key, rendered);
  return rendered;
}

/** Render LaTeX strictly (returns null if invalid), cached in memory. */
export function renderKatexStrictCached(formula: string, options?: KatexOptions): string | null {
  const displayMode = Boolean(options?.displayMode);
  const output = options?.output ?? 'htmlAndMathml';
  const key = `${displayMode ? 'D' : 'I'}:${output}:${formula}`;
  if (strictCache.has(key)) return strictCache.get(key) ?? null;
  try {
    const html = katex.renderToString(formula, {
      ...DEFAULT_OPTIONS,
      ...options,
      throwOnError: true,
    });
    putBounded(strictCache, key, html);
    return html;
  } catch {
    putBounded(strictCache, key, null);
    return null;
  }
}
