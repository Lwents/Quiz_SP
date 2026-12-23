import { create } from 'zustand';
import { apiClient } from '../../shared/api/client';
import { useAuthStore } from '../../shared/stores/authStore';
import { BANNERS, USUAL_BANNER, type BannerId } from './catalog';

const known = (value: unknown): BannerId | null => BANNERS.find((banner) => banner.id === value)?.id ?? null;
/** Kept per account: several people may use the same browser. */
const cacheKey = () => `banner:${useAuthStore.getState().user?.id ?? ''}`;

interface BannerState {
  /** null until the first answer on a new device, so the usual banner does not flash before the chosen one. */
  banner: BannerId | null;
  load: () => Promise<void>;
  /** Shows the banner at once; puts the old one back and rethrows when it could not be saved. */
  choose: (banner: BannerId) => Promise<void>;
}

/** Counts the choices, so an answer that comes late never replaces a newer one. */
let choices = 0;
/** Saves go out one after another, so two quick choices cannot reach the server in the wrong order. */
let saving: Promise<unknown> = Promise.resolve();

export const useBannerStore = create<BannerState>((set, get) => {
  const show = (key: string, banner: BannerId) => {
    // Someone else may have signed in while the answer was on its way.
    if (key !== cacheKey()) return;
    localStorage.setItem(key, banner);
    set({ banner });
  };
  return {
    banner: null,
    load: async () => {
      const [key, before] = [cacheKey(), choices];
      set({ banner: known(localStorage.getItem(key)) });
      let banner = get().banner ?? USUAL_BANNER;
      try { banner = known((await apiClient.get<{ banner: string }>('/preferences')).data.banner) ?? banner; } catch { /* keep the last known one */ }
      if (before === choices) show(key, banner);
    },
    choose: async (banner) => {
      const [key, old, mine] = [cacheKey(), get().banner, ++choices];
      show(key, banner);
      const save = saving.then(() => (mine === choices ? apiClient.put('/preferences', { banner }) : undefined));
      saving = save.catch(() => undefined);
      try {
        await save;
      } catch (error) {
        if (old && mine === choices) show(key, old);
        throw error;
      }
    },
  };
});
