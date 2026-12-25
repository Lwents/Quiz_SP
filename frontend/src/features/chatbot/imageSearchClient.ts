import { apiClient } from '../../shared/api/client';

export interface ChatImageCandidate {
  url: string;
  title?: string;
  sourceUrl?: string;
  sourceLabel?: string;
}

const TRUSTED_PREFIXES = [
  'https://upload.wikimedia.org/',
  'https://thumb.wikimedia.org/',
];

const NOISE_TOKENS = [
  'flag_of_',
  'coat_of_arms',
  'commons-logo',
  'wiki_letter',
  'question_book',
  'ambox',
  'disambig',
  'stub',
  'crystal_clear',
  'nuvola_',
];

const cache = new Map<string, ChatImageCandidate[]>();

export function isTrustedChatImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (trimmed.startsWith('/kho/') || trimmed.startsWith('/media/')) {
    return !trimmed.includes('..');
  }
  return TRUSTED_PREFIXES.some((prefix) => trimmed.startsWith(prefix));
}

function dedupKey(url: string): string {
  const base = url.split('?')[0] ?? url;
  return (base.split('/').pop() ?? base).toLowerCase();
}

function isNoisy(title: string, url: string): boolean {
  const hay = `${title.toLowerCase()} ${url.toLowerCase()}`;
  return NOISE_TOKENS.some((token) => hay.includes(token));
}

function cleanFileTitle(raw: string): string {
  const stripped = raw.startsWith('File:') ? raw.slice(5) : raw;
  const dot = stripped.lastIndexOf('.');
  const stem = dot > 0 ? stripped.slice(0, dot) : stripped;
  return stem.replace(/_/g, ' ').trim();
}

async function queryWikipediaCors(lang: 'en' | 'vi', query: string): Promise<ChatImageCandidate[]> {
  try {
    const params = new URLSearchParams({
      action: 'query',
      origin: '*',
      generator: 'search',
      gsrsearch: query,
      gsrlimit: '5',
      prop: 'pageimages|info',
      inprop: 'url',
      piprop: 'thumbnail',
      pithumbsize: '960',
      format: 'json',
    });
    const res = await fetch(`https://${lang}.wikipedia.org/w/api.php?${params.toString()}`);
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values((data?.query?.pages ?? {}) as Record<string, any>).sort(
      (a, b) => (a.index ?? 999) - (b.index ?? 999),
    );
    const label = lang === 'vi' ? 'Wikipedia (VI)' : 'Wikipedia';
    const hits: ChatImageCandidate[] = [];
    for (const page of pages) {
      const th = page?.thumbnail;
      const src = typeof th?.source === 'string' ? th.source : '';
      const width = Number(th?.width ?? 0);
      const height = Number(th?.height ?? 0);
      if (width < 180 || height < 120 || !isTrustedChatImageUrl(src)) continue;
      const title = typeof page?.title === 'string' ? page.title.trim() : '';
      if (!title || isNoisy(title, src)) continue;
      hits.push({
        url: src,
        title,
        sourceUrl: typeof page?.fullurl === 'string' && page.fullurl.startsWith('https://') ? page.fullurl : undefined,
        sourceLabel: label,
      });
    }
    return hits;
  } catch {
    return [];
  }
}

async function queryCommonsCors(query: string): Promise<ChatImageCandidate[]> {
  try {
    const params = new URLSearchParams({
      action: 'query',
      origin: '*',
      generator: 'search',
      gsrnamespace: '6',
      gsrsearch: query,
      gsrlimit: '8',
      prop: 'imageinfo',
      iiprop: 'url|mime|size',
      iiurlwidth: '960',
      format: 'json',
    });
    const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params.toString()}`);
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values((data?.query?.pages ?? {}) as Record<string, any>).sort(
      (a, b) => (a.index ?? 999) - (b.index ?? 999),
    );
    const allowedMimes = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'image/gif']);
    const hits: ChatImageCandidate[] = [];
    for (const page of pages) {
      const info = Array.isArray(page?.imageinfo) ? page.imageinfo[0] : null;
      if (!info || !allowedMimes.has(String(info.mime ?? ''))) continue;
      if (Number(info.width ?? 0) < 180 || Number(info.height ?? 0) < 120) continue;
      const src = String(info.thumburl || info.url || '');
      if (!isTrustedChatImageUrl(src)) continue;
      const title = cleanFileTitle(String(page?.title ?? ''));
      if (!title || isNoisy(title, src)) continue;
      hits.push({
        url: src,
        title,
        sourceUrl: typeof info.descriptionurl === 'string' && info.descriptionurl.startsWith('https://')
          ? info.descriptionurl
          : undefined,
        sourceLabel: 'Wikimedia Commons',
      });
    }
    return hits;
  } catch {
    return [];
  }
}

async function fallbackWikimediaSearch(query: string, limit: number): Promise<ChatImageCandidate[]> {
  const hasNonAscii = Array.from(query).some((ch) => ch.charCodeAt(0) > 127);
  const [primaryWiki, commons, secondaryWiki] = hasNonAscii
    ? await Promise.all([
        queryWikipediaCors('vi', query),
        queryCommonsCors(query),
        queryWikipediaCors('en', query),
      ])
    : [...(await Promise.all([queryWikipediaCors('en', query), queryCommonsCors(query)])), []];

  const seen = new Set<string>();
  const merged: ChatImageCandidate[] = [];
  for (const hit of [...primaryWiki.slice(0, 2), ...commons, ...secondaryWiki]) {
    const key = dedupKey(hit.url);
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(hit);
      if (merged.length >= limit) break;
    }
  }
  return merged;
}

/** Searches verified Wikimedia/Wikipedia educational images via backend first, with seamless CORS fallback. */
export async function fetchVerifiedImages(rawQuery: string, limit = 4): Promise<ChatImageCandidate[]> {
  const query = rawQuery.replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!query) return [];
  const cacheKey = `${query.toLowerCase()}::${limit}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  let items: ChatImageCandidate[] = [];
  try {
    const res = await apiClient.get<{ items?: ChatImageCandidate[] }>('/ai/image-search', {
      params: { q: query, limit },
      timeout: 8000,
    });
    if (Array.isArray(res.data?.items)) {
      items = res.data.items.filter((item) => item && typeof item.url === 'string' && isTrustedChatImageUrl(item.url));
    }
  } catch {
    // Fallback to Wikimedia public CORS API if backend endpoint is unavailable (e.g., older upstream).
  }

  if (items.length === 0) {
    items = await fallbackWikimediaSearch(query, limit);
  }
  if (items.length > 0) {
    cache.set(cacheKey, items);
  }
  return items;
}
