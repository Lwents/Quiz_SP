import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';
import {
  ArrowUp,
  ChevronRight,
  FileCode2,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Trash2,
  X,
} from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { useAuthStore } from '../../shared/stores/authStore';
import { useFeature } from '../../shared/stores/featureStore';
import { AssistantReplyContent } from './ChatCards';
import { CHAT_FILE_ACCEPT, prepareChatAttachment, type PendingAttachment } from './chatFiles';
import { DraggableOwl } from './DraggableOwl';
import { OwlMascot } from './OwlMascot';
import { useScreenStore } from './screenStore';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  error?: boolean;
  quote?: string;
  /** Local object URL preview kept ONLY in RAM for this tab (never persisted to sessionStorage). */
  thumb?: string;
  /** Compact metadata persisted in sessionStorage so reloading keeps context without bloating quota. */
  attachmentLabel?: string;
  attachmentKind?: 'image' | 'file';
}

const DEFAULT_IMAGE_PROMPT = 'Mình gửi ảnh này, bạn xem và giải thích hoặc hỗ trợ giúp mình nhé.';
const DEFAULT_FILE_PROMPT = 'Mình gửi tệp đính kèm này, bạn đọc và giải thích hoặc kiểm tra giúp mình nhé.';

function revokeBlobUrl(url?: string) {
  if (url && url.startsWith('blob:')) {
    URL.revokeObjectURL(url);
  }
}

/** Strips base64 thumbnails before writing to sessionStorage so browser storage never fills up. */
function saveSessionChat(key: string, items: Message[]) {
  try {
    const compact = items.slice(-30).map(({ thumb: _drop, ...rest }) => rest);
    sessionStorage.setItem(key, JSON.stringify(compact));
  } catch {
    // Ignore storage quota errors gracefully.
  }
}

const ChatMessageBubble = React.memo(function ChatMessageBubble({
  message,
  onNavigate,
  allowServerGuides = true,
}: {
  message: Message;
  onNavigate?: () => void;
  allowServerGuides?: boolean;
}) {
  const [zoomed, setZoomed] = useState(false);

  return (
    <div className={message.role === 'user' ? 'flex justify-end' : 'flex items-start gap-2.5'}>
      {message.role === 'assistant' && <OwlMascot className="mt-0.5 size-7 shrink-0" />}
      <div
        className={`max-w-[88%] break-words rounded-2xl px-3.5 py-2.5 text-[13.5px] leading-relaxed ${
          message.role === 'user'
            ? 'whitespace-pre-wrap rounded-br-md bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-[0_6px_18px_-8px_rgba(37,99,235,0.65)]'
            : message.error
              ? 'rounded-tl-md border border-amber-200 bg-amber-50 text-amber-900'
              : 'min-w-0 rounded-tl-md border border-slate-200/80 bg-white text-slate-800 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.08)]'
        }`}
      >
        {message.role === 'user' && message.thumb && (
          <>
            <button
              type="button"
              onClick={() => setZoomed(true)}
              aria-label="Phóng to ảnh bạn đã gửi"
              className="mb-2 block cursor-zoom-in overflow-hidden rounded-xl border border-white/25"
            >
              <img
                src={message.thumb}
                alt="Ảnh bạn đã gửi"
                className="max-h-44 w-auto object-contain"
              />
            </button>
            {zoomed && createPortal(
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Ảnh bạn đã gửi"
                onClick={() => setZoomed(false)}
                className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
              >
                <div onClick={(e) => e.stopPropagation()} className="relative max-h-[90dvh] max-w-[92vw]">
                  <button
                    type="button"
                    onClick={() => setZoomed(false)}
                    aria-label="Đóng ảnh"
                    className="absolute -top-3 -right-3 grid size-8 cursor-pointer place-items-center rounded-full bg-slate-900 text-white shadow-lg hover:bg-slate-700"
                  >
                    <X className="size-4" />
                  </button>
                  <img
                    src={message.thumb}
                    alt="Ảnh bạn đã gửi"
                    className="max-h-[85dvh] max-w-[90vw] rounded-2xl object-contain shadow-2xl"
                  />
                </div>
              </div>,
              document.body,
            )}
          </>
        )}
        {message.role === 'user' && !message.thumb && message.attachmentLabel && (
          <p className="mb-1.5 inline-flex max-w-full items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-blue-50">
            {message.attachmentKind === 'image' ? (
              <ImageIcon className="size-3.5 shrink-0" />
            ) : (
              <FileText className="size-3.5 shrink-0" />
            )}
            <span className="truncate">{message.attachmentLabel}</span>
          </p>
        )}
        {message.role === 'user' && message.quote && (
          <p className="mb-2 line-clamp-3 rounded-lg bg-white/15 px-2.5 py-1.5 text-xs italic text-blue-50">
            “{message.quote}”
          </p>
        )}
        {message.role === 'assistant' && !message.error ? (
          <AssistantReplyContent content={message.content} onNavigate={onNavigate} allowGuides={allowServerGuides} />
        ) : (
          message.content
        )}
      </div>
    </div>
  );
});

