import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Eraser,
  Maximize2,
  MoreHorizontal,
  Pencil,
  Play,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { PythonEditor } from './PythonEditor';
import { MathText } from '../../../shared/components/MathText';
import type { CellOutput, NotebookCell } from '../types';

/** Strict allowlist sanitizer for pandas DataFrame HTML tables. */
function sanitizeTableHtml(rawHtml: string): string {
  if (typeof DOMParser === 'undefined') return '';
  const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
  const ALLOWED = new Set(['table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'div', 'p', 'span', 'strong', 'em', 'code', 'br']);
  const walk = (el: Element) => {
    for (const child of Array.from(el.children)) {
      const tag = child.tagName.toLowerCase();
      if (!ALLOWED.has(tag)) {
        child.remove();
        continue;
      }
      for (const attr of Array.from(child.attributes)) {
        if (!['colspan', 'rowspan'].includes(attr.name.toLowerCase())) {
          child.removeAttribute(attr.name);
        }
      }
      walk(child);
    }
  };
  walk(doc.body);
  return doc.body.innerHTML;
}

/** Render inline **bold**, `code`, and KaTeX math cleanly without raw HTML injection. */
const InlineRich: React.FC<{ text: string }> = ({ text }) => {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          return <strong key={i} className="font-bold text-slate-950"><MathText text={part.slice(2, -2)} /></strong>;
        }
        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
          return <code key={i} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[12.5px] font-semibold text-indigo-800">{part.slice(1, -1)}</code>;
        }
        return <MathText key={i} text={part} />;
      })}
    </>
  );
};

/** Lightweight, crisp Markdown + KaTeX renderer for Colab text cells. */
const MarkdownView: React.FC<{ source: string }> = ({ source }) => {
  const blocks = source.split(/\n{2,}/);
  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-slate-800">
      {blocks.map((block, idx) => {
        const trimmed = block.trim();
        if (!trimmed) return null;
        if (trimmed.startsWith('### ')) {
          return <h3 key={idx} className="text-base font-bold text-slate-900"><InlineRich text={trimmed.slice(4)} /></h3>;
        }
        if (trimmed.startsWith('## ')) {
          return <h2 key={idx} className="text-lg font-extrabold text-slate-900"><InlineRich text={trimmed.slice(3)} /></h2>;
        }
        if (trimmed.startsWith('# ')) {
          return <h1 key={idx} className="text-xl font-extrabold tracking-tight text-slate-950"><InlineRich text={trimmed.slice(2)} /></h1>;
        }
        if (trimmed.startsWith('$$') && trimmed.endsWith('$$')) {
          return (
            <div key={idx} className="overflow-x-auto py-1">
              <MathText text={trimmed} />
            </div>
          );
        }
        const lines = trimmed.split('\n');
        if (lines.every((l) => /^[-*]\s+/.test(l.trim()))) {
          return (
            <ul key={idx} className="list-disc space-y-1 pl-5">
              {lines.map((l, li) => (
                <li key={li}><InlineRich text={l.trim().replace(/^[-*]\s+/, '')} /></li>
              ))}
            </ul>
          );
        }
        return (
          <p key={idx} className="whitespace-pre-wrap">
            <InlineRich text={trimmed} />
          </p>
        );
      })}
    </div>
  );
};

interface CellCardProps {
  cell: NotebookCell;
  index: number;
  total: number;
  selected: boolean;
  busy: boolean;
  onSelect: () => void;
  onChange: (source: string) => void;
  onRun: (advance: boolean) => void;
  onStop: () => void;
  onMove: (delta: -1 | 1) => void;
  onDuplicate: () => void;
  onClearOutput: () => void;
  onDelete: () => void;
}

