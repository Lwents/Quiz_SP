import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ExternalLink, Flag, Maximize2, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { apiErrorMessage } from '../../shared/api/errorMessage';
import { ImageViewer } from '../../shared/components/QuestionContent';
import { toast } from '../../shared/stores/toastStore';
import { dateTime } from '../../shared/utils/format';

interface IssueReportItem {
  id: string;
  user_id: string;
  reporter_name: string;
  reporter_email: string;
  reporter_role: string;
  category: 'wrong_answer' | 'display' | 'broken_action' | 'other';
  message: string;
  page_path: string;
  context_label?: string | null;
  question_id?: string | null;
  lesson_id?: string | null;
  quiz_id?: string | null;
  device_info?: string | null;
  screenshot_data?: string | null;
  status: 'OPEN' | 'RESOLVED';
  admin_note?: string | null;
  resolved_at?: string | null;
  created_at: string;
}

const CATEGORY_LABELS: Record<IssueReportItem['category'], string> = {
  wrong_answer: 'Sai đáp án / đề',
  display: 'Lỗi hiển thị',
  broken_action: 'Tính năng lỗi',
  other: 'Góp ý / khác',
};

const SAFE_PATH = /^\/[a-zA-Z0-9/_?=&%-]*$/;

function resolveIssueLinks(item: IssueReportItem): { primaryPath: string | null; quizPreviewPath: string | null } {
  const validPath = Boolean(item.page_path && SAFE_PATH.test(item.page_path));
  const questionSuffix = item.question_id ? `?question=${encodeURIComponent(item.question_id)}` : '';
  const quizPreviewPath = item.quiz_id ? `/teacher/quizzes/${item.quiz_id}/preview${questionSuffix}` : null;

  if (!validPath) {
    return { primaryPath: quizPreviewPath, quizPreviewPath: null };
  }

  // Reports from an active quiz attempt redirect straight to the read-only preview on the exact question.
  if (item.page_path.startsWith('/practice/') && quizPreviewPath) {
    return { primaryPath: quizPreviewPath, quizPreviewPath: null };
  }

  // Reports from a result page append ?question=<id> so the page highlights and scrolls right to it.
  if (item.page_path.startsWith('/results/') && item.question_id && !item.page_path.includes('question=')) {
    const sep = item.page_path.includes('?') ? '&' : '?';
    return {
      primaryPath: `${item.page_path}${sep}question=${encodeURIComponent(item.question_id)}`,
      quizPreviewPath,
    };
  }

  return {
    primaryPath: item.page_path,
    quizPreviewPath: quizPreviewPath && quizPreviewPath !== item.page_path ? quizPreviewPath : null,
  };
}

