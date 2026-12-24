import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, ClipboardCheck, Expand, FileCheck2, GraduationCap, Image as ImageIcon, PlayCircle, X } from 'lucide-react';
import { resolveMediaUrl } from '../../shared/api/urls';
import { MarkdownAnswer } from '../../shared/components/MarkdownAnswer';
import { AIPracticeQuestion, type AIPracticeData } from '../quizzes/components/AIPracticeQuestion';
import { getVisualGuide, type VisualGuide } from './visualGuides';

interface ActionCardData {
  label: string;
  to: string;
  kind?: 'lesson' | 'quiz' | 'course' | 'result';
}

interface GuideCardData {
  guide: VisualGuide;
  title: string;
  caption: string;
}

type Segment =
  | { type: 'markdown'; content: string }
  | { type: 'action'; data: ActionCardData }
  | { type: 'quiz'; data: AIPracticeData }
  | { type: 'guide'; data: GuideCardData };

const SAFE_INTERNAL_PATH = /^\/(courses|practice|exam-schedule|results|dashboard|profile|network-lab|tools)(\/[a-zA-Z0-9_?=&%-]+)*$/;
const BLOCK_PATTERN = /```(action|quiz|guide)\s*\n([\s\S]*?)```/g;

function parseAction(raw: string): ActionCardData | null {
  try {
    const obj = JSON.parse(raw.trim());
    if (!obj || typeof obj.label !== 'string' || typeof obj.to !== 'string') return null;
    const label = obj.label.trim();
    const to = obj.to.trim();
    if (!label || !SAFE_INTERNAL_PATH.test(to)) return null;
    const kind = ['lesson', 'quiz', 'course', 'result'].includes(obj.kind) ? obj.kind : undefined;
    return { label, to, kind };
  } catch {
    return null;
  }
}

function parseQuiz(raw: string): AIPracticeData | null {
  try {
    const obj = JSON.parse(raw.trim());
    if (!obj || typeof obj.question !== 'string' || !Array.isArray(obj.options) || typeof obj.correct !== 'string') return null;
    const options = obj.options
      .filter((o: unknown): o is { id: string; text: string } =>
        Boolean(o && typeof (o as { id?: unknown }).id === 'string' && typeof (o as { text?: unknown }).text === 'string'))
      .map((o: { id: string; text: string }) => ({ id: o.id.trim(), text: o.text.trim() }))
      .filter((o: { id: string; text: string }) => o.id && o.text);
    if (options.length < 2) return null;
    return {
      question: obj.question.trim(),
      options,
      correct: obj.correct.trim(),
      explanation: typeof obj.explanation === 'string' ? obj.explanation.trim() : '',
    };
  } catch {
    return null;
  }
}

function parseGuide(raw: string): GuideCardData | null {
  try {
    const obj = JSON.parse(raw.trim());
    if (!obj || typeof obj !== 'object') return null;
    const rawId = typeof obj.id === 'string' ? obj.id : typeof obj.guide_id === 'string' ? obj.guide_id : '';
    const guide = getVisualGuide(rawId);
    if (!guide) return null;
    const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : guide.title;
    const caption = typeof obj.caption === 'string' && obj.caption.trim() ? obj.caption.trim() : guide.defaultCaption;
    return { guide, title, caption };
  } catch {
    return null;
  }
}

function parseAssistantSegments(content: string): Segment[] {
  const segments: Segment[] = [];
  let cursor = 0;
  BLOCK_PATTERN.lastIndex = 0;

  for (const match of content.matchAll(BLOCK_PATTERN)) {
    const start = match.index ?? 0;
    const kind = match[1];
    const body = match[2];
    const parsed = kind === 'action'
      ? parseAction(body)
      : kind === 'quiz'
        ? parseQuiz(body)
        : parseGuide(body);
    if (!parsed) continue;

    const before = content.slice(cursor, start).trim();
    if (before) segments.push({ type: 'markdown', content: before });
    if (kind === 'action') segments.push({ type: 'action', data: parsed as ActionCardData });
    else if (kind === 'quiz') segments.push({ type: 'quiz', data: parsed as AIPracticeData });
    else segments.push({ type: 'guide', data: parsed as GuideCardData });
    cursor = start + match[0].length;
  }

  const tail = content.slice(cursor).trim();
  if (tail) segments.push({ type: 'markdown', content: tail });
  return segments.length ? segments : [{ type: 'markdown', content }];
}

