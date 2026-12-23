import { useEffect, type RefObject, type ReactNode } from 'react';

export function AdminDialog({ dialogRef: ref, title, busy, onClose, children }: { dialogRef: RefObject<HTMLDialogElement | null>; title: string; busy: boolean; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, [ref]);
  return <dialog data-dialog-motion ref={ref} aria-label={title} aria-modal="true"
    onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
    onClick={(event) => { if (!busy && event.target === event.currentTarget) {
      const bounds = event.currentTarget.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) onClose();
    } }}
    className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 text-slate-900 shadow-2xl backdrop:bg-slate-900/50">
    {children}
  </dialog>;
}
