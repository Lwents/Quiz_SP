import React, { useEffect, useState } from 'react';
import {
  Clock,
  Award,
  X,
  Play,
  CheckCircle2,
} from 'lucide-react';

export interface ConfirmQuizInfo {
  id: string;
  title: string;
  duration_minutes: number;
  pass_score?: number;
  max_attempts?: number;
  allow_restart?: boolean;
  question_count?: number;
  isInProgress?: boolean;
}

interface ConfirmStartQuizModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  /** Only offered for a quiz that is already under way: drop the old attempt and start over. */
  onRestart?: () => Promise<void> | void;
  quiz: ConfirmQuizInfo | null;
}

export const ConfirmStartQuizModal: React.FC<ConfirmStartQuizModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  onRestart,
  quiz,
}) => {
  const [askRestart, setAskRestart] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [starting, setStarting] = useState(false);
  useEffect(() => {
    if (!isOpen) {
      setAskRestart(false);
      setStarting(false);
      setRestarting(false);
    } else {
      void import('../pages/QuizPlayerPage').catch(() => {});
    }
  }, [isOpen]);
  if (!isOpen || !quiz) return null;

  const duration = quiz.duration_minutes || 0;
  const passScore = quiz.pass_score ?? 5.0;
  const maxAttempts = quiz.max_attempts ?? 0;
  const canRestart = Boolean(
    quiz.isInProgress && onRestart && (quiz.allow_restart ?? (duration === 0 && maxAttempts === 0)),
  );

  return (
    <div data-quiz-overlay className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150" aria-hidden="true" />
      <div
        className="bg-white rounded-3xl shadow-2xl max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto w-full border border-slate-100 animate-in zoom-in-95 duration-150 relative will-change-transform"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-6 pb-4 border-b border-slate-100 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${
              quiz.isInProgress ? 'bg-amber-100 text-amber-700' : 'bg-(--subject-soft) text-(--subject)'
            }`}>
              {quiz.isInProgress ? <Play className="w-6 h-6 fill-amber-600" /> : <Clock className="w-6 h-6" />}
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-(--subject) block">
                {quiz.isInProgress ? 'Tiếp tục bài kiểm tra' : 'Xác nhận bắt đầu thi'}
              </span>
              <h2 className="text-base sm:text-lg font-extrabold text-slate-900 leading-snug">
                {quiz.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-xl hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 p-6">
          <div className="p-3.5 rounded-2xl bg-(--subject-soft) border border-(--subject-line) flex items-center gap-3">
            <Clock className="w-5 h-5 text-(--subject) shrink-0" />
            <div>
              <span className="text-[11px] font-semibold text-slate-500 block">Thời gian làm bài</span>
              <span className="text-sm sm:text-base font-extrabold text-(--subject-dark)">
                {duration > 0 ? `${duration} phút` : 'Tự do'}
              </span>
            </div>
          </div>

          <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-100/80 flex items-center gap-3">
            <Award className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <span className="text-[11px] font-semibold text-slate-500 block">Điểm đạt tối thiểu</span>
              <span className="text-sm sm:text-base font-extrabold text-emerald-900">
                {passScore} / 10 điểm
              </span>
            </div>
          </div>
        </div>

        {canRestart ? (
          <div className="mx-6 mb-5 rounded-2xl border border-rose-200 bg-rose-50/70 p-4 text-xs sm:text-sm text-rose-950">
            {askRestart ? (
              <div className="space-y-3">
                <p>
                  Bài đang làm dở sẽ bị <strong>xóa</strong>, gồm các câu đã trả lời và các câu đã ghim. Bài mới bắt đầu từ câu 1. Không hoàn tác được.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={restarting}
                    onClick={async () => { setRestarting(true); try { await onRestart!(); } finally { setRestarting(false); } }}
                    className="rounded-xl bg-rose-600 px-4 py-2 font-bold text-white hover:bg-rose-700 disabled:opacity-60 cursor-pointer"
                  >
                    {restarting ? 'Đang xóa…' : 'Xóa bài cũ và làm lại'}
                  </button>
                  <button type="button" disabled={restarting} onClick={() => setAskRestart(false)}
                    className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
                    Giữ bài cũ
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>Bạn đang có một bài làm dở của đề này. Muốn làm bài mới thay vì tiếp tục?</span>
                <button type="button" onClick={() => setAskRestart(true)}
                  className="rounded-xl border border-rose-300 bg-white px-4 py-2 font-bold text-rose-700 hover:bg-rose-100 cursor-pointer">
                  Làm lại từ đầu
                </button>
              </div>
            )}
          </div>
        ) : quiz.isInProgress ? (
          <div className="mx-6 mb-5 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs sm:text-sm text-amber-950">
            Đề này không cho phép hủy bài đang làm dở để làm lại từ đầu{duration > 0 ? ' (đồng hồ vẫn tiếp tục chạy)' : ''}. Hãy bấm <strong>Tiếp tục làm bài thi</strong> bên dưới.
          </div>
        ) : null}

        {/* Modal Footer */}
        <div className="p-5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={starting || restarting}
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold text-xs sm:text-sm transition disabled:opacity-50 cursor-pointer"
          >
            Hủy bỏ
          </button>

          <button
            type="button"
            disabled={starting || restarting}
            onClick={async () => {
              setStarting(true);
              try {
                await onConfirm();
              } finally {
                setStarting(false);
              }
            }}
            className={`px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm text-white shadow-md transition flex items-center gap-2 disabled:opacity-75 cursor-pointer ${
              quiz.isInProgress
                ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-500/20'
                : 'bg-(--subject) hover:bg-(--subject-dark)'
            }`}
          >
            {starting ? (
              <>
                <span className="size-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                <span>Đang mở bài...</span>
              </>
            ) : quiz.isInProgress ? (
              <>
                <Play className="w-4 h-4 fill-white" />
                <span>Tiếp tục làm bài thi</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>Bắt đầu làm bài thi ngay</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
