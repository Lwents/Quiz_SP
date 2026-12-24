import React, { useEffect, useRef, useState } from 'react';
import {
  Bold,
  Check,
  Clock,
  Code2,
  Crosshair,
  Italic,
  Loader2,
  Move,
  Plus,
  Save,
  SquareDashedMousePointer,
  Trash2,
  X,
} from 'lucide-react';
import { clampBox, formatClock, parseClock, renderHintInline, type VideoHint, type VideoHintBox } from './videoHints';

type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

const HANDLE_STYLES: Record<Handle, string> = {
  nw: '-left-1.5 -top-1.5 cursor-nwse-resize',
  n: 'left-1/2 -top-1.5 -translate-x-1/2 cursor-ns-resize',
  ne: '-right-1.5 -top-1.5 cursor-nesw-resize',
  e: '-right-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize',
  se: '-right-1.5 -bottom-1.5 cursor-nwse-resize',
  s: 'left-1/2 -bottom-1.5 -translate-x-1/2 cursor-ns-resize',
  sw: '-left-1.5 -bottom-1.5 cursor-nesw-resize',
  w: '-left-1.5 top-1/2 -translate-y-1/2 cursor-ew-resize',
};

interface VideoBoxOverlayProps {
  box: VideoHintBox | undefined;
  tag?: string;
  onChange: (nextBox: VideoHintBox) => void;
}

/** Interactive pointer overlay directly over the 16:9 video for drawing, moving, and resizing the red highlight box. */
export const VideoBoxOverlay: React.FC<VideoBoxOverlayProps> = ({ box, tag, onChange }) => {
  const surfaceRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<
    | null
    | { mode: 'draw'; startX: number; startY: number }
    | { mode: 'move'; startX: number; startY: number; origin: VideoHintBox }
    | { mode: 'resize'; handle: Handle; startX: number; startY: number; origin: VideoHintBox }
  >(null);
  const [liveBox, setLiveBox] = useState<VideoHintBox | null>(null);

  const toPct = (clientX: number, clientY: number) => {
    const rect = surfaceRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100)),
      y: Math.min(100, Math.max(0, ((clientY - rect.top) / rect.height) * 100)),
    };
  };

  const handleSurfaceDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.stopPropagation();
    const pt = toPct(e.clientX, e.clientY);
    dragRef.current = { mode: 'draw', startX: pt.x, startY: pt.y };
    surfaceRef.current?.setPointerCapture(e.pointerId);
  };

  const handleBoxMoveDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!box || (e.button !== 0 && e.pointerType === 'mouse')) return;
    e.stopPropagation();
    const pt = toPct(e.clientX, e.clientY);
    dragRef.current = { mode: 'move', startX: pt.x, startY: pt.y, origin: box };
    surfaceRef.current?.setPointerCapture(e.pointerId);
  };

  const handleResizeDown = (handle: Handle) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!box || (e.button !== 0 && e.pointerType === 'mouse')) return;
    e.stopPropagation();
    const pt = toPct(e.clientX, e.clientY);
    dragRef.current = { mode: 'resize', handle, startX: pt.x, startY: pt.y, origin: box };
    surfaceRef.current?.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    e.stopPropagation();
    const pt = toPct(e.clientX, e.clientY);

    if (drag.mode === 'draw') {
      const x = Math.min(drag.startX, pt.x);
      const y = Math.min(drag.startY, pt.y);
      const w = Math.abs(pt.x - drag.startX);
      const h = Math.abs(pt.y - drag.startY);
      if (w >= 1.5 && h >= 1.5) {
        setLiveBox({ x, y, w, h });
      }
      return;
    }

    if (drag.mode === 'move') {
      const dx = pt.x - drag.startX;
      const dy = pt.y - drag.startY;
      setLiveBox({
        x: Math.min(100 - drag.origin.w, Math.max(0, drag.origin.x + dx)),
        y: Math.min(100 - drag.origin.h, Math.max(0, drag.origin.y + dy)),
        w: drag.origin.w,
        h: drag.origin.h,
      });
      return;
    }

    const { origin, handle } = drag;
    let left = origin.x;
    let top = origin.y;
    let right = origin.x + origin.w;
    let bottom = origin.y + origin.h;
    const minSize = 3;

    if (handle.includes('w')) left = Math.min(right - minSize, Math.max(0, pt.x));
    if (handle.includes('e')) right = Math.max(left + minSize, Math.min(100, pt.x));
    if (handle.includes('n')) top = Math.min(bottom - minSize, Math.max(0, pt.y));
    if (handle.includes('s')) bottom = Math.max(top + minSize, Math.min(100, pt.y));

    setLiveBox({ x: left, y: top, w: right - left, h: bottom - top });
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    e.stopPropagation();
    if (surfaceRef.current?.hasPointerCapture(e.pointerId)) {
      surfaceRef.current.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    if (liveBox) {
      onChange(clampBox(liveBox));
      setLiveBox(null);
    }
  };

  const displayBox = liveBox ?? box;

  return (
    <div
      ref={surfaceRef}
      onPointerDown={handleSurfaceDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      className="absolute inset-0 z-25 cursor-crosshair touch-none"
    >
      {/* Top editing hint badge */}
      <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-full border border-red-400/50 bg-slate-950/85 px-3 py-1 text-[11px] font-bold text-white shadow-lg backdrop-blur-sm">
        <SquareDashedMousePointer className="size-3.5 text-red-400" />
        <span>Kéo trên video để vẽ khung đỏ mới · Kéo khung để di chuyển / co giãn</span>
      </div>

      {displayBox && (
        <div
          onPointerDown={handleBoxMoveDown}
          style={{
            left: `${displayBox.x}%`,
            top: `${displayBox.y}%`,
            width: `${displayBox.w}%`,
            height: `${displayBox.h}%`,
            boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.35), 0 0 0 2px rgba(239, 68, 68, 0.45)',
          }}
          className="absolute cursor-move rounded-lg border-[2.5px] border-red-500 bg-red-500/10"
        >
          {/* Live coordinate pill */}
          <span
            className={`pointer-events-none absolute left-1/2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-bold text-white shadow-md ${
              displayBox.y < 14 ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
            }`}
          >
            <Move className="size-3" />
            <span>{tag ? `${tag} · ` : ''}{Math.round(displayBox.x)}, {Math.round(displayBox.y)}, {Math.round(displayBox.w)}×{Math.round(displayBox.h)}%</span>
          </span>

          {/* 8 resize handles */}
          {(Object.keys(HANDLE_STYLES) as Handle[]).map((h) => (
            <button
              key={h}
              type="button"
              aria-label={`Co giãn góc ${h}`}
              onPointerDown={handleResizeDown(h)}
              className={`absolute size-3.5 rounded-full border-2 border-red-600 bg-white shadow-md transition-transform hover:scale-125 ${HANDLE_STYLES[h]}`}
            />
          ))}
        </div>
      )}
    </div>
  );
};

