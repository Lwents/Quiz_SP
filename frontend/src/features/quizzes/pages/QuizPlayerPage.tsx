import { toast } from '../../../shared/stores/toastStore';
import { useIssueReportStore } from '../../../shared/stores/issueReportStore';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useScreenStore } from '../../chatbot/screenStore';
import { setPin } from '../../pins/api';
import { apiClient } from '../../../shared/api/client';
import { AttemptResult, AttemptStart } from '../../../shared/types';
import { fetchQuizAttemptBundle, preloadResultPage, type PreloadedAttemptBundle } from '../attemptStart';
import { invalidateWrongQuestionsCache } from '../wrongQuestionsClient';
import { getQuestionRenderer } from '../../question/question-registry';
import { QuestionContent } from '../../../shared/components/QuestionContent';
import {
  Clock,
  Bookmark,
  Flag,
  ArrowLeft,
  ArrowRight,
  Menu,
  X,
  AlertTriangle,
  Send,
  BookOpen,
} from 'lucide-react';

const formatTime = (secs: number) => {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
};

/** Self-contained wall-clock timer so ticking every second never re-renders the question and answer tree. */
const QuizCountdown: React.FC<{
  startedAt: string;
  durationMinutes: number;
  onExpire: () => void;
}> = React.memo(({ startedAt, durationMinutes, onExpire }) => {
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;
  const lastAutoSubmitAt = useRef(0);

  const computeRemaining = () => {
    const endTimeMs = new Date(startedAt).getTime() + durationMinutes * 60 * 1000;
    return Math.max(0, Math.ceil((endTimeMs - Date.now()) / 1000));
  };

  const [timeLeft, setTimeLeft] = useState<number>(computeRemaining);

  useEffect(() => {
    const endTimeMs = new Date(startedAt).getTime() + durationMinutes * 60 * 1000;
    const tick = () => {
      const nowMs = Date.now();
      const remainingSec = Math.max(0, Math.ceil((endTimeMs - nowMs) / 1000));
      setTimeLeft(remainingSec);
      if (remainingSec <= 0 && nowMs - lastAutoSubmitAt.current >= 5000) {
        lastAutoSubmitAt.current = nowMs;
        onExpireRef.current();
      }
    };
    tick();
    const timerInterval = window.setInterval(tick, 1000);
    return () => window.clearInterval(timerInterval);
  }, [startedAt, durationMinutes]);

  return (
    <div
      className={`flex shrink-0 items-center gap-1 px-2 sm:px-3 py-1.5 rounded-xl font-mono text-sm font-bold border ${
        timeLeft < 300
          ? 'bg-red-50 text-red-600 border-red-200 animate-pulse'
          : 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
      title="Thời gian làm bài đếm liên tục và không tạm dừng"
    >
      <Clock className="w-4 h-4" />
      <span>{formatTime(timeLeft)}</span>
    </div>
  );
});

export const QuizPlayerPage: React.FC = () => {
  const { quizId } = useParams<{ quizId: string }>();
  const navigate = useNavigate();
  const { state } = useLocation();
  const navState = state as { returnTo?: string; preloadedAttempt?: PreloadedAttemptBundle } | null;
  const origin = navState?.returnTo;
  const returnTo = typeof origin === 'string' && /^\/(practice(\?subject=[^/]+)?|courses\/[\w-]+(?:\/lessons\/[\w-]+)?)$/.test(origin)
    ? origin : '/practice';

  const initialBundle: PreloadedAttemptBundle | null =
    navState && navState.preloadedAttempt?.quizId === quizId ? (navState.preloadedAttempt ?? null) : null;

  const [attempt, setAttempt] = useState<AttemptStart | null>(() => initialBundle?.attempt ?? null);
  const [currentIndex, setCurrentIndex] = useState(() => initialBundle?.savedIndex ?? 0);
  /** 1: the next question comes in from the right. -1: going back. */
  const [direction, setDirection] = useState(1);
  const [hasNavigated, setHasNavigated] = useState(false);
  const goTo = (index: number) => {
    setHasNavigated(true);
    setDirection(index < currentIndex ? -1 : 1);
    setCurrentIndex(index);
  };
  const [answers, setAnswers] = useState<Record<string, any>>(() => initialBundle?.answers ?? {});
  const [markedReview, setMarkedReview] = useState<Record<string, boolean>>(() => initialBundle?.markedReview ?? {});
  const [loading, setLoading] = useState(() => !initialBundle);
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const debounceTimers = useRef<Record<string, any>>({});
  const pendingSaves = useRef<Record<string, any>>({});
  const submitInFlight = useRef(false);
  const activeSecondsRef = useRef<number>(initialBundle?.elapsedSeconds ?? 0);
  const preloadedQuizIdRef = useRef<string | null>(initialBundle ? (quizId ?? null) : null);
  const leavingQuizRef = useRef(false);

  const leaveQuizCleanly = (to: string, navStateOut?: Record<string, unknown>) => {
    leavingQuizRef.current = true;
    const finish = () => navigate(to, { replace: true, state: navStateOut });
    if (window.history.state?.inQuiz) {
      let done = false;
      const onPop = () => {
        if (done) return;
        done = true;
        window.removeEventListener('popstate', onPop);
        finish();
      };
      window.addEventListener('popstate', onPop);
      window.history.back();
      window.setTimeout(onPop, 120);
    } else {
      finish();
    }
  };

  // 1. Khởi tạo / khôi phục attempt (0ms nếu đã pre-fetch từ modal/nút bấm)
  useEffect(() => {
    if (!quizId) return;
    if (preloadedQuizIdRef.current === quizId) {
      preloadedQuizIdRef.current = null;
      void preloadResultPage();
      return;
    }
    void startOrResumeAttempt();
  }, [quizId]);

  const startOrResumeAttempt = async () => {
    if (!quizId) return;
    setLoading(true);
    try {
      const bundle = await fetchQuizAttemptBundle(quizId);
      if (bundle.alreadyFinishedAttemptId) {
        navigate(`/results/${bundle.alreadyFinishedAttemptId}`, { state: { returnTo } });
        return;
      }
      setAnswers(bundle.answers);
      setMarkedReview(bundle.markedReview);
      setCurrentIndex(bundle.savedIndex);
      setAttempt(bundle.attempt);
      activeSecondsRef.current = bundle.elapsedSeconds;
      void preloadResultPage();
    } catch (err: any) {
      toast.error(err.response?.data?.detail?.error?.message || 'Không thể bắt đầu bài làm');
      navigate(returnTo, { replace: true });
    } finally {
      setLoading(false);
    }
  };

  // 2. Persist local state whenever currentIndex or markedReview changes
  useEffect(() => {
    if (attempt) {
      let saved: Record<string, unknown> = {};
      try {
        saved = JSON.parse(localStorage.getItem(`quiz_meta_${attempt.id}`) || '{}');
      } catch {
        saved = {};
      }
      localStorage.setItem(`quiz_meta_${attempt.id}`, JSON.stringify({ ...saved, currentIndex }));
    }
  }, [currentIndex, attempt]);

  // Tell the study assistant which question is on screen (it stays away from timed quizzes).
  const setQuizScreen = useScreenStore((state) => state.setQuiz);
  useEffect(() => {
    const question = attempt?.questions?.[currentIndex];
    setQuizScreen(attempt && question
      ? { attemptId: attempt.id, questionId: question.id, number: currentIndex + 1, timed: attempt.duration_minutes > 0 }
      : null);
    return () => setQuizScreen(null);
  }, [attempt, currentIndex, setQuizScreen]);

  // 3. Track wall-clock duration and auto-sync periodically
  useEffect(() => {
    if (!attempt) return;
    const startTimeMs = new Date(attempt.started_at).getTime();
    const interval = setInterval(() => {
      const elapsed = Math.max(0, Math.floor((Date.now() - startTimeMs) / 1000));
      activeSecondsRef.current = elapsed;
      // Sync progress to server every 5 seconds
      if (elapsed % 5 === 0) {
        apiClient.patch(`/attempts/${attempt.id}/progress`, {
          duration_seconds: elapsed,
        }).then(({ data }) => {
          if (!Number.isInteger(data.duration_minutes)) return;
          setAttempt((current) => current?.id === attempt.id && data.duration_minutes > current.duration_minutes
            ? { ...current, duration_minutes: data.duration_minutes } : current);
        }).catch(() => {});
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [attempt]);

  // 5. Intercept browser back button & page unload
  useEffect(() => {
    if (!window.history.state?.inQuiz) window.history.pushState({ ...window.history.state, inQuiz: true }, '');

    const handlePopState = (e: PopStateEvent) => {
      if (leavingQuizRef.current) return;
      e.preventDefault();
      window.history.pushState({ ...window.history.state, inQuiz: true }, '');
      setShowExitModal(true);
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (leavingQuizRef.current) return;
      e.preventDefault();
      e.returnValue = '';
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, []);

  // 6. Answer change with debounce autosave
  const handleAnswerChange = (questionId: string, val: any) => {
    setAnswers((prev) => ({ ...prev, [questionId]: val }));
    pendingSaves.current[questionId] = val;

    if (debounceTimers.current[questionId]) {
      clearTimeout(debounceTimers.current[questionId]);
    }

    if (!attempt) return;
    debounceTimers.current[questionId] = setTimeout(async () => {
      try {
        await apiClient.patch(`/attempts/${attempt.id}/answers/${questionId}`, {
          answer: val,
        });
        delete pendingSaves.current[questionId];
      } catch (err) {
        console.error('Autosave failed:', err);
      }
    }, 400);
  };

  const toggleReview = (qId: string) => {
    if (!attempt) return;
    const pinned = !markedReview[qId];
    setMarkedReview((prev) => ({ ...prev, [qId]: pinned }));
    setPin(attempt.id, qId, pinned).catch(() => {
      setMarkedReview((prev) => ({ ...prev, [qId]: !pinned }));
      toast.error('Chưa lưu được ghim, thử lại nhé.');
    });
  };

  // 7. Flush pending saves and exit cleanly
  const clearDebounceTimers = () => {
    Object.values(debounceTimers.current).forEach((timer) => clearTimeout(timer));
    debounceTimers.current = {};
  };

  const handleConfirmExit = async () => {
    clearDebounceTimers();
    if (attempt) {
      // Flush any pending unsaved answers
      const entries = Object.entries(pendingSaves.current);
      pendingSaves.current = {};
      const saves: Promise<any>[] = entries.map(([qId, val]) =>
        apiClient.patch(`/attempts/${attempt.id}/answers/${qId}`, { answer: val }).catch(() => {})
      );
      saves.push(
        apiClient.patch(`/attempts/${attempt.id}/progress`, {
          duration_seconds: activeSecondsRef.current,
        }).catch(() => {})
      );
      await Promise.all(saves);
    }
    setShowExitModal(false);
    leaveQuizCleanly(returnTo);
  };

  // 8. Submit
  const handleSubmit = async (automatic = false) => {
    if (!attempt || submitInFlight.current) return;
    submitInFlight.current = true;
    setSubmitting(true);
    clearDebounceTimers();
    try {
      // Flush any pending saves
      const entries = Object.entries(pendingSaves.current);
      pendingSaves.current = {};
      if (entries.length > 0) {
        await Promise.all(entries.map(([qId, val]) =>
          apiClient.patch(`/attempts/${attempt.id}/answers/${qId}`, { answer: val }).catch(() => {})
        ));
      }

      const submitRes = await apiClient.post<AttemptResult>(`/attempts/${attempt.id}/submit`, null, { params: { automatic } });
      invalidateWrongQuestionsCache();
      setShowConfirmModal(false);
      leaveQuizCleanly(`/results/${attempt.id}`, {
        returnTo,
        preloadedResult: submitRes.data,
        preloadedPinned: markedReview,
      });
    } catch (err: any) {
      const duration = err.response?.data?.detail?.duration_minutes;
      if (automatic && err.response?.status === 409 && Number.isInteger(duration)) {
        setAttempt((current) => current?.id === attempt.id ? { ...current, duration_minutes: duration } : current);
      } else {
        toast.error(err.response?.data?.detail?.error?.message || 'Có lỗi khi nộp bài');
      }
      submitInFlight.current = false;
      setSubmitting(false);
    }
  };

  const answeredCount = useMemo(() => Object.keys(answers).filter(
    (k) => answers[k] !== undefined && answers[k] !== null && answers[k] !== '' && answers[k]?.length !== 0
  ).length, [answers]);

  if (loading || !attempt) {
    return (
      <div data-page-loading className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-sm font-medium text-slate-600">Đang tải đề thi và tiến độ làm bài...</p>
        </div>
      </div>
    );
  }

  const questions = attempt.questions || [];
  const currentQuestion = questions[currentIndex];
  const totalQuestions = questions.length;
  const unansweredCount = totalQuestions - answeredCount;

  const Renderer = currentQuestion ? getQuestionRenderer(currentQuestion.type) : null;

  return (
    <div className="relative flex min-h-dvh flex-col overflow-x-clip">
      <header className="sticky top-0 z-30 mx-auto w-full max-w-7xl bg-white px-4 pt-2 sm:px-6 lg:px-8">
        <div className="flex min-h-14 items-center justify-between gap-1 rounded-[20px] border border-slate-200 bg-white px-2 py-1.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2 sm:gap-4">
            <button type="button" onClick={() => setShowExitModal(true)} title="Rời bài thi" aria-label="Rời bài thi"
              className="flex size-9 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full text-sm font-semibold text-slate-700 hover:bg-slate-100 sm:w-auto sm:px-3">
              <ArrowLeft className="size-4" />
              <span className="hidden sm:inline">Rời bài thi</span>
            </button>
            <h1 className="whitespace-nowrap border-l border-slate-200 pl-2 text-sm font-bold tabular-nums text-slate-900 sm:pl-4">
              <span className="sr-only">Bài làm trắc nghiệm. </span>
              <span className="sr-only font-medium text-slate-500 sm:not-sr-only sm:mr-2">Đã trả lời </span>
              {answeredCount}/{totalQuestions}<span className="hidden sm:inline"> câu</span>
            </h1>
          </div>
          <div className="flex shrink-0 items-center gap-1 sm:gap-3">
            {attempt.duration_minutes > 0 && (
              <QuizCountdown
                startedAt={attempt.started_at}
                durationMinutes={attempt.duration_minutes}
                onExpire={() => void handleSubmit(true)}
              />
            )}

            <button
              type="button"
              onClick={() => setShowConfirmModal(true)}
              aria-label="Nộp bài"
              className="px-3 sm:px-4 min-h-10 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold rounded-full transition-colors flex items-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Nộp bài</span>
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

      {/* Main Workspace */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative pt-4 pb-6 flex-1 w-full grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Left Column: Question Area */}
        <div className="min-w-0 md:col-span-8 flex flex-col">
          {currentQuestion && (
            <div className="quiz-card-in flex min-w-0 flex-1 flex-col rounded-[28px] bg-white p-5 border border-slate-200 shadow-xs sm:p-8">
              {/* Question Meta Bar */}
              <div className="flex flex-wrap gap-2 items-center justify-between pb-4 mb-6 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 bg-blue-100 text-blue-700 font-bold rounded-lg text-sm">
                    Câu {currentIndex + 1} / {totalQuestions}
                  </span>
                  <span className="text-xs text-slate-500 font-medium capitalize">
                    {currentQuestion.points} điểm
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => useIssueReportStore.getState().openReport({
                      category: 'wrong_answer',
                      contextLabel: `Câu ${currentIndex + 1}/${totalQuestions}`,
                      questionId: currentQuestion.id,
                      quizId: attempt.quiz_id,
                    })}
                    title="Báo lỗi câu hỏi này"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Báo lỗi</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleReview(currentQuestion.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      markedReview[currentQuestion.id]
                        ? 'bg-amber-100 text-amber-800 border border-amber-300'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    <Bookmark className={`w-3.5 h-3.5 ${markedReview[currentQuestion.id] ? 'fill-amber-600' : ''}`} />
                    {markedReview[currentQuestion.id] ? 'Đã ghim xem lại' : 'Ghim xem lại'}
                  </button>
                </div>
              </div>

              <div
                key={currentQuestion.id}
                className="question-in flex-1"
                style={{ '--from': direction, '--enter-delay': hasNavigated ? '0ms' : '280ms' } as React.CSSProperties}
              >
              {/* Question Content */}
              <QuestionContent
                content={currentQuestion.content}
                imageUrl={currentQuestion.config?.image_url}
                className="text-slate-900 text-lg sm:text-xl font-semibold leading-relaxed mb-6 sm:mb-8"
              />

              {/* Question Interactive Component */}
              <div className="mb-8">
                {Renderer && (
                  <Renderer
                    key={currentQuestion.id}
                    question={currentQuestion}
                    value={answers[currentQuestion.id]}
                    onChange={(val) => handleAnswerChange(currentQuestion.id, val)}
                  />
                )}
              </div>
              </div>

              {/* Pagination Controls */}
              <div className="flex flex-wrap gap-2 items-center justify-between pt-6 border-t border-slate-100">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => goTo(Math.max(0, currentIndex - 1))}
                  className="px-3 sm:px-4 min-h-12 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm rounded-full transition flex items-center gap-2 disabled:opacity-30 disabled:hover:bg-transparent cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" /> Câu trước
                </button>

                <button
                  type="button"
                  disabled={currentIndex === totalQuestions - 1}
                  onClick={() => goTo(Math.min(totalQuestions - 1, currentIndex + 1))}
                  className="px-3 sm:px-5 min-h-12 py-2 bg-blue-700 hover:bg-blue-800 text-white font-semibold text-sm rounded-full transition flex items-center gap-2 disabled:opacity-30 cursor-pointer"
                >
                  Câu tiếp theo <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Question Navigator Palette (Desktop / iPad) */}
        <div className="hidden md:block md:col-span-4">
          <div className="quiz-palette-in sticky top-20 rounded-[28px] bg-white p-4 lg:p-6 border border-slate-200 shadow-xs">
            <h3 className="font-bold text-slate-900 text-sm mb-4 flex items-center justify-between">
              <span>Bảng danh sách câu hỏi</span>
              <span className="text-xs font-normal text-slate-500">{totalQuestions} câu</span>
            </h3>

            {/* Grid of numbers */}
            <div className="grid grid-cols-4 lg:grid-cols-5 gap-2 mb-6 max-h-[360px] overflow-y-auto p-1">
              {questions.map((q, idx) => {
                const isAnswered =
                  answers[q.id] !== undefined &&
                  answers[q.id] !== null &&
                  answers[q.id] !== '' &&
                  answers[q.id]?.length !== 0;
                const isCurrent = idx === currentIndex;
                const isMarked = markedReview[q.id];

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => goTo(idx)}
                    className={`relative py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center cursor-pointer ${
                      isCurrent
                        ? 'ring-2 ring-blue-600 ring-offset-2 bg-blue-600 text-white shadow-xs'
                        : isAnswered
                        ? 'bg-sky-200 text-sky-950 hover:bg-sky-300'
                        : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {idx + 1}
                    {isMarked && (
                      <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-amber-500 rounded-full ring-2 ring-white"></span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Legend */}
            <div className="space-y-2 pt-4 border-t border-slate-100 text-xs text-slate-600 font-medium">
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-md bg-blue-600"></span>
                <span>Đang làm hiện tại</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-md bg-sky-200"></span>
                <span>Đã trả lời ({answeredCount})</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-md bg-slate-50 border border-slate-200"></span>
                <span>Chưa làm ({unansweredCount})</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 rounded-full bg-amber-500"></span>
                <span>Đánh dấu xem lại</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowConfirmModal(true)}
              className="w-full mt-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl transition shadow-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" /> Nộp bài thi
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs" onClick={() => setMobileDrawerOpen(false)}></div>
          <div className="animate-in slide-in-from-right relative ml-auto w-80 max-w-full bg-white h-dvh p-6 flex flex-col shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-4">
              <h3 className="font-bold text-slate-900">Danh sách câu hỏi</h3>
              <button type="button" aria-label="Đóng danh sách câu hỏi" onClick={() => setMobileDrawerOpen(false)} className="p-2.5 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid auto-rows-min grid-cols-5 gap-2 overflow-y-auto min-h-0 flex-1 p-1">
              {questions.map((q, idx) => {
                const isAnswered = answers[q.id] !== undefined && answers[q.id] !== null && answers[q.id] !== '';
                const isCurrent = idx === currentIndex;
                const isMarked = markedReview[q.id];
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
                        ? 'bg-blue-600 text-white'
                        : isAnswered
                        ? 'bg-sky-200 text-sky-950'
                        : 'bg-slate-50 text-slate-600 border border-slate-200'
                    }`}
                  >
                    {idx + 1}
                    {isMarked && <span className="absolute top-1 right-1 w-2 h-2 bg-amber-500 rounded-full"></span>}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileDrawerOpen(false);
                setShowConfirmModal(true);
              }}
              className="w-full mt-4 py-3 bg-emerald-600 text-white font-semibold rounded-xl"
            >
              Nộp bài thi
            </button>
          </div>
        </div>
      )}

      {/* Exit Confirmation Modal */}
      {showExitModal && (
        <div data-quiz-overlay className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setShowExitModal(false)}>
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs" aria-hidden="true" />
          <div className="relative bg-white rounded-2xl max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto w-full p-6 shadow-xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95 duration-150 will-change-transform" onClick={(e) => e.stopPropagation()}>
            <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
              <BookOpen className="w-6 h-6" />
            </div>

            <div className="text-center">
              <h3 className="text-lg font-bold text-slate-900">Rời khỏi phòng thi?</h3>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Hệ thống đã tự động lưu lại các câu trả lời của bạn (
                <strong className="text-blue-600 font-semibold">{answeredCount} / {totalQuestions} câu</strong>).
                <br />
                <span className="block mt-2 p-2 bg-amber-50 text-amber-800 rounded-lg text-xs font-medium border border-amber-200 text-left">
                  ⚠️ <strong>Lưu ý:</strong> Thời gian làm bài vẫn <strong>tiếp tục đếm ngược và KHÔNG tạm dừng</strong>. Bạn cần quay lại làm tiếp trước khi hết thời gian quy định!
                </span>
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowExitModal(false)}
                className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition cursor-pointer"
              >
                Ở lại làm tiếp
              </button>
              <button
                type="button"
                onClick={handleConfirmExit}
                className="w-full py-2.5 px-4 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-xl text-sm transition shadow-xs cursor-pointer"
              >
                Rời phòng thi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {showConfirmModal && (
        <div data-quiz-overlay className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setShowConfirmModal(false)}>
          <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs" aria-hidden="true" />
          <div className="relative bg-white rounded-2xl max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto w-full p-6 shadow-xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95 duration-150 will-change-transform" onClick={(e) => e.stopPropagation()}>
            <div className="w-12 h-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center">
              <h3 className="text-lg font-bold text-slate-900">Xác nhận nộp bài?</h3>
              {unansweredCount > 0 ? (
                <p className="text-sm text-slate-600 mt-2">
                  Bạn còn <strong className="text-amber-600">{unansweredCount} câu hỏi</strong> chưa hoàn thành câu trả lời. Bạn có chắc chắn muốn nộp bài ngay bây giờ?
                </p>
              ) : (
                <p className="text-sm text-slate-600 mt-2">
                  Bạn đã trả lời đầy đủ <strong className="text-emerald-600">{totalQuestions} câu hỏi</strong>. Bạn có chắc chắn muốn nộp bài?
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition cursor-pointer"
              >
                Tiếp tục làm bài
              </button>
              <button
                type="button"
                data-quiz-submit
                disabled={submitting}
                onClick={() => void handleSubmit()}
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-xl text-sm transition shadow-xs disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Đang nộp...' : 'Xác nhận nộp bài'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
