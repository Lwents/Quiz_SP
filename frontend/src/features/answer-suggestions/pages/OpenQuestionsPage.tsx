import React, { useEffect, useMemo, useState } from 'react';
import { HelpCircle, Send, CheckCircle2, Clock, XCircle, ChevronDown } from 'lucide-react';
import { apiClient } from '../../../shared/api/client';
import { QuestionContent } from '../../../shared/components/QuestionContent';
import { getQuestionRenderer } from '../../question/question-registry';
import { toast } from '../../../shared/stores/toastStore';
import type { BaseQuestion } from '../../../shared/types';

interface MySuggestion { answer: unknown; note?: string | null; status: 'PENDING' | 'ACCEPTED' | 'REJECTED'; answer_text: string }
interface OpenQuestion { id: string; type: string; content: string; config: Record<string, any>; explanation?: string | null; suggestion_count: number; my_suggestion: MySuggestion | null }
interface OpenGroup { quiz_id: string; quiz_title: string; subject_name?: string | null; questions: OpenQuestion[] }

const STATUS: Record<MySuggestion['status'], { label: string; className: string; Icon: React.FC<{ className?: string }> }> = {
  PENDING: { label: 'Đang chờ giáo viên kiểm tra', className: 'bg-amber-50 text-amber-800 border-amber-200', Icon: Clock },
  ACCEPTED: { label: 'Đã được duyệt', className: 'bg-emerald-50 text-emerald-800 border-emerald-200', Icon: CheckCircle2 },
  REJECTED: { label: 'Chưa đúng, bạn có thể gửi lại', className: 'bg-rose-50 text-rose-800 border-rose-200', Icon: XCircle },
};

const errorMessage = (err: any) => err?.response?.data?.detail?.error?.message || 'Không gửi được đáp án. Vui lòng thử lại.';

const QuestionCard: React.FC<{ index: number; question: OpenQuestion; onSaved: (id: string, s: MySuggestion) => void }> = ({ index, question, onSaved }) => {
  const [value, setValue] = useState<any>(question.my_suggestion?.answer ?? undefined);
  const [note, setNote] = useState(question.my_suggestion?.note ?? '');
  const [sending, setSending] = useState(false);
  const Renderer = getQuestionRenderer(question.type as BaseQuestion['type']);
  const asQuestion = { ...question, points: 1, difficulty: 'MEDIUM' } as unknown as BaseQuestion;
  const status = question.my_suggestion ? STATUS[question.my_suggestion.status] : null;

  const send = async () => {
    setSending(true);
    try {
      const res = await apiClient.post(`/answer-suggestions/questions/${question.id}`, { answer: value, note: note.trim() || null });
      onSaved(question.id, { answer: res.data.answer, note, status: res.data.status, answer_text: res.data.answer_text });
      toast.success('Đã gửi đáp án đề xuất. Cảm ơn bạn!');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby={`q-${question.id}`}>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-semibold">
        <span id={`q-${question.id}`} className="rounded-lg bg-blue-50 px-2.5 py-1 text-blue-700">Câu {index}</span>
        <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-slate-600">{question.suggestion_count} lượt đề xuất</span>
      </div>
      <QuestionContent content={question.content} imageUrl={question.config?.image_url} className="mb-4 text-base font-medium leading-relaxed text-slate-900" />
      {question.explanation && (
        <p className="mb-4 rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-800">{question.explanation}</p>
      )}
      <div className="mb-4">
        <Renderer key={question.id} question={asQuestion} value={value} onChange={setValue} disabled={sending} />
      </div>
      <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor={`note-${question.id}`}>Ghi chú / nguồn (không bắt buộc)</label>
      <textarea id={`note-${question.id}`} value={note} maxLength={500} rows={2} onChange={(e) => setNote(e.target.value)}
        placeholder="Ví dụ: theo slide chương 2, trang 14" className="mb-4 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        {status ? (
          <span className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm ${status.className}`}>
            <status.Icon className="h-4 w-4" />{status.label}: <strong className="font-semibold">{question.my_suggestion?.answer_text}</strong>
          </span>
        ) : <span className="text-sm text-slate-500">Bạn chưa đề xuất đáp án cho câu này.</span>}
        <button type="button" onClick={send} disabled={sending || value === undefined || value === '' || (Array.isArray(value) && value.length === 0)}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
          <Send className="h-4 w-4" />{question.my_suggestion ? 'Gửi lại đáp án' : 'Gửi đáp án đề xuất'}
        </button>
      </div>
    </article>
  );
};

export const OpenQuestionsPage: React.FC = () => {
  const [groups, setGroups] = useState<OpenGroup[] | null>(null);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  useEffect(() => {
    apiClient.get('/answer-suggestions/open')
      .then((res) => { setGroups(res.data.groups); setOpen(Object.fromEntries(res.data.groups.slice(0, 1).map((g: OpenGroup) => [g.quiz_id, true]))); })
      .catch(() => { setGroups([]); toast.error('Không tải được danh sách câu hỏi.'); });
  }, []);

  const total = useMemo(() => (groups || []).reduce((n, g) => n + g.questions.length, 0), [groups]);
  const saved = (id: string, s: MySuggestion) => setGroups((gs) => (gs || []).map((g) => ({
    ...g, questions: g.questions.map((q) => (q.id === id ? { ...q, my_suggestion: s, suggestion_count: q.suggestion_count + (q.my_suggestion ? 0 : 1) } : q)),
  })));

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <header className="mb-6">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900"><HelpCircle className="h-7 w-7 text-blue-600" />Câu hỏi cần bổ sung đáp án</h1>
        <p className="mt-2 text-sm text-slate-600">
          Những câu dưới đây chưa có đáp án đã kiểm chứng. Bạn có thể đọc đề, xem các đáp án đã bị chấm sai, và gửi đáp án nếu biết.
          Giáo viên sẽ kiểm tra lại trước khi đưa vào đề. Phần này không tính điểm.
        </p>
      </header>
      {groups === null && <p className="text-slate-500">Đang tải…</p>}
      {groups !== null && total === 0 && <p className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-600">Hiện không có câu nào cần bổ sung đáp án.</p>}
      <div className="space-y-4">
        {(groups || []).map((g) => (
          <section key={g.quiz_id} className="rounded-2xl border border-slate-200 bg-slate-50">
            <button type="button" aria-expanded={!!open[g.quiz_id]} onClick={() => setOpen((o) => ({ ...o, [g.quiz_id]: !o[g.quiz_id] }))}
              className="flex w-full items-center justify-between gap-3 rounded-2xl px-5 py-4 text-left hover:bg-slate-100">
              <span>
                <span className="block font-semibold text-slate-900">{g.quiz_title}</span>
                <span className="text-sm text-slate-500">{g.subject_name ? `${g.subject_name} · ` : ''}{g.questions.length} câu</span>
              </span>
              <ChevronDown className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${open[g.quiz_id] ? 'rotate-180' : ''}`} />
            </button>
            {open[g.quiz_id] && (
              <div className="space-y-4 px-3 pb-4 sm:px-5">
                {g.questions.map((q, i) => <QuestionCard key={q.id} index={i + 1} question={q} onSaved={saved} />)}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
};
