import { useRef } from 'react';

/** Leave native focus and Escape handling in place until the exit has finished. */
export function useDialogClose(dismiss: () => void) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = async () => {
    const panel = dialog.current;
    if (!panel?.open || panel.hasAttribute('data-closing')) return;
    panel.setAttribute('data-closing', '');
    await Promise.allSettled(panel.getAnimations().map(animation => animation.finished));
    if (panel === dialog.current) {
      panel.close();
      dismiss();
    }
  };
  return { dialog, close };
}