const ActionCard: React.FC<{ data: ActionCardData; onNavigate?: () => void }> = ({ data, onNavigate }) => {
  const navigate = useNavigate();
  const Icon = data.kind === 'quiz'
    ? FileCheck2
    : data.kind === 'result'
      ? ClipboardCheck
      : data.kind === 'course'
        ? GraduationCap
        : BookOpen;

  return (
    <button
      type="button"
      onClick={() => {
        navigate(data.to);
        onNavigate?.();
      }}
      className="my-2 flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-2.5 text-left text-xs font-bold text-blue-800 transition-colors hover:border-blue-300 hover:bg-blue-100/80"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-blue-600 text-white">
          <Icon className="size-3.5" />
        </span>
        <span className="truncate">{data.label}</span>
      </span>
      <ArrowRight className="size-4 shrink-0 text-blue-600" />
    </button>
  );
};

const VisualGuideCard: React.FC<{ data: GuideCardData; onNavigate?: () => void }> = ({ data, onNavigate }) => {
  const navigate = useNavigate();
  const [zoomed, setZoomed] = useState(false);
  const src = resolveMediaUrl(data.guide.image);

  useEffect(() => {
    if (!zoomed) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomed(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomed]);

  const jumpToVideo = () => {
    setZoomed(false);
    navigate(data.guide.lessonPath);
    onNavigate?.();
  };

  return (
    <figure className="my-2 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/80">
      <div className="flex items-center gap-1.5 border-b border-slate-200/80 bg-white px-2.5 py-2 text-[11px] font-bold text-slate-800">
        <ImageIcon className="size-3.5 shrink-0 text-rose-500" />
        <span className="min-w-0 flex-1 leading-snug">{data.title}</span>
      </div>
      <button
        type="button"
        onClick={() => setZoomed(true)}
        aria-label={`Phóng to ảnh hướng dẫn: ${data.title}`}
        className="group relative block w-full cursor-zoom-in overflow-hidden bg-slate-900/5"
      >
        <img
          src={src}
          alt={data.title}
          loading="lazy"
          decoding="async"
          className="block max-h-56 w-full object-contain bg-slate-950/5 transition-transform duration-200 group-hover:scale-[1.015]"
        />
        <span className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2 py-1 text-[10px] font-semibold text-white shadow-xs backdrop-blur-xs">
          <Expand className="size-3" /> Phóng to
        </span>
      </button>
      <figcaption className="space-y-2 px-2.5 py-2 text-xs leading-relaxed text-slate-600">
        <p>{data.caption}</p>
        <button
          type="button"
          onClick={jumpToVideo}
          className="inline-flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-blue-700 transition-colors hover:border-blue-300 hover:bg-blue-50"
        >
          <span className="inline-flex items-center gap-1.5">
            <PlayCircle className="size-3.5 shrink-0 text-rose-500" />
            <span>Xem đoạn video hướng dẫn ({data.guide.timeLabel})</span>
          </span>
          <ArrowRight className="size-3.5 shrink-0" />
        </button>
      </figcaption>

      {zoomed && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={data.title}
          onClick={() => setZoomed(false)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-xs sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2 text-sm font-bold">
                <ImageIcon className="size-4 shrink-0 text-rose-400" />
                <span className="truncate">{data.title}</span>
              </div>
              <button
                type="button"
                onClick={() => setZoomed(false)}
                aria-label="Đóng ảnh"
                className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-black/50 p-2 sm:p-4">
              <img src={src} alt={data.title} className="max-h-[70dvh] w-auto max-w-full rounded-lg object-contain shadow-lg" />
            </div>
            <div className="flex flex-col gap-2.5 border-t border-slate-800 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs leading-relaxed text-slate-300">{data.caption}</p>
              <button
                type="button"
                onClick={jumpToVideo}
                className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-500"
              >
                <PlayCircle className="size-4" />
                <span>Xem video ({data.guide.timeLabel})</span>
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </figure>
  );
};

/** Renders assistant replies with Markdown, clickable Lwent action cards, visual UI guides, and interactive practice quizzes. */
export const AssistantReplyContent = React.memo(function AssistantReplyContent({
  content,
  onNavigate,
}: {
  content: string;
  onNavigate?: () => void;
}) {
  const segments = useMemo(() => parseAssistantSegments(content), [content]);

  return (
    <div className="space-y-2">
      {segments.map((seg, index) => {
        if (seg.type === 'action') {
          return <ActionCard key={index} data={seg.data} onNavigate={onNavigate} />;
        }
        if (seg.type === 'quiz') {
          return <AIPracticeQuestion key={index} data={seg.data} />;
        }
        if (seg.type === 'guide') {
          return <VisualGuideCard key={index} data={seg.data} onNavigate={onNavigate} />;
        }
        return <MarkdownAnswer key={index} content={seg.content} />;
      })}
    </div>
  );
});
