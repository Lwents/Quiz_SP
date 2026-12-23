import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { OwlMascot } from './OwlMascot';

const POSITION_KEY = 'cu-position';
const HIDDEN_KEY = 'cu-hidden';
const MARGIN = 8;
const MOVED = 6; // pixels of travel before a touch counts as a drag instead of a tap

interface Offset { right: number; bottom: number }

const readOffset = (): Offset => {
  try {
    const saved = JSON.parse(localStorage.getItem(POSITION_KEY) || 'null');
    if (Number.isFinite(saved?.right) && Number.isFinite(saved?.bottom)) return saved;
  } catch { /* use the default corner */ }
  // On a phone the tab bar of learners sits along the bottom edge.
  return { right: 16, bottom: window.innerWidth < 768 ? 96 : 16 };
};

/** Keep the button fully on screen, e.g. after the phone is rotated. */
const clamp = (offset: Offset, size: number): Offset => ({
  right: Math.min(Math.max(MARGIN, offset.right), Math.max(MARGIN, window.innerWidth - size - MARGIN)),
  bottom: Math.min(Math.max(MARGIN, offset.bottom), Math.max(MARGIN, window.innerHeight - size - MARGIN)),
});

interface Props {
  onOpen: () => void;
  nudge?: string | null;
}

/** The owl bubble: drag it anywhere so it never covers a button, or hide it and bring it back from the small tab. */
export const DraggableOwl: React.FC<Props> = ({ onOpen, nudge }) => {
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN_KEY) === '1');
  const size = hidden ? 36 : 64;
  const [offset, setOffset] = useState<Offset>(readOffset);
  const drag = useRef<{ x: number; y: number; start: Offset; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const fit = () => setOffset((current) => clamp(current, size));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [size]);

  const place = clamp(offset, size);
  const onLeftHalf = window.innerWidth - place.right - size / 2 < window.innerWidth / 2;

  const down = (e: React.PointerEvent) => {
    drag.current = { x: e.clientX, y: e.clientY, start: place, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const state = drag.current;
    if (!state) return;
    const dx = e.clientX - state.x;
    const dy = e.clientY - state.y;
    if (!state.moved && Math.hypot(dx, dy) < MOVED) return;
    state.moved = true;
    setDragging(true);
    setOffset(clamp({ right: state.start.right - dx, bottom: state.start.bottom - dy }, size));
  };
  const up = () => {
    const state = drag.current;
    drag.current = null;
    setDragging(false);
    if (!state) return;
    if (state.moved) localStorage.setItem(POSITION_KEY, JSON.stringify(place));
    else if (hidden) { setHidden(false); localStorage.removeItem(HIDDEN_KEY); }
    else onOpen();
  };

  const hide = () => { setHidden(true); localStorage.setItem(HIDDEN_KEY, '1'); };
  const handlers = { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: () => { drag.current = null; setDragging(false); } };

  return (
    <div id="owl-trigger" className="fixed z-40" style={{ right: place.right, bottom: place.bottom }}>
      {hidden ? (
        <button type="button" aria-label="Hiện lại trợ lý Cú" title="Hiện lại Cú (kéo để đổi chỗ)" {...handlers}
          className={`flex size-9 touch-none select-none items-center justify-center rounded-full border border-blue-100 bg-white/70 opacity-60 shadow ${dragging ? 'cursor-grabbing' : 'cursor-grab'} hover:opacity-100`}>
          <OwlMascot className="size-6" />
        </button>
      ) : (
        <>
          {nudge && !dragging && (
            <button type="button" onClick={onOpen}
              className={`absolute bottom-full mb-2 w-56 rounded-2xl border border-blue-200 bg-white px-3 py-2 text-left text-sm font-semibold text-blue-700 shadow-lg ${onLeftHalf ? 'left-0' : 'right-0'}`}>
              {nudge}
            </button>
          )}
          <button type="button" aria-label="Mở trợ lý Cú" title="Bấm để hỏi Cú · kéo để đổi chỗ" {...handlers}
            className={`flex size-16 touch-none select-none items-center justify-center rounded-full border border-blue-100 bg-white shadow-lg transition-shadow hover:shadow-xl ${dragging ? 'cursor-grabbing shadow-2xl' : 'cursor-grab'}`}>
            <OwlMascot className="pointer-events-none size-12" />
          </button>
          <button type="button" aria-label="Ẩn trợ lý Cú" title="Ẩn Cú" onClick={hide}
            className="absolute -right-1 -top-1 flex size-7 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow hover:bg-slate-100 hover:text-slate-800">
            <X className="size-4" />
          </button>
        </>
      )}
    </div>
  );
};