export const AdminIssueReports: React.FC = () => {
  const [filter, setFilter] = useState<'ALL' | 'OPEN' | 'RESOLVED'>('OPEN');
  const [items, setItems] = useState<IssueReportItem[]>([]);
  const [openCount, setOpenCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [previewImage, setPreviewImage] = useState<{ src: string; alt: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await apiClient.get<{ open_count: number; items: IssueReportItem[] }>('/admin/issue-reports', {
        params: filter === 'ALL' ? undefined : { status: filter },
      });
      setOpenCount(data.open_count);
      setItems(data.items);
      setNotes((prev) => {
        const next = { ...prev };
        for (const item of data.items) {
          if (next[item.id] === undefined) next[item.id] = item.admin_note ?? '';
        }
        return next;
      });
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Không tải được danh sách báo lỗi.'));
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (item: IssueReportItem, nextStatus: 'OPEN' | 'RESOLVED') => {
    setBusyId(item.id);
    try {
      const { data } = await apiClient.patch<IssueReportItem>(`/admin/issue-reports/${item.id}`, {
        status: nextStatus,
        admin_note: notes[item.id] ?? item.admin_note ?? null,
      });
      setItems((prev) =>
        filter === 'ALL' ? prev.map((entry) => (entry.id === item.id ? data : entry)) : prev.filter((entry) => entry.id !== item.id),
      );
      setOpenCount((count) => count + (nextStatus === 'OPEN' ? 1 : -1));
      toast.success(nextStatus === 'RESOLVED' ? 'Đã đánh dấu đã xử lý.' : 'Đã mở lại báo lỗi.');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Không cập nhật được trạng thái.'));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (item: IssueReportItem) => {
    setBusyId(item.id);
    try {
      await apiClient.delete(`/admin/issue-reports/${item.id}`);
      setItems((prev) => prev.filter((entry) => entry.id !== item.id));
      if (item.status === 'OPEN') setOpenCount((count) => Math.max(0, count - 1));
      toast.success('Đã xóa báo lỗi.');
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Không xóa được báo lỗi.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Báo lỗi từ người dùng</h2>
          <p className="mt-1 text-sm text-slate-500">
            Người dùng gửi từ menu tài khoản, câu hỏi trắc nghiệm hoặc bài giảng.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} />
          Làm mới
        </button>
      </header>

      <div className="flex flex-wrap gap-2">
        {([
          ['OPEN', `Chưa xử lý (${openCount})`],
          ['RESOLVED', 'Đã xử lý'],
          ['ALL', 'Tất cả'],
        ] as const).map(([value, label]) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            className={`cursor-pointer rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
              filter === value
                ? 'bg-blue-600 text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading && items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Đang tải danh sách báo lỗi…
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <Flag className="mx-auto mb-2 size-9 text-slate-300" />
          <p className="text-sm font-semibold text-slate-700">
            {filter === 'OPEN' ? 'Không có báo lỗi nào đang chờ xử lý.' : 'Chưa có báo lỗi nào.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const busy = busyId === item.id;
            const { primaryPath, quizPreviewPath } = resolveIssueLinks(item);
            return (
              <article key={item.id} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <span className={`rounded-full px-2.5 py-1 ${item.status === 'OPEN' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'}`}>
                      {item.status === 'OPEN' ? 'Chưa xử lý' : 'Đã xử lý'}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
                      {CATEGORY_LABELS[item.category] ?? item.category}
                    </span>
                    {item.device_info && (
                      <span className="rounded-full bg-blue-50 px-2.5 py-1 font-medium text-blue-700">
                        {item.device_info}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-slate-500">{dateTime(item.created_at)}</span>
                </div>

                <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-900">{item.message}</p>

                {item.screenshot_data && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setPreviewImage({ src: item.screenshot_data!, alt: `Ảnh báo lỗi từ ${item.reporter_name}` })}
                      className="group relative inline-block cursor-zoom-in overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-1 shadow-2xs"
                    >
                      <img
                        src={item.screenshot_data}
                        alt={`Ảnh báo lỗi từ ${item.reporter_name}`}
                        loading="lazy"
                        className="max-h-52 max-w-full rounded-lg object-contain"
                      />
                      <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-slate-900/80 px-2 py-1 text-[11px] font-semibold text-white">
                        <Maximize2 className="size-3" /> Phóng to
                      </span>
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                  <span>
                    Người gửi: <strong className="text-slate-700">{item.reporter_name}</strong> ({item.reporter_email})
                  </span>
                  {item.context_label && (
                    <span>Ngữ cảnh: <strong className="text-slate-700">{item.context_label}</strong></span>
                  )}
                  {primaryPath && (
                    <Link
                      to={primaryPath}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={primaryPath}
                      className="inline-flex items-center gap-1 font-semibold text-blue-600 hover:underline"
                    >
                      Mở trang lỗi <ExternalLink className="size-3" />
                    </Link>
                  )}
                  {quizPreviewPath && (
                    <Link
                      to={quizPreviewPath}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={quizPreviewPath}
                      className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline"
                    >
                      Xem đề &amp; đáp án <ExternalLink className="size-3" />
                    </Link>
                  )}
                </div>

                <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    value={notes[item.id] ?? ''}
                    onChange={(e) => setNotes((prev) => ({ ...prev, [item.id]: e.target.value }))}
                    placeholder="Ghi chú xử lý (tùy chọn)…"
                    maxLength={1000}
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                  />
                  <div className="flex items-center gap-2">
                    {item.status === 'OPEN' ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void setStatus(item, 'RESOLVED')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="size-3.5" /> Đã xử lý
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void setStatus(item, 'OPEN')}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <RotateCcw className="size-3.5" /> Mở lại
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void remove(item)}
                      aria-label="Xóa báo lỗi"
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                    >
                      <Trash2 className="size-3.5" /> Xóa
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {previewImage && (
        <ImageViewer
          src={previewImage.src}
          alt={previewImage.alt}
          onClose={() => setPreviewImage(null)}
        />
      )}
    </div>
  );
};
