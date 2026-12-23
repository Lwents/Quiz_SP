import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { createSpring, type Spring } from '../motion/spring';

/**
 * A panel that slides up from the bottom edge. The top part can be dragged down to close it.
 * It is a native dialog, so focus, Escape and screen readers work without extra code.
 */
export function Sheet({ open, onClose, label, top, children }: { open: boolean; onClose: () => void; label: string; top: ReactNode; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const spring = useRef<Spring>(null);
  const followDrag = useRef(false);
  const drag = useRef<{ from: number; y: number; time: number; speed: number } | null>(null);

  useEffect(() => {
    let wanted = false;
    const motion = createSpring((shown) => {
      if (panel.current) panel.current.style.transform = `translateY(${Math.max(-0.03, 1 - shown) * 104}%)`;
      // Follow the panel during a drag and its spring-back, never during the initial entrance.
      if (wanted && followDrag.current && shade.current) {
        shade.current.style.setProperty('--drag-opacity', String(Math.max(0, Math.min(1, shown))));
        if (!drag.current && shown >= 1) followDrag.current = false;
      }
      if (!wanted && shown < 0.01) {
        motion.stop();
        // A quick swipe can finish before the stationary backdrop has faded.
        const current = dialog.current;
        const fades = shade.current?.getAnimations() ?? [];
        void Promise.allSettled(fades.map(fade => fade.finished)).then(() => {
          if (!wanted && current?.open && current === dialog.current) current.close();
        });
      }
    }, { stiffness: 210, damping: 25 });
    spring.current = { ...motion, to: (goal, push) => { wanted = goal > 0; motion.to(goal, push); } };
    return () => motion.stop();
  }, []);

  useEffect(() => {
    followDrag.current = false;
    drag.current = null;
    if (open) {
      shade.current?.style.removeProperty('--drag-opacity');
      if (!dialog.current?.open) dialog.current?.showModal();
    }
    if (open || dialog.current?.open) spring.current?.to(open ? 1 : 0);
  }, [open]);

  const release = (event: React.PointerEvent) => {
    const move = drag.current;
    drag.current = null;
    if (!move || !panel.current) return;
    const height = panel.current.offsetHeight;
    const distance = event.clientY - move.from;
    const push = (-move.speed * 1000) / height;
    if (distance > height * 0.3 || move.speed > 0.5) { spring.current?.to(0, push); onClose(); } else spring.current?.to(1, push);
  };

  return (
    <dialog ref={dialog} aria-label={label} onCancel={(event) => { event.preventDefault(); onClose(); }} className="sheet">
      <div ref={shade} aria-hidden="true" data-open={open} className="sheet-shade fixed inset-0 bg-slate-950/45" onClick={onClose} />
      <div ref={panel} className="sheet-panel">
        <div className="relative shrink-0 cursor-grab touch-none active:cursor-grabbing"
          onPointerDown={(event) => {
            if ((event.target as HTMLElement).closest('button, a')) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { from: event.clientY, y: event.clientY, time: event.timeStamp, speed: 0 };
          }}
          onPointerMove={(event) => {
            const move = drag.current;
            if (!move || !panel.current) return;
            const distance = event.clientY - move.from;
            move.speed = (event.clientY - move.y) / Math.max(1, event.timeStamp - move.time);
            move.y = event.clientY;
            move.time = event.timeStamp;
            followDrag.current = true;
            spring.current?.set(1 - (distance > 0 ? distance : distance * 0.12) / panel.current.offsetHeight);
          }}
          onPointerUp={release} onPointerCancel={release}>
          {top}
          <span className="absolute left-1/2 top-2 h-1.5 w-10 -translate-x-1/2 rounded-full bg-white/70" aria-hidden="true" />
          <button type="button" onClick={onClose} aria-label="Đóng" className="absolute right-4 top-4 grid size-11 cursor-pointer place-items-center rounded-full bg-black/35 text-white hover:bg-black/50"><X className="size-5" /></button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain p-5 sm:p-7">{children}</div>
      </div>
    </dialog>
  );
}
