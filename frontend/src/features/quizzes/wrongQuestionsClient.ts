import { apiClient } from '../../shared/api/client';
import { API_BASE_URL } from '../../shared/api/urls';
import type {
  AttemptResult,
  BaseQuestion,
  Quiz,
  ReviewQuestionMode,
  Subject,
  WrongQuestionCheckItem,
  WrongQuestionCheckResponse,
  WrongQuestionItem,
  WrongQuestionsForSubject,
  WrongQuestionSubjectSummary,
} from '../../shared/types';

interface FallbackQuestionRecord {
  question: BaseQuestion;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  wrongCount: number;
  correctCount: number;
  pinCount: number;
  attemptCount: number;
  lastWrongAt: string | null;
  lastPinnedAt: string | null;
  sourceQuizTitle: string | null;
}

const fallbackStore = new Map<string, FallbackQuestionRecord>();
let fallbackBuiltAt = 0;
const FALLBACK_TTL_MS = 2 * 60 * 1000;

export function invalidateWrongQuestionsCache() {
  fallbackBuiltAt = 0;
  fallbackStore.clear();
  try {
    sessionStorage.removeItem('tab_cache_v1:dashboard');
    sessionStorage.removeItem('tab_cache_v1:review_bank');
  } catch {
    // Ignore storage errors
  }
}

function hasUserAnswer(val: unknown): boolean {
  if (val === null || val === undefined) return false;
  if (typeof val === 'string') return val.trim().length > 0;
  if (Array.isArray(val)) return val.some(hasUserAnswer);
  if (typeof val === 'object') return Object.values(val).some(hasUserAnswer);
  return true;
}

function sanitizeConfigForStudent(q: BaseQuestion): Record<string, any> {
  const cfg = { ...(q.config || {}) };
  delete cfg.correct;
  delete cfg.accepted_answers;
  delete cfg.correct_order;
  if (Array.isArray(cfg.pairs)) {
    cfg.left_items = cfg.pairs.map((p: any) => p.left);
    cfg.right_items = [...cfg.pairs.map((p: any) => p.right)].sort();
    delete cfg.pairs;
  }
  return cfg;
}

