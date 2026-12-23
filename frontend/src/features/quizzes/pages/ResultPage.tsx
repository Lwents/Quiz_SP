import { ResultHero } from '../components/ResultHero';
import { fetchPinnedIds, setPin } from '../../pins/api';
import { toast } from '../../../shared/stores/toastStore';
import { useIssueReportStore } from '../../../shared/stores/issueReportStore';
import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import 'katex/dist/katex.min.css';
import { MathText } from '../../../shared/components/MathText';
import { apiClient } from '../../../shared/api/client';
import { useAuthStore } from '../../../shared/stores/authStore';
import { AttemptResult } from '../../../shared/types';
import { QuestionContent } from '../../../shared/components/QuestionContent';
import {
  CheckCircle2,
  XCircle,
  ArrowLeft,
  Bookmark,
  Flag,
} from 'lucide-react';

interface AnswerReviewSummaryProps {
  rev: any;
  isCorrect: boolean;
}

const AnswerReviewSummary: React.FC<AnswerReviewSummaryProps> = React.memo(({ rev, isCorrect }) => {
  const qType = rev.question?.type;
  const config = rev.question?.config || {};

  // 1. Dạng câu hỏi GHÉP NỐI (matching / drag_drop hoặc có config.pairs)
  const isMatching =
    qType === 'matching' ||
    qType === 'drag_drop' ||
    (Array.isArray(config.pairs) && config.pairs.length > 0);

  if (isMatching && Array.isArray(config.pairs) && config.pairs.length > 0) {
    let userMap: Record<string, string> = {};
    if (rev.user_answer && typeof rev.user_answer === 'object' && !Array.isArray(rev.user_answer)) {
      userMap = rev.user_answer;
    } else if (typeof rev.user_answer === 'string') {
      try {
        const parsed = JSON.parse(rev.user_answer);
        if (typeof parsed === 'object' && !Array.isArray(parsed)) {
          userMap = parsed;
        }
      } catch {
        userMap = {};
      }
    }

    return (
      <div className="space-y-2.5 text-sm bg-slate-50/90 p-4 rounded-xl mb-4 border border-slate-200">
        <div className="font-bold text-xs uppercase tracking-wider text-slate-500 mb-2">
          Chi tiết kết quả ghép nối:
        </div>
        <div className="border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-100 bg-white shadow-2xs">
          {config.pairs.map((pair: any, pIdx: number) => {
            const userMatch = userMap[pair.left] || userMap[pair.left?.trim?.()];
            const isMatchCorrect = Boolean(
              userMatch && userMatch.trim().toLowerCase() === String(pair.right).trim().toLowerCase()
            );

            return (
              <div
                key={pIdx}
                className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm ${
                  isMatchCorrect
                    ? 'bg-emerald-50/25'
                    : userMatch
                    ? 'bg-rose-50/25'
                    : 'bg-slate-50/40'
                }`}
              >
                {/* Vế trái (câu hỏi) */}
                <div className="flex items-center gap-2.5 min-w-0 sm:w-5/12">
                  <span className="w-5 h-5 rounded-none bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0 border border-slate-200">
                    {pIdx + 1}
                  </span>
                  <span className="font-semibold text-slate-800 break-words leading-relaxed">
                    {pair.left}
                  </span>
                </div>

                {/* Trạng thái Đúng / Sai */}
                <div className="flex items-center gap-1.5 shrink-0">
                  {isMatchCorrect ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-100/80 px-2 py-0.5 rounded">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Chính xác
                    </span>
                  ) : userMatch ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 bg-rose-100/80 px-2 py-0.5 rounded">
                      <XCircle className="w-3.5 h-3.5 text-rose-600" /> Chưa đúng
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                      Chưa nối
                    </span>
                  )}
                </div>

                {/* Kết quả ghép của bạn & Đáp án đúng */}
                <div className="flex-1 min-w-0 sm:text-right space-y-0.5">
                  <div className="flex items-center sm:justify-end gap-1.5">
                    <span className="text-xs text-slate-500">Bạn ghép:</span>
                    <span
                      className={`font-semibold ${
                        isMatchCorrect
                          ? 'text-emerald-800'
                          : userMatch
                          ? 'text-rose-700 line-through'
                          : 'text-slate-400 italic'
                      }`}
                    >
                      {userMatch || '(Bỏ trống)'}
                    </span>
                  </div>
                  {!isMatchCorrect && (
                    <div className="flex items-center sm:justify-end gap-1.5 text-xs">
                      <span className="text-slate-500">Đáp án chuẩn:</span>
                      <span className="font-bold text-emerald-700">
                        {pair.right}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // 2. Dạng câu hỏi SẮP XẾP THỨ TỰ (ordering)
  const isOrdering =
    qType === 'ordering' ||
    (Array.isArray(config.correct_order) && config.correct_order.length > 0);

  if (isOrdering && Array.isArray(config.correct_order)) {
    let userOrderList: string[] = [];
    if (Array.isArray(rev.user_answer)) {
      userOrderList = rev.user_answer;
    } else if (typeof rev.user_answer === 'string') {
      try {
        const parsed = JSON.parse(rev.user_answer);
        if (Array.isArray(parsed)) userOrderList = parsed;
        else userOrderList = [rev.user_answer];
      } catch {
        userOrderList = [rev.user_answer];
      }
    }

    return (
      <div className="space-y-2 text-sm bg-slate-50 p-4 rounded-xl mb-4 border border-slate-100">
        <div>
          <span className="font-semibold text-slate-700">Thứ tự bạn chọn: </span>
          <span className={`font-medium ${!isCorrect ? 'text-rose-700 font-bold' : 'text-slate-900'}`}>
            {userOrderList.length > 0
              ? userOrderList.map((item, idx) => `${idx + 1}. ${item}`).join(' ➔ ')
              : '(Bỏ trống)'}
          </span>
        </div>
        <div>
          <span className="font-semibold text-emerald-700">Thứ tự chuẩn: </span>
          <span className="text-emerald-900 font-bold">
            {config.correct_order.map((item: string, idx: number) => `${idx + 1}. ${item}`).join(' ➔ ')}
          </span>
        </div>
      </div>
    );
  }

  // Show the option's content so students need not revisit the quiz.
  const formatChoice = (value: unknown): string => {
    if (qType === 'true_false') {
      if (value === true || value === 'true') return 'Đúng';
      if (value === false || value === 'false') return 'Sai';
    }
    const options: { id: unknown; text: string }[] = Array.isArray(config.options) ? config.options : [];
    const key = String(value).trim().toLowerCase();
    const index = options.findIndex((option) => String(option.id).trim().toLowerCase() === key
      || String(option.text).trim().toLowerCase() === key);
    if (index >= 0) {
      // Options are not lettered on screen, so show their own words rather than a letter to count down to.
      return String(options[index].text);
    }
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  };
  const formatAnswer = (value: unknown): string => {
    if (value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) return '(Bỏ trống)';
    return Array.isArray(value) ? value.map(formatChoice).join('; ') : formatChoice(value);
  };
  const correctAnswer = config.correct ?? config.accepted_answers;
  const hasCorrectAnswer = correctAnswer !== null && correctAnswer !== undefined
    && correctAnswer !== '' && (!Array.isArray(correctAnswer) || correctAnswer.length > 0);

  return (
    <div className="space-y-2 text-sm bg-slate-50 p-4 rounded-xl mb-4 border border-slate-100 [overflow-wrap:anywhere]">
      <div>
        <span className="font-semibold text-slate-700">Câu trả lời của bạn: </span>
        <span className={`font-medium ${!isCorrect ? 'text-rose-700 font-bold' : 'text-slate-900'}`}>
          <MathText text={formatAnswer(rev.user_answer)} />
        </span>
      </div>
      {hasCorrectAnswer && (
        <div>
          <span className="font-semibold text-emerald-700">Đáp án chuẩn: </span>
          <span className="text-emerald-900 font-bold">
            <MathText text={formatAnswer(correctAnswer)} />
          </span>
        </div>
      )}
    </div>
  );
});

export const ResultPage: React.FC = () => {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();
  const origin = useLocation().state?.returnTo;
  const [backPath, backLabel] = origin === '/dashboard' ? ['/dashboard', 'Lịch sử làm bài']
    : origin === '/profile?tab=stats' ? ['/profile?tab=stats', 'Tiến độ của tôi']
    : ['/practice', 'Danh sách bài tập'];
  const userId = useAuthStore((state) => state.user?.id);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [filterMode, setFilterMode] = useState<'all' | 'wrong' | 'answered-wrong' | 'correct' | 'pinned'>('all');
  const [pinned, setPinned] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!userId || !attemptId) return;
    let active = true;
    apiClient.get<AttemptResult>(`/attempts/${attemptId}/result`).then(({ data }) => {
      if (active) setResult(data);
    }).catch((err) => {
      if (!active) return;
      toast.error(err.response?.data?.detail?.error?.message || 'Không thể tải kết quả bài làm');
      navigate(backPath, { replace: true });
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attemptId, userId, navigate, backPath]);

  useEffect(() => {
    if (attemptId) fetchPinnedIds(attemptId).then(setPinned).catch(() => {});
  }, [attemptId]);

  const togglePin = (questionId: string) => {
    if (!result || !attemptId) return;
    const next = !pinned[questionId];
    setPinned((prev) => ({ ...prev, [questionId]: next }));
    setPin(attemptId, questionId, next).catch(() => {
      setPinned((prev) => ({ ...prev, [questionId]: !next }));
      toast.error('Chưa lưu được ghim, thử lại nhé.');
    });
  };

  const reviews = useMemo(() => result?.questions_review || [], [result?.questions_review]);
  const reviewNumberById = useMemo(() => {
    const map = new Map<string, number>();
    reviews.forEach((item, index) => map.set(item.question.id, index + 1));
    return map;
  }, [reviews]);

  if (loading || !result) {
    return (
      <div data-page-loading className="min-h-screen flex items-center justify-center bg-white">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-sm font-medium text-slate-600">Đang chấm điểm và tổng hợp kết quả...</p>
        </div>
      </div>
    );
  }

  const hasAnswer = (answer: unknown): boolean => {
    if (answer === null || answer === undefined) return false;
    if (typeof answer === 'string') return answer.trim().length > 0;
    if (Array.isArray(answer)) return answer.some(hasAnswer);
    if (typeof answer === 'object') return Object.values(answer).some(hasAnswer);
    return true;
  };
  const answeredWrong = reviews.filter((item) =>
    (item.is_correct === 'false' || item.is_correct === 'partial') && hasAnswer(item.user_answer));
  const answeredWrongIds = new Set(answeredWrong.map((item) => item.question.id));
  const filteredReviews = reviews.filter((item) => {
    if (filterMode === 'pinned') return Boolean(pinned[item.question.id]);
    if (filterMode === 'answered-wrong') return answeredWrongIds.has(item.question.id);
    if (filterMode === 'correct') return item.is_correct === 'true';
    if (filterMode === 'wrong') return item.is_correct !== 'true';
    return true;
  });

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
      {/* Back button */}
      <button
        type="button"
        onClick={() => navigate(backPath, { replace: true })}
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 mb-6 transition cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> {backLabel}
      </button>

      <ResultHero result={result} />

      {/* Detailed Review Section */}
      {reviews.length > 0 && (
        <div className="space-y-6">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Chi tiết đáp án & lời giải</h2>
            </div>

            <div className="flex flex-wrap items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  filterMode === 'all' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Tất cả ({reviews.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('wrong')}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  filterMode === 'wrong' ? 'bg-rose-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Chưa đúng ({result.incorrect_count + result.unanswered_count})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('answered-wrong')}
                aria-pressed={filterMode === 'answered-wrong'}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${filterMode === 'answered-wrong' ? 'bg-rose-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
              >
                Đã trả lời sai ({answeredWrong.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('correct')}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  filterMode === 'correct' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-50'
                }`}
              >
                Câu đúng ({result.correct_count})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('pinned')}
                aria-pressed={filterMode === 'pinned'}
                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg transition cursor-pointer ${filterMode === 'pinned' ? 'bg-amber-500 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
              >
                <Bookmark className="w-3.5 h-3.5" /> Đã ghim ({reviews.filter((item) => pinned[item.question.id]).length})
              </button>
            </div>
          </div>

          <div className="space-y-5">
            {filterMode === 'answered-wrong' && filteredReviews.length === 0 && <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-slate-600">Không có câu đã trả lời sai trong lượt làm này.</p>}
            {filterMode === 'pinned' && filteredReviews.length === 0 && <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-slate-600">Lượt làm này chưa có câu nào được ghim.</p>}
            {filteredReviews.map((rev) => {
              const isCorrect = rev.is_correct === 'true';
              const isPartial = rev.is_correct === 'partial';
              const qId = rev.question.id;
              return (
                <div
                  key={qId}
                  className={`bg-white rounded-2xl border p-6 transition-all shadow-xs ${
                    isCorrect
                      ? 'border-emerald-200/80 bg-emerald-50/15'
                      : isPartial
                      ? 'border-amber-200 bg-amber-50/20'
                      : 'border-rose-200/80 bg-rose-50/15'
                  }`}
                >
                  {/* Question Header Status */}
                  <div className="flex items-center justify-between pb-3 mb-4 border-b border-slate-100">
                    <span className="font-bold text-sm text-slate-800">Câu {reviewNumberById.get(qId) ?? 0}</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => useIssueReportStore.getState().openReport({
                          category: 'wrong_answer',
                          contextLabel: `Câu ${reviewNumberById.get(qId) ?? 0} · ${result.quiz_title}`,
                          questionId: qId,
                          quizId: result.quiz_id,
                        })}
                        aria-label="Báo lỗi câu này"
                        title="Báo lỗi câu này"
                        className="rounded-lg p-1.5 cursor-pointer text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Flag className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePin(qId)}
                        aria-pressed={Boolean(pinned[qId])}
                        aria-label={pinned[qId] ? 'Bỏ ghim câu này' : 'Ghim câu này'}
                        title={pinned[qId] ? 'Bỏ ghim' : 'Ghim để xem lại'}
                        className={`rounded-lg p-1.5 cursor-pointer ${pinned[qId] ? 'bg-amber-100 text-amber-700' : 'text-slate-400 hover:bg-slate-100'}`}
                      >
                        <Bookmark className={`w-4 h-4 ${pinned[qId] ? 'fill-amber-500' : ''}`} />
                      </button>
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-lg ${
                          isCorrect
                            ? 'bg-emerald-100 text-emerald-800'
                            : isPartial
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {isCorrect ? 'Chính xác' : isPartial ? 'Đúng một phần' : 'Chưa chính xác'} ({rev.score} / {rev.max_score} điểm)
                      </span>
                    </div>
                  </div>

                  {/* Question Content */}
                  <QuestionContent
                    content={rev.question.content}
                    imageUrl={rev.question.config?.image_url}
                    className="text-base font-medium text-slate-900 mb-4"
                  />

                  {/* User Answer vs Correct Answer Summary */}
                  <AnswerReviewSummary rev={rev} isCorrect={isCorrect} />

                  {/* Original Static Explanation */}
                  {rev.question.explanation && (
                    <div className="p-3.5 bg-blue-50/70 border border-blue-100/90 rounded-xl text-xs text-blue-900">
                      <strong className="block mb-1 text-blue-700 font-bold">Giải thích chi tiết:</strong>
                      {rev.question.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
