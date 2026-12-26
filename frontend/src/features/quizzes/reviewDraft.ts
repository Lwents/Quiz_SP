import type {
  ReviewBankServerDraft,
  WrongQuestionCheckItem,
  WrongQuestionItem,
} from '../../shared/types';

export function hasReviewAnswer(val: unknown): boolean {
  if (val === null || val === undefined) return false;
  if (typeof val === 'string') return val.trim().length > 0;
  if (Array.isArray(val)) return val.some(hasReviewAnswer);
  if (typeof val === 'object') return Object.values(val).some(hasReviewAnswer);
  return true;
}

export function reconcileReviewDraft(
  freshQuestions: WrongQuestionItem[],
  draft: ReviewBankServerDraft | null | undefined,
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

  const savedIds = Array.isArray(draft.question_ids) ? draft.question_ids : [];
  const seen = new Set<string>();
  const ordered: WrongQuestionItem[] = [];
  for (const id of savedIds) {
    const q = byId.get(id);
    if (q && !seen.has(id)) {
      ordered.push(q);
      seen.add(id);
    }
  }

  if (!draft.subset_only) {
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
  if (draft.answers && typeof draft.answers === 'object') {
    for (const [id, val] of Object.entries(draft.answers)) {
      if (validIds.has(id) && hasReviewAnswer(val)) {
        answers[id] = val;
      }
    }
  }

  const checkedById: Record<string, WrongQuestionCheckItem> = {};
  if (draft.checked_by_id && typeof draft.checked_by_id === 'object') {
    for (const [id, item] of Object.entries(draft.checked_by_id)) {
      if (validIds.has(id) && item && item.question_id === id) {
        checkedById[id] = item;
      }
    }
  }

  const answeredCount = Object.keys(answers).length;
  const checkedCount = Object.keys(checkedById).length;
  const restored = answeredCount > 0 || checkedCount > 0;
  const currentIndex = restored
    ? Math.min(Math.max(0, draft.current_index ?? 0), Math.max(0, questions.length - 1))
    : 0;

  return {
    questions: restored ? questions : freshQuestions,
    answers: restored ? answers : {},
    checkedById: restored ? checkedById : {},
    currentIndex,
    subsetOnly: restored && Boolean(draft.subset_only) && ordered.length > 0,
    restored,
    answeredCount,
  };
}
