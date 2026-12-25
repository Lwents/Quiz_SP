import { apiClient } from '../../shared/api/client';

// Pins used to live only in this browser (`quiz_meta_<attempt>`). Move them to the account once.
async function importLocalPins() {
  const found: { key: string; meta: any; attempt_id: string; question_ids: string[] }[] = [];
  for (let i = 0; i < localStorage.length; i += 1) {
    const key = localStorage.key(i);
    if (!key?.startsWith('quiz_meta_')) continue;
    try {
      const meta = JSON.parse(localStorage.getItem(key) || '{}');
      const question_ids = Object.keys(meta.markedReview || {}).filter((id) => meta.markedReview[id]);
      if (question_ids.length) found.push({ key, meta, attempt_id: key.slice('quiz_meta_'.length), question_ids });
    } catch {
      // A broken entry has nothing to move.
    }
  }
  if (!found.length) return;
  const batch = found.slice(0, 100);
  await apiClient.post('/pins/import', { items: batch.map(({ attempt_id, question_ids }) => ({ attempt_id, question_ids })) });
  batch.forEach(({ key, meta }) => {
    const { markedReview: _moved, ...rest } = meta;
    localStorage.setItem(key, JSON.stringify(rest));
  });
}

let migratedPromise: Promise<void> | null = null;

async function moveOldPins() {
  if (!migratedPromise) {
    migratedPromise = importLocalPins().catch(() => {
      // They stay in the browser and are retried next time.
      migratedPromise = null;
    });
  }
  return migratedPromise;
}

export function moveOldPinsInBackground() {
  void moveOldPins();
}

// Pins belong to one attempt: the same question in another quiz (or a retake) starts unpinned.
export async function fetchPinnedIds(attemptId: string): Promise<Record<string, boolean>> {
  await moveOldPins();
  const { data } = await apiClient.get<string[]>(`/pins/attempt/${attemptId}`);
  return Object.fromEntries(data.map((id) => [id, true]));
}

export const setPin = (attemptId: string, questionId: string, pinned: boolean) =>
  pinned
    ? apiClient.put(`/pins/attempt/${attemptId}/${questionId}`)
    : apiClient.delete(`/pins/attempt/${attemptId}/${questionId}`);
