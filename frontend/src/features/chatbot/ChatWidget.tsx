import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Send, Trash2, X } from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { MarkdownAnswer } from '../../shared/components/MarkdownAnswer';
import { useAuthStore } from '../../shared/stores/authStore';
import { OwlMascot } from './OwlMascot';

interface Message { role: 'user' | 'assistant'; content: string; error?: boolean }

/** No assistant while signing in, taking or previewing a quiz, or inside the network lab (it has its own tutor). */
const QUIET = /^\/(login|register|verify-email|network-lab|practice\/[^/]+|teacher\/quizzes\/[^/]+\/preview)/;

const SUGGESTIONS = [
  'Giải thích mã Hamming thật dễ hiểu',
  'Lập kế hoạch ôn thi 7 ngày cho mình',
  'Cho mình 3 câu tự kiểm tra về truyền dẫn dị bộ',
];

/** The server accepts at most 12 messages and 8000 characters, so only the recent part of the chat is sent. */
function recent(messages: Message[]): Array<{ role: string; content: string }> {
  const out: Array<{ role: string; content: string }> = [];
  let size = 0;
  for (const message of [...messages].reverse()) {
    if (message.error) continue;
    const content = message.content.slice(0, 4000);
    if (out.length >= 12 || size + content.length > 8000) break;
    out.unshift({ role: message.role, content });
    size += content.length;
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

export const ChatWidget: React.FC = () => {
  const userId = useAuthStore((state) => state.user?.id);
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const storage = `cu-chat:${userId}`;

  // The conversation belongs to the signed-in account and lasts for this visit only.
  useEffect(() => {
    try { setMessages(userId ? JSON.parse(sessionStorage.getItem(storage) || '[]') : []); } catch { setMessages([]); }
    setOpen(false);
  }, [userId, storage]);
  useEffect(() => { if (userId) sessionStorage.setItem(storage, JSON.stringify(messages.slice(-30))); }, [messages, storage, userId]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages, busy, open]);
  useEffect(() => { if (open) input.current?.focus(); }, [open]);

  if (!userId || QUIET.test(pathname)) return null;

  const send = async (question: string) => {
    const content = question.trim();
    if (!content || busy) return;
    const next: Message[] = [...messages, { role: 'user', content }];
    setMessages(next);
    setText('');
    setBusy(true);
    try {
      const res = await apiClient.post('/ai/chat', { messages: recent(next) }, { timeout: 90000 });
      setMessages([...next, { role: 'assistant', content: res.data.answer }]);
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      setMessages([...next, { role: 'assistant', error: true, content: typeof detail === 'string' ? detail : 'Không gửi được. Bạn kiểm tra mạng rồi thử lại.' }]);
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} aria-label="Mở trợ lý Cú"
        className="fixed bottom-4 right-4 z-40 flex size-16 items-center justify-center rounded-full border border-blue-100 bg-white shadow-lg transition hover:scale-105 hover:shadow-xl">
        <OwlMascot className="size-12" />
      </button>
    );
  }

  return (
    <section aria-label="Trò chuyện với Cú" onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
      className="fixed inset-x-2 bottom-2 z-50 flex h-[min(36rem,calc(100vh-1rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-96">
      <header className="flex items-center gap-3 border-b border-slate-100 bg-blue-50 px-4 py-3">
        <OwlMascot className="size-11" thinking={busy} />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold text-slate-900">Cú · Trợ lý học tập</h2>
          <p className="text-xs text-slate-500">{busy ? 'Đang suy nghĩ…' : 'Hỏi bài, lên kế hoạch ôn tập'}</p>
        </div>
        {messages.length > 0 && (
          <button type="button" onClick={() => setMessages([])} disabled={busy} aria-label="Xóa cuộc trò chuyện"
            className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-rose-600 disabled:opacity-40"><Trash2 className="size-4" /></button>
        )}
        <button type="button" onClick={() => setOpen(false)} aria-label="Thu nhỏ" className="rounded-lg p-2 text-slate-500 hover:bg-white hover:text-slate-900"><X className="size-5" /></button>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-3" aria-live="polite">
        {messages.length === 0 && (
          <div className="flex flex-col items-center gap-3 px-2 py-6 text-center">
            <OwlMascot className="size-24" />
            <p className="text-sm text-slate-600">Chào bạn, mình là <strong>Cú</strong>. Bạn đang vướng bài nào?</p>
            <div className="w-full space-y-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => void send(s)} className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-left text-sm text-slate-700 hover:border-blue-400 hover:text-blue-700">{s}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex items-start gap-2'}>
            {m.role === 'assistant' && <OwlMascot className="mt-0.5 size-7 shrink-0" />}
            <div className={`max-w-[85%] break-words rounded-2xl px-3 py-2 text-sm ${m.role === 'user' ? 'whitespace-pre-wrap rounded-br-sm bg-blue-600 text-white' : m.error ? 'rounded-tl-sm border border-amber-200 bg-amber-50 text-amber-900' : 'min-w-0 rounded-tl-sm border border-slate-200 bg-white text-slate-800'}`}>
              {m.role === 'assistant' && !m.error ? <MarkdownAnswer content={m.content} /> : m.content}
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex items-center gap-2">
            <OwlMascot className="size-7 shrink-0" thinking />
            <div className="flex gap-1 rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-4 py-3" aria-label="Đang trả lời">
              {[0, 150, 300].map((d) => <span key={d} className="size-2 animate-bounce rounded-full bg-blue-400" style={{ animationDelay: `${d}ms` }} />)}
            </div>
          </div>
        )}
        <div ref={end} />
      </div>

      <form className="border-t border-slate-100 p-3" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <div className="flex items-end gap-2">
          <textarea ref={input} rows={1} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} aria-label="Câu hỏi cho Cú"
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(text); } }}
            placeholder="Nhập câu hỏi…" className="max-h-28 min-h-10 flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none" />
          <button type="submit" disabled={busy || !text.trim()} aria-label="Gửi" className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40"><Send className="size-4" /></button>
        </div>
        <p className="mt-1.5 text-center text-[11px] text-slate-400">AI có thể trả lời sai, hãy kiểm tra lại thông tin quan trọng.</p>
      </form>
    </section>
  );
};
