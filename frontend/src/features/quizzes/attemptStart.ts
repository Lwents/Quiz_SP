import { apiClient } from '../../shared/api/client';
import type { AttemptStart } from '../../shared/types';
import { fetchPinnedIds, moveOldPinsInBackground } from '../pins/api';

export interface PreloadedAttemptBundle {
  quizId: string;
  attempt: AttemptStart;
  answers: Record<string, any>;
  markedReview: Record<string, boolean>;
  elapsedSeconds: number;
  savedIndex: number;
  alreadyFinishedAttemptId?: string;
}

export function preloadQuizPlayer() {
  return import('./pages/QuizPlayerPage').catch(() => undefined);
}

export function preloadResultPage() {
  return import('./pages/ResultPage').catch(() => undefined);
}

function readSavedIndex(attemptId: string, questionCount: number): number {
  try {
    const savedMeta = localStorage.getItem(`quiz_meta_${attemptId}`);
    if (savedMeta) {
      const parsed = JSON.parse(savedMeta);
      if (typeof parsed.currentIndex === 'number' && parsed.currentIndex >= 0 && parsed.currentIndex < questionCount) {
        return parsed.currentIndex;
      }
    }
  } catch {
    // Ignore invalid saved metadata
  }
  return 0;
}

/**
 * Starts or resumes a quiz attempt and loads all state needed for frame-0 rendering
 * so the ViewTransition never stalls waiting on network requests.
 */
export async function fetchQuizAttemptBundle(quizId: string): Promise<PreloadedAttemptBundle> {
  const res = await apiClient.post<AttemptStart>(`/attempts/quiz/${quizId}`);
  const data = res.data;

  if (data.status !== 'IN_PROGRESS') {
    return {
      quizId,
      attempt: data,
      answers: {},
      markedReview: {},
      elapsedSeconds: 0,
      savedIndex: 0,
      alreadyFinishedAttemptId: data.id,
    };
  }

  const answers: Record<string, any> = {};
  let markedReview: Record<string, boolean> = {};
  let elapsedSeconds = data.duration_seconds ?? 0;

  if (Array.isArray(data.answers) && Array.isArray(data.pinned_question_ids)) {
    data.answers.forEach((a) => {
      if (a.answer !== null && a.answer !== undefined) {
        answers[a.question_id] = a.answer;
      }
    });
    markedReview = Object.fromEntries(data.pinned_question_ids.map((id) => [id, true]));
    moveOldPinsInBackground();
  } else {
    const [statusRes, pinsMap] = await Promise.all([
      apiClient.get(`/attempts/${data.id}`),
      fetchPinnedIds(data.id).catch(() => ({} as Record<string, boolean>)),
    ]);
    if (statusRes.data.status !== 'IN_PROGRESS') {
      return {
        quizId,
        attempt: data,
        answers: {},
        markedReview: {},
        elapsedSeconds: 0,
        savedIndex: 0,
        alreadyFinishedAttemptId: data.id,
      };
    }
    statusRes.data.answers?.forEach((a: any) => {
      if (a.answer !== null && a.answer !== undefined) {
        answers[a.question_id] = a.answer;
      }
    });
    markedReview = pinsMap;
    elapsedSeconds = statusRes.data.duration_seconds || 0;
  }

  return {
    quizId,
    attempt: data,
    answers,
    markedReview,
    elapsedSeconds,
    savedIndex: readSavedIndex(data.id, data.questions.length),
  };
}
