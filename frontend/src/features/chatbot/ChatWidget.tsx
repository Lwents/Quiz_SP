import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Send, Trash2, X } from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { MarkdownAnswer } from '../../shared/components/MarkdownAnswer';
import { useAuthStore } from '../../shared/stores/authStore';
import { OwlMascot } from './OwlMascot';
import { useScreenStore } from './screenStore';

interface Message { role: 'user' | 'assistant'; content: string; error?: boolean }

/** No assistant while signing in, previewing a quiz, or inside the network lab (it has its own tutor). */
const QUIET = /^\/(login|register|verify-email|network-lab|teacher\/quizzes\/[^/]+\/preview)/;

type Mode = 'hint' | 'review' | 'lesson' | 'general';
const MODES: Record<Mode, { status: string; greeting: string; suggestions: string[] }> = {
  hint: { status: 'Chế độ gợi ý, không đưa đáp án', greeting: 'Mình thấy câu bạn đang làm. Mình gợi ý từng bước để bạn tự ra đáp án nhé.',
    suggestions: ['Gợi ý cho mình bước đầu tiên', 'Câu này cần nhớ kiến thức gì?', 'Mình chưa hiểu đề hỏi gì'] },
  review: { status: 'Xem lại bài đã nộp', greeting: 'Bạn nộp bài rồi. Mình giúp bạn hiểu vì sao đúng, sai.',
    suggestions: ['Mình sai ở đâu?', 'Giải thích vì sao đáp án như vậy', 'Cho mình một câu tương tự để thử lại'] },
  lesson: { status: 'Đang học cùng bạn bài này', greeting: 'Mình đang đọc cùng bạn bài này. Chỗ nào chưa rõ cứ hỏi.',
    suggestions: ['Tóm tắt ý chính của bài', 'Giải thích bằng ví dụ dễ hiểu', 'Hỏi mình 3 câu để tự kiểm tra'] },
  general: { status: 'Hỏi bài, lên kế hoạch ôn tập', greeting: 'Chào bạn, mình là Cú. Bạn đang vướng bài nào?',
    suggestions: ['Mình nên ôn môn nào trước?', 'Lập kế hoạch ôn thi theo lịch của mình', 'Giải thích mã Hamming thật dễ hiểu'] },
};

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
  const quiz = useScreenStore((state) => state.quiz);
  const [nudge, setNudge] = useState(false);

  // Where the learner is. Each question and lesson keeps its own conversation.
  const onQuiz = /^\/practice\/[^/]+/.test(pathname);
  const resultId = pathname.match(/^\/results\/([0-9a-f-]{36})/i)?.[1];
  const lessonId = pathname.match(/\/lessons\/([0-9a-f-]{36})/i)?.[1];
  const mode: Mode = onQuiz ? 'hint' : resultId ? 'review' : lessonId ? 'lesson' : 'general';
  const topic = onQuiz ? quiz?.questionId ?? 'quiz' : resultId ?? lessonId ?? 'general';
  const storage = `cu-chat:${userId}:${topic}`;
  const loaded = useRef('');
  const screen = {
    path: pathname.slice(0, 200),
    attempt_id: (onQuiz ? quiz?.attemptId : resultId) ?? null,
    question_id: onQuiz ? quiz?.questionId ?? null : null,
    lesson_id: lessonId ?? null,
  };
  const hidden = !userId || QUIET.test(pathname) || (onQuiz && (!quiz || quiz.timed));

  // Conversations belong to the signed-in account and last for this visit only.
  useEffect(() => {
    try { setMessages(userId ? JSON.parse(sessionStorage.getItem(storage) || '[]') : []); } catch { setMessages([]); }
    loaded.current = storage;
  }, [userId, storage]);
  useEffect(() => { if (userId && loaded.current === storage) sessionStorage.setItem(storage, JSON.stringify(messages.slice(-30))); }, [messages]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setOpen(false); }, [userId]);
  // Offer a hint when the learner has stayed on one question for a while.
  useEffect(() => {
    setNudge(false);
    if (!onQuiz || !quiz || quiz.timed || open) return undefined;
    const timer = setTimeout(() => setNudge(true), 45000);
    return () => clearTimeout(timer);
  }, [onQuiz, quiz?.questionId, open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages, busy, open]);
  useEffect(() => { if (open) input.current?.focus(); }, [open]);

  if (hidden) return null;

  const send = async (question: string) => {
    const content = question.trim();
    if (!content || busy) return;
    const askedAt = storage;
    const next: Message[] = [...messages, { role: 'user', content }];
    // If the learner moves on before the reply arrives, keep it with the question it belongs to.
    const deliver = (reply: Message) => {
      const all = [...next, reply];
      sessionStorage.setItem(askedAt, JSON.stringify(all.slice(-30)));
      if (loaded.current === askedAt) setMessages(all);
    };
    setMessages(next);
    setText('');
    setBusy(true);
    try {
      const res = await apiClient.post('/ai/chat', { messages: recent(next), screen }, { timeout: 90000 });
      deliver({ role: 'assistant', content: res.data.answer });
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      deliver({ role: 'assistant', error: true, content: typeof detail === 'string' ? detail : 'Không gửi được. Bạn kiểm tra mạng rồi thử lại.' });
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <div className="fixed bottom-4 right-4 z-40 flex items-center gap-2">
        {nudge && (
          <button type="button" onClick={() => setOpen(true)} className="rounded-2xl rounded-br-sm border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-700 shadow-lg">
            Cần một gợi ý cho câu {quiz?.number} không?
          </button>
        )}
        <button type="button" onClick={() => setOpen(true)} aria-label="Mở trợ lý Cú"
          className="flex size-16 items-center justify-center rounded-full border border-blue-100 bg-white shadow-lg transition hover:scale-105 hover:shadow-xl">
          <OwlMascot className="size-12" />
        </button>
      </div>
    );
  }

  return (
    <section aria-label="Trò chuyện với Cú" onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
      className="fixed inset-x-2 bottom-2 z-50 flex h-[min(36rem,calc(100vh-1rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-96">
      <header className="flex items-center gap-3 border-b border-slate-100 bg-blue-50 px-4 py-3">
        <OwlMascot className="size-11" thinking={busy} />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold text-slate-900">Cú · Trợ lý học tập</h2>
          <p className="truncate text-xs text-slate-500">{busy ? 'Đang suy nghĩ…' : onQuiz && quiz ? `Câu ${quiz.number} · ${MODES.hint.status}` : MODES[mode].status}</p>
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
            <p className="text-sm text-slate-600">{MODES[mode].greeting}</p>
            <div className="w-full space-y-2">
              {MODES[mode].suggestions.map((s) => (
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
