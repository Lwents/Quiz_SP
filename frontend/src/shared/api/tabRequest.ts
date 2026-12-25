import type { User } from '../types';
import { useAuthStore } from '../stores/authStore';

const CACHE_TTL_MS = 5 * 60 * 1000;

/** Start a read on touch, hand it to the next mount once, and keep a short per-user warm cache
 * so returning to a page renders on frame 0 without skeleton flashes while refreshing silently. */
export function tabRequest<T>(read: () => Promise<T>) {
  let next: { user: User; promise: Promise<T> } | undefined;
  let warm: { userId: string; data: T; at: number } | undefined;

  const currentUserId = () => useAuthStore.getState().user?.id;

  const track = (userId: string | undefined, promise: Promise<T>) =>
    promise.then((data) => {
      if (userId && currentUserId() === userId) {
        warm = { userId, data, at: Date.now() };
      }
      return data;
    });

  function peek(): T | undefined {
    const uid = currentUserId();
    if (!uid || !warm || warm.userId !== uid) return undefined;
    if (Date.now() - warm.at > CACHE_TTL_MS) {
      warm = undefined;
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
