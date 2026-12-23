import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import './claudeMotion.css';
import { OwlMascot } from './OwlMascot';

const POSITION_KEY = 'cu-position';
const HIDDEN_KEY = 'cu-hidden';
const MARGIN = 10;
const MOVED = 6; // pixels of travel before a touch counts as a drag instead of a tap

interface Offset { right: number; bottom: number }

const readOffset = (): Offset => {
  try {
    const saved = JSON.parse(localStorage.getItem(POSITION_KEY) || 'null');
    if (Number.isFinite(saved?.right) && Number.isFinite(saved?.bottom)) return saved;
  } catch { /* use the default corner */ }
  // On a phone the tab bar of learners sits along the bottom edge.
  return { right: 20, bottom: window.innerWidth < 768 ? 96 : 16 };
};

/** Keep Clawd fully on screen, e.g. after resizing or rotating the screen. */
const clamp = (offset: Offset, size: number): Offset => ({
  right: Math.min(Math.max(MARGIN, offset.right), Math.max(MARGIN, window.innerWidth - size - MARGIN)),
  bottom: Math.min(Math.max(MARGIN, offset.bottom), Math.max(MARGIN, window.innerHeight - size - MARGIN)),
});

interface Props {
  onOpen: () => void;
  nudge?: string | null;
}

// Seek to the start of the existing hop on hover, without interrupting a jump.
function greet(event: React.PointerEvent<HTMLButtonElement>) {
  if (event.pointerType !== 'mouse' || event.buttons) return;
  for (const animation of event.currentTarget.getAnimations?.({ subtree: true }) ?? []) {
    if (!(animation instanceof CSSAnimation) || !['claude-hop', 'claude-ground', 'claude-tuck', 'claude-cheer'].includes(animation.animationName)) continue;
    const timing = animation.effect?.getComputedTiming();
    if (!timing || timing.progress == null || typeof timing.duration !== 'number') continue;
    if (timing.progress < .16 || timing.progress > .37) animation.currentTime = timing.duration * .16;
  }
}

/** The assistant stays wherever the learner puts it. */
export const DraggableOwl: React.FC<Props> = ({ onOpen, nudge }) => {
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN_KEY) === '1');
  const size = hidden ? 38 : 72;
  const [offset, setOffset] = useState<Offset>(readOffset);
  const [dragging, setDragging] = useState(false);
  const suppressClick = useRef(false);
  const drag = useRef<{ x: number; y: number; start: Offset; moved: boolean } | null>(null);

  useEffect(() => {
    const fit = () => setOffset((current) => clamp(current, size));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [size]);

  const place = clamp(offset, size);

  const onLeftHalf = place.right + size / 2 > window.innerWidth / 2;

  const down = (e: React.PointerEvent) => {
    if (!e.isPrimary || e.button !== 0) return;
    suppressClick.current = false;
    drag.current = { x: e.clientX, y: e.clientY, start: place, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const state = drag.current;
    if (!state || !e.isPrimary) return;
    const dx = e.clientX - state.x;
    const dy = e.clientY - state.y;
    if (!state.moved && Math.hypot(dx, dy) < MOVED) return;
    state.moved = true;
    setDragging(true);
    setOffset(clamp({ right: state.start.right - dx, bottom: state.start.bottom - dy }, size));
  };
  const up = (e: React.PointerEvent) => {
    if (!e.isPrimary) return;
    const state = drag.current;
    drag.current = null;
    setDragging(false);
    if (state?.moved) {
      suppressClick.current = true;
      localStorage.setItem(POSITION_KEY, JSON.stringify(place));
    }
  };
  // Wait for the actual click so a touch cannot land on a newly opened suggestion.
  const activate = (e: React.MouseEvent) => {
    if (suppressClick.current && e.detail !== 0) return;
    if (hidden) { setHidden(false); localStorage.removeItem(HIDDEN_KEY); }
    else onOpen();
  };

  const hide = () => {
    setHidden(true);
    localStorage.setItem(HIDDEN_KEY, '1');
  };

  const handlers = {
    onClick: activate,
    onPointerDown: down,
    onPointerMove: move,
    onPointerUp: up,
    onPointerCancel: () => { drag.current = null; setDragging(false); },
  };

  return (
    <div id="owl-trigger" data-dragging={dragging || undefined} className="group fixed z-[51]" style={{ right: place.right, bottom: place.bottom }}>
      {hidden ? (
        <button
          type="button"
          aria-label="Hiện lại trợ lý Claude"
          title="Hiện lại Claude (kéo để đổi chỗ)"
          {...handlers}
          className={`flex size-10 touch-none select-none items-center justify-center overflow-visible bg-transparent opacity-70 transition-opacity ${dragging ? 'cursor-grabbing' : 'cursor-grab'} hover:opacity-100`}
        >
          <OwlMascot className="pointer-events-none size-9" shadow />
        </button>
      ) : (
        <>
          {nudge && !dragging && (
            <button
              type="button"
              onClick={onOpen}
              className={`absolute bottom-full mb-2 w-56 rounded-2xl border border-orange-200 bg-white px-3 py-2 text-left text-sm font-semibold text-slate-800 shadow-lg ${onLeftHalf ? 'left-0' : 'right-0'}`}
            >
              {nudge}
            </button>
          )}
          <button
            type="button"
            aria-label="Mở trợ lý Claude"
            onPointerEnter={greet}
            title="Bấm để hỏi Claude · kéo để đổi chỗ"
            {...handlers}
            className={`flex size-[72px] touch-none select-none items-center justify-center overflow-visible bg-transparent ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          >
            <OwlMascot className="claude-buddy pointer-events-none overflow-visible size-[72px] drop-shadow-[0_6px_10px_rgba(15,23,42,0.16)]" shadow />
          </button>
          <button
            type="button"
            aria-label="Ẩn trợ lý Claude"
            title="Ẩn Claude"
            onClick={hide}
            style={{ right: -Math.min(16, place.right - 1) }}
            className="absolute -top-2 flex size-6 items-center justify-center rounded-full border border-slate-200/90 bg-white/90 text-slate-500 opacity-70 shadow-sm transition-opacity hover:bg-slate-100 hover:text-slate-800 hover:opacity-100 group-hover:opacity-100 focus-visible:opacity-100"
          >
            <X className="size-3.5" />
          </button>
        </>
      )}
    </div>
  );
};