/** No assistant while signing in or previewing a quiz. */
const QUIET = /^\/(login|register|verify-email|teacher\/quizzes\/[^/]+\/preview)/;

type Mode = 'hint' | 'review' | 'lesson' | 'lab' | 'ailab' | 'general';
const MODES: Record<Mode, { status: string; greeting: string; suggestions: string[] }> = {
  hint: { status: 'Chỉ gợi ý, không giải hộ', greeting: 'Mình thấy câu bạn đang làm. Mình gợi ý từng bước để bạn tự ra đáp án nhé.',
    suggestions: ['Gợi ý cho mình bước đầu tiên', 'Câu này cần nhớ kiến thức gì?', 'Mình chưa hiểu đề hỏi gì'] },
  review: { status: 'Xem lại bài đã nộp', greeting: 'Bạn nộp bài rồi. Mình giúp bạn hiểu vì sao đúng, sai.',
    suggestions: ['Mình sai ở đâu?', 'Giải thích vì sao đáp án như vậy', 'Cho mình một câu tương tự để thử lại'] },
  lesson: { status: 'Đang học cùng bạn bài này', greeting: 'Mình đang đọc cùng bạn bài này. Gặp lỗi hay vướng đoạn nào cứ gửi tệp hoặc dán ảnh nhé.',
    suggestions: ['Tóm tắt ý chính của bài', 'Giải thích bằng ví dụ dễ hiểu', 'Hỏi mình 3 câu để tự kiểm tra'] },
  lab: { status: 'Trợ giảng thực hành RouterSim', greeting: 'Chào bạn, mình là Claude. Bạn cần hướng dẫn lệnh Cisco IOS, cấu hình IP/RIP/OSPF/VLAN hay soi lỗi mạng trên LwRouterSlim 5.0 cứ hỏi hoặc dán ảnh màn hình nhé.',
    suggestions: ['Hướng dẫn cấu hình IP và RIP cho 2 router', 'Kiểm tra lỗi ping không thông giữa 2 máy host', 'Các lệnh show quan trọng trên Router 2600'] },
  ailab: { status: 'Trợ giảng Python', greeting: 'Chọn một ô trong notebook rồi nhấn “Đính kèm” để mình đọc mã. Bạn cũng có thể mô tả bài toán để mình viết Python và chèn vào ô mới.',
    suggestions: ['Giải thích ô này từng bước', 'Tìm lỗi và viết lại ô này', 'Vẽ biểu đồ từ dữ liệu mẫu'] },
  general: { status: 'Hỏi bài · Tra & vẽ ảnh · Đọc tệp', greeting: 'Chào bạn, mình là Claude. Bạn cần hỏi bài, gửi ảnh/tệp (tối đa 100 MB), tra ảnh hay vẽ sơ đồ minh họa nào?',
    suggestions: ['Vẽ sơ đồ giải thích mô hình OSI 7 tầng', 'Mình đang yếu phần nào, nên ôn gì trước?', 'Hỏi mình 2 câu trắc nghiệm để tự kiểm tra'] },
};

/** The server accepts at most 12 messages and 8000 characters, so only the recent text history is sent (never old files/images). */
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

