import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  Download,
  Expand,
  ExternalLink,
  FileCheck2,
  GraduationCap,
  Image as ImageIcon,
  PenTool,
  PlayCircle,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { resolveMediaUrl } from '../../shared/api/urls';
import { MarkdownAnswer } from '../../shared/components/MarkdownAnswer';
import { AIPracticeQuestion, type AIPracticeData } from '../quizzes/components/AIPracticeQuestion';
import {
  fetchVerifiedImages,
  isTrustedChatImageUrl,
  type ChatImageCandidate,
} from './imageSearchClient';
import { exportSvgToPng, sanitizeSvgMarkup } from './safeSvg';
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

interface DiagramCardData {
  title: string;
  caption: string;
  svg: string;
  viewBox: [number, number, number, number];
}

interface ImageCardData {
  query: string;
  title: string;
  caption: string;
  candidates: ChatImageCandidate[];
}

type Segment =
  | { type: 'markdown'; content: string }
  | { type: 'action'; data: ActionCardData }
  | { type: 'quiz'; data: AIPracticeData }
  | { type: 'guide'; data: GuideCardData }
  | { type: 'diagram'; data: DiagramCardData }
  | { type: 'image'; data: ImageCardData };

const SAFE_INTERNAL_PATH = /^\/(courses|practice|review-bank|exam-schedule|results|dashboard|profile|network-lab|ai-lab|tools)(\/[a-zA-Z0-9_?=&%-]+)*$/;
const BLOCK_PATTERN = /```[ \t]*(action|quiz|guide|diagram|svg|image|json|xml|html)?[ \t]*\r?\n([\s\S]*?)(?:```|$)/gi;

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

function unescapeJsonField(raw: string): string {
  return raw
    .replace(/\\"/g, '"')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '')
    .replace(/\\t/g, ' ')
    .replace(/\\\//g, '/')
    .replace(/\\\\/g, '\\');
}

function recoverDiagramFromLooseJson(trimmed: string): { title?: string; caption?: string; svg: string } | null {
  const svgStart = trimmed.search(/<svg\b/i);
  if (svgStart < 0) return null;
  const svgEnd = trimmed.toLowerCase().lastIndexOf('</svg>');
  if (svgEnd < svgStart) return null;

  let svg = trimmed.slice(svgStart, svgEnd + 6);
  if (/\\"|\\n|\\t|\\\//.test(svg)) {
    svg = unescapeJsonField(svg);
  }
  const titleMatch = trimmed.match(/"title"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  const captionMatch = trimmed.match(/"caption"\s*:\s*"((?:[^"\\]|\\.)*)"/);
  return {
    title: titleMatch?.[1] ? unescapeJsonField(titleMatch[1]).trim() : undefined,
    caption: captionMatch?.[1] ? unescapeJsonField(captionMatch[1]).trim() : undefined,
    svg,
  };
}

function parseDiagram(raw: string, isRawSvg: boolean): DiagramCardData | null {
  const trimmed = raw.trim();
  let title = 'Sơ đồ minh họa';
  let caption = '';
  let svgSource = trimmed;

  if (!isRawSvg && trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed);
      if (!obj || typeof obj !== 'object' || typeof obj.svg !== 'string') return null;
      if (typeof obj.title === 'string' && obj.title.trim()) title = obj.title.trim();
      if (typeof obj.caption === 'string' && obj.caption.trim()) caption = obj.caption.trim();
      svgSource = obj.svg;
    } catch {
      // LLMs frequently emit raw newlines or unescaped quotes inside JSON "svg" strings.
      const recovered = recoverDiagramFromLooseJson(trimmed);
      if (!recovered) return null;
      if (recovered.title) title = recovered.title;
      if (recovered.caption) caption = recovered.caption;
      svgSource = recovered.svg;
    }
  } else {
    const titleComment = trimmed.match(/<!--\s*title:\s*([\s\S]{2,140}?)\s*-->/i);
    if (titleComment?.[1]) title = titleComment[1].trim();
    const captionComment = trimmed.match(/<!--\s*caption:\s*([\s\S]{2,260}?)\s*-->/i);
    if (captionComment?.[1]) caption = captionComment[1].trim();
  }

  const sanitized = sanitizeSvgMarkup(svgSource);
  if (!sanitized) return null;
  return { title, caption, svg: sanitized.svg, viewBox: sanitized.viewBox };
}

