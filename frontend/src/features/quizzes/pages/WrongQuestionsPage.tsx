import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import 'katex/dist/katex.min.css';
import {
  checkWrongQuestionsForSubject,
  fetchWrongQuestionsForSubject,
} from '../wrongQuestionsClient';
import { toast } from '../../../shared/stores/toastStore';
import {
  ReviewQuestionMode,
  WrongQuestionCheckItem,
  WrongQuestionCheckResponse,
  WrongQuestionItem,
  WrongQuestionsForSubject,
} from '../../../shared/types';
import { getQuestionRenderer } from '../../question/question-registry';
import { QuestionContent } from '../../../shared/components/QuestionContent';
import { MathText } from '../../../shared/components/MathText';
import { subjectStyle } from '../../../shared/components/SubjectArt';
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

const hasAnswer = (val: unknown): boolean => {
  if (val === null || val === undefined) return false;
  if (typeof val === 'string') return val.trim().length > 0;
  if (Array.isArray(val)) return val.length > 0;
  if (typeof val === 'object') return Object.keys(val).length > 0;
  return true;
};

export const WrongQuestionsPage: React.FC = () => {
  const { subjectId } = useParams<{ subjectId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const navState = location.state as { returnTo?: string; initialMode?: ReviewQuestionMode } | null;
  const origin = navState?.returnTo;
  const returnTo = typeof origin === 'string' && /^\/(review-bank|dashboard|practice(\?subject=[^/]+)?|courses\/[\w-]+)$/.test(origin)
    ? origin
    : '/review-bank';

  const [mode, setMode] = useState<ReviewQuestionMode>(() => {
    const qMode = new URLSearchParams(location.search).get('mode');
    if (qMode === 'wrong' || qMode === 'pinned' || qMode === 'all') return qMode;
    return navState?.initialMode ?? 'all';
  });
  const [limit, setLimit] = useState<number>(30);
  const [payload, setPayload] = useState<WrongQuestionsForSubject | null>(null);
  const [questions, setQuestions] = useState<WrongQuestionItem[]>([]);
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

  const loadQuestions = useCallback(async (fetchLimit: number, fetchMode: ReviewQuestionMode) => {
    if (!subjectId) return;
    setLoading(true);
    try {
      const data = await fetchWrongQuestionsForSubject(subjectId, fetchLimit, fetchMode);
      setPayload(data);
      setQuestions(data.questions);
      setCurrentIndex(0);
      setHasNavigated(false);
      setAnswers({});
      setCheckedById({});
      setSummaryResult(null);
      setReviewFilter('all');
    } catch (err: any) {
      toast.error(err.response?.data?.detail?.error?.message || 'Không thể tải danh sách câu cần ôn');
      navigate(returnTo, { replace: true });
    } finally {
      setLoading(false);
    }
  }, [subjectId, navigate, returnTo]);

  useEffect(() => {
    void loadQuestions(limit, mode);
  }, [loadQuestions, limit, mode]);

  const goTo = (index: number) => {
    setHasNavigated(true);
    setDirection(index < currentIndex ? -1 : 1);
    setCurrentIndex(index);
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
    if (!hasAnswer(answers[q.id])) {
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
      void loadQuestions(limit, mode);
      return;
    }
    setQuestions(remaining);
    setCurrentIndex(0);
    setHasNavigated(false);
    setAnswers({});
    setCheckedById({});
    setSummaryResult(null);
    setReviewFilter('all');
  };

  const answeredCount = useMemo(
    () => questions.filter((q) => hasAnswer(answers[q.id])).length,
    [questions, answers],
  );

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
      <div data-page-loading className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">Đang tổng hợp câu sai và câu đã ghim...</p>
        </div>
      </div>
    );
  }

  const theme = subjectStyle(payload.subject_name, payload.subject_code);
  const totalWrong = payload.total_wrong_questions ?? 0;
  const totalPinned = payload.total_pinned_questions ?? 0;
  const totalReview = payload.total_review_questions ?? totalWrong;

  if (questions.length === 0) {
    const emptyTitle = mode === 'pinned'
      ? `Chưa có câu nào được ghim ở môn ${payload.subject_name}`
      : mode === 'wrong'
      ? `Chưa có câu trả lời sai nào ở môn ${payload.subject_name}`
      : `Chưa có câu sai hoặc câu đã ghim nào ở môn ${payload.subject_name}`;
    return (
      <div className="subject-theme max-w-2xl mx-auto px-4 py-16 text-center space-y-5" style={theme}>
        <div className="mx-auto flex size-16 items-center justify-center rounded-3xl bg-emerald-100 text-emerald-700">
          <Sparkles className="size-8" />
        </div>
        <h1 className="text-2xl font-extrabold text-slate-900">{emptyTitle}</h1>
        <p className="text-slate-600">
          Các câu bạn trả lời sai hoặc bấm <strong>Ghim xem lại</strong> trong những đề đã nộp sẽ tự động gom tại đây.
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          {mode !== 'all' && totalReview > 0 && (
            <button
              type="button"
              onClick={() => setMode('all')}
              className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-white px-5 font-bold text-slate-700 hover:bg-slate-50"
            >
              Xem tất cả ({totalReview} câu)
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate(returnTo, { replace: true })}
            className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-(--subject) px-6 font-bold text-white hover:bg-(--subject-dark)"
          >
            <ArrowLeft className="size-4" /> Quay lại
          </button>
        </div>
      </div>
    );
  }

  if (summaryResult) {
    const stillWrongCount = summaryResult.results.filter((r) => r.is_correct !== 'true').length;
    return (
      <div className="subject-theme max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8" style={theme}>
        <button
          type="button"
          onClick={() => navigate(returnTo, { replace: true })}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Quay lại {payload.subject_name}
        </button>

        <section className="overflow-hidden rounded-[28px] bg-white shadow-[0_24px_50px_-34px_#0f172a99]">
          <div className="themed rings px-6 py-8 sm:px-10">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3 py-1 text-xs font-bold text-(--subject-dark)">
              <Flame className="size-3.5" /> Hoàn thành ôn câu sai & đã ghim · {payload.subject_name}
            </span>
            <p className="mt-4 text-5xl sm:text-6xl font-extrabold tracking-tight">
              {summaryResult.correct_count}/{summaryResult.results.length}
              <span className="ml-2 text-2xl font-bold opacity-80">câu đúng ({summaryResult.percentage}%)</span>
            </p>
            <p className="mt-2 text-sm font-medium opacity-80">
              {stillWrongCount === 0
                ? 'Xuất sắc! Bạn đã vượt qua toàn bộ các câu hay sai trong lượt ôn này.'
                : `Còn ${stillWrongCount} câu chưa đúng — bạn có thể làm lại riêng các câu đó ngay bên dưới.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-5 sm:px-10">
            <div className="flex flex-wrap gap-6 text-sm">
              <div>
                <span className="text-slate-500 block">Đã sửa đúng</span>
                <strong className="text-lg font-extrabold text-emerald-700">{summaryResult.correct_count}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Vẫn sai</span>
                <strong className="text-lg font-extrabold text-rose-700">{summaryResult.incorrect_count}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Bỏ trống</span>
                <strong className="text-lg font-extrabold text-slate-700">{summaryResult.unanswered_count}</strong>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {stillWrongCount > 0 && (
                <button
                  type="button"
                  onClick={handleRetryStillWrong}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-rose-600 px-5 text-sm font-bold text-white hover:bg-rose-700"
                >
                  <RotateCcw className="size-4" /> Làm lại {stillWrongCount} câu vẫn sai
                </button>
              )}
              <button
                type="button"
                onClick={() => void loadQuestions(limit, mode)}
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-(--subject) px-5 text-sm font-bold text-white hover:bg-(--subject-dark)"
              >
                <RotateCcw className="size-4" /> Ôn lại tất cả
              </button>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-xl font-bold text-slate-900">Chi tiết đáp án & giải thích</h2>
          <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setReviewFilter('all')}
              className={`cursor-pointer rounded-lg px-3 py-1.5 ${reviewFilter === 'all' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
            >
              Tất cả ({summaryResult.results.length})
            </button>
            <button
              type="button"
              onClick={() => setReviewFilter('wrong')}
              className={`cursor-pointer rounded-lg px-3 py-1.5 ${reviewFilter === 'wrong' ? 'bg-rose-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
            >
              Chưa đúng ({stillWrongCount})
            </button>
            <button
              type="button"
              onClick={() => setReviewFilter('correct')}
              className={`cursor-pointer rounded-lg px-3 py-1.5 ${reviewFilter === 'correct' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
            >
              Đã đúng ({summaryResult.correct_count})
            </button>
          </div>
        </div>

        <div className="space-y-4">
          {filteredSummaryResults.map((item, idx) => {
            const isCorrect = item.is_correct === 'true';
            const correctText = formatCorrectAnswer(item.question);
            return (
              <div
                key={item.question_id}
                className={`review-card-opt rounded-2xl border bg-white p-6 shadow-xs ${
                  isCorrect ? 'border-emerald-200 bg-emerald-50/15' : 'border-rose-200 bg-rose-50/15'
                }`}
              >
                <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3">
                  <span className="text-sm font-bold text-slate-800">Câu {idx + 1}</span>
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
                  <div className="mb-3 rounded-xl border border-emerald-100 bg-emerald-50/70 p-3.5 text-sm">
                    <span className="font-semibold text-emerald-800">Đáp án chuẩn: </span>
                    <span className="font-bold text-emerald-950">
                      <MathText text={correctText} />
                    </span>
                  </div>
                )}
                {item.question.explanation && (
                  <div className="rounded-xl border border-blue-100 bg-blue-50/70 p-3.5 text-sm text-slate-800">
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

  return (
    <div className="subject-theme relative flex min-h-dvh flex-col overflow-x-clip" style={theme}>
      <header className="sticky top-0 z-30 mx-auto w-full max-w-7xl bg-white px-4 pt-2 sm:px-6 lg:px-8">
        <div className="flex min-h-14 items-center justify-between gap-2 rounded-[20px] border border-slate-200 bg-white px-2 py-1.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2 sm:gap-4">
            <button
              type="button"
              onClick={() => navigate(returnTo, { replace: true })}
              className="flex size-9 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-semibold text-slate-700 hover:bg-slate-100 sm:w-auto sm:px-3"
            >
              <ArrowLeft className="size-4" />
              <span className="hidden sm:inline">Thoát ôn tập</span>
            </button>
            <div className="min-w-0 border-l border-slate-200 pl-2 sm:pl-4">
              <p className="truncate text-xs font-semibold text-(--subject)">Ôn câu sai & đã ghim · {payload.subject_name}</p>
              <p className="text-sm font-bold tabular-nums text-slate-900">
                Đã làm {answeredCount}/{totalQuestions} câu
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="hidden lg:flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setMode('all')}
                className={`cursor-pointer rounded-lg px-2.5 py-1 transition ${mode === 'all' ? 'bg-(--subject) text-white' : 'text-slate-600 hover:bg-white'}`}
              >
                Tất cả ({totalReview})
              </button>
              <button
                type="button"
                onClick={() => setMode('wrong')}
                className={`cursor-pointer rounded-lg px-2.5 py-1 transition ${mode === 'wrong' ? 'bg-rose-600 text-white' : 'text-slate-600 hover:bg-white'}`}
              >
                Câu sai ({totalWrong})
              </button>
              <button
                type="button"
                onClick={() => setMode('pinned')}
                className={`cursor-pointer rounded-lg px-2.5 py-1 transition ${mode === 'pinned' ? 'bg-amber-500 text-white' : 'text-slate-600 hover:bg-white'}`}
              >
                Đã ghim ({totalPinned})
              </button>
            </div>
            {totalReview > 10 && (
              <select
                aria-label="Số câu ôn tập"
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="hidden sm:block rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
              >
                <option value={10}>10 câu ưu tiên</option>
                <option value={20}>20 câu ưu tiên</option>
                <option value={30}>30 câu ưu tiên</option>
                {totalReview > 30 && <option value={50}>50 câu ưu tiên</option>}
                {totalReview > 50 && <option value={100}>Tối đa 100 câu</option>}
              </select>
            )}

            <button
              type="button"
              disabled={submittingAll}
              onClick={() => void handleSubmitAll()}
              className="flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-emerald-700 px-3 sm:px-4 text-sm font-bold text-white transition-colors hover:bg-emerald-800 disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">{submittingAll ? 'Đang chấm...' : 'Nộp bài ôn tập'}</span>
            </button>

            <button
              type="button"
              aria-label="Mở danh sách câu hỏi"
              onClick={() => setMobileDrawerOpen(true)}
              className="md:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <div className="lg:hidden max-w-7xl mx-auto w-full px-4 sm:px-6 pt-3">
        <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode('all')}
            className={`cursor-pointer rounded-lg px-2.5 py-1.5 transition ${mode === 'all' ? 'bg-(--subject) text-white' : 'text-slate-600 hover:bg-slate-50'}`}
          >
            Tất cả ({totalReview})
          </button>
          <button
            type="button"
            onClick={() => setMode('wrong')}
            className={`cursor-pointer rounded-lg px-2.5 py-1.5 transition ${mode === 'wrong' ? 'bg-rose-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
          >
            Câu sai ({totalWrong})
          </button>
          <button
            type="button"
            onClick={() => setMode('pinned')}
            className={`cursor-pointer rounded-lg px-2.5 py-1.5 transition ${mode === 'pinned' ? 'bg-amber-500 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
          >
            Đã ghim ({totalPinned})
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative pt-4 pb-6 flex-1 w-full grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="min-w-0 md:col-span-8 flex flex-col">
          {currentQuestion && (
            <div className="quiz-card-in flex min-w-0 flex-1 flex-col rounded-[28px] bg-white p-5 border border-slate-200 shadow-xs sm:p-8">
              <div className="flex flex-wrap gap-2 items-center justify-between pb-4 mb-6 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1 bg-(--subject-soft) text-(--subject-dark) font-bold rounded-lg text-sm">
                    Câu {currentIndex + 1} / {totalQuestions}
                  </span>
                  {currentQuestion.wrong_count > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-700">
                      <Flame className="size-3.5" /> Sai {currentQuestion.wrong_count} lần
                    </span>
                  )}
                  {currentQuestion.is_pinned && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                      <Bookmark className="size-3.5 fill-amber-500 text-amber-600" /> Đã ghim
                    </span>
                  )}
                  {currentQuestion.correct_count > 0 && (
                    <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                      Đúng {currentQuestion.correct_count} lần
                    </span>
                  )}
                </div>
                {currentQuestion.source_quiz_title && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                    <BookOpen className="size-3.5" /> {currentQuestion.source_quiz_title}
                  </span>
                )}
              </div>

              <div
                key={currentQuestion.id}
                className="question-in flex-1"
                style={{ '--from': direction, '--enter-delay': hasNavigated ? '0ms' : '120ms' } as React.CSSProperties}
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
                    className={`mb-6 rounded-2xl border p-4 space-y-2 ${
                      currentCheck.is_correct === 'true'
                        ? 'border-emerald-200 bg-emerald-50/70'
                        : 'border-rose-200 bg-rose-50/70'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-sm">
                      {currentCheck.is_correct === 'true' ? (
                        <>
                          <CheckCircle2 className="size-5 text-emerald-600" />
                          <span className="text-emerald-800">Chính xác! Bạn đã làm đúng câu này.</span>
                        </>
                      ) : (
                        <>
                          <XCircle className="size-5 text-rose-600" />
                          <span className="text-rose-800">Chưa chính xác. Xem đáp án chuẩn bên dưới:</span>
                        </>
                      )}
                    </div>
                    {currentCheck.is_correct !== 'true' && formatCorrectAnswer(currentCheck.question) && (
                      <div className="text-sm text-slate-800">
                        <span className="font-semibold text-emerald-800">Đáp án chuẩn: </span>
                        <span className="font-bold text-emerald-950">
                          <MathText text={formatCorrectAnswer(currentCheck.question)} />
                        </span>
                      </div>
                    )}
                    {currentCheck.question.explanation && (
                      <div className="text-sm text-slate-700 pt-1 border-t border-slate-200/70">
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
                  className="px-3 sm:px-4 min-h-12 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm rounded-full transition flex items-center gap-2 disabled:opacity-30 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" /> Câu trước
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={checkingSingle || !hasAnswer(answers[currentQuestion.id])}
                    onClick={() => void handleCheckCurrent()}
                    className="px-4 min-h-12 py-2 bg-amber-100 hover:bg-amber-200 text-amber-950 font-bold text-sm rounded-full transition disabled:opacity-40 cursor-pointer"
                  >
                    {checkingSingle ? 'Đang kiểm tra...' : 'Kiểm tra câu này'}
                  </button>

                  <button
                    type="button"
                    disabled={currentIndex === totalQuestions - 1}
                    onClick={() => goTo(Math.min(totalQuestions - 1, currentIndex + 1))}
                    className="px-3 sm:px-5 min-h-12 py-2 bg-(--subject) hover:bg-(--subject-dark) text-white font-semibold text-sm rounded-full transition flex items-center gap-2 disabled:opacity-30 cursor-pointer"
                  >
                    Câu tiếp theo <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="hidden md:block md:col-span-4">
          <div className="quiz-palette-in sticky top-20 rounded-[28px] bg-white p-4 lg:p-6 border border-slate-200 shadow-xs">
            <h3 className="font-bold text-slate-900 text-sm mb-4 flex items-center justify-between">
              <span>Danh sách câu cần ôn</span>
              <span className="text-xs font-normal text-slate-500">{totalQuestions} câu</span>
            </h3>

            <div className="grid grid-cols-4 lg:grid-cols-5 gap-2 mb-6 max-h-[360px] overflow-y-auto p-1">
              {questions.map((q, idx) => {
                const isAnswered = hasAnswer(answers[q.id]);
                const isCurrent = idx === currentIndex;
                const check = checkedById[q.id];
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => goTo(idx)}
                    className={`relative py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center cursor-pointer ${
                      isCurrent
                        ? 'ring-2 ring-blue-600 ring-offset-2 bg-blue-600 text-white shadow-xs'
                        : check?.is_correct === 'true'
                        ? 'bg-emerald-200 text-emerald-950 hover:bg-emerald-300'
                        : check
                        ? 'bg-rose-200 text-rose-950 hover:bg-rose-300'
                        : isAnswered
                        ? 'bg-sky-200 text-sky-950 hover:bg-sky-300'
                        : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 pt-4 border-t border-slate-100 text-xs text-slate-600 font-medium">
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-md bg-emerald-200" />
                <span>Kiểm tra đúng</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-md bg-rose-200" />
                <span>Kiểm tra chưa đúng</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-md bg-sky-200" />
                <span>Đã trả lời ({answeredCount})</span>
              </div>
            </div>

            <button
              type="button"
              disabled={submittingAll}
              onClick={() => void handleSubmitAll()}
              className="w-full mt-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl transition shadow-xs flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-4 h-4" /> {submittingAll ? 'Đang chấm...' : 'Nộp toàn bộ bài ôn tập'}
            </button>
          </div>
        </div>
      </div>

      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setMobileDrawerOpen(false)} />
          <div className="animate-in slide-in-from-right relative ml-auto w-80 max-w-full bg-white h-dvh p-6 flex flex-col shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
              <h3 className="font-bold text-slate-900">Câu cần ôn ({totalQuestions})</h3>
              <button type="button" aria-label="Đóng danh sách" onClick={() => setMobileDrawerOpen(false)} className="p-2.5 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid auto-rows-min grid-cols-5 gap-2 overflow-y-auto min-h-0 flex-1 p-1">
              {questions.map((q, idx) => {
                const isAnswered = hasAnswer(answers[q.id]);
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
                    className={`py-3 rounded-xl text-xs font-bold ${
                      isCurrent
                        ? 'bg-blue-600 text-white'
                        : check?.is_correct === 'true'
                        ? 'bg-emerald-200 text-emerald-950'
                        : check
                        ? 'bg-rose-200 text-rose-950'
                        : isAnswered
                        ? 'bg-sky-200 text-sky-950'
                        : 'bg-slate-50 text-slate-600 border border-slate-200'
                    }`}
                  >
                    {idx + 1}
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
              className="w-full mt-4 py-3 bg-emerald-600 text-white font-semibold rounded-xl disabled:opacity-60"
            >
              {submittingAll ? 'Đang chấm...' : 'Nộp bài ôn tập'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
