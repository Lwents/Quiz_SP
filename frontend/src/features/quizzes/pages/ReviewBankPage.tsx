import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Bookmark, Flame, RotateCcw, Sparkles } from 'lucide-react';
import { PageHead } from '../../banners/PageHead';
import { subjectStyle } from '../../../shared/components/SubjectArt';
import type { ReviewQuestionMode, WrongQuestionSubjectSummary } from '../../../shared/types';
import { fetchWrongQuestionsSummary } from '../wrongQuestionsClient';

export const ReviewBankPage: React.FC = () => {
  const navigate = useNavigate();
  const [items, setItems] = useState<WrongQuestionSubjectSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchWrongQuestionsSummary()
      .then((data) => {
        if (active) setItems(data);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const openReview = (subjectId: string, initialMode: ReviewQuestionMode = 'all') => {
    navigate(`/review-bank/${subjectId}`, {
      state: { returnTo: '/review-bank', initialMode },
    });
  };

  const totalWrong = items.reduce((sum, item) => sum + (item.wrong_question_count || 0), 0);
  const totalPinned = items.reduce((sum, item) => sum + (item.pinned_question_count || 0), 0);
  const totalReview = items.reduce((sum, item) => sum + (item.total_review_count ?? item.wrong_question_count), 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <PageHead
        title="Ôn câu sai & đã ghim"
        about="Chọn môn học để làm lại các câu trả lời sai và các câu bạn đã ghim xem lại."
      >
        <Link
          to="/dashboard"
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-blue-700 hover:text-blue-900"
        >
          <ArrowLeft className="size-4" /> Lịch sử làm bài
        </Link>
      </PageHead>

      {!loading && items.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl border border-slate-200/80 bg-white px-5 py-4">
            <p className="text-xs font-semibold text-slate-500">Tổng câu cần ôn</p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">{totalReview} câu</p>
          </div>
          <div className="rounded-2xl border border-rose-200/80 bg-rose-50/40 px-5 py-4">
            <p className="text-xs font-semibold text-rose-700">Câu trả lời sai</p>
            <p className="mt-1 text-2xl font-extrabold text-rose-800 tabular-nums">{totalWrong} câu</p>
          </div>
          <div className="rounded-2xl border border-amber-200/80 bg-amber-50/40 px-5 py-4">
            <p className="text-xs font-semibold text-amber-800">Câu đã ghim xem lại</p>
            <p className="mt-1 text-2xl font-extrabold text-amber-900 tabular-nums">{totalPinned} câu</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-48 rounded-[24px]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-[28px] bg-white px-6 py-16 text-center space-y-4">
          <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <Sparkles className="size-7" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-900">Chưa có câu sai hoặc câu đã ghim nào</h2>
          <p className="mx-auto max-w-md text-sm text-slate-600">
            Khi bạn nộp đề trắc nghiệm hoặc bấm nút <strong>Ghim xem lại</strong> trên câu hỏi, hệ thống sẽ tự gom theo từng môn tại đây để bạn luyện lại.
          </p>
          <Link
            to="/practice"
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-blue-700 px-6 text-sm font-bold text-white hover:bg-blue-800"
          >
            Đi tới Luyện tập
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const wrongCount = item.wrong_question_count || 0;
            const pinnedCount = item.pinned_question_count || 0;
            const reviewCount = item.total_review_count ?? wrongCount;
            const name = item.subject_name || 'Môn học';
            const code = item.subject_code || '';
            return (
              <article
                key={item.subject_id}
                style={subjectStyle(name, code)}
                className="subject-theme flex flex-col rounded-[24px] border border-slate-200/80 bg-white p-6 shadow-xs transition hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    {code && (
                      <span className="inline-block rounded-lg bg-(--subject-soft) px-2.5 py-0.5 text-xs font-bold text-(--subject-dark)">
                        {code}
                      </span>
                    )}
                    <h2 className="mt-2 text-lg font-extrabold leading-snug text-slate-900">{name}</h2>
                  </div>
                  <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 tabular-nums">
                    {reviewCount} câu
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  {wrongCount > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-700">
                      <Flame className="size-3.5" /> {wrongCount} câu sai
                    </span>
                  )}
                  {pinnedCount > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                      <Bookmark className="size-3.5 fill-amber-500 text-amber-600" /> {pinnedCount} câu đã ghim
                    </span>
                  )}
                </div>

                <div className="mt-auto pt-5 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-quiz-entry={item.subject_id}
                    onMouseEnter={() => { void import('./WrongQuestionsPage').catch(() => {}); }}
                    onClick={() => openReview(item.subject_id, 'all')}
                    className="inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-(--subject) px-4 text-sm font-bold text-white transition hover:bg-(--subject-dark)"
                  >
                    <RotateCcw className="size-4" /> Làm lại ngay
                  </button>
                  {wrongCount > 0 && pinnedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => openReview(item.subject_id, 'pinned')}
                      className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                      title="Chỉ luyện các câu bạn đã ghim ở môn này"
                    >
                      <Bookmark className="size-3.5" /> Chỉ câu ghim
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
