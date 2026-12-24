import React from 'react';

export interface VideoHintBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface VideoHint {
  id: string;
  start: number;
  end: number;
  timeLabel: string;
  title: string;
  detail: string;
  tag?: string;
  box?: VideoHintBox;
}

export const clampBox = (box: VideoHintBox): VideoHintBox => {
  const x = Math.min(97, Math.max(0, Math.round(box.x)));
  const y = Math.min(97, Math.max(0, Math.round(box.y)));
  const w = Math.min(100 - x, Math.max(3, Math.round(box.w)));
  const h = Math.min(100 - y, Math.max(3, Math.round(box.h)));
  return { x, y, w, h };
};

const parseBox = (raw: string | undefined): VideoHintBox | undefined => {
  if (!raw) return undefined;
  const nums = raw.split(',').map((n) => Number(n.trim()));
  if (nums.length !== 4 || nums.some((n) => !Number.isFinite(n))) return undefined;
  const [x, y, w, h] = nums;
  if (w <= 0 || h <= 0 || x < 0 || y < 0 || x >= 100 || y >= 100) return undefined;
  return {
    x: Math.min(98, Math.max(0, x)),
    y: Math.min(98, Math.max(0, y)),
    w: Math.min(100 - x, Math.max(2, w)),
    h: Math.min(100 - y, Math.max(2, h)),
  };
};

export const parseClock = (raw: string): number | null => {
  const parts = raw.trim().split(':').map((p) => Number(p));
  if (parts.length < 2 || parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
};

export const formatClock = (seconds: number): string => {
  const s = Math.max(0, Math.floor(seconds || 0));
  const rest = `${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 2, '0')}:${String(s % 60).padStart(2, '0')}`;
  return s >= 3600 ? `${Math.floor(s / 3600)}:${rest}` : rest;
};

/**
 * Extracts `:::goi-y-video ... :::` blocks from lesson markdown.
 * Line format: `MM:SS [- MM:SS] | Tiêu đề | Giải thích chi tiết [| Nhãn]`
 */
export function extractVideoHints(content: string): { cleanContent: string; hints: VideoHint[] } {
  if (!content || !content.includes(':::goi-y-video')) {
    return { cleanContent: content, hints: [] };
  }

  const parsed: Array<{ start: number; end: number | null; title: string; detail: string; tag?: string; box?: VideoHintBox }> = [];
  const blockRegex = /^:::goi-y-video[^\n]*\n([\s\S]*?)^:::[ \t]*$/gm;

  const cleanContent = content.replace(blockRegex, (_, body: string) => {
    for (const rawLine of body.split('\n')) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#') || line.startsWith('//')) continue;
      const cols = line.split('|').map((c) => c.trim());
      if (cols.length < 3) continue;

      const timeRange = cols[0].split(/\s*[-–—]\s*/);
      const start = parseClock(timeRange[0]);
      if (start === null) continue;
      const explicitEnd = timeRange[1] ? parseClock(timeRange[1]) : null;
      const title = cols[1];
      const detail = cols[2];
      const col3Box = parseBox(cols[3]);
      const tag = col3Box ? undefined : (cols[3] || undefined);
      const box = col3Box ?? parseBox(cols[4]);
      if (!title || !detail) continue;
      parsed.push({
        start,
        end: explicitEnd !== null && explicitEnd > start ? explicitEnd : null,
        title,
        detail,
        tag,
        box,
      });
    }
    return '';
  }).replace(/\n{3,}/g, '\n\n').trim();

  parsed.sort((a, b) => a.start - b.start);

  const hints: VideoHint[] = parsed.map((item, idx) => {
    const nextStart = parsed[idx + 1]?.start;
    const defaultEnd = nextStart !== undefined ? Math.min(item.start + 20, Math.max(item.start + 6, nextStart - 1)) : item.start + 20;
    return {
      id: `vh-${idx}-${item.start}`,
      start: item.start,
      end: item.end ?? defaultEnd,
      timeLabel: formatClock(item.start),
      title: item.title,
      detail: item.detail,
      tag: item.tag,
      box: item.box,
    };
  });

  return { cleanContent, hints };
}

const sanitizeField = (value: string) =>
  value.replace(/\r?\n+/g, ' ').replace(/\|/g, '/').trim();

/** Serializes a list of video hints back into a `:::goi-y-video ... :::` block. */
export function serializeVideoHints(hints: VideoHint[]): string {
  const valid = [...hints]
    .filter((h) => h.title.trim() && h.detail.trim())
    .sort((a, b) => a.start - b.start);
  if (valid.length === 0) return '';

  const lines = valid.map((h) => {
    const start = Math.max(0, Math.floor(h.start));
    const end = Math.max(start + 1, Math.floor(h.end));
    const cols = [
      `${formatClock(start)} - ${formatClock(end)}`,
      sanitizeField(h.title),
      sanitizeField(h.detail),
    ];
    const cleanTag = h.tag ? sanitizeField(h.tag) : '';
    if (cleanTag) cols.push(cleanTag);
    if (h.box) {
      const b = clampBox(h.box);
      cols.push(`${b.x},${b.y},${b.w},${b.h}`);
    }
    return cols.join(' | ');
  });

  return `:::goi-y-video\n${lines.join('\n')}\n:::`;
}

/** Replaces or appends the `:::goi-y-video` block in lesson markdown without touching body prose. */
export function mergeVideoHintsIntoContent(originalContent: string, hints: VideoHint[]): string {
  const { cleanContent } = extractVideoHints(originalContent || '');
  const block = serializeVideoHints(hints);
  if (!block) return cleanContent;
  return cleanContent ? `${cleanContent}\n\n${block}` : block;
}

/** Renders inline `code`, **bold**, and *italic* safely inside video hint text. */
export function renderHintInline(text: string): React.ReactNode {
  const parts = text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code key={idx} className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[12px] text-amber-200">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return <strong key={idx} className="font-bold text-white">{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length >= 3) {
      return <em key={idx} className="italic text-slate-100">{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}
