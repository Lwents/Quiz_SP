// Translate a single contact to the same mouse sequence as the native desktop canvas.
// Defer left-down until motion so a long press cannot also select or drag a device.
const HOLD_MS = 480;
const SLOP = 8;

export function desktopTouch(canvas: HTMLCanvasElement, right: { current: boolean }, reset: () => void) {
  let contact: { id: number; x: number; y: number; drag: boolean; handled: boolean } | undefined;
  let timer = 0;
  function mouse(type: string, x: number, y: number, button = 0, buttons = 0) {
    // eframe uses device pixels for input. Some mobile browsers allocate a CSS-pixel
    // drawing buffer instead. Convert relative to the canvas, including any CSS scale.
    const box = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.dispatchEvent(
      new PointerEvent(type === 'mousemove' ? type : type.replace('mouse', 'pointer'), {
        pointerType: 'mouse',
        pointerId: 1,
        isPrimary: true,
        clientX: box.left + ((x - box.left) * canvas.width) / (box.width * ratio),
        clientY: box.top + ((y - box.top) * canvas.height) / (box.height * ratio),
        button,
        buttons,
        bubbles: true,
        cancelable: true,
        view: window,
      }),
    );
  }
  function click(x: number, y: number, button: number) {
    mouse('mousemove', x, y);
    mouse('mousedown', x, y, button, button === 2 ? 2 : 1);
    mouse('mouseup', x, y, button);
  }
  function cancel() {
    clearTimeout(timer);
    if (contact?.drag) mouse('mouseup', contact.x, contact.y);
    contact = undefined;
  }
  function secondary() {
    if (!contact || contact.drag || contact.handled) return;
    contact.handled = true;
    click(contact.x, contact.y, 2);
    reset();
  }
  function touch(e: TouchEvent) {
    e.stopImmediatePropagation();
    if (e.cancelable) e.preventDefault();
    if (e.type === 'touchcancel' || e.touches.length > 1) {
      cancel();
      return;
    }
    const t = e.changedTouches[0];
    if (!t) return;
    const x = t.clientX,
      y = t.clientY;
    if (e.type === 'touchstart') {
      cancel();
      canvas.focus({ preventScroll: true });
      contact = { id: t.identifier, x, y, drag: false, handled: false };
      timer = window.setTimeout(secondary, HOLD_MS);
      return;
    }
    if (!contact || contact.id !== t.identifier) return;
    if (e.type === 'touchend') {
      clearTimeout(timer);
      if (contact.drag) mouse('mouseup', x, y);
      else if (!contact.handled) {
        if (right.current) secondary();
        else click(x, y, 0);
      }
      contact = undefined;
      return;
    }
    if (contact.handled) return;
    if (!contact.drag) {
      if (Math.hypot(x - contact.x, y - contact.y) < SLOP) return;
      clearTimeout(timer);
      if (right.current) {
        cancel();
        return;
      }
      contact.drag = true;
      mouse('mousemove', contact.x, contact.y);
      mouse('mousedown', contact.x, contact.y, 0, 1);
    }
    contact.x = x;
    contact.y = y;
    mouse('mousemove', x, y, 0, 1);
  }
  const suppressNative = (event: PointerEvent) => {
    if (event.pointerType === 'touch') event.stopImmediatePropagation();
  };
  canvas.addEventListener('pointerdown', suppressNative, true);
  canvas.addEventListener('pointerup', suppressNative, true);
  const size = new ResizeObserver(([entry]) => {
    const h = entry.contentRect.height;
    const w = entry.contentRect.width;
    if (!w || !h) return;
    const scale = Math.min(2, Math.max(1, Math.ceil(((140 * window.devicePixelRatio) / h) * 10) / 10));
    canvas.style.width = canvas.style.height = scale * 100 + '%';
    canvas.style.transformOrigin = '0 0';
    canvas.style.transform = 'scale(' + 1 / scale + ')';
  });
  size.observe(canvas.parentElement!);
  const events = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const;
  for (const name of events) canvas.addEventListener(name, touch, { capture: true, passive: false });
  window.addEventListener('blur', cancel);
  return () => {
    window.removeEventListener('blur', cancel);
    size.disconnect();
    canvas.style.width = canvas.style.height = canvas.style.transform = canvas.style.transformOrigin = '';
    canvas.removeEventListener('pointerup', suppressNative, true);
    canvas.removeEventListener('pointerdown', suppressNative, true);
    for (const name of events) canvas.removeEventListener(name, touch, true);
    cancel();
  };
}
