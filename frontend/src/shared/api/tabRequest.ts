import type { User } from '../types';
import { useAuthStore } from '../stores/authStore';

const CACHE_TTL_MS = 10 * 60 * 1000;

/** Start a read on touch, hand it to the next mount once, and keep a short per-user warm cache
 * (persisted in sessionStorage when storageKey is set) so F5 and tab returns render on frame 0
 * without skeleton flashes while refreshing silently in the background. */
export function tabRequest<T>(read: () => Promise<T>, storageKey?: string) {
  let next: { user: User; promise: Promise<T> } | undefined;
  let warm: { userId: string; data: T; at: number } | undefined;

  const fullKey = storageKey ? `tab_cache_v1:${storageKey}` : null;
  const currentUserId = () => useAuthStore.getState().user?.id;

  const saveWarm = (entry: { userId: string; data: T; at: number }) => {
    warm = entry;
    if (!fullKey) return;
    try {
      sessionStorage.setItem(fullKey, JSON.stringify(entry));
    } catch {
      // Ignore storage quota or serialization errors
    }
  };

  const restoreWarm = (uid: string): { userId: string; data: T; at: number } | undefined => {
    if (!fullKey) return undefined;
    try {
      const raw = sessionStorage.getItem(fullKey);
      if (!raw) return undefined;
      const parsed = JSON.parse(raw) as { userId?: string; data?: T; at?: number };
      if (parsed.userId === uid && typeof parsed.at === 'number' && Date.now() - parsed.at <= CACHE_TTL_MS && parsed.data !== undefined) {
        const entry = { userId: uid, data: parsed.data, at: parsed.at };
        warm = entry;
        return entry;
      }
      sessionStorage.removeItem(fullKey);
    } catch {
      // Ignore corrupt cache entries
    }
    return undefined;
  };

  const track = (userId: string | undefined, promise: Promise<T>) =>
    promise.then((data) => {
      if (userId && currentUserId() === userId) {
        saveWarm({ userId, data, at: Date.now() });
      }
      return data;
    });

  function peek(): T | undefined {
    const uid = currentUserId();
    if (!uid) return undefined;
    if (!warm || warm.userId !== uid) {
      return restoreWarm(uid)?.data;
    }
    if (Date.now() - warm.at > CACHE_TTL_MS) {
      warm = undefined;
      if (fullKey) {
        try { sessionStorage.removeItem(fullKey); } catch { /* ignore */ }
      }
      return undefined;
    }
    return warm.data;
  }

  function prepare() {
    const user = useAuthStore.getState().user;
    if (!user || next?.user === user) return;
    const entry = { user, promise: track(user.id, read()) };
    next = entry;
    const discard = () => { if (next === entry) next = undefined; };
    entry.promise.catch(discard);
    window.setTimeout(discard, 1500);
  }

  function take() {
    const entry = next;
    next = undefined;
    const user = useAuthStore.getState().user;
    if (entry && entry.user === user) return entry.promise;
    return track(user?.id, read());
  }

  return { prepare, take, peek };
}
