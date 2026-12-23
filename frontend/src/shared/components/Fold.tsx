import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** Unmount closed forms after the fold, keeping hidden controls out of the tab order. */
export function Fold({ open, children }: { open: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [present, setPresent] = useState(open);
  useLayoutEffect(() => {
    if (open) return;
    const panel = ref.current;
    if (!panel) return;
    let cancelled = false;
    Promise.allSettled(panel.getAnimations().map(a => a.finished)).then(() => {
      if (!cancelled) setPresent(false);
    });
    return () => { cancelled = true; };
  }, [open]);
  if (open && !present) setPresent(true);
  if (!open && !present) return null;
  return (
    <div ref={ref} className="route-fold form-fold" data-open={open} inert={!open}>
      <div>{children}</div>
    </div>
  );
}