function parseImage(raw: string): ImageCardData | null {
  try {
    const obj = JSON.parse(raw.trim());
    if (!obj || typeof obj !== 'object') return null;
    const query = typeof obj.query === 'string' ? obj.query.trim() : '';
    const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : query || 'Ảnh minh họa';
    const caption = typeof obj.caption === 'string' ? obj.caption.trim() : '';
    const candidates: ChatImageCandidate[] = [];

    if (Array.isArray(obj.candidates)) {
      for (const item of obj.candidates) {
        if (item && typeof item.url === 'string' && isTrustedChatImageUrl(item.url)) {
          candidates.push({
            url: item.url.trim(),
            title: typeof item.title === 'string' ? item.title.trim() : undefined,
            sourceUrl: typeof item.sourceUrl === 'string' && item.sourceUrl.startsWith('https://') ? item.sourceUrl : undefined,
            sourceLabel: typeof item.sourceLabel === 'string' ? item.sourceLabel.trim() : undefined,
          });
        }
      }
    }
    if (candidates.length === 0 && typeof obj.url === 'string' && isTrustedChatImageUrl(obj.url)) {
      candidates.push({
        url: obj.url.trim(),
        title,
        sourceUrl: typeof obj.sourceUrl === 'string' && obj.sourceUrl.startsWith('https://') ? obj.sourceUrl : undefined,
        sourceLabel: typeof obj.sourceLabel === 'string' ? obj.sourceLabel.trim() : undefined,
      });
    }
    if (candidates.length === 0 && !query) return null;
    return { query, title, caption, candidates };
  } catch {
    return null;
  }
}