interface VideoHintEditorPanelProps {
  hints: VideoHint[];
  selectedId: string | null;
  currentTime: number;
  duration: number;
  dirty: boolean;
  saving: boolean;
  onSelect: (hint: VideoHint) => void;
  onAddAtCurrentTime: () => void;
  onUpdate: (id: string, patch: Partial<VideoHint>) => void;
  onDelete: (id: string) => void;
  onSeek: (sec: number) => void;
  onSave: () => void;
  onCancel: () => void;
}

/** Structured panel below the video to edit hint text, timestamps, and red box coordinates cleanly. */
export const VideoHintEditorPanel: React.FC<VideoHintEditorPanelProps> = ({
  hints,
  selectedId,
  currentTime,
  duration,
  dirty,
  saving,
  onSelect,
  onAddAtCurrentTime,
  onUpdate,
  onDelete,
  onSeek,
  onSave,
  onCancel,
}) => {
  const selected = hints.find((h) => h.id === selectedId) ?? null;
  const detailRef = useRef<HTMLTextAreaElement>(null);
  const [startText, setStartText] = useState('');
  const [endText, setEndText] = useState('');

  const wrapSelection = (marker: '**' | '*' | '`') => {
    if (!selected) return;
    const el = detailRef.current;
    const value = selected.detail;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    const chosen = value.slice(start, end) || 'nội dung';
    const next = `${value.slice(0, start)}${marker}${chosen}${marker}${value.slice(end)}`;
    onUpdate(selected.id, { detail: next });
    window.requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(start + marker.length, start + marker.length + chosen.length);
    });
  };

  useEffect(() => {
    if (!selected) return;
    setStartText(formatClock(selected.start));
    setEndText(formatClock(selected.end));
  }, [selected?.id, selected?.start, selected?.end]);

  const commitStart = (raw: string) => {
    if (!selected) return;
    const parsed = parseClock(raw);
    if (parsed === null) {
      setStartText(formatClock(selected.start));
      return;
    }
    const clamped = duration > 0 ? Math.min(Math.floor(duration), parsed) : parsed;
    const nextEnd = Math.max(clamped + 3, selected.end);
    onUpdate(selected.id, { start: clamped, end: nextEnd, timeLabel: formatClock(clamped) });
    onSeek(clamped);
  };

  const commitEnd = (raw: string) => {
    if (!selected) return;
    const parsed = parseClock(raw);
    if (parsed === null) {
      setEndText(formatClock(selected.end));
      return;
    }
    const clamped = Math.max(selected.start + 1, duration > 0 ? Math.min(Math.ceil(duration), parsed) : parsed);
    onUpdate(selected.id, { end: clamped });
  };

  const updateBoxField = (field: keyof VideoHintBox, value: number) => {
    if (!selected) return;
    const base: VideoHintBox = selected.box ?? { x: 55, y: 20, w: 35, h: 45 };
    onUpdate(selected.id, { box: clampBox({ ...base, [field]: Number.isFinite(value) ? value : base[field] }) });
  };

  return (
    <section
      aria-label="Trình chỉnh sửa gợi ý và khung đỏ"
      className="rounded-2xl border-2 border-indigo-200 bg-indigo-50/50 p-4 shadow-xs space-y-4"
    >
      {/* Top action bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200/70 pb-3">
        <div className="flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <Crosshair className="size-4" />
          </span>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Chỉnh sửa gợi ý & khung đỏ ({hints.length} mốc)
            </h3>
            <p className="text-xs text-slate-600">
              Chọn 1 mốc để tự tua tới đúng khung hình, rồi kéo trực tiếp lên video để chỉnh khung đỏ.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAddAtCurrentTime}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-300 bg-white px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-50"
          >
            <Plus className="size-3.5" />
            <span>Thêm mốc tại {formatClock(currentTime)}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <X className="size-3.5" />
            <span>Đóng</span>
          </button>
          <button
            type="button"
            disabled={saving || !dirty}
            onClick={onSave}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? <Loader2 className="size-3.5 animate-spin" /> : dirty ? <Save className="size-3.5" /> : <Check className="size-3.5" />}
            <span>{saving ? 'Đang lưu...' : dirty ? 'Lưu thay đổi' : 'Đã lưu'}</span>
          </button>
        </div>
      </div>

      {/* Clickable list of all hints */}
      {hints.length > 0 ? (
        <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto pr-1">
          {hints.map((h) => {
            const active = h.id === selected?.id;
            return (
              <button
                key={h.id}
                type="button"
                onClick={() => onSelect(h)}
                className={`inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-left text-xs font-semibold transition ${
                  active
                    ? 'border-indigo-600 bg-indigo-600 text-white shadow-xs'
                    : 'border-indigo-200 bg-white text-slate-700 hover:border-indigo-400'
                }`}
              >
                <span className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${active ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-900'}`}>
                  {h.timeLabel}
                </span>
                <span className="max-w-[16rem] truncate">{h.title || '(Chưa đặt tiêu đề)'}</span>
                {h.box && <span className={`size-2 shrink-0 rounded-full ${active ? 'bg-red-300' : 'bg-red-500'}`} title="Có khung đỏ" />}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-indigo-300 bg-white/70 px-4 py-5 text-center text-xs text-slate-600">
          Bài này chưa có mốc gợi ý nào. Tua video tới đoạn cần giải thích rồi bấm <strong>+ Thêm mốc tại {formatClock(currentTime)}</strong>.
        </div>
      )}

      {/* Detailed editor for the selected hint */}
      {selected && (
        <div className="rounded-xl border border-indigo-200/80 bg-white p-4 space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {/* Start time */}
            <div>
              <label className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-600">
                <span>Bắt đầu (MM:SS)</span>
                <button
                  type="button"
                  onClick={() => {
                    const sec = Math.floor(currentTime);
                    const nextEnd = Math.max(sec + 3, selected.end);
                    onUpdate(selected.id, { start: sec, end: nextEnd, timeLabel: formatClock(sec) });
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline"
                >
                  <Clock className="size-3" /> Lấy {formatClock(currentTime)}
                </button>
              </label>
              <input
                type="text"
                value={startText}
                onChange={(e) => setStartText(e.target.value)}
                onBlur={() => commitStart(startText)}
                onKeyDown={(e) => e.key === 'Enter' && commitStart(startText)}
                placeholder="04:22"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {/* End time */}
            <div>
              <label className="mb-1 flex items-center justify-between text-[11px] font-bold text-slate-600">
                <span>Kết thúc (MM:SS)</span>
                <button
                  type="button"
                  onClick={() => {
                    const sec = Math.max(selected.start + 1, Math.ceil(currentTime));
                    onUpdate(selected.id, { end: sec });
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline"
                >
                  <Clock className="size-3" /> Lấy {formatClock(currentTime)}
                </button>
              </label>
              <input
                type="text"
                value={endText}
                onChange={(e) => setEndText(e.target.value)}
                onBlur={() => commitEnd(endText)}
                onKeyDown={(e) => e.key === 'Enter' && commitEnd(endText)}
                placeholder="04:35"
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {/* Tag */}
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-600">Nhãn ngắn (tùy chọn)</label>
              <input
                type="text"
                value={selected.tag ?? ''}
                onChange={(e) => onUpdate(selected.id, { tag: e.target.value || undefined })}
                placeholder="VD: IP & DNS, Lỗi hay gặp..."
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Title */}
          <div>
            <label className="mb-1 block text-[11px] font-bold text-slate-600">Tiêu đề mốc gợi ý</label>
            <input
              type="text"
              value={selected.title}
              onChange={(e) => onUpdate(selected.id, { title: e.target.value })}
              placeholder="VD: Đặt IP tĩnh, Gateway .254 & DNS .1"
              className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {/* Detail */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-[11px] font-bold text-slate-600">Nội dung giải thích</label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  title="Bôi đen chữ rồi bấm để in đậm (**chữ**)"
                  onClick={() => wrapSelection('**')}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-bold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  <Bold className="size-3" /> Đậm
                </button>
                <button
                  type="button"
                  title="Bôi đen chữ rồi bấm để in nghiêng (*chữ*)"
                  onClick={() => wrapSelection('*')}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  <Italic className="size-3" /> Nghiêng
                </button>
                <button
                  type="button"
                  title="Bôi đen lệnh hoặc IP rồi bấm để tô nổi (`mã lệnh`)"
                  onClick={() => wrapSelection('`')}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                >
                  <Code2 className="size-3" /> Lệnh / IP
                </button>
              </div>
            </div>
            <textarea
              ref={detailRef}
              rows={3}
              value={selected.detail}
              onChange={(e) => onUpdate(selected.id, { detail: e.target.value })}
              placeholder="Gõ bình thường hoặc bôi đen chữ rồi bấm Đậm / Nghiêng / Lệnh..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs leading-relaxed text-slate-900 focus:border-indigo-500 focus:outline-none"
            />
            {selected.detail.trim() && (
              <div className="rounded-xl border border-slate-800 bg-slate-950/95 px-3.5 py-2.5 text-xs leading-relaxed text-slate-200">
                <span className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-amber-300/90">
                  Xem trước hiển thị với học viên
                </span>
                <div>{renderHintInline(selected.detail)}</div>
              </div>
            )}
          </div>

          {/* Spotlight red box controls + delete */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-red-600">Khung đỏ (%):</span>
              {selected.box ? (
                <>
                  {(['x', 'y', 'w', 'h'] as const).map((field) => (
                    <label key={field} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600">
                      <span className="uppercase">{field}</span>
                      <input
                        type="number"
                        min={field === 'w' || field === 'h' ? 3 : 0}
                        max={100}
                        value={Math.round(selected.box![field])}
                        onChange={(e) => updateBoxField(field, Number(e.target.value))}
                        className="w-11 bg-transparent text-right font-mono font-bold text-slate-900 focus:outline-none"
                      />
                    </label>
                  ))}
                  <button
                    type="button"
                    onClick={() => onUpdate(selected.id, { box: undefined })}
                    className="cursor-pointer rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    Bỏ khung đỏ
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => onUpdate(selected.id, { box: { x: 55, y: 20, w: 35, h: 45 } })}
                  className="cursor-pointer rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-700 hover:bg-red-100"
                >
                  + Thêm khung đỏ (hoặc kéo vẽ trên video)
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => onDelete(selected.id)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100"
            >
              <Trash2 className="size-3.5" />
              <span>Xóa mốc này</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
