import type { WrongQuestionCheckItem, WrongQuestionItem } from '../../shared/types';

const DRAFT_PREFIX = 'review_bank_draft_v1';
const DRAFT_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface ReviewBankDraft {
  version: 1;
  subjectId: string;
  limit: number;
  questionIds: string[];
  subsetOnly?: boolean;
  currentIndex: number;
  answers: Record<string, any>;
  checkedById: Record<string, WrongQuestionCheckItem>;
  updatedAt: number;
}

export interface ReviewDraftSummary {
  answeredCount: number;
  checkedCount: number;
  totalCount: number;
  currentIndex: number;
  subsetOnly: boolean;
  updatedAt: number;
}

export function hasReviewAnswer(val: unknown): boolean {
  if (val === null || val === undefined) return false;
  if (typeof val === 'string') return val.trim().length > 0;
  if (Array.isArray(val)) return val.some(hasReviewAnswer);
  if (typeof val === 'object') return Object.values(val).some(hasReviewAnswer);
  return true;
}

function draftKey(userId: string, subjectId: string): string {
  return `${DRAFT_PREFIX}:${userId}:${subjectId}`;
}

export function loadReviewDraft(userId: string | undefined, subjectId: string | undefined): ReviewBankDraft | null {
  if (!userId || !subjectId) return null;
  try {
    const raw = localStorage.getItem(draftKey(userId, subjectId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ReviewBankDraft> | null;
    if (!parsed || parsed.version !== 1 || parsed.subjectId !== subjectId) {
      localStorage.removeItem(draftKey(userId, subjectId));
      return null;
    }
    if (typeof parsed.updatedAt !== 'number' || Date.now() - parsed.updatedAt > DRAFT_TTL_MS) {
      localStorage.removeItem(draftKey(userId, subjectId));
      return null;
    }
    const questionIds = Array.isArray(parsed.questionIds)
      ? parsed.questionIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [];
    const answers = parsed.answers && typeof parsed.answers === 'object' && !Array.isArray(parsed.answers)
      ? parsed.answers
      : {};
    const checkedById = parsed.checkedById && typeof parsed.checkedById === 'object' && !Array.isArray(parsed.checkedById)
      ? parsed.checkedById
      : {};
    return {
      version: 1,
      subjectId,
      limit: typeof parsed.limit === 'number' && parsed.limit > 0 ? parsed.limit : 500,
      questionIds,
      subsetOnly: Boolean(parsed.subsetOnly),
      currentIndex: typeof parsed.currentIndex === 'number' && parsed.currentIndex >= 0 ? Math.floor(parsed.currentIndex) : 0,
      answers,
      checkedById,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return null;
  }
}

export function saveReviewDraft(
  userId: string | undefined,
  subjectId: string | undefined,
  draft: Omit<ReviewBankDraft, 'version' | 'subjectId' | 'updatedAt'>,
): boolean {
  if (!userId || !subjectId) return false;
  const answeredCount = draft.questionIds.filter((id) => hasReviewAnswer(draft.answers[id])).length;
  const checkedCount = draft.questionIds.filter((id) => Boolean(draft.checkedById[id])).length;
  const hasProgress = answeredCount > 0 || checkedCount > 0;

  if (!hasProgress) {
    clearReviewDraft(userId, subjectId);
    return false;
  }

  const payload: ReviewBankDraft = {
    version: 1,
    subjectId,
    limit: draft.limit,
    questionIds: draft.questionIds,
    subsetOnly: draft.subsetOnly,
    currentIndex: draft.currentIndex,
    answers: draft.answers,
    checkedById: draft.checkedById,
    updatedAt: Date.now(),
  };

  try {
    localStorage.setItem(draftKey(userId, subjectId), JSON.stringify(payload));
    return true;
  } catch {
    // Fallback: drop heavy checkedById explanation copies if localStorage is tight.
    try {
      localStorage.setItem(
        draftKey(userId, subjectId),
        JSON.stringify({ ...payload, checkedById: {} }),
      );
      return true;
    } catch {
      return false;
    }
  }
}

export function clearReviewDraft(userId: string | undefined, subjectId: string | undefined): void {
  if (!userId || !subjectId) return;
  try {
    localStorage.removeItem(draftKey(userId, subjectId));
  } catch {
    // Ignore storage errors
  }
}

export function getReviewDraftSummary(
  userId: string | undefined,
  subjectId: string | undefined,
): ReviewDraftSummary | null {
  const draft = loadReviewDraft(userId, subjectId);
  if (!draft || draft.questionIds.length === 0) return null;
  const idSet = new Set(draft.questionIds);
  const answeredCount = draft.questionIds.filter((id) => hasReviewAnswer(draft.answers[id])).length;
  const checkedCount = Object.keys(draft.checkedById).filter((id) => idSet.has(id)).length;
  if (answeredCount === 0 && checkedCount === 0) return null;
  return {
    answeredCount,
    checkedCount,
    totalCount: draft.questionIds.length,
    currentIndex: Math.min(draft.currentIndex, Math.max(0, draft.questionIds.length - 1)),
    subsetOnly: Boolean(draft.subsetOnly),
    updatedAt: draft.updatedAt,
  };
}

export function reconcileReviewDraft(
  freshQuestions: WrongQuestionItem[],
  draft: ReviewBankDraft | null,
): {
  questions: WrongQuestionItem[];
  answers: Record<string, any>;
  checkedById: Record<string, WrongQuestionCheckItem>;
  currentIndex: number;
  subsetOnly: boolean;
  restored: boolean;
  answeredCount: number;
} {
  if (!draft || freshQuestions.length === 0) {
    return {
      questions: freshQuestions,
      answers: {},
      checkedById: {},
      currentIndex: 0,
      subsetOnly: false,
      restored: false,
      answeredCount: 0,
    };
  }

  const byId = new Map<string, WrongQuestionItem>();
  freshQuestions.forEach((q) => byId.set(q.id, q));

  const seen = new Set<string>();
  const ordered: WrongQuestionItem[] = [];
  for (const id of draft.questionIds) {
    const q = byId.get(id);
    if (q && !seen.has(id)) {
      ordered.push(q);
      seen.add(id);
    }
  }

  if (!draft.subsetOnly) {
    for (const q of freshQuestions) {
      if (!seen.has(q.id)) {
        ordered.push(q);
        seen.add(q.id);
      }
    }
  }

  const questions = ordered.length > 0 ? ordered : freshQuestions;
  const validIds = new Set(questions.map((q) => q.id));

  const answers: Record<string, any> = {};
  for (const [id, val] of Object.entries(draft.answers)) {
    if (validIds.has(id) && hasReviewAnswer(val)) {
      answers[id] = val;
    }
  }

  const checkedById: Record<string, WrongQuestionCheckItem> = {};
  for (const [id, item] of Object.entries(draft.checkedById)) {
    if (validIds.has(id) && item && item.question_id === id) {
      checkedById[id] = item;
    }
  }

  const answeredCount = Object.keys(answers).length;
  const checkedCount = Object.keys(checkedById).length;
  const restored = answeredCount > 0 || checkedCount > 0;
  const currentIndex = restored
    ? Math.min(Math.max(0, draft.currentIndex), Math.max(0, questions.length - 1))
    : 0;

  return {
    questions: restored ? questions : freshQuestions,
    answers: restored ? answers : {},
    checkedById: restored ? checkedById : {},
    currentIndex,
    subsetOnly: restored && Boolean(draft.subsetOnly) && ordered.length > 0,
    restored,
    answeredCount,
  };
}