function normText(v: unknown): string {
  return String(v ?? '')
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function gradeLocally(q: BaseQuestion, answer: any): { verdict: 'true' | 'false' | 'partial'; score: number } {
  const max = q.points || 1;
  const cfg = q.config || {};
  if (!hasUserAnswer(answer)) return { verdict: 'false', score: 0 };

  switch (q.type) {
    case 'single_choice':
    case 'dropdown': {
      const correct = Array.isArray(cfg.correct) ? cfg.correct[0] : cfg.correct;
      const ok = normText(answer) === normText(correct);
      return { verdict: ok ? 'true' : 'false', score: ok ? max : 0 };
    }
    case 'true_false': {
      const truthy = (x: unknown) => ['true', '1', 'yes', 'đúng', 't'].includes(normText(x));
      const ok = truthy(answer) === truthy(cfg.correct);
      return { verdict: ok ? 'true' : 'false', score: ok ? max : 0 };
    }
    case 'multiple_choice': {
      const rawCorrect = Array.isArray(cfg.correct) ? cfg.correct : cfg.correct !== undefined ? [cfg.correct] : [];
      const correctSet = new Set(rawCorrect.map(normText));
      const userArr = Array.isArray(answer) ? answer : [answer];
      const userSet = new Set(userArr.map(normText));
      const same = correctSet.size > 0 && correctSet.size === userSet.size && [...correctSet].every((x) => userSet.has(x));
      return { verdict: same ? 'true' : 'false', score: same ? max : 0 };
    }
    case 'fill_blank':
    case 'multiple_blank':
    case 'short_answer': {
      const raw = cfg.accepted_answers ?? cfg.correct ?? [];
      const list = Array.isArray(raw) ? raw : [raw];
      const ok = list.some((a) => normText(a) === normText(answer));
      return { verdict: ok ? 'true' : 'false', score: ok ? max : 0 };
    }
    case 'numeric': {
      const expected = Number(cfg.correct);
      const tol = Number(cfg.tolerance ?? 0);
      const given = Number(answer);
      const ok = Number.isFinite(expected) && Number.isFinite(given) && Math.abs(given - expected) <= tol + 1e-7;
      return { verdict: ok ? 'true' : 'false', score: ok ? max : 0 };
    }
    case 'ordering': {
      const expected = Array.isArray(cfg.correct_order) ? cfg.correct_order.map(normText) : [];
      const given = Array.isArray(answer) ? answer.map(normText) : [];
      const ok = expected.length > 0 && expected.length === given.length && expected.every((v, i) => v === given[i]);
      return { verdict: ok ? 'true' : 'false', score: ok ? max : 0 };
    }
    case 'matching':
    case 'drag_drop': {
      const pairs: { left: string; right: string }[] = Array.isArray(cfg.pairs) ? cfg.pairs : [];
      if (pairs.length === 0 || !answer || typeof answer !== 'object') return { verdict: 'false', score: 0 };
      let hits = 0;
      for (const p of pairs) {
        const key = Object.keys(answer).find((k) => normText(k) === normText(p.left));
        if (key && normText(answer[key]) === normText(p.right)) hits += 1;
      }
      if (hits === pairs.length) return { verdict: 'true', score: max };
      if (hits > 0) return { verdict: 'partial', score: Math.round((hits / pairs.length) * max * 100) / 100 };
      return { verdict: 'false', score: 0 };
    }
    default:
      return { verdict: 'false', score: 0 };
  }
}

async function buildFallbackIndex(quizzes?: Quiz[]): Promise<WrongQuestionSubjectSummary[]> {
  if (fallbackStore.size > 0 && Date.now() - fallbackBuiltAt < FALLBACK_TTL_MS) {
    return summarizeFallbackStore();
  }

  const [quizList, subjects, dashRes] = await Promise.all([
    quizzes ? Promise.resolve(quizzes) : apiClient.get<Quiz[]>('/quizzes').then((r) => r.data).catch(() => []),
    apiClient.get<Subject[]>('/subjects').then((r) => r.data).catch(() => []),
    apiClient.get<{ recent_history?: { attempt_id: string; quiz_id: string; quiz_title: string; submitted_at?: string }[] }>('/stats/student/dashboard')
      .then((r) => r.data)
      .catch(() => ({ recent_history: [] })),
  ]);

  const subjectById = new Map<string, Subject>();
  subjects.forEach((s) => subjectById.set(s.id, s));

  const subjectByQuizId = new Map<string, string>();
  quizList.forEach((q) => {
    if (q.subject_id) subjectByQuizId.set(q.id, q.subject_id);
  });

  const history = (dashRes.recent_history || []).slice(0, 10);
  const loaded = await Promise.all(
    history.map(async (h) => {
      const [res, pins] = await Promise.all([
        apiClient.get<AttemptResult>(`/attempts/${h.attempt_id}/result`).then((r) => r.data).catch(() => null),
        apiClient.get<string[]>(`/pins/attempt/${h.attempt_id}`).then((r) => r.data).catch(() => []),
      ]);
      return { res, pins: new Set(pins) };
    }),
  );

  fallbackStore.clear();
  for (const { res, pins } of loaded) {
    if (!res || !Array.isArray(res.questions_review)) continue;
    const subjectId = subjectByQuizId.get(res.quiz_id);
    if (!subjectId) continue;
    const sub = subjectById.get(subjectId);

    const answeredTotal = res.questions_review.filter((it) => hasUserAnswer(it.user_answer)).length;
    const isRealAttempt = res.questions_review.length > 0 && answeredTotal * 5 >= res.questions_review.length;

    for (const item of res.questions_review) {
      const q = item.question;
      const isWrong = (item.is_correct === 'false' || item.is_correct === 'partial')
        && (hasUserAnswer(item.user_answer) || isRealAttempt);
      const isRight = item.is_correct === 'true';
      const isPinned = pins.has(q.id);
      if (!isWrong && !isRight && !isPinned) continue;

      const existing = fallbackStore.get(q.id);
      if (!existing) {
        fallbackStore.set(q.id, {
          question: q,
          subjectId,
          subjectName: sub?.name ?? 'Môn học',
          subjectCode: sub?.code ?? '',
          wrongCount: isWrong ? 1 : 0,
          correctCount: isRight ? 1 : 0,
          pinCount: isPinned ? 1 : 0,
          attemptCount: isWrong || isRight ? 1 : 0,
          lastWrongAt: isWrong ? (res.submitted_at ?? null) : null,
          lastPinnedAt: isPinned ? (res.submitted_at ?? null) : null,
          sourceQuizTitle: isWrong || isPinned ? res.quiz_title : null,
        });
      } else {
        if (isWrong || isRight) existing.attemptCount += 1;
        if (isWrong) {
          existing.wrongCount += 1;
          if (!existing.lastWrongAt || (res.submitted_at && res.submitted_at > existing.lastWrongAt)) {
            existing.lastWrongAt = res.submitted_at ?? existing.lastWrongAt;
            existing.sourceQuizTitle = res.quiz_title;
          }
        } else if (isRight) {
          existing.correctCount += 1;
        }
        if (isPinned) {
          existing.pinCount += 1;
          if (!existing.lastPinnedAt || (res.submitted_at && res.submitted_at > existing.lastPinnedAt)) {
            existing.lastPinnedAt = res.submitted_at ?? existing.lastPinnedAt;
            if (!existing.sourceQuizTitle) existing.sourceQuizTitle = res.quiz_title;
          }
        }
      }
    }
  }

  for (const [id, rec] of fallbackStore.entries()) {
    if (rec.wrongCount <= 0 && rec.pinCount <= 0) fallbackStore.delete(id);
  }
  fallbackBuiltAt = Date.now();
  return summarizeFallbackStore();
}

function summarizeFallbackStore(): WrongQuestionSubjectSummary[] {
  const bySubject = new Map<string, WrongQuestionSubjectSummary>();
  for (const rec of fallbackStore.values()) {
    if (rec.wrongCount <= 0 && rec.pinCount <= 0) continue;
    const cur = bySubject.get(rec.subjectId) ?? {
      subject_id: rec.subjectId,
      subject_name: rec.subjectName,
      subject_code: rec.subjectCode,
      wrong_question_count: 0,
      total_wrong_times: 0,
      pinned_question_count: 0,
      total_review_count: 0,
    };
    if (rec.wrongCount > 0) {
      cur.wrong_question_count += 1;
      cur.total_wrong_times += rec.wrongCount;
    }
    if (rec.pinCount > 0) {
      cur.pinned_question_count = (cur.pinned_question_count ?? 0) + 1;
    }
    cur.total_review_count = (cur.total_review_count ?? 0) + 1;
    bySubject.set(rec.subjectId, cur);
  }
  return Array.from(bySubject.values());
}

export async function fetchWrongQuestionsSummary(quizzes?: Quiz[]): Promise<WrongQuestionSubjectSummary[]> {
  try {
    const { data } = await apiClient.get<WrongQuestionSubjectSummary[]>('/attempts/wrong-questions/summary');
    return Array.isArray(data) ? data : [];
  } catch (err: any) {
    if (err?.response?.status === 404) {
      return buildFallbackIndex(quizzes);
    }
    return [];
  }
}

export async function fetchWrongQuestionsForSubject(
  subjectId: string,
  limit?: number,
  mode: ReviewQuestionMode = 'all',
): Promise<WrongQuestionsForSubject> {
  try {
    const params: Record<string, string | number> = { mode };
    if (typeof limit === 'number' && limit > 0) params.limit = limit;
    const { data } = await apiClient.get<WrongQuestionsForSubject>(
      `/attempts/wrong-questions/subject/${subjectId}`,
      { params },
    );
    return data;
  } catch (err: any) {
    if (err?.response?.status !== 404) throw err;

    await buildFallbackIndex();
    const effectiveLimit = limit ?? 500;
    const subjects = await apiClient.get<Subject[]>('/subjects').then((r) => r.data).catch(() => []);
    const sub = subjects.find((s) => s.id === subjectId);
    const allForSubject = Array.from(fallbackStore.values()).filter((r) => r.subjectId === subjectId);
    const totalWrong = allForSubject.filter((r) => r.wrongCount > 0).length;
    const totalPinned = allForSubject.filter((r) => r.pinCount > 0).length;
    const totalReview = allForSubject.filter((r) => r.wrongCount > 0 || r.pinCount > 0).length;

    const matching = allForSubject
      .filter((r) => (mode === 'wrong' ? r.wrongCount > 0 : mode === 'pinned' ? r.pinCount > 0 : r.wrongCount > 0 || r.pinCount > 0))
      .sort((a, b) => {
        if (mode === 'pinned') {
          return (b.lastPinnedAt ?? '').localeCompare(a.lastPinnedAt ?? '') || b.wrongCount - a.wrongCount;
        }
        const aBoth = a.wrongCount > 0 && a.pinCount > 0 ? 1 : 0;
        const bBoth = b.wrongCount > 0 && b.pinCount > 0 ? 1 : 0;
        if (bBoth !== aBoth) return bBoth - aBoth;
        const aAt = (a.lastWrongAt ?? '') > (a.lastPinnedAt ?? '') ? (a.lastWrongAt ?? '') : (a.lastPinnedAt ?? '');
        const bAt = (b.lastWrongAt ?? '') > (b.lastPinnedAt ?? '') ? (b.lastWrongAt ?? '') : (b.lastPinnedAt ?? '');
        if (bAt !== aAt) return bAt.localeCompare(aAt);
        return b.wrongCount - a.wrongCount;
      });

    const questions: WrongQuestionItem[] = matching.slice(0, effectiveLimit).map((rec, idx) => ({
      ...rec.question,
      config: sanitizeConfigForStudent(rec.question),
      explanation: undefined,
      order: idx,
      wrong_count: rec.wrongCount,
      correct_count: rec.correctCount,
      is_pinned: rec.pinCount > 0,
      pin_count: rec.pinCount,
      last_wrong_at: rec.lastWrongAt,
      last_pinned_at: rec.lastPinnedAt,
      source_quiz_title: rec.sourceQuizTitle,
    }));

    return {
      subject_id: subjectId,
      subject_name: sub?.name ?? 'Môn học',
      subject_code: sub?.code ?? '',
      mode,
      total_wrong_questions: totalWrong,
      total_pinned_questions: totalPinned,
      total_review_questions: totalReview,
      questions,
      draft: null,
    };
  }
}

export interface ReviewDraftSavePayload {
  limit: number;
  question_ids: string[];
  subset_only: boolean;
  current_index: number;
  answers: Record<string, any>;
  checked_ids: string[];
}

export async function saveReviewBankDraft(
  subjectId: string,
  payload: ReviewDraftSavePayload,
): Promise<void> {
  await apiClient.put(`/attempts/wrong-questions/subject/${subjectId}/draft`, payload);
}

export function saveReviewBankDraftKeepalive(
  subjectId: string,
  payload: ReviewDraftSavePayload,
): void {
  const token = localStorage.getItem('token');
  if (!token) return;
  try {
    void fetch(`${API_BASE_URL}/attempts/wrong-questions/subject/${subjectId}/draft`, {
      method: 'PUT',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    // Ignore keepalive errors on page unload
  }
}

export async function deleteReviewBankDraft(subjectId: string): Promise<void> {
  await apiClient.delete(`/attempts/wrong-questions/subject/${subjectId}/draft`);
}

export async function checkWrongQuestionsForSubject(
  subjectId: string,
  answers: { question_id: string; answer: any }[],
  clearDraft = false,
): Promise<WrongQuestionCheckResponse> {
  try {
    const { data } = await apiClient.post<WrongQuestionCheckResponse>(
      `/attempts/wrong-questions/subject/${subjectId}/check`,
      { answers, clear_draft: clearDraft },
    );
    return data;
  } catch (err: any) {
    if (err?.response?.status !== 404) throw err;

    let totalScore = 0;
    let maxScore = 0;
    let correctCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;
    const results: WrongQuestionCheckItem[] = [];

    for (const item of answers) {
      const rec = fallbackStore.get(item.question_id);
      if (!rec) continue;
      const pts = rec.question.points || 1;
      maxScore += pts;
      if (!hasUserAnswer(item.answer)) {
        unansweredCount += 1;
        results.push({
          question_id: item.question_id,
          user_answer: item.answer,
          is_correct: 'false',
          score: 0,
          max_score: pts,
          question: rec.question,
        });
      } else {
        const graded = gradeLocally(rec.question, item.answer);
        totalScore += graded.score;
        if (graded.verdict === 'true') correctCount += 1;
        else incorrectCount += 1;
        results.push({
          question_id: item.question_id,
          user_answer: item.answer,
          is_correct: graded.verdict,
          score: graded.score,
          max_score: pts,
          question: rec.question,
        });
      }
    }

    const percentage = maxScore > 0 ? Math.round((totalScore / maxScore) * 1000) / 10 : 0;
    return {
      subject_id: subjectId,
      score: Math.round(totalScore * 100) / 100,
      max_score: Math.round(maxScore * 100) / 100,
      percentage,
      correct_count: correctCount,
      incorrect_count: incorrectCount,
      unanswered_count: unansweredCount,
      results,
    };
  }
}
