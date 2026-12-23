import type { User } from '../types';
import { useAuthStore } from '../stores/authStore';

/** Start a read on touch, then hand it to the next mount once. A cancelled tap
 * expires quickly. Never carry an answer into another sign-in or a later visit. */
export function tabRequest<T>(read: () => Promise<T>) {
  let next: { user: User; promise: Promise<T> } | undefined;
  function prepare() {
    const user = useAuthStore.getState().user;
    if (!user || user.role !== 'STUDENT' || next?.user === user) return;
    const entry = { user, promise: read() };
    next = entry;
    const discard = () => { if (next === entry) next = undefined; };
    entry.promise.catch(discard);
    window.setTimeout(discard, 1500);
  }
  function take() {
    const entry = next;
    next = undefined;
    return entry && entry.user === useAuthStore.getState().user ? entry.promise : read();
  }
  return { prepare, take };
}
