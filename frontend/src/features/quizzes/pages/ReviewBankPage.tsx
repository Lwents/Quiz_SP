import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Bookmark, Flame, Layers, Play, RotateCcw, Sparkles } from 'lucide-react';
import { PageHead } from '../../banners/PageHead';
import { SubjectArt, subjectStyle } from '../../../shared/components/SubjectArt';
import { SubjectCardsLoading } from '../../../shared/components/SubjectCard';
import { useFeature } from '../../../shared/stores/featureStore';
import { toast } from '../../../shared/stores/toastStore';
import type { WrongQuestionSubjectSummary } from '../../../shared/types';
import { ConfirmReviewModal, type ConfirmReviewTarget } from '../components/ConfirmReviewModal';
import { deleteReviewBankDraft, fetchWrongQuestionsSummary } from '../wrongQuestionsClient';

export const ReviewBankPage: React.FC = () => {
  const navigate = useNavigate();
  const autoplay = useFeature('auto_subject_art');
  const [items, setItems] = useState<WrongQuestionSubjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingResume, setPendingResume] = useState<ConfirmReviewTarget | null>(null);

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

  const openUnifiedReview = (item: WrongQuestionSubjectSummary) => {
    const draft = item.draft ?? null;
    if (draft && (draft.answered_count > 0 || draft.checked_count > 0)) {
      setPendingResume({
        subjectId: item.subject_id,
        subjectName: item.subject_name || 'Môn học',
        subjectCode: item.subject_code || '',
        wrongCount: item.wrong_question_count || 0,
        pinnedCount: item.pinned_question_count || 0,
        reviewCount: item.total_review_count ?? item.wrong_question_count ?? 0,
        draft,
      });
      return;
    }
    navigate(`/review-bank/${item.subject_id}`, {
      state: { returnTo: '/review-bank', initialMode: 'all' },
    });
  };

  const totalWrong = items.reduce((sum, item) => sum + (item.wrong_question_count || 0), 0);
  const totalPinned = items.reduce((sum, item) => sum + (item.pinned_question_count || 0), 0);
  const totalReview = items.reduce((sum, item) => sum + (item.total_review_count ?? item.wrong_question_count), 0);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <PageHead
        title="Ôn câu sai & đã ghim"
        about="Tự động gộp chung toàn bộ câu trả lời sai và câu bạn đã ghim theo từng môn để luyện lại liền mạch trong một lượt."
      >
        <Link
          to="/dashboard"
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-blue-700 shadow-xs transition hover:bg-blue-50 hover:text-blue-900"
        >
          <ArrowLeft className="size-4" /> Lịch sử làm bài
        </Link>
      </PageHead>

      {!loading && items.length > 0 && (
        <section className="relative overflow-hidden rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-[0_18px_40px_-30px_rgba(15,23,42,0.35)] sm:p-6">
          <div className="pointer-events-none absolute -right-12 -top-16 size-56 rounded-full bg-gradient-to-br from-blue-100/70 via-indigo-100/40 to-transparent blur-2xl" />
          <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/25">
                <Layers className="size-7" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Kho ôn gộp · {items.length} môn học
                </p>
                <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <span className="text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
                    {totalReview} câu cần ôn
                  </span>
                  <span className="text-sm font-medium text-slate-500">
                    (đã khử trùng câu vừa sai vừa ghim)
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center">
              <div className="flex items-center gap-3 rounded-2xl border border-rose-200/80 bg-gradient-to-br from-rose-50 to-white px-4 py-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                  <Flame className="size-4.5" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold text-rose-700">Câu trả lời sai</p>
                  <p className="text-lg font-extrabold leading-tight text-rose-900 tabular-nums">{totalWrong}</p>
                </div>
              </div>

              <div className="flex items-center gap-3 rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50 to-white px-4 py-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-600">
                  <Bookmark className="size-4.5 fill-amber-500 text-amber-600" />
                </span>
                <div>
                  <p className="text-[11px] font-semibold text-amber-800">Câu đã ghim</p>
                  <p className="text-lg font-extrabold leading-tight text-amber-950 tabular-nums">{totalPinned}</p>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {loading ? (
        <SubjectCardsLoading label="Đang tải kho ôn tập..." />
      ) : items.length === 0 ? (
        <div className="rounded-[28px] border border-slate-200/80 bg-white px-6 py-16 text-center shadow-xs space-y-4">
          <div className="mx-auto flex size-16 items-center justify-center rounded-3xl bg-emerald-100 text-emerald-700">
            <Sparkles className="size-8" />
          </div>
          <h2 className="text-xl font-extrabold text-slate-900">Chưa có câu sai hoặc câu đã ghim nào</h2>
          <p className="mx-auto max-w-md text-sm leading-relaxed text-slate-600">
            Khi bạn nộp đề trắc nghiệm hoặc bấm nút <strong>Ghim xem lại</strong> trên câu hỏi chưa chắc chắn, hệ thống sẽ tự gom chung theo từng môn tại đây để bạn luyện lại.
          </p>
          <Link
            to="/practice"
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-blue-700 px-6 text-sm font-bold text-white transition hover:bg-blue-800"
          >
            Đi tới Luyện tập <ArrowRight className="size-4" />
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900">
              Chọn môn để làm lại
            </h2>
            <p className="text-xs font-medium text-slate-500">
              Mỗi lượt ôn tự động gộp cả câu sai lẫn câu đã ghim, ưu tiên câu mới nhất lên trước
            </p>
          </div>

          <div className="stagger grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => {
              const wrongCount = item.wrong_question_count || 0;
              const pinnedCount = item.pinned_question_count || 0;
              const reviewCount = item.total_review_count ?? wrongCount;
              const name = item.subject_name || 'Môn học';
              const code = item.subject_code || '';
              const draft = item.draft && (item.draft.answered_count > 0 || item.draft.checked_count > 0) ? item.draft : null;
              const draftTotal = draft ? Math.max(draft.total_count, draft.answered_count, reviewCount) : reviewCount;
              return (
                <article
                  key={item.subject_id}
                  data-art-auto={autoplay || undefined}
                  data-art-visible="true"
                  data-subject-card={code || name}
                  style={subjectStyle(name, code)}
                  className="subject-card"
                >
                  <SubjectArt name={name} code={code} className="-z-10 size-full min-h-0" />

                  <button
                    type="button"
                    data-quiz-entry={item.subject_id}
                    aria-label={draft
                      ? `Làm tiếp ${draft.answered_count}/${draftTotal} câu ôn môn ${name}`
                      : `Ôn ${reviewCount} câu sai và đã ghim môn ${name}`}
                    onMouseEnter={() => { void import('./WrongQuestionsPage').catch(() => {}); }}
                    onClick={() => openUnifiedReview(item)}
                    className="absolute inset-0 cursor-pointer rounded-[inherit]"
                  />

                  <div className="pointer-events-none absolute inset-x-4 top-4 flex items-center justify-between gap-2">
                    {code ? (
                      <span className="rounded-full bg-black/28 px-3 py-1 text-xs font-bold tracking-wide text-white backdrop-blur-md ring-1 ring-white/20">
                        {code}
                      </span>
                    ) : <span />}
                    {draft ? (
                      <span className="rounded-full bg-emerald-500 px-3 py-1 text-xs font-extrabold text-white shadow-xs tabular-nums">
                        Đang làm dở {draft.answered_count}/{draftTotal}
                      </span>
                    ) : (
                      <span className="rounded-full bg-white/92 px-3 py-1 text-xs font-extrabold text-slate-900 shadow-xs tabular-nums">
                        {reviewCount} câu ôn
                      </span>
                    )}
                  </div>

                  <div className="subject-label pointer-events-none relative mx-3 mb-3 rounded-[22px] p-4">
                    <h3 className="line-clamp-2 text-lg font-extrabold leading-snug text-balance text-white">
                      {name}
                    </h3>

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {wrongCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/28 px-2.5 py-0.5 text-xs font-bold text-white ring-1 ring-rose-200/40">
                          <Flame className="size-3.5 text-rose-200" /> {wrongCount} sai
                        </span>
                      )}
                      {pinnedCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/28 px-2.5 py-0.5 text-xs font-bold text-white ring-1 ring-amber-200/45">
                          <Bookmark className="size-3.5 fill-amber-300 text-amber-200" /> {pinnedCount} đã ghim
                        </span>
                      )}
                    </div>

                    <div className="mt-3.5 flex items-center justify-between gap-3 pt-2.5 border-t border-white/15">
                      <span className="text-xs font-semibold text-white/85">
                        {draft ? `Đang dừng ở câu ${draft.current_index + 1}` : 'Gộp chung sai & ghim'}
                      </span>
                      <button
                        type="button"
                        onMouseEnter={() => { void import('./WrongQuestionsPage').catch(() => {}); }}
                        onClick={() => openUnifiedReview(item)}
                        className="subject-action pointer-events-auto"
                        aria-label={draft ? `Làm tiếp môn ${name}` : `Ôn tập ngay môn ${name}`}
                      >
                        {draft ? (
                          <><Play className="size-3.5 fill-current" /> Làm tiếp <ArrowRight className="size-4" /></>
                        ) : (
                          <><RotateCcw className="size-3.5" /> Ôn tập ngay <ArrowRight className="size-4" /></>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      <ConfirmReviewModal
        target={pendingResume}
        onClose={() => setPendingResume(null)}
        onContinue={() => {
          if (!pendingResume) return;
          const sid = pendingResume.subjectId;
          setPendingResume(null);
          navigate(`/review-bank/${sid}`, { state: { returnTo: '/review-bank', initialMode: 'all' } });
        }}
        onRestart={async () => {
          if (!pendingResume) return;
          const sid = pendingResume.subjectId;
          try {
            await deleteReviewBankDraft(sid);
            setPendingResume(null);
            navigate(`/review-bank/${sid}`, { state: { returnTo: '/review-bank', initialMode: 'all' } });
          } catch (err: any) {
            toast.error(err?.response?.data?.detail?.error?.message || 'Không xóa được bài làm dở. Hãy thử lại.');
          }
        }}
      />
    </div>
  );
};