const SelectionAskPill: React.FC<{ active: boolean; onAsk: (text: string) => void }> = ({ active, onAsk }) => {
  const [pill, setPill] = useState<{ text: string; left: number; top: number; below: boolean } | null>(null);

  useEffect(() => {
    if (!active) {
      setPill(null);
      return;
    }
    let timer = 0;

    const readSelection = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        setPill(null);
        return;
      }
      const range = sel.getRangeAt(0);
      const node = range.commonAncestorContainer;
      const el = node instanceof HTMLElement ? node : node.parentElement;
      if (!el || !el.closest('main') || el.closest('input, textarea, [contenteditable="true"], dialog, [data-claude-chat]')) {
        setPill(null);
        return;
      }
      const text = sel.toString().replace(/\s+/g, ' ').trim();
      if (text.length < 3 || text.length > 1200) {
        setPill(null);
        return;
      }
      const rect = range.getBoundingClientRect();
      if (!rect.width && !rect.height) {
        setPill(null);
        return;
      }
      const left = Math.min(Math.max(104, rect.left + rect.width / 2), window.innerWidth - 104);
      const below = rect.top < 112;
      const top = below ? Math.min(window.innerHeight - 24, rect.bottom + 10) : rect.top - 10;
      setPill({ text, left, top, below });
    };

    const scheduleRead = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(readSelection, 70);
    };
    const clear = () => {
      window.clearTimeout(timer);
      setPill(null);
    };

    document.addEventListener('mouseup', scheduleRead);
    document.addEventListener('touchend', scheduleRead);
    document.addEventListener('keyup', scheduleRead);
    document.addEventListener('selectionchange', scheduleRead);
    window.addEventListener('scroll', clear, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mouseup', scheduleRead);
      document.removeEventListener('touchend', scheduleRead);
      document.removeEventListener('keyup', scheduleRead);
      document.removeEventListener('selectionchange', scheduleRead);
      window.removeEventListener('scroll', clear, true);
    };
  }, [active]);

  if (!pill) return null;

  return createPortal(
    <button
      type="button"
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        onAsk(pill.text);
        window.getSelection()?.removeAllRanges();
        setPill(null);
      }}
      style={{ left: pill.left, top: pill.top }}
      className={`animate-in fade-in zoom-in-95 fixed z-[60] flex -translate-x-1/2 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-[#D97757] px-3.5 py-2 text-xs font-bold text-white shadow-xl ring-2 ring-white/95 hover:bg-[#c56546] ${pill.below ? '' : '-translate-y-full'}`}
    >
      Hỏi Claude đoạn này
    </button>,
    document.body,
  );
};

interface NotebookTools {
  id: string;
  number: number;
  busy: boolean;
  read: () => { source: string; kind: 'code' | 'markdown' } | undefined;
  insert: (source: string) => void;
}

function pythonBlocks(text: string) {
  return Array.from(text.matchAll(/^`{3}(?:python3?|py)[ \t]*\r?\n([\s\S]*?)^`{3}[ \t]*\r?$/gim), m => m[1].trimEnd()).filter(Boolean);
}

