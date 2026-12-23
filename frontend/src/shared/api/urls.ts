/** Use the frontend's proxy by default, including when opened from a phone. */
export const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

/** Resolve Quiz_SP uploads against the active API, leaving third-party URLs intact. */
export function resolveMediaUrl(value: string): string {
  try {
    const url = new URL(value, window.location.origin);
    if (!/^https?:$/.test(url.protocol)) return '';
    const isLoopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    // Older imports stored the production host, sometimes with the former /quiz mount.
    const isLwent = url.hostname === 'lwent.cloud' || url.hostname === 'www.lwent.cloud';
    const isQuestionImage = /^\/(?:quiz\/)?media\/question-images\//.test(url.pathname);
    const localMedia = (isLoopback || value.startsWith('/media/')) && url.pathname.startsWith('/media/');
    if (localMedia || (isQuestionImage && (isLwent || isLoopback || value.startsWith('/quiz/media/')))) {
      const api = new URL(API_BASE_URL, window.location.origin);
      const prefix = api.pathname.replace(/\/api\/v1\/?$/, '').replace(/\/$/, '');
      const path = url.pathname.replace(/^\/quiz\/media\//, '/media/');
      return `${api.origin}${prefix}${path}${url.search}${url.hash}`;
    }
    return url.href;
  } catch {
    return '';
  }
}
