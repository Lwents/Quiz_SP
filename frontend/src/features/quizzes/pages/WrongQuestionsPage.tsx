import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import 'katex/dist/katex.min.css';
import {
  checkWrongQuestionsForSubject,
  fetchWrongQuestionsForSubject,
} from '../wrongQuestionsClient';
import {
  clearReviewDraft,
  hasReviewAnswer,
  loadReviewDraft,
  reconcileReviewDraft,
  saveReviewDraft,
} from '../reviewDraft';
import { useAuthStore } from '../../../shared/stores/authStore';
import { toast } from '../../../shared/stores/toastStore';
import {
  WrongQuestionCheckItem,
  WrongQuestionCheckResponse,
  WrongQuestionItem,
  WrongQuestionsForSubject,
} from '../../../shared/types';
import { getQuestionRenderer } from '../../question/question-registry';
import { QuestionContent } from '../../../shared/components/QuestionContent';
import { MathText } from '../../../shared/components/MathText';
import { subjectStyle } from '../../../shared/components/SubjectArt';
import { SubjectHero } from '../../../shared/components/SubjectCard';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Send,
  Menu,
  X,
  Flame,
  Bookmark,
  Sparkles,
  BookOpen,
  Shuffle,
  Check,
  Save,
} from 'lucide-react';

const formatCorrectAnswer = (question: WrongQuestionCheckItem['question']): string => {
  const cfg = question.config || {};
  if (question.type === 'true_false') {
    const val = String(cfg.correct ?? '').trim().toLowerCase();
    return ['true', '1', 'yes', 'đúng', 't'].includes(val) ? 'Đúng' : 'Sai';
  }
  if (Array.isArray(cfg.pairs) && cfg.pairs.length > 0) {
    return cfg.pairs.map((p: any) => `${p.left} → ${p.right}`).join('; ');
  }
  if (Array.isArray(cfg.correct_order) && cfg.correct_order.length > 0) {
    return cfg.correct_order.map((item: string, idx: number) => `${idx + 1}. ${item}`).join(' → ');
  }
  const raw = cfg.correct ?? cfg.accepted_answers;
  if (raw === null || raw === undefined) return '';
  const options: { id: unknown; text: string }[] = Array.isArray(cfg.options) ? cfg.options : [];
  const mapOne = (val: unknown): string => {
    const key = String(val).trim().toLowerCase();
    const found = options.find(
      (opt) => String(opt.id).trim().toLowerCase() === key || String(opt.text).trim().toLowerCase() === key,
    );
    return found ? String(found.text) : String(val);
  };
  return Array.isArray(raw) ? raw.map(mapOne).join('; ') : mapOne(raw);
};

