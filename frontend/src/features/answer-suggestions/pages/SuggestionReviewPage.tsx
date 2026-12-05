import React, { useCallback, useEffect, useState } from 'react';
import { Check, X, Inbox } from 'lucide-react';
import { apiClient } from '../../../shared/api/client';
import { QuestionContent } from '../../../shared/components/QuestionContent';
import { toast } from '../../../shared/stores/toastStore';

type Status = 'PENDING' | 'ACCEPTED' | 'REJECTED';
interface Suggestion {
  id: string; status: Status; updated_at: string; note?: string | null; answer_text: string;
  user: { full_name: string; email: string };
  question: { id: string; type: string; content: string; image_url?: string | null; explanation?: string | null; still_open: boolean; quizzes: string[] };
}

const TABS: { key: Status | ''; label: string }[] = [
  { key: 'PENDING', label: 'Chờ duyệt' }, { key: 'ACCEPTED', label: 'Đã duyệt' }, { key: 'REJECTED', label: 'Đã bỏ' }, { key: '', label: 'Tất cả' },
];
const BADGE: Record<Status, string> = { PENDING: 'bg-amber-50 text-amber-800', ACCEPTED: 'bg-emerald-50 text-emerald-800', REJECTED: 'bg-slate-100 text-slate-600' };
const LABEL: Record<Status, string> = { PENDING: 'Chờ duyệt', ACCEPTED: 'Đã duyệt', REJECTED: 'Đã bỏ' };

export const SuggestionReviewPage: React.FC = () => {
  const [tab, setTab] = useState<Status | ''>('PENDING');
  const [items, setItems] = useState<Suggestion[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    setItems(null);
    apiClient.get('/answer-suggestions', { params: tab ? { status_filter: tab } : {} })
      .then((res) => setItems(res.data))
      .catch(() => { setItems([]); toast.error('Không tải được danh sách đề xuất.'); });
  }, [tab]);
  useEffect(load, [load]);

  const act = async (s: Suggestion, action: 'accept' | 'reject') => {
    if (action === 'accept' && !window.confirm(`Ghi đáp án "${s.answer_text}" vào câu hỏi này? Các đề xuất khác đang chờ của câu này sẽ được đánh dấu đã bỏ.`)) return;
    setBusy(s.id);
    try {
      await apiClient.post(`/answer-suggestions/${s.id}/${action}`);
      toast.success(action === 'accept' ? 'Đã ghi đáp án vào câu hỏi.' : 'Đã bỏ đề xuất.');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.detail?.error?.message || 'Thao tác không thành công.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-900">Đáp án học viên đề xuất</h1>
      <p className="mt-2 text-sm text-slate-600">
        Học viên gửi đáp án cho các câu chưa có đáp án đã kiểm chứng. Hãy tự kiểm tra lại (ví dụ trên learning2ne1) rồi
        <strong> Duyệt</strong> để ghi đáp án vào câu hỏi, hoặc <strong>Bỏ</strong>. Câu đã có đáp án vẫn nằm trong đề nháp cho tới khi bạn chuyển nó sang đề xuất bản.
      </p>
      <div role="tablist" className="mt-5 flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.label} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium ${tab === t.key ? 'bg-blue-600 text-white' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'}`}>{t.label}</button>
        ))}
      </div>
      {items === null && <p className="mt-6 text-slate-500">Đang tải…</p>}
      {items !== null && items.length === 0 && (
        <p className="mt-6 flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-6 text-slate-600"><Inbox className="h-5 w-5" />Không có đề xuất nào.</p>
      )}
      <div className="mt-5 space-y-4">
        {(items || []).map((s) => (
          <article key={s.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
              <span className={`rounded-lg px-2.5 py-1 font-semibold ${BADGE[s.status]}`}>{LABEL[s.status]}</span>
              {s.question.quizzes.map((title) => <span key={title} className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-600">{title}</span>)}
              {!s.question.still_open && s.status === 'PENDING' && <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-emerald-700">Câu đã có đáp án</span>}
            </div>
            <QuestionContent content={s.question.content} imageUrl={s.question.image_url ?? undefined} className="mb-3 font-medium text-slate-900" />
            {s.question.explanation && <p className="mb-3 text-sm text-rose-700">{s.question.explanation}</p>}
            <div className="rounded-xl bg-blue-50 px-4 py-3 text-sm text-blue-900">
              <div><span className="text-blue-700">Đáp án đề xuất:</span> <strong>{s.answer_text}</strong></div>
              {s.note && <div className="mt-1"><span className="text-blue-700">Ghi chú:</span> {s.note}</div>}
              <div className="mt-1 text-xs text-blue-700">{s.user.full_name} ({s.user.email}) · {new Date(s.updated_at).toLocaleString('vi-VN')}</div>
            </div>
            {s.status === 'PENDING' && (
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" disabled={busy === s.id} onClick={() => act(s, 'accept')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"><Check className="h-4 w-4" />Duyệt và ghi đáp án</button>
                <button type="button" disabled={busy === s.id} onClick={() => act(s, 'reject')}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><X className="h-4 w-4" />Bỏ</button>
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
};
