import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bookmark, CheckCircle2, Flame, Play, RotateCcw, X } from 'lucide-react';
import { subjectStyle } from '../../../shared/components/SubjectArt';
import type { ReviewBankDraftSummary } from '../../../shared/types';

export interface ConfirmReviewTarget {
  subjectId: string;
  subjectName: string;
  subjectCode?: string;
  wrongCount: number;
  pinnedCount: number;
  reviewCount: number;
  draft: ReviewBankDraftSummary;
}

interface ConfirmReviewModalProps {
  target: ConfirmReviewTarget | null;
  onClose: () => void;
  onContinue: () => void;
  onRestart: () => Promise<void> | void;
}

/** Lets a learner resume a server-saved review-bank session or discard the draft and start fresh from question 1. */
export const ConfirmReviewModal: React.FC<ConfirmReviewModalProps> = ({
  target,
  onClose,
  onContinue,
  onRestart,
}) => {
  const [askRestart, setAskRestart] = useState(false);
  const [restarting, setRestarting] = useState(false);

  useEffect(() => {
    if (!target) {
      setAskRestart(false);
      setRestarting(false);
    } else {
      void import('../pages/WrongQuestionsPage').catch(() => {});
    }
  }, [target]);

  if (!target) return null;

  const draftTotal = Math.max(target.draft.total_count, target.draft.answered_count, target.reviewCount);

  return createPortal(
    <div
      className="subject-theme fixed inset-0 z-[110] flex items-center justify-center p-4"
      style={subjectStyle(target.subjectName, target.subjectCode)}
      onClick={onClose}
      onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}
    >
      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150" aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-review-title"
        className="relative w-full max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-3xl border border-slate-100 bg-white shadow-2xl animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 p-6 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700 shadow-xs">
              <Play className="size-6 fill-amber-600" />
            </div>
            <div>
              <span className="block text-xs font-bold uppercase tracking-wider text-(--subject)">
                Tiếp tục bài ôn tập{target.subjectCode ? ` · ${target.subjectCode}` : ''}
              </span>
              <h2 id="confirm-review-title" className="text-base sm:text-lg font-extrabold leading-snug text-slate-900">
                {target.subjectName}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="cursor-pointer rounded-xl p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 p-6 pb-4">
          <div className="flex items-center gap-3 rounded-2xl border border-emerald-100/90 bg-emerald-50/75 p-3.5">
            <CheckCircle2 className="size-5 shrink-0 text-emerald-600" />
            <div>
              <span className="block text-[11px] font-semibold text-slate-500">Đã trả lời</span>
              <span className="text-sm sm:text-base font-extrabold text-emerald-900 tabular-nums">
                {target.draft.answered_count} / {draftTotal} câu
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-2xl border border-(--subject-line) bg-(--subject-soft) p-3.5">
            <RotateCcw className="size-5 shrink-0 text-(--subject)" />
            <div>
              <span className="block text-[11px] font-semibold text-slate-500">Đang dừng ở</span>
              <span className="text-sm sm:text-base font-extrabold text-(--subject-dark) tabular-nums">
                Câu {target.draft.current_index + 1}
              </span>
            </div>
          </div>
        </div>

        {(target.wrongCount > 0 || target.pinnedCount > 0) && (
          <div className="flex flex-wrap items-center gap-2 px-6 pb-4">
            {target.wrongCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-700">
                <Flame className="size-3.5" /> {target.wrongCount} câu từng sai
              </span>
            )}
            {target.pinnedCount > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                <Bookmark className="size-3.5 fill-amber-500 text-amber-600" /> {target.pinnedCount} câu đã ghim
              </span>
            )}
          </div>
        )}

        <div className="mx-6 mb-5 rounded-2xl border border-rose-200 bg-rose-50/70 p-4 text-xs sm:text-sm text-rose-950">
          {askRestart ? (
            <div className="space-y-3">
              <p>
                Tiến độ đang làm dở ({target.draft.answered_count} câu đã chọn) sẽ bị <strong>xóa</strong> để bắt đầu lại từ câu 1. Không hoàn tác được.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={restarting}
                  onClick={async () => {
                    setRestarting(true);
                    try {
                      await onRestart();
                    } finally {
                      setRestarting(false);
                    }
                  }}
                  className="cursor-pointer rounded-xl bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-700 disabled:opacity-60"
                >
                  {restarting ? 'Đang xóa…' : 'Xóa bài cũ và làm lại'}
                </button>
                <button
                  type="button"
                  disabled={restarting}
                  onClick={() => setAskRestart(false)}
                  className="cursor-pointer rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
                >
                  Giữ bài cũ
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>Bạn đang làm dở bài ôn môn này. Muốn làm lại từ đầu thay vì tiếp tục?</span>
              <button
                type="button"
                onClick={() => setAskRestart(true)}
                className="cursor-pointer rounded-xl border border-rose-300 bg-white px-4 py-2 font-bold text-rose-700 hover:bg-rose-100"
              >
                Làm lại từ đầu
              </button>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-slate-50 p-5">
          <button
            type="button"
            disabled={restarting}
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-slate-200 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 transition hover:bg-slate-100 disabled:opacity-50"
          >
            Hủy bỏ
          </button>
          <button
            type="button"
            disabled={restarting}
            onClick={onContinue}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-amber-600 px-5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-md shadow-amber-500/20 transition hover:bg-amber-700 disabled:opacity-50"
          >
            <Play className="size-4 fill-white" />
            <span>Tiếp tục làm bài ôn</span>
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