function shuffleList<T>(list: T[]): T[] {
  const next = [...list];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

export const WrongQuestionsPage: React.FC = () => {
  const { subjectId } = useParams<{ subjectId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const navState = location.state as { returnTo?: string } | null;
  const origin = navState?.returnTo;
  const returnTo = typeof origin === 'string' && /^\/(review-bank|dashboard|practice(\?subject=[^/]+)?|courses\/[\w-]+)$/.test(origin)
    ? origin
    : '/review-bank';

  const userId = useAuthStore((s) => s.user?.id);

  // Always load combined wrong + pinned questions together (up to 500 by default, or saved draft limit).
  const [limit, setLimit] = useState<number>(() => loadReviewDraft(useAuthStore.getState().user?.id, subjectId)?.limit ?? 500);
  const [payload, setPayload] = useState<WrongQuestionsForSubject | null>(null);
  const [questions, setQuestions] = useState<WrongQuestionItem[]>([]);
  const [subsetOnly, setSubsetOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [hasNavigated, setHasNavigated] = useState(false);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [checkedById, setCheckedById] = useState<Record<string, WrongQuestionCheckItem>>({});
  const [checkingSingle, setCheckingSingle] = useState(false);
  const [submittingAll, setSubmittingAll] = useState(false);
  const [summaryResult, setSummaryResult] = useState<WrongQuestionCheckResponse | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong' | 'correct'>('all');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const draftReadyForRef = useRef<string | null>(null);
  const announcedRestoreForRef = useRef<string | null>(null);

  const loadQuestions = useCallback(async (
    fetchLimit: number,
    options?: { restoreDraft?: boolean; announceRestore?: boolean },
  ) => {
    if (!subjectId) return;
    const restoreDraft = options?.restoreDraft ?? true;
    const announceRestore = options?.announceRestore ?? false;
    draftReadyForRef.current = null;
    setLoading(true);
    try {
      const data = await fetchWrongQuestionsForSubject(subjectId, fetchLimit, 'all');
      setPayload(data);
      if (restoreDraft) {
        const draft = loadReviewDraft(userId, subjectId);
        const reconciled = reconcileReviewDraft(data.questions, draft);
        setQuestions(reconciled.questions);
        setAnswers(reconciled.answers);
        setCheckedById(reconciled.checkedById);
        setCurrentIndex(reconciled.currentIndex);
        setSubsetOnly(reconciled.subsetOnly);
        if (reconciled.restored && announceRestore && announcedRestoreForRef.current !== subjectId) {
          announcedRestoreForRef.current = subjectId;
          toast.info(`Đã khôi phục tiến độ đang làm dở (${reconciled.answeredCount}/${reconciled.questions.length} câu).`);
        }
      } else {
        setQuestions(data.questions);
        setAnswers({});
        setCheckedById({});
        setCurrentIndex(0);
        setSubsetOnly(false);
        clearReviewDraft(userId, subjectId);
      }
      setHasNavigated(false);
      setSummaryResult(null);
      setReviewFilter('all');
      draftReadyForRef.current = subjectId;
    } catch (err: any) {
      toast.error(err.response?.data?.detail?.error?.message || 'Không thể tải danh sách câu cần ôn');
      navigate(returnTo, { replace: true });
    } finally {
      setLoading(false);
    }
  }, [subjectId, userId, navigate, returnTo]);

  useEffect(() => {
    const savedLimit = loadReviewDraft(userId, subjectId)?.limit ?? 500;
    announcedRestoreForRef.current = null;
    setLimit(savedLimit);
    void loadQuestions(savedLimit, { restoreDraft: true, announceRestore: true });
  }, [subjectId, userId, loadQuestions]);

  // Auto-save draft progress per user + subject so leaving or refreshing never loses work.
  useEffect(() => {
    if (!subjectId || !userId || loading || summaryResult || draftReadyForRef.current !== subjectId) return;
    saveReviewDraft(userId, subjectId, {
      limit,
      questionIds: questions.map((q) => q.id),
      subsetOnly,
      currentIndex,
      answers,
      checkedById,
    });
  }, [userId, subjectId, loading, summaryResult, limit, questions, subsetOnly, currentIndex, answers, checkedById]);

  const handleLimitChange = (nextLimit: number) => {
    setLimit(nextLimit);
    if (subjectId && userId && !summaryResult) {
      saveReviewDraft(userId, subjectId, {
        limit: nextLimit,
        questionIds: questions.map((q) => q.id),
        subsetOnly: false,
        currentIndex,
        answers,
        checkedById,
      });
    }
    void loadQuestions(nextLimit, { restoreDraft: true, announceRestore: false });
  };

  const goTo = (index: number) => {
    setHasNavigated(true);
    setDirection(index < currentIndex ? -1 : 1);
    setCurrentIndex(index);
  };

  const handleShuffle = () => {
    if (questions.length < 2) return;
    setQuestions((prev) => shuffleList(prev));
    setCurrentIndex(0);
    setHasNavigated(false);
    toast.success('Đã xáo trộn thứ tự các câu sai và câu đã ghim.');
  };

  const handleAnswerChange = (questionId: string, val: any) => {
    setAnswers((prev) => ({ ...prev, [questionId]: val }));
    if (checkedById[questionId]) {
      setCheckedById((prev) => {
        const next = { ...prev };
        delete next[questionId];
        return next;
      });
    }
  };

  const handleCheckCurrent = async () => {
    const q = questions[currentIndex];
    if (!q || !subjectId || checkingSingle) return;
    if (!hasReviewAnswer(answers[q.id])) {
      toast.warning('Hãy chọn hoặc nhập câu trả lời trước khi kiểm tra.');
      return;
    }
    setCheckingSingle(true);
    try {
      const data = await checkWrongQuestionsForSubject(subjectId, [
        { question_id: q.id, answer: answers[q.id] },
      ]);
      const item = data.results[0];
      if (item) {
        setCheckedById((prev) => ({ ...prev, [q.id]: item }));
      }
    } catch (err: any) {
      toast.error(err.response?.data?.detail?.error?.message || 'Không kiểm tra được đáp án');
    } finally {
      setCheckingSingle(false);
    }
  };

  const handleSubmitAll = async () => {
    if (!subjectId || submittingAll || questions.length === 0) return;
    setSubmittingAll(true);
    try {
      const data = await checkWrongQuestionsForSubject(
        subjectId,
        questions.map((q) => ({
          question_id: q.id,
          answer: answers[q.id] ?? null,
        })),
      );
      setSummaryResult(data);
      const nextChecked: Record<string, WrongQuestionCheckItem> = {};
      data.results.forEach((item) => { nextChecked[item.question_id] = item; });
      setCheckedById(nextChecked);
      clearReviewDraft(userId, subjectId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      toast.error(err.response?.data?.detail?.error?.message || 'Không thể chấm bài ôn tập');
    } finally {
      setSubmittingAll(false);
    }
  };

  const handleRetryStillWrong = () => {
    if (!summaryResult) return;
    const stillWrongIds = new Set(
      summaryResult.results.filter((r) => r.is_correct !== 'true').map((r) => r.question_id),
    );
    const remaining = questions.filter((q) => stillWrongIds.has(q.id));
    if (remaining.length === 0) {
      void loadQuestions(limit, { restoreDraft: false, announceRestore: false });
      return;
    }
    clearReviewDraft(userId, subjectId);
    setQuestions(remaining);
    setSubsetOnly(true);
    setCurrentIndex(0);
    setHasNavigated(false);
    setAnswers({});
    setCheckedById({});
    setSummaryResult(null);
    setReviewFilter('all');
  };

  const answeredCount = useMemo(
    () => questions.filter((q) => hasReviewAnswer(answers[q.id])).length,
    [questions, answers],
  );

  const checkedCount = useMemo(() => Object.keys(checkedById).length, [checkedById]);
  const hasProgress = answeredCount > 0 || checkedCount > 0;

  const handleSaveAndExit = () => {
    if (subjectId && userId && !summaryResult && questions.length > 0) {
      saveReviewDraft(userId, subjectId, {
        limit,
        questionIds: questions.map((q) => q.id),
        subsetOnly,
        currentIndex,
        answers,
        checkedById,
      });
    }
    if (hasProgress) {
      toast.success(`Đã lưu tiến độ (${answeredCount}/${questions.length} câu). Bạn có thể quay lại làm tiếp sau.`);
    }
    navigate(returnTo, { replace: true });
  };

  const handleResetDraft = () => {
    if (hasProgress && !window.confirm('Xóa toàn bộ đáp án đang làm dở để làm lại từ câu 1?')) {
      return;
    }
    clearReviewDraft(userId, subjectId);
    toast.success('Đã làm mới bài ôn tập.');
    void loadQuestions(limit, { restoreDraft: false, announceRestore: false });
  };

  const checkedCorrectCount = useMemo(
    () => Object.values(checkedById).filter((c) => c.is_correct === 'true').length,
    [checkedById],
  );

  const checkedWrongCount = useMemo(
    () => Object.values(checkedById).filter((c) => c.is_correct !== 'true').length,
    [checkedById],
  );

  const questionMetaById = useMemo(() => {
    const map = new Map<string, WrongQuestionItem>();
    questions.forEach((q) => map.set(q.id, q));
    return map;
  }, [questions]);

  const filteredSummaryResults = useMemo(() => {
    if (!summaryResult) return [];
    return summaryResult.results.filter((item) => {
      if (reviewFilter === 'correct') return item.is_correct === 'true';
      if (reviewFilter === 'wrong') return item.is_correct !== 'true';
      return true;
    });
  }, [summaryResult, reviewFilter]);

  if (loading || !payload) {
    return (
      <div data-page-loading className="min-h-screen flex items-center justify-center bg-slate-50/60">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-600">Đang tổng hợp câu sai và câu đã ghim...</p>
        </div>
      </div>
    );
  }

  const theme = subjectStyle(payload.subject_name, payload.subject_code);
  const totalWrong = payload.total_wrong_questions ?? 0;
  const totalPinned = payload.total_pinned_questions ?? 0;
  const totalReview = payload.total_review_questions ?? totalWrong;

  if (questions.length === 0) {
    return (
      <div className="subject-theme max-w-2xl mx-auto px-4 py-16 text-center space-y-5" style={theme}>
        <div className="mx-auto flex size-16 items-center justify-center rounded-3xl bg-emerald-100 text-emerald-700">
          <Sparkles className="size-8" />
        </div>
        <h1 className="text-2xl font-extrabold text-slate-900">
          Chưa có câu sai hoặc câu đã ghim nào ở môn {payload.subject_name}
        </h1>
        <p className="text-slate-600">
          Các câu bạn trả lời sai hoặc bấm <strong>Ghim xem lại</strong> trong những đề đã nộp sẽ tự động gom chung tại đây.
        </p>
        <button
          type="button"
          onClick={() => navigate(returnTo, { replace: true })}
          className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-(--subject) px-6 font-bold text-white hover:bg-(--subject-dark)"
        >
          <ArrowLeft className="size-4" /> Quay lại
        </button>
      </div>
    );
  }

  if (summaryResult) {
    const stillWrongCount = summaryResult.results.filter((r) => r.is_correct !== 'true').length;
    return (
      <div className="subject-theme max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8" style={theme}>
        <SubjectHero
          name={payload.subject_name}
          code={payload.subject_code}
          back={
            <button
              type="button"
              onClick={() => navigate(returnTo, { replace: true })}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-black/25 px-3.5 py-1.5 text-xs font-bold text-white backdrop-blur-md hover:bg-black/40"
            >
              <ArrowLeft className="size-3.5" /> Quay lại kho ôn tập
            </button>
          }
        >
          <p className="mt-4 text-4xl sm:text-5xl font-extrabold tracking-tight tabular-nums">
            {summaryResult.correct_count}/{summaryResult.results.length}
            <span className="ml-2.5 text-xl sm:text-2xl font-bold text-white/85">
              câu đúng ({summaryResult.percentage}%)
            </span>
          </p>
          <p className="mt-2 max-w-xl text-sm font-medium text-white/90">
            {stillWrongCount === 0
              ? 'Xuất sắc! Bạn đã nắm chắc toàn bộ các câu sai và câu đã ghim trong lượt ôn này.'
              : `Còn ${stillWrongCount} câu chưa đúng — bạn có thể làm lại riêng các câu đó ngay bên dưới.`}
          </p>
        </SubjectHero>

        <section className="rounded-[26px] border border-slate-200/80 bg-white p-5 shadow-xs sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="grid grid-cols-3 gap-3 sm:gap-5">
              <div className="rounded-2xl bg-emerald-50 px-4 py-3">
                <span className="block text-xs font-semibold text-emerald-700">Đã sửa đúng</span>
                <strong className="mt-0.5 block text-2xl font-extrabold text-emerald-800 tabular-nums">
                  {summaryResult.correct_count}
                </strong>
              </div>
              <div className="rounded-2xl bg-rose-50 px-4 py-3">
                <span className="block text-xs font-semibold text-rose-700">Vẫn sai</span>
                <strong className="mt-0.5 block text-2xl font-extrabold text-rose-800 tabular-nums">
                  {summaryResult.incorrect_count}
                </strong>
              </div>
              <div className="rounded-2xl bg-slate-100 px-4 py-3">
                <span className="block text-xs font-semibold text-slate-600">Bỏ trống</span>
                <strong className="mt-0.5 block text-2xl font-extrabold text-slate-800 tabular-nums">
                  {summaryResult.unanswered_count}
                </strong>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {stillWrongCount > 0 && (
                <button
                  type="button"
                  onClick={handleRetryStillWrong}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-rose-600 px-5 text-sm font-bold text-white shadow-xs transition hover:bg-rose-700"
                >
                  <RotateCcw className="size-4" /> Làm lại {stillWrongCount} câu chưa đúng
                </button>
              )}
              <button
                type="button"
                onClick={() => void loadQuestions(limit, { restoreDraft: false, announceRestore: false })}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-(--subject) px-5 text-sm font-bold text-white shadow-xs transition hover:bg-(--subject-dark)"
              >
                <RotateCcw className="size-4" /> Ôn lại tất cả
              </button>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-extrabold text-slate-900">Chi tiết đáp án & giải thích</h2>
          <div className="flex flex-wrap gap-1 rounded-2xl border border-slate-200 bg-white p-1 text-xs font-bold shadow-2xs">
            <button
              type="button"
              onClick={() => setReviewFilter('all')}
              className={`cursor-pointer rounded-xl px-3.5 py-1.5 transition ${reviewFilter === 'all' ? 'bg-(--subject) text-white' : 'text-slate-600 hover:bg-slate-50'}`}
            >
              Tất cả ({summaryResult.results.length})
            </button>
            <button
              type="button"
              onClick={() => setReviewFilter('wrong')}
              className={`cursor-pointer rounded-xl px-3.5 py-1.5 transition ${reviewFilter === 'wrong' ? 'bg-rose-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
            >
              Chưa đúng ({stillWrongCount})
            </button>
            <button
              type="button"
              onClick={() => setReviewFilter('correct')}
              className={`cursor-pointer rounded-xl px-3.5 py-1.5 transition ${reviewFilter === 'correct' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
            >
              Đã đúng ({summaryResult.correct_count})
            </button>
          </div>
        </div>

        <div className="space-y-4">
          {filteredSummaryResults.map((item, idx) => {
            const isCorrect = item.is_correct === 'true';
            const correctText = formatCorrectAnswer(item.question);
            const meta = questionMetaById.get(item.question_id);
            return (
              <div
                key={item.question_id}
                className={`review-card-opt rounded-[24px] border bg-white p-6 shadow-xs ${
                  isCorrect ? 'border-emerald-200/90 bg-emerald-50/15' : 'border-rose-200/90 bg-rose-50/15'
                }`}
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-extrabold text-slate-900">Câu {idx + 1}</span>
                    {meta && meta.wrong_count > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                        <Flame className="size-3" /> Từng sai {meta.wrong_count} lần
                      </span>
                    )}
                    {meta?.is_pinned && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                        <Bookmark className="size-3 fill-amber-500 text-amber-600" /> Đã ghim
                      </span>
                    )}
                  </div>
                  {isCorrect ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
                      <CheckCircle2 className="size-3.5" /> Chính xác
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-3 py-1 text-xs font-bold text-rose-800">
                      <XCircle className="size-3.5" /> Chưa đúng
                    </span>
                  )}
                </div>
                <QuestionContent
                  content={item.question.content}
                  imageUrl={item.question.config?.image_url}
                  className="mb-4 text-base font-semibold leading-relaxed text-slate-900"
                />
                {correctText && (
                  <div className="mb-3 rounded-2xl border border-emerald-200/70 bg-emerald-50/70 p-3.5 text-sm">
                    <span className="font-semibold text-emerald-800">Đáp án chuẩn: </span>
                    <span className="font-bold text-emerald-950">
                      <MathText text={correctText} />
                    </span>
                  </div>
                )}
                {item.question.explanation && (
                  <div className="rounded-2xl border border-blue-200/70 bg-blue-50/70 p-3.5 text-sm text-slate-800">
                    <span className="font-semibold text-blue-800 block mb-1">Giải thích:</span>
                    <MathText text={item.question.explanation} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const currentQuestion = questions[currentIndex];
  const currentCheck = currentQuestion ? checkedById[currentQuestion.id] : undefined;
  const Renderer = currentQuestion ? getQuestionRenderer(currentQuestion.type) : null;
  const totalQuestions = questions.length;
  const progressPct = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  return (
    <div className="subject-theme relative flex min-h-dvh flex-col overflow-x-clip bg-slate-50/50" style={theme}>
      <header className="sticky top-0 z-30 mx-auto w-full max-w-7xl px-4 pt-2.5 sm:px-6 lg:px-8">
        <div className="overflow-hidden rounded-[22px] border border-slate-200/90 bg-white/95 shadow-[0_12px_30px_-22px_rgba(15,23,42,0.4)] backdrop-blur-md">
          <div className="flex min-h-15 items-center justify-between gap-2 px-2.5 py-2 sm:px-4">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3.5">
              <button
                type="button"
                onClick={handleSaveAndExit}
                className="flex size-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-slate-100 text-sm font-semibold text-slate-700 transition hover:bg-slate-200 sm:w-auto sm:px-3.5"
              >
                <ArrowLeft className="size-4" />
                <span className="hidden sm:inline">Kho ôn tập</span>
              </button>

              <div className="min-w-0 border-l border-slate-200 pl-2.5 sm:pl-3.5">
                <div className="flex items-center gap-2">
                  {payload.subject_code && (
                    <span className="hidden sm:inline-block rounded-md bg-(--subject-soft) px-2 py-0.5 text-[11px] font-extrabold text-(--subject-dark)">
                      {payload.subject_code}
                    </span>
                  )}
                  <p className="truncate text-sm font-extrabold text-slate-900">{payload.subject_name}</p>
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-semibold text-slate-500 tabular-nums">
                  <span className="text-slate-800">Đã làm {answeredCount}/{totalQuestions} câu</span>
                  {hasProgress && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.25 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200/80">
                      <Check className="size-3" /> Đã tự lưu
                    </span>
                  )}
                  {totalWrong > 0 && (
                    <span className="hidden md:inline-flex items-center gap-1 text-rose-600">
                      <Flame className="size-3" /> {totalWrong} sai
                    </span>
                  )}
                  {totalPinned > 0 && (
                    <span className="hidden md:inline-flex items-center gap-1 text-amber-700">
                      <Bookmark className="size-3 fill-amber-400 text-amber-500" /> {totalPinned} ghim
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {hasProgress && (
                <button
                  type="button"
                  onClick={handleSaveAndExit}
                  title="Lưu các câu đã làm để quay lại làm tiếp sau"
                  className="hidden lg:inline-flex min-h-9.5 cursor-pointer items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-700 transition hover:bg-blue-100"
                >
                  <Save className="size-3.5" /> Lưu làm tiếp sau
                </button>
              )}

              {questions.length > 1 && (
                <button
                  type="button"
                  onClick={handleShuffle}
                  title="Xáo trộn thứ tự câu sai & đã ghim"
                  className="hidden sm:inline-flex min-h-9.5 cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                >
                  <Shuffle className="size-3.5" /> Trộn câu
                </button>
              )}

              {totalReview > 20 && (
                <select
                  aria-label="Số câu trong lượt ôn"
                  value={limit}
                  onChange={(e) => handleLimitChange(Number(e.target.value))}
                  className="hidden sm:block min-h-9.5 cursor-pointer rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
                >
                  <option value={500}>Tất cả ({totalReview} câu)</option>
                  <option value={20}>20 câu mới nhất</option>
                  {totalReview > 30 && <option value={30}>30 câu mới nhất</option>}
                  {totalReview > 50 && <option value={50}>50 câu mới nhất</option>}
                  {totalReview > 100 && <option value={100}>100 câu mới nhất</option>}
                </select>
              )}

              <button
                type="button"
                disabled={submittingAll}
                onClick={() => void handleSubmitAll()}
                className="flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-emerald-600 px-3.5 sm:px-4.5 text-sm font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">{submittingAll ? 'Đang chấm...' : 'Nộp bài ôn'}</span>
              </button>

              <button
                type="button"
                aria-label="Mở danh sách câu hỏi"
                onClick={() => setMobileDrawerOpen(true)}
                className="md:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-full"
              >
                <Menu className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="h-1 w-full bg-slate-100">
            <div
              className="h-full bg-(--subject) transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative pt-5 pb-8 flex-1 w-full grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="min-w-0 md:col-span-8 flex flex-col">
          {currentQuestion && (
            <div className="quiz-card-in relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-[28px] border border-slate-200/90 bg-white shadow-[0_18px_40px_-32px_rgba(15,23,42,0.45)]">
              <div className="h-1.5 w-full bg-(--subject)" />

              <div className="flex flex-1 flex-col p-5 sm:p-8">
                <div className="flex flex-wrap gap-2 items-center justify-between pb-4 mb-6 border-b border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-3.5 py-1 bg-(--subject) text-white font-extrabold rounded-full text-xs tracking-wide tabular-nums shadow-2xs">
                      Câu {currentIndex + 1} / {totalQuestions}
                    </span>
                    {currentQuestion.wrong_count > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-700">
                        <Flame className="size-3.5" /> Sai {currentQuestion.wrong_count} lần
                      </span>
                    )}
                    {currentQuestion.is_pinned && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                        <Bookmark className="size-3.5 fill-amber-500 text-amber-600" /> Đã ghim xem lại
                      </span>
                    )}
                    {currentQuestion.correct_count > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200/70">
                        <Check className="size-3" /> Đúng {currentQuestion.correct_count} lần
                      </span>
                    )}
                  </div>
                  {currentQuestion.source_quiz_title && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                      <BookOpen className="size-3.5 shrink-0 text-slate-400" />
                      <span className="max-w-[240px] truncate">{currentQuestion.source_quiz_title}</span>
                    </span>
                  )}
                </div>

                <div
                  key={currentQuestion.id}
                  className="question-in flex-1"
                  style={{ '--from': direction, '--enter-delay': hasNavigated ? '0ms' : '100ms' } as React.CSSProperties}
                >
                  <QuestionContent
                    content={currentQuestion.content}
                    imageUrl={currentQuestion.config?.image_url}
                    className="text-slate-900 text-lg sm:text-xl font-semibold leading-relaxed mb-6 sm:mb-8"
                  />

                  <div className="mb-6">
                    {Renderer && (
                      <Renderer
                        key={currentQuestion.id}
                        question={currentQuestion}
                        value={answers[currentQuestion.id]}
                        onChange={(val) => handleAnswerChange(currentQuestion.id, val)}
                      />
                    )}
                  </div>

                  {currentCheck && (
                    <div
                      className={`mb-6 rounded-2xl border p-4 space-y-2.5 ${
                        currentCheck.is_correct === 'true'
                          ? 'border-emerald-200 bg-emerald-50/75'
                          : 'border-rose-200 bg-rose-50/75'
                      }`}
                    >
                      <div className="flex items-center gap-2 font-bold text-sm">
                        {currentCheck.is_correct === 'true' ? (
                          <>
                            <CheckCircle2 className="size-5 text-emerald-600" />
                            <span className="text-emerald-800">Chính xác! Bạn đã nắm chắc câu này.</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="size-5 text-rose-600" />
                            <span className="text-rose-800">Chưa chính xác. Xem đáp án chuẩn bên dưới:</span>
                          </>
                        )}
                      </div>
                      {currentCheck.is_correct !== 'true' && formatCorrectAnswer(currentCheck.question) && (
                        <div className="rounded-xl bg-white/80 px-3.5 py-2.5 text-sm text-slate-800">
                          <span className="font-semibold text-emerald-800">Đáp án chuẩn: </span>
                          <span className="font-bold text-emerald-950">
                            <MathText text={formatCorrectAnswer(currentCheck.question)} />
                          </span>
                        </div>
                      )}
                      {currentCheck.question.explanation && (
                        <div className="text-sm text-slate-700 pt-1.5 border-t border-slate-200/70">
                          <span className="font-semibold text-slate-900">Giải thích: </span>
                          <MathText text={currentCheck.question.explanation} />
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 items-center justify-between pt-6 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() => goTo(Math.max(0, currentIndex - 1))}
                    className="px-4 min-h-12 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm rounded-full transition flex items-center gap-2 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" /> Câu trước
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={checkingSingle || !hasReviewAnswer(answers[currentQuestion.id])}
                      onClick={() => void handleCheckCurrent()}
                      className="px-4 min-h-12 py-2 bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold text-sm rounded-full transition disabled:opacity-40 cursor-pointer"
                    >
                      {checkingSingle ? 'Đang kiểm tra...' : 'Kiểm tra ngay'}
                    </button>

                    <button
                      type="button"
                      disabled={currentIndex === totalQuestions - 1}
                      onClick={() => goTo(Math.min(totalQuestions - 1, currentIndex + 1))}
                      className="px-5 min-h-12 py-2 bg-(--subject) hover:bg-(--subject-dark) text-white font-semibold text-sm rounded-full transition flex items-center gap-2 disabled:opacity-30 cursor-pointer shadow-xs"
                    >
                      Câu tiếp <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="hidden md:block md:col-span-4">
          <div className="quiz-palette-in sticky top-24 rounded-[28px] border border-slate-200/90 bg-white p-5 shadow-[0_18px_40px_-32px_rgba(15,23,42,0.45)]">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm">Bảng câu hỏi ôn gộp</h3>
                <p className="text-[11px] font-medium text-slate-500">Gồm cả câu sai và câu đã ghim</p>
              </div>
              <span className="rounded-full bg-(--subject-soft) px-2.5 py-1 text-xs font-extrabold text-(--subject-dark) tabular-nums">
                {totalQuestions} câu
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-50 py-2">
                <span className="block text-[10px] font-semibold text-slate-500">Đã làm</span>
                <strong className="text-sm font-extrabold text-slate-900 tabular-nums">{answeredCount}</strong>
              </div>
              <div className="rounded-xl bg-emerald-50 py-2">
                <span className="block text-[10px] font-semibold text-emerald-700">Đúng</span>
                <strong className="text-sm font-extrabold text-emerald-800 tabular-nums">{checkedCorrectCount}</strong>
              </div>
              <div className="rounded-xl bg-rose-50 py-2">
                <span className="block text-[10px] font-semibold text-rose-700">Sai</span>
                <strong className="text-sm font-extrabold text-rose-800 tabular-nums">{checkedWrongCount}</strong>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-5 gap-2 mb-5 max-h-[340px] overflow-y-auto p-1">
              {questions.map((q, idx) => {
                const isAnswered = hasReviewAnswer(answers[q.id]);
                const isCurrent = idx === currentIndex;
                const check = checkedById[q.id];
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => goTo(idx)}
                    title={[
                      `Câu ${idx + 1}`,
                      q.wrong_count > 0 ? `Từng sai ${q.wrong_count} lần` : '',
                      q.is_pinned ? 'Đã ghim xem lại' : '',
                    ].filter(Boolean).join(' · ')}
                    className={`relative py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center cursor-pointer ${
                      isCurrent
                        ? 'ring-2 ring-(--subject) ring-offset-2 bg-(--subject) text-white shadow-xs'
                        : check?.is_correct === 'true'
                        ? 'bg-emerald-200 text-emerald-950 hover:bg-emerald-300'
                        : check
                        ? 'bg-rose-200 text-rose-950 hover:bg-rose-300'
                        : isAnswered
                        ? 'bg-sky-200 text-sky-950 hover:bg-sky-300'
                        : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {idx + 1}
                    <span className="pointer-events-none absolute right-1 top-1 flex gap-0.5">
                      {q.wrong_count > 0 && <span className="size-1.5 rounded-full bg-rose-500" />}
                      {q.is_pinned && <span className="size-1.5 rounded-full bg-amber-400" />}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-y-2 gap-x-3 pt-3.5 border-t border-slate-100 text-[11px] text-slate-600 font-medium">
              <div className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-rose-500" />
                <span>Từng sai</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-amber-400" />
                <span>Đã ghim</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-3 rounded bg-emerald-200" />
                <span>Kiểm tra đúng</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="size-3 rounded bg-sky-200" />
                <span>Đã trả lời</span>
              </div>
            </div>

            <button
              type="button"
              disabled={submittingAll}
              onClick={() => void handleSubmitAll()}
              className="w-full mt-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-2xl transition shadow-xs flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-4 h-4" /> {submittingAll ? 'Đang chấm...' : 'Nộp toàn bộ bài ôn tập'}
            </button>

            {hasProgress ? (
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleSaveAndExit}
                  className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-700 transition hover:bg-blue-100"
                >
                  <Save className="size-3.5" /> Lưu làm tiếp
                </button>
                <button
                  type="button"
                  onClick={handleResetDraft}
                  className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-600 transition hover:bg-rose-50 hover:border-rose-200 hover:text-rose-700"
                >
                  <RotateCcw className="size-3.5" /> Làm lại từ đầu
                </button>
              </div>
            ) : (
              <p className="mt-3 text-center text-[11px] font-medium text-slate-400">
                Các câu đã chọn sẽ tự động lưu để bạn làm tiếp sau.
              </p>
            )}
          </div>
        </div>
      </div>

      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setMobileDrawerOpen(false)} />
          <div className="animate-in slide-in-from-right relative ml-auto w-80 max-w-full bg-white h-dvh p-6 flex flex-col shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
              <div>
                <h3 className="font-extrabold text-slate-900">Câu cần ôn ({totalQuestions})</h3>
                <p className="text-xs text-slate-500">Gộp câu sai & câu đã ghim</p>
              </div>
              <button type="button" aria-label="Đóng danh sách" onClick={() => setMobileDrawerOpen(false)} className="p-2 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid auto-rows-min grid-cols-5 gap-2 overflow-y-auto min-h-0 flex-1 p-1">
              {questions.map((q, idx) => {
                const isAnswered = hasReviewAnswer(answers[q.id]);
                const isCurrent = idx === currentIndex;
                const check = checkedById[q.id];
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      goTo(idx);
                      setMobileDrawerOpen(false);
                    }}
                    className={`relative py-3 rounded-xl text-xs font-bold ${
                      isCurrent
                        ? 'bg-(--subject) text-white'
                        : check?.is_correct === 'true'
                        ? 'bg-emerald-200 text-emerald-950'
                        : check
                        ? 'bg-rose-200 text-rose-950'
                        : isAnswered
                        ? 'bg-sky-200 text-sky-950'
                        : 'bg-slate-50 text-slate-700 border border-slate-200'
                    }`}
                  >
                    {idx + 1}
                    <span className="pointer-events-none absolute right-1 top-1 flex gap-0.5">
                      {q.wrong_count > 0 && <span className="size-1.5 rounded-full bg-rose-500" />}
                      {q.is_pinned && <span className="size-1.5 rounded-full bg-amber-400" />}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              disabled={submittingAll}
              onClick={() => {
                setMobileDrawerOpen(false);
                void handleSubmitAll();
              }}
              className="w-full mt-4 py-3 bg-emerald-600 text-white font-bold rounded-2xl disabled:opacity-60"
            >
              {submittingAll ? 'Đang chấm...' : 'Nộp bài ôn tập'}
            </button>
            {hasProgress && (
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    handleSaveAndExit();
                  }}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-blue-700"
                >
                  <Save className="size-3.5" /> Lưu làm tiếp
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileDrawerOpen(false);
                    handleResetDraft();
                  }}
                  className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-600"
                >
                  <RotateCcw className="size-3.5" /> Làm lại
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
