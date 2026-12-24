import { create } from 'zustand';
import { apiClient } from '../api/client';
import { useAuthStore } from './authStore';

/** Learner pages an administrator can hide. The server keeps the same list. */
export interface LearnerFeatures {
  classes: boolean;
  exam_schedule: boolean;
  chatbot: boolean;
  tools: boolean;
  answer_suggestions: boolean;
  auto_subject_art: boolean;
}
export type FeatureId = keyof LearnerFeatures;

const CACHE = 'learnerFeatures';
const USUAL: LearnerFeatures = { classes: false, exam_schedule: true, chatbot: true, tools: true, answer_suggestions: true, auto_subject_art: false };

/** The last known choices, so a hidden page does not flash in the menu while the answer is on its way. */
const cached = (): LearnerFeatures => {
  try { return { ...USUAL, ...JSON.parse(localStorage.getItem(CACHE) || '{}') }; } catch { return USUAL; }
};

interface FeatureState {
  features: LearnerFeatures;
  /** The server has answered, or could not be reached. */
  settled: boolean;
  load: () => Promise<void>;
  apply: (features: LearnerFeatures) => void;
}

export const useFeatureStore = create<FeatureState>((set) => ({
  features: cached(),
  settled: false,
  load: async () => {
    try { useFeatureStore.getState().apply((await apiClient.get<LearnerFeatures>('/features')).data); }
    catch { set({ settled: true }); }
  },
  apply: (features) => {
    localStorage.setItem(CACHE, JSON.stringify(features));
    set({ features, settled: true });
  },
}));

/** Whether the signed-in user sees this feature. Teachers and administrators always do. */
export const useFeature = (id: FeatureId): boolean => {
  const learner = useAuthStore((state) => state.user?.role === 'STUDENT');
  const shown = useFeatureStore((state) => state.features[id]);
  return !learner || shown;
};