export const ChatWidget = React.memo(function ChatWidget({ notebook }: { notebook?: NotebookTools }) {
  const userId = useAuthStore((state) => state.user?.id);
  const enabled = useFeature('chatbot');
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState('');
  const [pending, setPending] = useState<PendingAttachment | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [draggingFile, setDraggingFile] = useState(false);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const quiz = useScreenStore((state) => state.quiz);
  const askRequest = useScreenStore((state) => state.askRequest);
  const clearAsk = useScreenStore((state) => state.clearAsk);
  const [nudge, setNudge] = useState(false);

  // Where the learner is. Each question and lesson keeps its own conversation.
  const onQuiz = /^\/practice\/(?!wrong\/)[^/]+/.test(pathname);
  const onLab = pathname.startsWith('/network-lab');
  const onAiLab = pathname.startsWith('/ai-lab');
  const resultId = pathname.match(/^\/results\/([0-9a-f-]{36})/i)?.[1];
  const lessonId = pathname.match(/\/lessons\/([0-9a-f-]{36})/i)?.[1];
  const mode: Mode = onQuiz ? 'hint' : resultId ? 'review' : lessonId ? 'lesson' : onLab ? 'lab' : onAiLab ? 'ailab' : 'general';
  const topic = onQuiz ? quiz?.questionId ?? 'quiz' : resultId ?? lessonId ?? (onLab ? 'network-lab' : onAiLab ? 'ai-lab-' + notebook?.id : 'general');
  const storage = `cu-chat:${userId}:${topic}`;
  const loaded = useRef('');
  const screen = {
    path: pathname.slice(0, 200),
    attempt_id: (onQuiz ? quiz?.attemptId : resultId) ?? null,
    question_id: onQuiz ? quiz?.questionId ?? null : null,
    lesson_id: lessonId ?? null,
  };
  const hidden = !userId || !enabled || QUIET.test(pathname) || (onQuiz && (!quiz || quiz.timed));

  // Conversations belong to the signed-in account and last for this visit only.
  useEffect(() => {
    try { setMessages(userId ? JSON.parse(sessionStorage.getItem(storage) || '[]') : []); } catch { setMessages([]); }
    loaded.current = storage;
  }, [userId, storage]);
  useEffect(() => { if (userId && loaded.current === storage) saveSessionChat(storage, messages); }, [messages]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setOpen(false); setPending(null); setFileError(null); }, [userId]);
  // Offer a hint when the learner has stayed on one question for a while.
  useEffect(() => {
    setNudge(false);
    if (!onQuiz || !quiz || quiz.timed || open) return undefined;
    const timer = setTimeout(() => setNudge(true), 45000);
    return () => clearTimeout(timer);
  }, [onQuiz, quiz?.questionId, open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages, busy, open]);
  useEffect(() => { if (open && (!onAiLab || window.innerWidth > 900)) input.current?.focus(); }, [open, onAiLab]);

  // Smoothly auto-size textarea so 1-line input never clips text or shows an ugly scrollbar.
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextH = Math.min(el.scrollHeight, 112);
    el.style.height = `${Math.max(24, nextH)}px`;
    el.style.overflowY = el.scrollHeight > 112 ? 'auto' : 'hidden';
  }, [text, open]);

  const attachFile = useCallback(async (file: File) => {
    setFileError(null);
    try {
      const prepared = await prepareChatAttachment(file);
      setPending((prev) => {
        if (prev?.kind === 'image') revokeBlobUrl(prev.thumb);
        return prepared;
      });
      input.current?.focus();
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'Không đọc được tệp này.');
    }
  }, []);

  const sendRef = useRef<(question: string, selectedText?: string) => Promise<void>>(async () => {});

  const handleCardNavigate = useCallback(() => {
    if (window.innerWidth < 640) setOpen(false);
  }, []);

  const send = async (question: string, selectedText?: string) => {
    const attached = selectedText ? null : pending;
    const fallbackPrompt = attached?.kind === 'image' ? DEFAULT_IMAGE_PROMPT : attached?.kind === 'file' ? DEFAULT_FILE_PROMPT : '';
    const content = question.trim() || fallbackPrompt;
    if (!content || busy) return;
    const askedAt = storage;
    const quote = selectedText?.trim().slice(0, 1200);
    const userMsg: Message = {
      role: 'user',
      content,
      ...(quote ? { quote } : {}),
      ...(attached?.kind === 'image'
        ? { thumb: attached.thumb, attachmentKind: 'image', attachmentLabel: `${attached.name} (${attached.sizeLabel})` }
        : attached?.kind === 'file'
          ? { attachmentKind: 'file', attachmentLabel: `${attached.name} (${attached.sizeLabel})` }
          : {}),
    };
    const next: Message[] = [...messages, userMsg];
    // If the learner moves on before the reply arrives, keep it with the question it belongs to.
    const deliver = (reply: Message) => {
      const all = [...next, reply];
      saveSessionChat(askedAt, all);
      if (loaded.current === askedAt) setMessages(all);
    };
    setMessages(next);
    setText('');
    if (attached) setPending(null);
    setFileError(null);
    setBusy(true);
    try {
      const payloadScreen = quote ? { ...screen, selected_text: quote } : screen;
      const instruction = 'Khi viết mã, dùng khối ```python có dấu đóng, mỗi khối là một ô chạy được trong Pyodide.\n';
      const turns = notebook ? [...messages, { ...userMsg, content: instruction + content }] : next;
      const body: Record<string, unknown> = { messages: recent(turns), screen: payloadScreen };
      if (attached?.kind === 'image') {
        body.image = attached.payload;
      } else if (attached?.kind === 'file') {
        body.file = { name: attached.name, text: attached.text };
      }
      const res = await apiClient.post('/ai/chat', body, { timeout: attached?.kind === 'image' ? 180000 : 90000 });
      deliver({ role: 'assistant', content: res.data.answer });
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      const status = err?.response?.status;
      const fallback = status === 413
        ? 'Ảnh hoặc tệp vượt quá giới hạn dung lượng máy chủ.'
        : 'Không gửi được. Bạn kiểm tra mạng rồi thử lại.';
      deliver({ role: 'assistant', error: true, content: typeof detail === 'string' ? detail : fallback });
    } finally {
      setBusy(false);
    }
  };
  sendRef.current = send;

  // Handle "Hỏi Claude đoạn này" triggered from highlighted lesson text.
  useEffect(() => {
    if (!askRequest || hidden) return;
    setOpen(true);
    clearAsk();
    void sendRef.current(askRequest.prompt, askRequest.selectedText);
  }, [askRequest, hidden, clearAsk]);

  const askSelectedText = useCallback((selectedText: string) => {
    setOpen(true);
    void sendRef.current('Giải thích giúp mình đoạn này nhé:', selectedText);
  }, []);

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void attachFile(file);
          return;
        }
      }
    }
  };

  if (hidden) return null;

  if (!open) {
    return (
      <>
        <SelectionAskPill active={!hidden} onAsk={askSelectedText} />
        {(notebook || onLab) && (
          <button type="button" className={onLab ? "net-claude hidden" : "lab-claude"} aria-label="Mở trợ lý Claude" onClick={() => setOpen(true)}>
            <OwlMascot className="size-10" />
          </button>
        )}
        <DraggableOwl onOpen={() => setOpen(true)} nudge={nudge ? `Cần một gợi ý cho câu ${quiz?.number} không?` : null} />
      </>
    );
  }

  const canSend = !busy && (Boolean(text.trim()) || Boolean(pending));

  return (
    <>
    <SelectionAskPill active={!hidden} onAsk={askSelectedText} />
    <section
      data-claude-chat
      data-exit
      data-return-to="owl-trigger"
      aria-label="Trò chuyện với Claude"
      onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer.types).includes('Files')) {
          e.preventDefault();
          setDraggingFile(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDraggingFile(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDraggingFile(false);
        const file = e.dataTransfer.files?.[0];
        if (file) void attachFile(file);
      }}
      className={`animate-in fade-in zoom-in-95 origin-bottom-right fixed inset-x-2 bottom-2 z-50 flex h-[min(41rem,calc(100dvh-1rem))] flex-col overflow-hidden rounded-[24px] border bg-white shadow-[0_24px_64px_-16px_rgba(15,23,42,0.28)] sm:inset-x-auto sm:right-4 sm:bottom-4 sm:w-[27rem] ${
        draggingFile ? 'border-blue-500 ring-4 ring-blue-500/20' : 'border-slate-200/90'
      }`}
    >
      {/* Header */}
      <header className="flex items-center gap-3 border-b border-slate-100 bg-gradient-to-r from-blue-50/90 via-indigo-50/40 to-white px-4 py-3">
        <div className="relative shrink-0">
          <OwlMascot className="size-10" thinking={busy} />
          <span
            aria-hidden="true"
            className={`absolute -right-0.5 bottom-0 size-2.5 rounded-full ring-2 ring-white ${busy ? 'animate-pulse bg-amber-400' : 'bg-emerald-500'}`}
          />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-[14px] font-extrabold tracking-tight text-slate-900">Claude · Trợ lý học tập</h2>
          <p className="truncate text-[11.5px] font-medium text-slate-500">
            {busy ? 'Đang suy nghĩ…' : onQuiz && quiz ? `Câu ${quiz.number} · ${MODES.hint.status}` : MODES[mode].status}
          </p>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => {
              messages.forEach((m) => revokeBlobUrl(m.thumb));
              if (pending?.kind === 'image') revokeBlobUrl(pending.thumb);
              setMessages([]);
              setPending(null);
              setFileError(null);
            }}
            disabled={busy}
            aria-label="Xóa cuộc trò chuyện"
            title="Xóa cuộc trò chuyện"
            className="grid size-8 cursor-pointer place-items-center rounded-xl text-slate-500 transition-colors hover:bg-white hover:text-rose-600 disabled:opacity-40"
          >
            <Trash2 className="size-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => setOpen(false)}
          aria-label="Thu nhỏ"
          title="Thu nhỏ"
          className="grid size-8 cursor-pointer place-items-center rounded-xl text-slate-500 transition-colors hover:bg-white hover:text-slate-900"
        >
          <X className="size-4.5" />
        </button>
      </header>

      {/* Messages area */}
      <div className="relative flex-1 space-y-3 overflow-y-auto overscroll-contain bg-gradient-to-b from-slate-50/80 to-slate-50/40 px-3.5 py-4" aria-live="polite">
        {draggingFile && (
          <div className="pointer-events-none sticky inset-0 z-20 flex h-full min-h-44 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-blue-400 bg-blue-50/95 p-4 text-center text-sm font-bold text-blue-700 backdrop-blur-xs">
            <Paperclip className="size-6" />
            <span>Thả tệp hoặc ảnh chụp màn hình vào đây</span>
          </div>
        )}
        {messages.length === 0 && !draggingFile && (
          <div className="flex flex-col items-center gap-3.5 px-1.5 py-4 text-center">
            <div className="relative">
              <div aria-hidden="true" className="absolute inset-2 rounded-full bg-amber-300/20 blur-xl" />
              <OwlMascot className="relative size-22" />
            </div>
            <p className="max-w-[19rem] text-[13.5px] leading-relaxed text-slate-600">{MODES[mode].greeting}</p>
            <div className="w-full space-y-2 pt-1">
              {MODES[mode].suggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => void send(s)}
                  className="group flex w-full cursor-pointer items-center justify-between gap-2 rounded-2xl border border-slate-200/90 bg-white px-3.5 py-2.5 text-left text-[13px] font-medium text-slate-700 shadow-[0_1px_4px_-1px_rgba(15,23,42,0.06)] transition-all hover:border-blue-300 hover:bg-blue-50/40 hover:text-blue-700"
                >
                  <span className="min-w-0 flex-1">{s}</span>
                  <ChevronRight className="size-4 shrink-0 text-slate-300 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-500" />
                </button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <React.Fragment key={i}>
            <ChatMessageBubble message={m} onNavigate={handleCardNavigate} allowServerGuides={!onLab && !onAiLab} />
            {notebook && m.role === 'assistant' && !m.error && pythonBlocks(m.content).map((source, index, blocks) => (
              <button key={index} type="button" disabled={notebook.busy}
                className="ml-9 flex min-h-10 cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
                onClick={() => { notebook.insert(source); setOpen(false); }}>
                <FileCode2 className="size-4" /> Chèn mã{blocks.length > 1 ? ' ' + (index + 1) : ''} vào ô mới
              </button>
            ))}
          </React.Fragment>
        ))}
        {busy && (
          <div className="flex items-center gap-2.5">
            <OwlMascot className="size-7 shrink-0" thinking />
            <div className="flex gap-1.5 rounded-2xl rounded-tl-md border border-slate-200/80 bg-white px-4 py-3 shadow-2xs" aria-label="Đang trả lời">
              {[0, 150, 300].map((d) => <span key={d} className="size-1.5 animate-bounce rounded-full bg-blue-500" style={{ animationDelay: `${d}ms` }} />)}
            </div>
          </div>
        )}
        <div ref={end} />
      </div>

      {/* Unified sleek composer */}
      <form
        className="border-t border-slate-100 bg-white px-3 pt-2.5 pb-2.5"
        onSubmit={(e) => { e.preventDefault(); void send(text); }}
      >
        {notebook && !pending && (
          <button type="button" disabled={busy || !notebook.number}
            className="mb-2 inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-blue-50 px-3 text-xs font-bold text-blue-700 disabled:text-slate-500"
            onClick={() => {
              const cell = notebook.read();
              if (!cell?.source.trim()) { setFileError('Ô này chưa có nội dung.'); return; }
              const ext = cell.kind === 'code' ? 'py' : 'md';
              const snapshot = new File([cell.source], 'cell-' + notebook.number + '.' + ext, {type:'text/plain'});
              void attachFile(snapshot);
            }}>
            <FileCode2 className="size-4" />
            {notebook.number ? 'Đính kèm nội dung ô ' + notebook.number : 'Chọn ô để đính kèm mã'}
          </button>
        )}
        {fileError && (
          <p role="alert" className="mb-2 flex items-start justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
            <span>{fileError}</span>
            <button type="button" onClick={() => setFileError(null)} aria-label="Đóng thông báo lỗi" className="shrink-0 text-rose-500 hover:text-rose-700">
              <X className="size-3.5" />
            </button>
          </p>
        )}

        <div className="rounded-2xl border border-slate-200/95 bg-slate-50/75 transition-all focus-within:border-blue-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10">
          {/* Attached file / image preview inside the composer */}
          {pending && (
            <div className="flex items-center gap-2.5 border-b border-slate-200/75 px-3 py-2">
              {pending.kind === 'image' ? (
                <img src={pending.thumb} alt="Ảnh sắp gửi" className="size-10 shrink-0 rounded-lg border border-slate-200 object-cover" />
              ) : (
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-blue-100 text-blue-700">
                  {['PY', 'JS', 'TS', 'TSX', 'HTML', 'CSS', 'C', 'CPP', 'JAVA', 'RS', 'SQL', 'JSON'].includes(pending.ext) ? (
                    <FileCode2 className="size-5" />
                  ) : (
                    <FileText className="size-5" />
                  )}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-slate-800">{pending.name}</p>
                <p className="text-[11px] text-slate-500">
                  {pending.kind === 'image'
                    ? `Ảnh gốc · ${pending.sizeLabel}`
                    : `${pending.ext} · ${pending.sizeLabel}${pending.truncated ? ' (đọc 10.000 ký tự đầu)' : ''}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (pending.kind === 'image') revokeBlobUrl(pending.thumb);
                  setPending(null);
                }}
                disabled={busy}
                aria-label="Gỡ tệp đính kèm"
                className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-400 hover:bg-slate-200/70 hover:text-rose-600 disabled:opacity-40"
              >
                <X className="size-4" />
              </button>
            </div>
          )}

          {/* Auto-growing borderless textarea (never clips placeholder or shows stray scrollbar) */}
          <div className="px-3.5 pt-2.5 pb-1">
            <textarea
              ref={input}
              rows={1}
              value={text}
              maxLength={2000}
              onChange={(e) => setText(e.target.value)}
              onPaste={handlePaste}
              aria-label="Câu hỏi cho Claude"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send(text);
                }
              }}
              placeholder={pending ? 'Hỏi thêm về tệp này (hoặc bấm gửi luôn)…' : 'Hỏi Claude hoặc dán ảnh, tệp…'}
              className="block max-h-28 min-h-6 w-full resize-none bg-transparent text-[13.5px] leading-6 text-slate-800 placeholder:text-slate-400 focus:outline-none"
            />
          </div>

          {/* Bottom composer toolbar */}
          <div className="flex items-center justify-between gap-2 px-2 pb-2 pt-1">
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInput}
                type="file"
                accept={CHAT_FILE_ACCEPT}
                className="sr-only"
                aria-label="Gửi tệp hoặc ảnh cho Claude"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void attachFile(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => fileInput.current?.click()}
                disabled={busy}
                title="Đính kèm tệp (Word, PDF, code, chữ) hoặc ảnh"
                aria-label="Đính kèm tệp hoặc ảnh"
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold transition-colors disabled:opacity-40 ${
                  pending
                    ? 'bg-blue-100 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                <Paperclip className="size-3.5" />
                <span>Gửi tệp</span>
              </button>
              <span className="hidden text-[11px] text-slate-400 sm:inline">Ảnh, Word, PDF, code (≤ 100 MB)</span>
            </div>

            <button
              type="submit"
              disabled={!canSend}
              aria-label="Gửi"
              className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-35"
            >
              <ArrowUp className="size-4 stroke-[2.5]" />
            </button>
          </div>
        </div>
        <p className="mt-1.5 text-center text-[10.5px] text-slate-400">AI có thể trả lời sai, hãy kiểm tra lại thông tin quan trọng.</p>
      </form>
    </section>
    </>
  );
});