function parseAssistantSegments(content: string, allowGuides = true): Segment[] {
  // Remove renderer notes around generated diagrams, without editing code blocks.
  if (content.includes('</svg>')) {
    content = content.replace(/\n+DONE\s*$/, '').replace(/^[ \t]*(?:Khối [`"']?layers[`"']? trên là sơ đồ chính|Không có mã nguồn vẽ sơ đồ ở đây)[^\n]*$/gm, '');
  }
  const segments: Segment[] = [];
  let cursor = 0;
  BLOCK_PATTERN.lastIndex = 0;

  for (const match of content.matchAll(BLOCK_PATTERN)) {
    const start = match.index ?? 0;
    const rawKind = (match[1] ?? '').toLowerCase();
    const body = match[2];
    if (rawKind === 'guide' && !allowGuides) {
      const before = content.slice(cursor, start).trim();
      if (before) segments.push({ type: 'markdown', content: before });
      cursor = start + match[0].length;
      continue;
    }
    let resolvedKind: Segment['type'] | null = null;
    let parsed: ActionCardData | AIPracticeData | GuideCardData | DiagramCardData | ImageCardData | null = null;

    if (rawKind === 'action') {
      parsed = parseAction(body);
      resolvedKind = 'action';
    } else if (rawKind === 'quiz') {
      parsed = parseQuiz(body);
      resolvedKind = 'quiz';
    } else if (rawKind === 'guide') {
      parsed = parseGuide(body);
      resolvedKind = 'guide';
    } else if (rawKind === 'diagram' || rawKind === 'svg') {
      parsed = parseDiagram(body, rawKind === 'svg');
      resolvedKind = 'diagram';
    } else if (rawKind === 'image') {
      parsed = parseImage(body);
      resolvedKind = 'image';
    } else if (rawKind === '' || rawKind === 'json' || rawKind === 'xml' || rawKind === 'html') {
      // Models occasionally label diagram blocks as ```json / ```xml / ``` (unlabeled);
      // only intercept when a complete SVG diagram is present so normal code blocks stay untouched.
      if (/<svg\b/i.test(body)) {
        parsed = parseDiagram(body, rawKind === 'xml' || rawKind === 'html');
        resolvedKind = 'diagram';
      }
    }
    if (!parsed || !resolvedKind) continue;

    const before = content.slice(cursor, start).trim();
    if (before) segments.push({ type: 'markdown', content: before });
    if (resolvedKind === 'action') segments.push({ type: 'action', data: parsed as ActionCardData });
    else if (resolvedKind === 'quiz') segments.push({ type: 'quiz', data: parsed as AIPracticeData });
    else if (resolvedKind === 'guide') segments.push({ type: 'guide', data: parsed as GuideCardData });
    else if (resolvedKind === 'diagram') segments.push({ type: 'diagram', data: parsed as DiagramCardData });
    else segments.push({ type: 'image', data: parsed as ImageCardData });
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

const DiagramCard: React.FC<{ data: DiagramCardData }> = ({ data }) => {
  const [zoomed, setZoomed] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!zoomed) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomed(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomed]);

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (downloading) return;
    setDownloading(true);
    try {
      await exportSvgToPng(data.svg, data.viewBox, data.title);
    } catch {
      // Ignore export errors gracefully.
    } finally {
      setDownloading(false);
    }
  };

  return (
    <figure className="my-2 overflow-hidden rounded-xl border border-indigo-200/90 bg-white shadow-2xs">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-gradient-to-r from-indigo-50/75 to-white px-2.5 py-2 text-[11px] font-bold text-slate-800">
        <span className="flex min-w-0 items-center gap-1.5">
          <PenTool className="size-3.5 shrink-0 text-indigo-600" />
          <span className="truncate">{data.title}</span>
        </span>
        <button
          type="button"
          onClick={(e) => void handleDownload(e)}
          disabled={downloading}
          title="Tải hình vẽ dạng PNG"
          className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[10.5px] font-semibold text-slate-600 transition-colors hover:border-indigo-300 hover:text-indigo-700 disabled:opacity-50"
        >
          <Download className="size-3" />
          <span>PNG</span>
        </button>
      </div>
      <button
        type="button"
        onClick={() => setZoomed(true)}
        aria-label={`Phóng to sơ đồ: ${data.title}`}
        className="group relative block w-full cursor-zoom-in overflow-hidden bg-slate-50/50 p-2 text-left"
      >
        <div
          className="w-full [&>svg]:block [&>svg]:h-auto [&>svg]:max-h-72 [&>svg]:w-full [&>svg]:rounded-lg"
          dangerouslySetInnerHTML={{ __html: data.svg }}
        />
        <span className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2 py-1 text-[10px] font-semibold text-white shadow-xs backdrop-blur-xs">
          <Expand className="size-3" /> Phóng to
        </span>
      </button>
      {data.caption && (
        <figcaption className="border-t border-slate-100 bg-slate-50/60 px-2.5 py-2 text-xs leading-relaxed text-slate-600">
          {data.caption}
        </figcaption>
      )}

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
                <PenTool className="size-4 shrink-0 text-indigo-400" />
                <span className="truncate">{data.title}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => void handleDownload(e)}
                  disabled={downloading}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  <Download className="size-3.5" />
                  <span>Tải PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => setZoomed(false)}
                  aria-label="Đóng sơ đồ"
                  className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-white p-4">
              <div
                className="w-full max-w-3xl [&>svg]:block [&>svg]:h-auto [&>svg]:max-h-[72dvh] [&>svg]:w-full"
                dangerouslySetInnerHTML={{ __html: data.svg }}
              />
            </div>
            {data.caption && (
              <div className="border-t border-slate-800 px-4 py-3 text-xs leading-relaxed text-slate-300">
                {data.caption}
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </figure>
  );
};

const ImageSearchCard: React.FC<{ data: ImageCardData }> = ({ data }) => {
  const [fetched, setFetched] = useState<{ query: string; items: ChatImageCandidate[] } | null>(null);
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  const [zoomed, setZoomed] = useState(false);

  const needsFetch = data.candidates.length === 0 && Boolean(data.query);

  useEffect(() => {
    if (!needsFetch) return;
    let alive = true;
    void fetchVerifiedImages(data.query, 4).then((items) => {
      if (!alive) return;
      setFetched({ query: data.query, items });
      setIndex(0);
      setFailed(items.length === 0);
    });
    return () => { alive = false; };
  }, [needsFetch, data.query]);

  const candidates = data.candidates.length > 0
    ? data.candidates
    : fetched?.query === data.query
      ? fetched.items
      : [];
  const loading = needsFetch && fetched?.query !== data.query;

  useEffect(() => {
    if (!zoomed) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomed(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [zoomed]);

  const current = candidates[index];
  const src = current ? resolveMediaUrl(current.url) : '';
  const heading = data.title || current?.title || 'Ảnh minh họa';

  const handleImageError = () => {
    if (index + 1 < candidates.length) {
      setIndex((i) => i + 1);
    } else {
      setFailed(true);
    }
  };

  return (
    <figure className="my-2 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/80">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-2.5 py-2 text-[11px] font-bold text-slate-800">
        <span className="flex min-w-0 items-center gap-1.5">
          <Search className="size-3.5 shrink-0 text-blue-600" />
          <span className="truncate">{heading}</span>
        </span>
        {candidates.length > 1 && (
          <button
            type="button"
            onClick={() => {
              setFailed(false);
              setIndex((i) => (i + 1) % candidates.length);
            }}
            title="Xem ảnh khác cùng chủ đề"
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 transition-colors hover:border-blue-300 hover:text-blue-700"
          >
            <RefreshCw className="size-3" />
            <span>{index + 1}/{candidates.length}</span>
          </button>
        )}
      </div>

      {loading && (
        <div className="flex h-40 items-center justify-center gap-2 bg-slate-100/80 text-xs font-medium text-slate-500">
          <span className="size-2 animate-ping rounded-full bg-blue-500" />
          <span>Đang tìm ảnh minh họa…</span>
        </div>
      )}

      {!loading && current && !failed && (
        <button
          type="button"
          onClick={() => setZoomed(true)}
          aria-label={`Phóng to ảnh minh họa: ${heading}`}
          className="group relative block w-full cursor-zoom-in overflow-hidden bg-white"
        >
          <img
            src={src}
            alt={heading}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={handleImageError}
            className="block max-h-60 w-full object-contain bg-white p-1.5 transition-transform duration-200 group-hover:scale-[1.015]"
          />
          <span className="pointer-events-none absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-full bg-slate-900/75 px-2 py-1 text-[10px] font-semibold text-white shadow-xs backdrop-blur-xs">
            <Expand className="size-3" /> Phóng to
          </span>
        </button>
      )}

      {!loading && (!current || failed) && (
        <div className="px-3 py-3 text-xs text-slate-500">
          Không tìm thấy ảnh phù hợp cho từ khóa “{data.query || heading}”. Bạn có thể yêu cầu Claude vẽ sơ đồ minh họa trực tiếp nhé.
        </div>
      )}

      {(data.caption || current?.sourceUrl) && (
        <figcaption className="flex flex-col gap-1.5 border-t border-slate-200/70 px-2.5 py-2 text-xs leading-relaxed text-slate-600">
          {data.caption && <p>{data.caption}</p>}
          {current?.sourceUrl && (
            <a
              href={current.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 self-start text-[11px] font-semibold text-blue-700 hover:underline"
            >
              <span>Nguồn: {current.sourceLabel || 'Wikimedia'}</span>
              <ExternalLink className="size-3" />
            </a>
          )}
        </figcaption>
      )}

      {zoomed && current && !failed && createPortal(
        <div
          role="dialog"
          aria-modal="true"
          aria-label={heading}
          onClick={() => setZoomed(false)}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/80 p-3 backdrop-blur-xs sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2 text-sm font-bold">
                <ImageIcon className="size-4 shrink-0 text-blue-400" />
                <span className="truncate">{heading}</span>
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
            <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-white p-3 sm:p-4">
              <img
                src={src}
                alt={heading}
                referrerPolicy="no-referrer"
                className="max-h-[72dvh] w-auto max-w-full rounded-lg object-contain"
              />
            </div>
            <div className="flex flex-col gap-2 border-t border-slate-800 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs leading-relaxed text-slate-300">{data.caption || current.title}</p>
              {current.sourceUrl && (
                <a
                  href={current.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-500"
                >
                  <span>{current.sourceLabel || 'Wikimedia'}</span>
                  <ExternalLink className="size-3.5" />
                </a>
              )}
            </div>
          </div>
        </div>,
        document.body,
      )}
    </figure>
  );
};

/** Renders assistant replies with Markdown, action cards, visual UI guides, AI SVG diagrams, verified web images, and practice quizzes. */
export const AssistantReplyContent = React.memo(function AssistantReplyContent({
  content,
  onNavigate,
  allowGuides = true,
}: {
  content: string;
  onNavigate?: () => void;
  allowGuides?: boolean;
}) {
  const segments = useMemo(() => parseAssistantSegments(content, allowGuides), [content, allowGuides]);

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
        if (seg.type === 'diagram') {
          return <DiagramCard key={index} data={seg.data} />;
        }
        if (seg.type === 'image') {
          return <ImageSearchCard key={index} data={seg.data} />;
        }
        return <MarkdownAnswer key={index} content={seg.content} />;
      })}
    </div>
  );
});
