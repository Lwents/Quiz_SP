import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Flag, ImagePlus, Send, Trash2, X } from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { apiErrorMessage } from '../../shared/api/errorMessage';
import { useDialogClose } from '../../shared/motion/useDialogClose';
import { useAuthStore } from '../../shared/stores/authStore';
import { useIssueReportStore, type IssueCategory } from '../../shared/stores/issueReportStore';
import { toast } from '../../shared/stores/toastStore';

const CATEGORIES: { id: IssueCategory; label: string }[] = [
  { id: 'wrong_answer', label: 'Sai đáp án / đề' },
  { id: 'display', label: 'Lỗi hiển thị / công thức' },
  { id: 'broken_action', label: 'Nút / tính năng lỗi' },
  { id: 'other', label: 'Lỗi khác / góp ý' },
];

const MAX_DATA_URL_CHARS = 650_000;

/** Resize and compress a screenshot so even high-DPI PNGs upload quickly and stay crisp. */
async function compressScreenshot(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn tệp hình ảnh (PNG, JPG hoặc WebP).');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const maxEdge = 1280;
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Không xử lý được ảnh trên trình duyệt này.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);

    for (const quality of [0.82, 0.68, 0.55]) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= MAX_DATA_URL_CHARS) return dataUrl;
    }
    throw new Error('Ảnh quá lớn, hãy chọn ảnh nhỏ hơn.');
  } finally {
    bitmap.close();
  }
}

export const IssueReportModal: React.FC = () => {
  const user = useAuthStore((state) => state.user);
  const open = useIssueReportStore((state) => state.open);
  const context = useIssueReportStore((state) => state.context);
  const closeReport = useIssueReportStore((state) => state.closeReport);
  const { pathname, search } = useLocation();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [category, setCategory] = useState<IssueCategory>('other');
  const [message, setMessage] = useState('');
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [processingImage, setProcessingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const { dialog, close } = useDialogClose(() => {
    setMessage('');
    setScreenshot(null);
    closeReport();
  });

  useEffect(() => {
    if (!open) return;
    setCategory(context?.category ?? 'other');
    setMessage('');
    setScreenshot(null);
    if (!dialog.current?.open) dialog.current?.showModal();
  }, [open, context, dialog]);

  if (!open || !user) return null;

  const pagePath = `${pathname}${search}`.slice(0, 300);

  const attachFile = async (file: File) => {
    setProcessingImage(true);
    try {
      const compressed = await compressScreenshot(file);
      setScreenshot(compressed);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Không đọc được ảnh này.');
    } finally {
      setProcessingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePaste = (event: React.ClipboardEvent) => {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          void attachFile(file);
          return;
        }
      }
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = message.trim();
    if (trimmed.length < 3 || submitting || processingImage) return;
    setSubmitting(true);
    try {
      const device = `${window.innerWidth < 768 ? 'mobile' : 'desktop'} · ${window.innerWidth}×${window.innerHeight}`;
      await apiClient.post('/issue-reports', {
        category,
        message: trimmed,
        page_path: pagePath,
        context_label: context?.contextLabel ?? null,
        question_id: context?.questionId ?? null,
        lesson_id: context?.lessonId ?? null,
        quiz_id: context?.quizId ?? null,
        device_info: device,
        screenshot_data: screenshot,
      });
      toast.success('Đã gửi báo lỗi tới quản trị viên. Cảm ơn bạn đã đóng góp!', 'Đã ghi nhận');
      close();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Chưa gửi được báo lỗi. Bạn thử lại sau nhé.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      data-dialog-motion
      aria-labelledby="issue-report-title"
      onCancel={(e) => { e.preventDefault(); close(); }}
      onClick={(e) => { if (e.target === dialog.current) close(); }}
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[min(30rem,calc(100vw-1.5rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/45"
    >
      <form onSubmit={(e) => void handleSubmit(e)} onPaste={handlePaste} className="flex flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-rose-50 text-rose-600">
              <Flag className="size-4" />
            </span>
            <div>
              <h2 id="issue-report-title" className="text-base font-bold text-slate-900">Báo lỗi / Góp ý</h2>
              <p className="text-xs text-slate-500">Trang hiện tại sẽ được tự động đính kèm.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Đóng"
            className="grid size-9 cursor-pointer place-items-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-5" />
          </button>
        </header>

        <div className="space-y-4 p-5">
          {context?.contextLabel && (
            <div className="rounded-xl border border-blue-100 bg-blue-50/70 px-3 py-2 text-xs font-semibold text-blue-800">
              Ngữ cảnh: {context.contextLabel}
            </div>
          )}

          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Loại vấn đề</p>
            <div className="grid grid-cols-2 gap-2">
              {CATEGORIES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={category === item.id}
                  onClick={() => setCategory(item.id)}
                  className={`cursor-pointer rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                    category === item.id
                      ? 'border-blue-600 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">Mô tả ngắn</span>
            <textarea
              required
              minLength={3}
              maxLength={2000}
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Ví dụ: Câu này đáp án đúng phải là B, hoặc bấm nút không phản hồi…"
              className="w-full resize-none rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </label>

          <div>
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wide text-slate-500">
              Ảnh chụp màn hình (tùy chọn)
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void attachFile(file);
              }}
            />
            {screenshot ? (
              <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-2">
                <img
                  src={screenshot}
                  alt="Ảnh chụp màn hình đính kèm"
                  className="mx-auto max-h-44 rounded-lg object-contain"
                />
                <button
                  type="button"
                  onClick={() => setScreenshot(null)}
                  aria-label="Gỡ ảnh đính kèm"
                  className="absolute right-3 top-3 inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-900/80 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-900"
                >
                  <Trash2 className="size-3.5" /> Gỡ ảnh
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={processingImage}
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-3 py-3 text-xs font-semibold text-slate-600 transition-colors hover:border-blue-400 hover:bg-blue-50/50 hover:text-blue-700 disabled:opacity-50"
              >
                <ImagePlus className="size-4" />
                {processingImage ? 'Đang xử lý ảnh…' : 'Chọn ảnh hoặc nhấn Ctrl + V để dán ảnh chụp'}
              </button>
            )}
          </div>
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3.5">
          <button
            type="button"
            onClick={close}
            className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={submitting || processingImage || message.trim().length < 3}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <Send className="size-4" />
            {submitting ? 'Đang gửi…' : 'Gửi báo lỗi'}
          </button>
        </footer>
      </form>
    </dialog>
  );
};
