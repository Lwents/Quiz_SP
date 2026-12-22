/**
 * Iris transition: the current page closes into a small circle, the next page opens out of it.
 * The circle is a clip-path on #root, so both pages stay real, untouched DOM.
 */
type IrisOptions = {
  /** Shows the next page. Runs once, while nothing is visible. */
  swap: () => void;
  /** True when the next page is on screen and may be revealed. */
  ready: () => boolean;
  /** The element the page closes onto. Defaults to the middle of the screen. */
  from?: Element | null;
  /** The element the next page opens from. Defaults to where the page closed. */
  to?: () => Element | null;
};

const CLOSE_MS = 560;
const HOLD_MS = 260;
const VANISH_MS = 170;
const OPEN_MS = 680;
const READY_TIMEOUT_MS = 4000;

let running = false;
export const irisRunning = () => running;

const wait = (ms: number) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms); });

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const centerOf = (element?: Element | null) => {
  const box = element?.getBoundingClientRect();
  return box?.width
    ? { x: box.left + box.width / 2, y: box.top + box.height / 2, radius: Math.min(box.width, box.height) / 2 }
    : { x: window.innerWidth / 2, y: window.innerHeight / 2, radius: 90 };
};

/** Distance from the point to the farthest corner, so the circle covers the whole screen. */
const coverRadius = (x: number, y: number) =>
  Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y)) + 4;

export async function irisTransition({ swap, ready, from, to }: IrisOptions): Promise<void> {
  const root = document.getElementById('root');
  if (running || !root?.animate || document.hidden || prefersReducedMotion()) { swap(); return; }

  running = true;
  let swapped = false;
  let current: Animation | undefined;
  const page = document.documentElement;
  const dot = document.createElement('div');
  dot.className = 'iris-dot';
  dot.setAttribute('aria-hidden', 'true');

  const place = (x: number, y: number) => {
    for (const element of [page, dot]) {
      element.style.setProperty('--iris-x', `${x}px`);
      element.style.setProperty('--iris-y', `${y}px`);
    }
  };
  const play = async (x: number, y: number, start: number, end: number, duration: number, easing: string) => {
    const box = root.getBoundingClientRect();
    const circle = (radius: number) => `circle(${radius}px at ${x - box.left}px ${y - box.top}px)`;
    const next = root.animate([{ clipPath: circle(start) }, { clipPath: circle(end) }], { duration, easing, fill: 'both' });
    current?.cancel();
    current = next;
    // A tab in the background may never finish the animation; the timer keeps the app usable.
    await Promise.race([next.finished.catch(() => undefined), wait(duration + 400)]);
  };

  try {
    let { x, y, radius } = centerOf(from);
    place(x, y);
    page.classList.add('iris-on');
    await play(x, y, coverRadius(x, y), radius, CLOSE_MS, 'cubic-bezier(.6,0,.25,1)');
    await wait(HOLD_MS);
    await play(x, y, radius, 0, VANISH_MS, 'ease-in');
    document.body.append(dot);

    swapped = true;
    swap();
    const deadline = performance.now() + READY_TIMEOUT_MS;
    do { await wait(40); } while (!ready() && performance.now() < deadline);
    window.scrollTo(0, 0);

    if (to) { ({ x, y } = centerOf(to())); place(x, y); }
    dot.remove();
    await play(x, y, 0, coverRadius(x, y), OPEN_MS, 'cubic-bezier(.65,0,.2,1)');
  } finally {
    if (!swapped) swap();
    dot.remove();
    current?.cancel();
    page.classList.remove('iris-on');
    running = false;
  }
}
