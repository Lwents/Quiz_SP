import { apiClient } from '../../shared/api/client';

export interface PinnedQuestion {
  question_id: string;
  quiz_id: string;
  quiz_title: string;
  type: string;
  content: string;
  config: Record<string, any>;
  answer_revealed: boolean;
  explanation: string | null;
}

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

async function moveOldPins() {
  try {
    await importLocalPins();
  } catch {
    // They stay in the browser and are retried next time.
  }
}

export async function fetchPinnedIds(): Promise<Record<string, boolean>> {
  await moveOldPins();
  const { data } = await apiClient.get<string[]>('/pins/ids');
  return Object.fromEntries(data.map((id) => [id, true]));
}

export async function fetchPins(): Promise<PinnedQuestion[]> {
  await moveOldPins();
  return (await apiClient.get<PinnedQuestion[]>('/pins')).data;
}

export const setPin = (questionId: string, quizId: string, pinned: boolean) =>
  pinned
    ? apiClient.put(`/pins/${questionId}`, { quiz_id: quizId })
    : apiClient.delete(`/pins/${questionId}`);