export const CellCard = React.memo(function CellCard({
  cell,
  index,
  total,
  selected,
  busy,
  onSelect,
  onChange,
  onRun,
  onStop,
  onMove,
  onDuplicate,
  onClearOutput,
  onDelete,
}: CellCardProps) {
  const [editingMd, setEditingMd] = useState(() => cell.kind === 'markdown' && cell.source.trim() === '');
  const [zoomImg, setZoomImg] = useState<string | null>(null);
  const textRef = useRef<HTMLTextAreaElement | null>(null);

  const [tools, setTools] = useState(false);

  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(44, el.scrollHeight)}px`;
  }, [cell.source, editingMd]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.shiftKey || e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      if (cell.kind === 'markdown') {
        setEditingMd(false);
      } else {
        onRun(e.shiftKey);
      }
      return;
    }
  };

  const downloadPng = React.useCallback((dataUrl: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `colab_plot_cell_${index + 1}.png`;
    a.click();
  }, [index]);

  const output = React.useMemo(() => cell.outputs.map((out: CellOutput, oi: number) => {
    if (out.type === 'stdout') {
      return (
        <pre key={oi} className="whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed text-slate-800">
          {out.text}
        </pre>
      );
    }
    if (out.type === 'stderr') {
      return (
        <pre key={oi} className="whitespace-pre-wrap break-words rounded-lg bg-amber-50 px-3 py-2 font-mono text-[12.5px] leading-relaxed text-amber-900 border border-amber-200/80">
          {out.text}
        </pre>
      );
    }
    if (out.type === 'result') {
      return (
        <pre key={oi} className="whitespace-pre-wrap break-words font-mono text-[13px] leading-relaxed text-indigo-900">
          {out.text}
        </pre>
      );
    }
    if (out.type === 'html') {
      return (
        <div
          key={oi}
          className="colab-df-table overflow-x-auto text-xs text-slate-800 [&_table]:border-collapse [&_th]:border [&_th]:border-slate-200 [&_th]:bg-slate-100 [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-bold [&_td]:border [&_td]:border-slate-200 [&_td]:px-2.5 [&_td]:py-1"
          dangerouslySetInnerHTML={{ __html: sanitizeTableHtml(out.html) }}
        />
      );
    }
    if (out.type === 'image') {
      return (
        <div key={oi} className="group/img relative inline-block max-w-full rounded-xl border border-slate-200 bg-white p-2 shadow-2xs">
          <img
            src={out.dataUrl}
            alt={`Biểu đồ kết quả ô ${index + 1}`}
            className="block max-h-[460px] max-w-full rounded-lg object-contain"
          />
          <div className="lab-image-tools absolute right-3 top-3 flex gap-1.5 opacity-0 transition group-hover/img:opacity-100">
            <button
              type="button"
              onClick={() => setZoomImg(out.dataUrl)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-900 cursor-pointer"
            >
              <Maximize2 className="size-3" /> Phóng to
            </button>
            <button
              type="button"
              onClick={() => downloadPng(out.dataUrl)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-slate-900 cursor-pointer"
            >
              <Download className="size-3" /> PNG
            </button>
          </div>
        </div>
      );
    }
    return (
      <div key={oi} className="rounded-xl border border-rose-200 bg-rose-50/80 p-3 font-mono text-xs text-rose-900">
        <p className="font-bold text-rose-700">{out.ename}: {out.evalue}</p>
        {out.traceback && (
          <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap text-[11.5px] leading-relaxed text-rose-800/90">
            {out.traceback}
          </pre>
        )}
      </div>
    );
  }), [cell.outputs, index, downloadPng]);

  const isRunning = cell.status === 'running';

  return (
    <div
      data-cell={cell.id}
      data-kind={cell.kind}
      data-selected={selected}
      onClick={onSelect}
      onFocus={onSelect}
      onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setTools(false); }}
      onKeyDown={event => { if (event.key === 'Escape') setTools(false); }}
      className="lab-cell group"
    >
      <div className="lab-actions" data-open={selected && tools}>
        <button className="lab-more" aria-label="Thao tác với ô" aria-expanded={selected && tools}
          onClick={() => setTools(!tools)}><MoreHorizontal /></button>
        <div className="lab-tools" onClick={event => { event.stopPropagation(); setTools(false); }}>
        {cell.kind === 'markdown' && (
          <button
            type="button"
            onClick={() => setEditingMd((v) => !v)}
            title={editingMd ? 'Xem trước Markdown' : 'Sửa văn bản'}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            {editingMd ? <Check className="size-3.5 text-emerald-600" /> : <Pencil className="size-3.5" />}
          </button>
        )}
        <button
          type="button"
          disabled={busy || index === 0}
          onClick={() => onMove(-1)}
          title="Chuyển ô lên"
          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
        >
          <ArrowUp className="size-3.5" />
        </button>
        <button
          type="button"
          disabled={busy || index === total - 1}
          onClick={() => onMove(1)}
          title="Chuyển ô xuống"
          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-30 cursor-pointer"
        >
          <ArrowDown className="size-3.5" />
        </button>
        <button
          type="button"
          disabled={busy} onClick={onDuplicate}
          title="Nhân đôi ô"
          className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
        >
          <Copy className="size-3.5" />
        </button>
        {cell.kind === 'code' && cell.outputs.length > 0 && (
          <button
            type="button"
            disabled={busy} onClick={onClearOutput}
            title="Xóa kết quả ô này"
            className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          >
            <Eraser className="size-3.5" />
          </button>
        )}
        <button
          type="button"
          disabled={busy || total <= 1}
          onClick={onDelete}
          title="Xóa ô"
          className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
        >
          <Trash2 className="size-3.5" />
        </button>
        </div>
      </div>

      {cell.kind === 'markdown' ? (
        <div
          className="lab-markdown"
          onDoubleClick={() => setEditingMd(true)}
        >
          {editingMd ? (
            <div className="space-y-2">
              <textarea
                ref={textRef} aria-label="Nội dung văn bản"
                value={cell.source}
                onChange={(e) => onChange(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Viết ghi chú Markdown…"
                className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-sm leading-relaxed text-slate-800 focus:border-blue-400 focus:bg-white focus:outline-none"
                rows={3}
              />
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Markdown · LaTeX</span>
                <button
                  type="button"
                  onClick={() => setEditingMd(false)}
                  className="rounded-md bg-blue-600 px-3 py-1 font-semibold text-white hover:bg-blue-700 cursor-pointer"
                >
                  Xong
                </button>
              </div>
            </div>
          ) : (
            <div className="cursor-text">
              <MarkdownView source={cell.source || '*Nhấp đúp để nhập ghi chú văn bản...*'} />
            </div>
          )}
        </div>
      ) : (
        <div>
          <div className="lab-input">
            <div className="lab-gutter">
              <button type="button" className="lab-play" disabled={busy && !isRunning}
                aria-label={isRunning ? 'Dừng chạy ô mã' : `Chạy ô mã ${index + 1}`}
                title={isRunning ? 'Dừng và đặt lại Python' : 'Chạy ô (Ctrl + Enter)'}
                onClick={() => isRunning ? onStop() : onRun(false)}>
                {isRunning ? <Square /> : <Play />}
              </button>
              {cell.executionCount != null && !isRunning && <small title={`${cell.durationMs ?? 0} ms`}>[{cell.executionCount}]</small>}
            </div>
            <PythonEditor source={cell.source} label={`Mã Python ô ${index + 1}`} onChange={onChange} onRun={onRun} />
          </div>
          {/* Code cell output area */}
          {cell.outputs.length > 0 && (
            <div className="lab-output">
              <div className="space-y-2.5">
                {output}
              </div>
            </div>
          )}
        </div>
      )}

      {zoomImg && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-xs"
          onClick={() => setZoomImg(null)}
        >
          <div className="relative max-h-[92vh] max-w-[92vw] rounded-2xl bg-white p-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setZoomImg(null)}
              aria-label="Đóng ảnh phóng to"
              className="absolute -right-3 -top-3 flex size-9 items-center justify-center rounded-full bg-slate-900 text-white shadow-md hover:bg-black cursor-pointer"
            >
              <X className="size-4" />
            </button>
            <img src={zoomImg} alt="Biểu đồ phóng to" className="max-h-[84vh] max-w-[86vw] rounded-xl object-contain" />
          </div>
        </div>
      )}
    </div>
  );
});
