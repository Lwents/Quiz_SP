import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { prefersReducedMotion } from '../../shared/motion/morph';
import { OwlMascot, type ClaudeMood } from './OwlMascot';

const POSITION_KEY = 'cu-position';
const HIDDEN_KEY = 'cu-hidden';
const MARGIN = 10;
const MOVED = 6; // pixels of travel before a touch counts as a drag instead of a tap
const PATROL_RADIUS = 92; // max horizontal stroll distance around the home spot
const WALK_SPEED_PX_PER_SEC = 48;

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

/** Freestanding 3D voxel Claude buddy: walks, jumps with squash & stretch, tilts in 3D, hops on hover, kicks when dragged. */
export const DraggableOwl: React.FC<Props> = ({ onOpen, nudge }) => {
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN_KEY) === '1');
  const size = hidden ? 38 : 72;
  const [offset, setOffset] = useState<Offset>(readOffset);
  const [wanderX, setWanderX] = useState(0);
  const [moveDurationMs, setMoveDurationMs] = useState(0);
  const [autoAction, setAutoAction] = useState<'idle' | 'walk' | 'jump'>('idle');
  const [facing, setFacing] = useState<-1 | 0 | 1>(0);
  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number; start: Offset; moved: boolean } | null>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const wanderXRef = useRef(0);
  wanderXRef.current = wanderX;

  /** Capture Clawd's exact mid-walk horizontal position so hovering or grabbing never snaps/teleports. */
  const freezeAtCurrentSpot = () => {
    const el = triggerRef.current;
    if (!el || moveDurationMs === 0) return place;
    const rect = el.getBoundingClientRect();
    const liveRight = Math.round(window.innerWidth - rect.right);
    const liveOffset = clamp({ right: liveRight, bottom: place.bottom }, size);
    setOffset(liveOffset);
    setWanderX(0);
    setMoveDurationMs(0);
    setAutoAction('idle');
    return liveOffset;
  };

  useEffect(() => {
    const fit = () => {
      setOffset((current) => clamp(current, size));
      setWanderX(0);
      setMoveDurationMs(0);
      setAutoAction('idle');
      setFacing(0);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [size]);

  const place = clamp(offset, size);

  // Autonomous playful behavior: alternates between 3D walking, joyful 3D jumping (in place or arc-hop), and resting.
  useEffect(() => {
    if (hidden || dragging || hovered || prefersReducedMotion()) {
      setAutoAction('idle');
      setMoveDurationMs(0);
      if (hovered) setFacing(0);
      return;
    }

    let cancelled = false;
    let waitTimer = 0;
    let stopTimer = 0;

    const schedule = () => {
      const pauseMs = 2200 + Math.random() * 2400;
      waitTimer = window.setTimeout(() => {
        if (cancelled || document.hidden) {
          schedule();
          return;
        }

        const maxLeftShift = Math.min(PATROL_RADIUS, Math.max(0, window.innerWidth - place.right - size - MARGIN));
        const maxRightShift = Math.min(PATROL_RADIUS, Math.max(0, place.right - MARGIN));
        const minX = -maxLeftShift;
        const maxX = maxRightShift;
        const current = wanderXRef.current;
        const roll = Math.random();

        // ~40% chance: joyful 3D jump (in-place double hop or short sideways hop-arc)
        if (roll < 0.4 || maxX - minX < 28) {
          const hopDistance = maxX - minX >= 34 && Math.random() < 0.55
            ? Math.round((Math.random() < 0.5 ? -1 : 1) * (24 + Math.random() * 28))
            : 0;
          const target = Math.max(minX, Math.min(maxX, current + hopDistance));
          const moved = target !== current;
          const jumpCount = moved ? 1 : (Math.random() < 0.45 ? 2 : 1);
          const duration = jumpCount * 820;

          setFacing(moved ? (target < current ? -1 : 1) : 0);
          setAutoAction('jump');
          if (moved) {
            setMoveDurationMs(duration);
            setWanderX(target);
          } else {
            setMoveDurationMs(0);
          }

          stopTimer = window.setTimeout(() => {
            if (cancelled) return;
            setAutoAction('idle');
            setMoveDurationMs(0);
            setFacing(0);
            schedule();
          }, duration);
          return;
        }

        // ~60% chance: stroll to a nearby spot with 3D walk cycle
        let target = minX + Math.random() * (maxX - minX);
        if (Math.abs(target - current) < 22) {
          target = current - minX > maxX - current ? minX + 4 : maxX - 4;
        }
        target = Math.round(target);
        const dist = Math.abs(target - current);
        if (dist < 10) {
          schedule();
          return;
        }

        const duration = Math.max(520, Math.round((dist / WALK_SPEED_PX_PER_SEC) * 1000));
        setFacing(target < current ? -1 : 1);
        setMoveDurationMs(duration);
        setAutoAction('walk');
        setWanderX(target);

        stopTimer = window.setTimeout(() => {
          if (cancelled) return;
          setAutoAction('idle');
          setMoveDurationMs(0);
          setFacing(0);
          schedule();
        }, duration);
      }, pauseMs);
    };

    schedule();
    return () => {
      cancelled = true;
      window.clearTimeout(waitTimer);
      window.clearTimeout(stopTimer);
    };
  }, [hidden, dragging, hovered, place.right, size]);

  const currentRight = place.right - wanderX;
  const onLeftHalf = window.innerWidth - currentRight - size / 2 < window.innerWidth / 2;

  const down = (e: React.PointerEvent) => {
    const startPlace = moveDurationMs > 0
      ? freezeAtCurrentSpot()
      : clamp({ right: place.right - wanderXRef.current, bottom: place.bottom }, size);
    if (wanderXRef.current !== 0) {
      setOffset(startPlace);
      setWanderX(0);
      setMoveDurationMs(0);
      setAutoAction('idle');
    }
    drag.current = { x: e.clientX, y: e.clientY, start: startPlace, moved: false };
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
    setFacing(dx < -2 ? -1 : dx > 2 ? 1 : 0);
    setOffset(clamp({ right: state.start.right - dx, bottom: state.start.bottom - dy }, size));
  };
  const up = () => {
    const state = drag.current;
    drag.current = null;
    setDragging(false);
    setFacing(0);
    if (!state) return;
    if (state.moved) localStorage.setItem(POSITION_KEY, JSON.stringify(place));
    else if (hidden) { setHidden(false); localStorage.removeItem(HIDDEN_KEY); }
    else onOpen();
  };

  const hide = () => {
    setHidden(true);
    setHovered(false);
    setAutoAction('idle');
    setMoveDurationMs(0);
    setWanderX(0);
    localStorage.setItem(HIDDEN_KEY, '1');
  };

  const handlers = {
    onPointerDown: down,
    onPointerMove: move,
    onPointerUp: up,
    onPointerCancel: () => { drag.current = null; setDragging(false); setFacing(0); },
  };

  const mood: ClaudeMood = dragging ? 'drag' : hovered ? 'happy' : autoAction;
  const tiltY = dragging ? facing * 14 : facing * 10;
  const tiltX = dragging ? 10 : hovered ? -6 : autoAction === 'jump' ? -8 : 0;

  return (
    <div
      ref={triggerRef}
      id="owl-trigger"
      className="group fixed z-[51]"
      style={{
        right: place.right,
        bottom: place.bottom,
        transform: wanderX ? `translate3d(${wanderX}px, 0, 0)` : undefined,
        transition: moveDurationMs > 0 ? `transform ${moveDurationMs}ms ${autoAction === 'jump' ? 'cubic-bezier(.25,.7,.35,1)' : 'linear'}` : undefined,
        willChange: moveDurationMs > 0 ? 'transform' : undefined,
      }}
      onPointerEnter={() => {
        freezeAtCurrentSpot();
        setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
    >
      {hidden ? (
        <button
          type="button"
          aria-label="Hiện lại trợ lý Claude"
          title="Hiện lại Claude (kéo để đổi chỗ)"
          {...handlers}
          className={`flex size-10 touch-none select-none items-center justify-center overflow-visible bg-transparent opacity-70 transition-opacity ${dragging ? 'cursor-grabbing' : 'cursor-grab'} hover:opacity-100`}
        >
          <OwlMascot className="pointer-events-none size-9" mood={dragging ? 'drag' : 'idle'} shadow />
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
            title="Bấm để hỏi Claude · kéo để đổi chỗ"
            {...handlers}
            className={`flex size-[72px] touch-none select-none items-center justify-center overflow-visible bg-transparent ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
            style={{ perspective: '340px' }}
          >
            <span
              className="pointer-events-none block transition-transform duration-300 ease-out"
              style={{
                transform: `rotateX(${tiltX}deg) rotateY(${tiltY}deg)${dragging ? ' scale(1.07)' : ''}`,
                transformStyle: 'preserve-3d',
              }}
            >
              <OwlMascot
                className="size-[72px] drop-shadow-[0_6px_10px_rgba(15,23,42,0.16)]"
                mood={mood}
                facing={facing}
                shadow
              />
            </span>
          </button>
          <button
            type="button"
            aria-label="Ẩn trợ lý Claude"
            title="Ẩn Claude"
            onClick={hide}
            className="absolute right-0 top-0 flex size-6 items-center justify-center rounded-full border border-slate-200/90 bg-white/90 text-slate-500 opacity-70 shadow-sm transition-opacity hover:bg-slate-100 hover:text-slate-800 hover:opacity-100 group-hover:opacity-100 focus-visible:opacity-100"
          >
            <X className="size-3.5" />
          </button>
        </>
      )}
    </div>
  );
};
