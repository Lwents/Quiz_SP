import { AgentPanel, Sources } from './AgentPanel';
import { getPreferences, type Preferences } from './agentContext';
import { notebookIntent, type NotebookChange } from './notebookIntent';
import { AppliedCode, CodeAction, type NotebookTools } from './notebookTools';
import { library, passages, type Source } from './materials';
import { SlidersHorizontal, Pin, BookOpen } from 'lucide-react';
import './agent.css';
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
  sources?: Source[];
  change?: NotebookChange;
  skipped?: boolean;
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
    const compact = items
      .slice(-30)
      .map(({ thumb: _drop, sources: _sources, change: _change, ...rest }) => rest);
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
              <img src={message.thumb} alt="Ảnh bạn đã gửi" className="max-h-44 w-auto object-contain" />
            </button>
            {zoomed &&
              createPortal(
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
          <AssistantReplyContent
            content={message.content}
            onNavigate={onNavigate}
            allowGuides={allowServerGuides}
          />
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
  hint: {
    status: 'Chỉ gợi ý, không giải hộ',
    greeting: 'Mình thấy câu bạn đang làm. Mình gợi ý từng bước để bạn tự ra đáp án nhé.',
    suggestions: [
      'Gợi ý cho mình bước đầu tiên',
      'Câu này cần nhớ kiến thức gì?',
      'Mình chưa hiểu đề hỏi gì',
    ],
  },
  review: {
    status: 'Xem lại bài đã nộp',
    greeting: 'Bạn nộp bài rồi. Mình giúp bạn hiểu vì sao đúng, sai.',
    suggestions: [
      'Mình sai ở đâu?',
      'Giải thích vì sao đáp án như vậy',
      'Cho mình một câu tương tự để thử lại',
    ],
  },
  lesson: {
    status: 'Đang học cùng bạn bài này',
    greeting: 'Mình đang đọc cùng bạn bài này. Gặp lỗi hay vướng đoạn nào cứ gửi tệp hoặc dán ảnh nhé.',
    suggestions: [
      'Tóm tắt ý chính của bài',
      'Giải thích bằng ví dụ dễ hiểu',
      'Hỏi mình 3 câu để tự kiểm tra',
    ],
  },
  lab: {
    status: 'Trợ giảng thực hành RouterSim',
    greeting:
      'Chào bạn, mình là Claude. Bạn cần hướng dẫn lệnh Cisco IOS, cấu hình IP/RIP/OSPF/VLAN hay soi lỗi mạng trên LwRouterSlim 5.0 cứ hỏi hoặc dán ảnh màn hình nhé.',
    suggestions: [
      'Hướng dẫn cấu hình IP và RIP cho 2 router',
      'Kiểm tra lỗi ping không thông giữa 2 máy host',
      'Các lệnh show quan trọng trên Router 2600',
    ],
  },
  ailab: {
    status: 'Trợ giảng Python',
    greeting:
      'Bạn cứ mô tả bài toán, mình sẽ tự chèn mã Python. Khi bạn yêu cầu sửa, mình sẽ đọc và cập nhật ô đang chọn hoặc ô bạn nêu số. Bạn có thể hoàn tác trước khi chạy.',
    suggestions: ['Giải thích ô này từng bước', 'Tìm lỗi và viết lại ô này', 'Vẽ biểu đồ từ dữ liệu mẫu'],
  },
  general: {
    status: 'Hỏi bài · Tra & vẽ ảnh · Đọc tệp',
    greeting:
      'Chào bạn, mình là Claude. Bạn cần hỏi bài, gửi ảnh/tệp (tối đa 100 MB), tra ảnh hay vẽ sơ đồ minh họa nào?',
    suggestions: [
      'Vẽ sơ đồ giải thích mô hình OSI 7 tầng',
      'Mình đang yếu phần nào, nên ôn gì trước?',
      'Hỏi mình 2 câu trắc nghiệm để tự kiểm tra',
    ],
  },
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

const SelectionAskPill: React.FC<{ active: boolean; onAsk: (text: string) => void }> = ({
  active,
  onAsk,
}) => {
  const [pill, setPill] = useState<{ text: string; left: number; top: number; below: boolean } | null>(
    null,
  );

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
      if (
        !el ||
        !el.closest('main') ||
        el.closest('input, textarea, [contenteditable="true"], dialog, [data-claude-chat]')
      ) {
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

function pythonBlocks(text: string) {
  return Array.from(text.matchAll(/^`{3}(?:python3?|py)[ \t]*\r?\n([\s\S]*?)^`{3}[ \t]*\r?$/gim), (m) =>
    m[1].trimEnd(),
  ).filter(Boolean);
}

export const ChatWidget = React.memo(function ChatWidget({ notebook }: { notebook?: NotebookTools }) {
  const userId = useAuthStore((state) => state.user?.id);
  return <AccountChat key={userId} userId={userId} notebook={notebook} />;
});
function AccountChat({ userId, notebook }: { userId?: string; notebook?: NotebookTools }) {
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
  const diagram = useScreenStore((state) => state.diagram);
  const network = useScreenStore((state) => state.network);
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
  const mode: Mode = onQuiz
    ? 'hint'
    : resultId
      ? 'review'
      : lessonId
        ? 'lesson'
        : onLab
          ? 'lab'
          : onAiLab
            ? 'ailab'
            : 'general';
  const topic = onQuiz
    ? (quiz?.questionId ?? 'quiz')
    : (resultId ?? lessonId ?? (onLab ? 'network-lab' : onAiLab ? 'ai-lab-' + notebook?.id : 'general'));
  const storage = `cu-chat:${userId}:${topic}`;
  const loaded = useRef('');
  const screen = {
    path: pathname.slice(0, 200),
    attempt_id: (onQuiz ? quiz?.attemptId : resultId) ?? null,
    question_id: onQuiz ? (quiz?.questionId ?? null) : null,
    lesson_id: lessonId ?? null,
  };
  const preferenceKey = 'lwent-agent:' + userId;
  const [prefs, setPrefs] = useState(() => getPreferences(preferenceKey));
  const [tools, setTools] = useState(false);

  const [celebrate, setCelebrate] = useState(false);
  const savePrefs = (change: Partial<Preferences>) => {
    const updated = { ...prefs, ...change };
    try {
      localStorage.setItem(preferenceKey, JSON.stringify(updated));
      setPrefs(updated);
    } catch {
      setFileError('Không thể lưu tùy chọn trên trình duyệt này.');
    }
  };
  const hidden = !userId || !enabled || QUIET.test(pathname) || (onQuiz && (!quiz || quiz.timed));

  const endChat = () => {
    setOpen(false);
    setTools(false);
  };
  const mood = busy ? 'think' : celebrate ? 'happy' : nudge ? 'offer' : 'idle';
  useEffect(() => {
    if (!celebrate) return;
    const timer = window.setTimeout(() => setCelebrate(false), 1600);
    return () => clearTimeout(timer);
  }, [celebrate]);
  // Conversations belong to the signed-in account and last for this visit only.
  useEffect(() => {
    try {
      setMessages(userId ? JSON.parse(sessionStorage.getItem(storage) || '[]') : []);
    } catch {
      setMessages([]);
    }
    loaded.current = storage;
    return () => {
      loaded.current = '';
    };
  }, [userId, storage]);
  useEffect(() => {
    setTools(false);

    setPending(null);
    setFileError(null);
    setText('');
  }, [storage]);
  const errorCell = notebook?.errorCell;
  const offer = errorCell
    ? 'Ô ' + errorCell + ' gặp lỗi. Xem cùng mình nhé?'
    : onQuiz
      ? 'Cần gợi ý cho câu ' + quiz?.number + ' không?'
      : lessonId
        ? 'Muốn mình tóm tắt bài này không?'
        : '';
  useEffect(() => {
    setNudge(false);
    if (!offer || !prefs.nudge || open || hidden) return;
    const key = 'lwent-offer:' + storage + ':' + offer;
    try {
      if (sessionStorage.getItem(key)) return;
    } catch {
      /* per-visit storage unavailable */
    }
    let hide = 0;
    const timer = window.setTimeout(
      () => {
        if (document.hidden) return;
        setNudge(true);
        try {
          sessionStorage.setItem(key, '1');
        } catch {
          /* optional */
        }
        hide = window.setTimeout(() => setNudge(false), 10000);
      },
      errorCell ? 1400 : onQuiz ? 45000 : 90000,
    );
    return () => {
      clearTimeout(timer);
      clearTimeout(hide);
    };
  }, [offer, prefs.nudge, open, hidden, storage, errorCell, onQuiz]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [messages, busy, open]);
  useEffect(() => {
    if (open && (!onAiLab || window.innerWidth > 900)) input.current?.focus();
  }, [open, onAiLab]);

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
    const fallbackPrompt =
      attached?.kind === 'image'
        ? DEFAULT_IMAGE_PROMPT
        : attached?.kind === 'file'
          ? DEFAULT_FILE_PROMPT
          : '';
    const content = question.trim() || fallbackPrompt;
    if (!content || busy || hidden) return;
    if (!onQuiz && /^\/nhớ\s+/i.test(content)) {
      const note = [prefs.note, content.replace(/^\/nhớ\s+/i, '')].filter(Boolean).join('\n');
      if (note.length > 1000) {
        setFileError('Ghi nhớ đã đầy. Mở Công cụ để xóa bớt.');
        return;
      }
      savePrefs({ note });
      setText('');
      setTools(true);
      return;
    }
    const lookup = !onQuiz && /^\/tìm\s+/i.test(content);
    if (lookup && attached) {
      setFileError('Hãy gỡ tệp trước khi chỉ tra tài liệu.');
      return;
    }

    const plan =
      notebook && !lookup && !selectedText
        ? notebookIntent(content, notebook.cells(), notebook.read())
        : undefined;
    const editing = plan?.replace && plan.target?.source.trim() ? plan.target : undefined;
    const autoFile =
      editing && notebook && !attached
        ? { name: 'cell-' + (notebook.cells().indexOf(editing) + 1) + '.py', text: editing.source }
        : undefined;
    const askedAt = storage;
    const quote = selectedText?.trim().slice(0, 1200);
    const userMsg: Message = {
      role: 'user',
      content,
      ...(autoFile ? { attachmentKind: 'file' as const, attachmentLabel: autoFile.name } : {}),
      ...(quote ? { quote } : {}),
      ...(attached?.kind === 'image'
        ? {
            thumb: attached.thumb,
            attachmentKind: 'image',
            attachmentLabel: `${attached.name} (${attached.sizeLabel})`,
          }
        : attached?.kind === 'file'
          ? { attachmentKind: 'file', attachmentLabel: `${attached.name} (${attached.sizeLabel})` }
          : {}),
    };
    const next: Message[] = [...messages, userMsg];
    // If the learner moves on before the reply arrives, keep it with the question it belongs to.
    const deliver = (reply: Message) => {
      const all = [...next, reply];
      saveSessionChat(askedAt, all);
      if (loaded.current === askedAt) {
        setMessages(all);
        setCelebrate(!reply.error);
      }
    };
    setMessages(next);
    if (!lookup || question === text) setText('');
    if (attached) setPending(null);
    setFileError(null);
    setBusy(true);
    try {
      const payloadScreen = quote ? { ...screen, selected_text: quote } : screen;
      const query = lookup ? content.replace(/^\/tìm\s+/i, '').trim() : content;
      const localSources =
        !onQuiz && prefs.library && userId
          ? passages(await library(userId, 'list'), query).map((v, i) => ({ ...v, ref: 'T' + (i + 1) }))
          : [];
      if (lookup && !prefs.retrieve) {
        deliver({
          role: 'assistant',
          content: localSources.length
            ? 'Mở nguồn để đọc đoạn liên quan.'
            : prefs.library
              ? 'Không tìm thấy trong tài liệu cá nhân.'
              : 'Bật nguồn tìm kiếm trong Công cụ → Tài liệu.',
          sources: localSources,
        });
        return;
      }
      const extra = {
        preference: prefs.useNote ? { style: prefs.style, note: prefs.note } : undefined,
        personalSources: localSources,
        course: pathname.match(/^\/courses\/([^/]+)/)?.[1],
        page: document.title.slice(0, 120),
        cell: notebook && plan?.target ? notebook.cells().indexOf(plan.target) + 1 : notebook?.number,
        notebookCells: notebook?.cells().length,
        notebookTask: plan
          ? plan.replace
            ? 'Trả về toàn bộ mã thay thế ô trong một khối Python.'
            : 'Trả về mã hoàn chỉnh trong khối Python để chèn tự động.'
          : undefined,
      };
      const body: Record<string, unknown> = {
        messages: lookup ? [{ role: 'user', content: query }] : recent(next),
        screen: lookup ? { path: pathname } : payloadScreen,
        retrieve: !onQuiz && prefs.retrieve,
        search_only: lookup,
        context: onQuiz || lookup ? undefined : JSON.stringify(extra),
      };
      if (attached?.kind === 'image') {
        body.image = attached.payload;
      } else if (attached?.kind === 'file') {
        body.file = { name: attached.name, text: attached.text };
      }
      if (autoFile) body.file = autoFile;
      const res = await apiClient.post('/ai/chat', body, {
        timeout: attached?.kind === 'image' ? 180000 : 90000,
      });
      const sources = [...(res.data.sources ?? []), ...localSources];
      const blocks = plan ? pythonBlocks(res.data.answer) : [];
      const canWrite = notebook && plan && blocks.length > 0 && loaded.current === askedAt;
      const conflict =
        editing && attached && (attached.kind !== 'file' || attached.text !== editing.source);
      const change = canWrite && !conflict ? notebook.write(blocks, plan.target, plan.replace) : undefined;
      deliver({
        role: 'assistant',
        content:
          lookup && sources.length
            ? 'Đã tìm thấy ' + sources.length + ' đoạn liên quan. Mở từng nguồn để xem.'
            : res.data.answer,
        sources,
        change,
        skipped: !!canWrite && !change,
      });
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      const status = err?.response?.status;
      const fallback =
        status === 413
          ? 'Ảnh hoặc tệp vượt quá giới hạn dung lượng máy chủ.'
          : status >= 500
            ? 'Kết nối tới trợ lý bị gián đoạn. Hãy gửi lại câu hỏi.'
            : 'Không gửi được. Bạn kiểm tra mạng rồi thử lại.';
      if (attached && loaded.current === askedAt) {
        setPending((current) => current ?? attached);
        setText((current) => current || question);
      }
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
          <button
            type="button"
            className={onLab ? 'net-claude hidden' : 'lab-claude'}
            aria-label="Mở trợ lý Claude"
            onClick={() => setOpen(true)}
          >
            <OwlMascot className="size-10" />
            {nudge && <span className="agent-nudge">{offer}</span>}
          </button>
        )}
        <DraggableOwl onOpen={() => setOpen(true)} nudge={nudge ? offer : null} />
      </>
    );
  }

  const draftPlan =
    notebook && !pending && !busy && text.trim() && !text.trim().startsWith('/')
      ? notebookIntent(text, notebook.cells(), notebook.read())
      : undefined;
  const canSend = !busy && (Boolean(text.trim()) || Boolean(pending));

  return (
    <>
      <SelectionAskPill active={!hidden} onAsk={askSelectedText} />
      <section
        data-claude-chat
        data-mood={mood}
        data-exit
        data-return-to="owl-trigger"
        aria-label="Trò chuyện với Claude"
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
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
            <h2 className="text-[15px] font-extrabold tracking-tight text-slate-900">Claude</h2>
            <p className="truncate text-[11.5px] font-medium text-slate-500">
              {busy
                ? 'Đang suy nghĩ…'
                : onQuiz && quiz
                  ? `Câu ${quiz.number} · ${MODES.hint.status}`
                  : MODES[mode].status}
            </p>
          </div>
          <button
            type="button"
            aria-label="Công cụ Claude"
            title="Công cụ, ghi nhớ và tài liệu"
            aria-expanded={tools}
            className="agent-icon"
            onClick={() => setTools(!tools)}
          >
            <SlidersHorizontal />
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                messages.forEach((m) => revokeBlobUrl(m.thumb));
                if (pending?.kind === 'image') revokeBlobUrl(pending.thumb);
                setMessages([]);
                saveSessionChat(storage, []);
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
            onClick={endChat}
            aria-label="Thu nhỏ"
            title="Thu nhỏ"
            className="grid size-8 cursor-pointer place-items-center rounded-xl text-slate-500 transition-colors hover:bg-white hover:text-slate-900"
          >
            <X className="size-4.5" />
          </button>
        </header>

        {tools && userId ? (
          <AgentPanel
            user={userId}
            prefs={prefs}
            save={savePrefs}
            close={() => setTools(false)}
            attach={attachFile}
            notebook={notebook}
            onLab={onLab}
            exit={endChat}
            search={(query) => {
              setTools(false);
              void send('/tìm ' + query);
            }}
          />
        ) : (
          <>
            {/* Messages area */}
            <div
              className="relative flex-1 space-y-3 overflow-y-auto overscroll-contain bg-gradient-to-b from-slate-50/80 to-slate-50/40 px-3.5 py-4"
              aria-live="polite"
            >
              {draggingFile && (
                <div className="pointer-events-none sticky inset-0 z-20 flex h-full min-h-44 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-blue-400 bg-blue-50/95 p-4 text-center text-sm font-bold text-blue-700 backdrop-blur-xs">
                  <Paperclip className="size-6" />
                  <span>Thả tệp hoặc ảnh chụp màn hình vào đây</span>
                </div>
              )}
              {messages.length === 0 && !draggingFile && (
                <div className="flex flex-col items-center gap-3.5 px-1.5 py-4 text-center">
                  <div className="relative">
                    <div
                      aria-hidden="true"
                      className="absolute inset-2 rounded-full bg-amber-300/20 blur-xl"
                    />
                    <OwlMascot className="relative size-22" />
                  </div>
                  <p className="max-w-[19rem] text-[13.5px] leading-relaxed text-slate-600">
                    {MODES[mode].greeting}
                  </p>
                  <div className="w-full space-y-2 pt-1">
                    {MODES[mode].suggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          if (onLab || (notebook && s.startsWith('Giải thích'))) {
                            setText(s);
                            if (!pending) setTools(true);
                          } else void send(s);
                        }}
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
                  <ChatMessageBubble
                    message={m}
                    onNavigate={handleCardNavigate}
                    allowServerGuides={!onLab && !onAiLab}
                  />
                  {m.role === 'assistant' && !m.error && (
                    <>
                      {!!m.sources?.length && <Sources items={m.sources} close={endChat} />}
                      {notebook && m.change && (
                        <AppliedCode change={m.change} tools={notebook} close={endChat} />
                      )}
                      {notebook && m.skipped && (
                        <p role="status">
                          Chưa ghi mã vì ô đã thay đổi, tệp khác với ô hoặc notebook đang chạy. Bạn có thể
                          so sánh bên dưới.
                        </p>
                      )}
                      {notebook &&
                        !m.change &&
                        pythonBlocks(m.content).map((code, index, blocks) => (
                          <CodeAction
                            key={index}
                            code={code}
                            tools={notebook}
                            label={blocks.length > 1 ? ' ' + (index + 1) : ''}
                            close={endChat}
                          />
                        ))}
                      {onLab && network && diagram && (
                        <div className="agent-buttons">
                          {diagram.devices
                            .filter((d) => d.name && m.content.toLowerCase().includes(d.name.toLowerCase()))
                            .slice(0, 5)
                            .map((d) => (
                              <button
                                key={d.id}
                                type="button"
                                onClick={() => {
                                  network('highlight', d.id);
                                  endChat();
                                }}
                              >
                                Tới {d.name}
                              </button>
                            ))}
                        </div>
                      )}
                    </>
                  )}
                  {m.role === 'user' && !onQuiz && (
                    <div className="agent-controls self">
                      <button
                        type="button"
                        disabled={prefs.note.includes(m.content)}
                        onClick={() => {
                          const note = [prefs.note, m.content].filter(Boolean).join('\n');
                          if (note.length > 1000) {
                            setFileError('Ghi nhớ giới hạn 1.000 ký tự. Hãy chỉnh trong Công cụ.');
                            return;
                          }
                          savePrefs({ note });
                        }}
                      >
                        <Pin />
                        {prefs.note.includes(m.content) ? 'Đã nhớ' : 'Ghi nhớ'}
                      </button>
                    </div>
                  )}
                </React.Fragment>
              ))}
              {busy && (
                <div className="flex items-center gap-2.5">
                  <OwlMascot className="size-7 shrink-0" thinking />
                  <div
                    className="flex gap-1.5 rounded-2xl rounded-tl-md border border-slate-200/80 bg-white px-4 py-3 shadow-2xs"
                    aria-label="Đang trả lời"
                  >
                    {[0, 150, 300].map((d) => (
                      <span
                        key={d}
                        className="size-1.5 animate-bounce rounded-full bg-blue-500"
                        style={{ animationDelay: `${d}ms` }}
                      />
                    ))}
                  </div>
                </div>
              )}
              <div ref={end} />
            </div>

            {/* Unified sleek composer */}
            <form
              className="border-t border-slate-100 bg-white px-3 pt-2.5 pb-2.5"
              onSubmit={(e) => {
                e.preventDefault();
                void send(text);
              }}
            >
              {notebook && draftPlan && (
                <p className="mb-2 px-2 text-xs font-medium text-blue-700" role="status">
                  {draftPlan.replace && draftPlan.target
                    ? (draftPlan.target.source.trim() ? 'Tự gửi mã và sửa ô ' : 'Tự điền ô ') +
                      (notebook.cells().indexOf(draftPlan.target) + 1)
                    : 'Tự chèn mã vào ô mới'}{' '}
                  · Có thể hoàn tác
                </p>
              )}
              {notebook && !!notebook.number && !pending && !draftPlan && (
                <button
                  type="button"
                  disabled={busy || !notebook.number}
                  className="mb-2 inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-blue-50 px-3 text-xs font-bold text-blue-700 disabled:text-slate-500"
                  onClick={() => {
                    const cell = notebook.read();
                    if (!cell?.source.trim()) {
                      setFileError('Ô này chưa có nội dung.');
                      return;
                    }
                    const ext = cell.kind === 'code' ? 'py' : 'md';
                    const snapshot = new File([cell.source], 'cell-' + notebook.number + '.' + ext, {
                      type: 'text/plain',
                    });
                    void attachFile(snapshot);
                  }}
                >
                  <FileCode2 className="size-4" />
                  Đính kèm nội dung ô {notebook.number}
                </button>
              )}
              {fileError && (
                <p
                  role="alert"
                  className="mb-2 flex items-start justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                >
                  <span>{fileError}</span>
                  <button
                    type="button"
                    onClick={() => setFileError(null)}
                    aria-label="Đóng thông báo lỗi"
                    className="shrink-0 text-rose-500 hover:text-rose-700"
                  >
                    <X className="size-3.5" />
                  </button>
                </p>
              )}

              <div className="rounded-2xl border border-slate-200/95 bg-slate-50/75 transition-all focus-within:border-blue-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-blue-500/10">
                {/* Attached file / image preview inside the composer */}
                {pending && (
                  <div className="flex items-center gap-2.5 border-b border-slate-200/75 px-3 py-2">
                    {pending.kind === 'image' ? (
                      <img
                        src={pending.thumb}
                        alt="Ảnh sắp gửi"
                        className="size-10 shrink-0 rounded-lg border border-slate-200 object-cover"
                      />
                    ) : (
                      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-blue-100 text-blue-700">
                        {[
                          'PY',
                          'JS',
                          'TS',
                          'TSX',
                          'HTML',
                          'CSS',
                          'C',
                          'CPP',
                          'JAVA',
                          'RS',
                          'SQL',
                          'JSON',
                        ].includes(pending.ext) ? (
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
                    placeholder={
                      pending ? 'Hỏi thêm về tệp này (hoặc bấm gửi luôn)…' : 'Hỏi Claude hoặc dán ảnh, tệp…'
                    }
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

                    {!onQuiz && (
                      <button type="button" className="agent-read" onClick={() => setTools(true)}>
                        <BookOpen />
                        Công cụ
                      </button>
                    )}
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
              <p className="mt-1.5 text-center text-[10.5px] text-slate-400">
                AI có thể trả lời sai, hãy kiểm tra lại thông tin quan trọng.
              </p>
            </form>
          </>
        )}
      </section>
    </>
  );
}
