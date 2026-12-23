/**
 * Sign-in transition: the card folds into a disc carrying the logo, the disc turns like a coin while
 * the next page loads, flies up and bursts open into the menu bar, and the page unfolds below it.
 * Signing out runs it backwards. Each step starts before the previous one stops, so it reads as one
 * movement. One element on an overlay plays every shape; the real pages below are never moved.
 */
type MorphOptions = {
  /** Shows the next page. Runs once, while the overlay hides everything. */
  swap: () => void;
  /** True when the next page is on screen and may be revealed. */
  ready: () => boolean;
  from: Element | null | undefined;
  /** The element the disc turns into. */
  to: () => Element | null;
};
type Shape = { x: number; y: number; width: number; height: number; radius: number };

const DISC = 132;
/** Height of the logo on a small disc, as in motion.css. */
const LOGO_SHARE = 0.5;
const READY_TIMEOUT_MS = 3500;
const EASE = 'cubic-bezier(.5,0,.15,1)';
const SPRING = 'cubic-bezier(.2,1.25,.35,1)';
// Arriving at speed and leaving at speed: two moves joined without a stop.
const ACCELERATE = 'cubic-bezier(.5,0,.85,.6)';
const BURST = 'cubic-bezier(.12,.75,.2,1)';
const TURN_MS = 640;
/** From here on the coin is flat enough to take off. */
const TAKE_OFF_MS = 430;

let running = false;
export const morphRunning = () => running;
export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const wait = (ms: number) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms); });
// A tab in the background may never finish an animation; the timer keeps the app usable.
const done = (animation: Animation, ms: number) => Promise.race([animation.finished.catch(() => undefined), wait(ms + 400)]);

const shapeOf = (element: Element): Shape => {
  const box = element.getBoundingClientRect();
  const radius = Number.parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0;
  return { x: box.left + box.width / 2, y: box.top + box.height / 2, width: box.width, height: box.height, radius: Math.min(radius, box.height / 2) };
};
const disc = (x: number, y: number, size = DISC): Shape => ({ x, y, width: size, height: size, radius: size / 2 });
const frame = (shape: Shape): Keyframe => ({
  left: `${shape.x - shape.width / 2}px`, top: `${shape.y - shape.height / 2}px`,
  width: `${shape.width}px`, height: `${shape.height}px`, borderRadius: `${shape.radius}px`,
});

/** The tilt walks around the disc: right, corner, top, back to flat. */
const COIN: Keyframe[] = [
  { transform: 'perspective(700px) rotate3d(0,1,0,0deg)' },
  { transform: 'perspective(700px) rotate3d(0,1,0,38deg)', offset: 0.22 },
  { transform: 'perspective(700px) rotate3d(.75,.66,0,64deg)', offset: 0.45 },
  { transform: 'perspective(700px) rotate3d(1,.1,0,60deg)', offset: 0.63 },
  { transform: 'perspective(700px) rotate3d(1,-.4,0,28deg)', offset: 0.82 },
  { transform: 'perspective(700px) rotate3d(1,-.4,0,0deg)' },
];

const visible = (element: Element) => element.getClientRects().length > 0;

/** The menu fills item by item. The logo is skipped: it arrived with the disc. */
function fill(target: Element) {
  const marked = [...target.querySelectorAll('[data-reveal]')].flatMap((element) =>
    element.getAttribute('data-reveal') === 'children' ? [...element.children] : [element]);
  (marked.length ? marked.slice(1) : [...target.children]).filter(visible).forEach((item, index) => item.animate(
    [{ opacity: 0, transform: marked.length ? 'scale(.6)' : 'translateY(14px)' }, { opacity: 1, transform: 'none' }],
    { duration: 320, delay: index * 45, easing: SPRING, fill: 'backwards' }));
}

/** The blocks of the page unfold from under the menu. */
function unfold(target: Element) {
  const page = document.querySelector('main > div');
  if (!page || page.contains(target)) return;
  const blocks = [...page.children].filter((block) => visible(block) && block.getBoundingClientRect().top < window.innerHeight);
  blocks.forEach((block, index) => {
    const delay = index * 80;
    // Lists marked .stagger bring in their own cards; they only wait for their turn.
    const cards = [block, ...block.querySelectorAll('.stagger')].filter((list) => list.matches('.stagger')).flatMap((list) => [...list.children]);
    if (cards.length) {
      cards.flatMap((card) => card.getAnimations()).forEach((animation) => {
        animation.effect?.updateTiming({ delay: Number(animation.effect.getTiming().delay) + delay });
      });
    } else if (block.matches('.rings')) {
      // The banner opens out of the menu bar, from the point where the disc landed.
      block.animate([{ clipPath: 'inset(0 46% 92% 46% round 40px)', transform: 'translateY(-34px)' }, { clipPath: 'inset(0 0 0 0 round 24px)', transform: 'none' }],
        { duration: 560, delay, easing: BURST, fill: 'backwards' });
    } else {
      block.animate([{ opacity: 0, transform: 'translateY(26px) scale(.98)' }, { opacity: 1, transform: 'none' }],
        { duration: 460, delay, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    }
  });
}

export async function morphTransition({ swap, ready, from, to }: MorphOptions): Promise<void> {
  if (running || !from?.animate || document.hidden || prefersReducedMotion()) { swap(); return; }

  running = true;
  let swapped = false;
  let target: HTMLElement | null = null;
  const page = document.documentElement;
  const overlay = document.createElement('div');
  overlay.className = 'morph';
  overlay.setAttribute('aria-hidden', 'true');
  const body = document.createElement('div');
  body.className = 'morph-shape soft-raised';
  const logo = new Image();
  logo.src = '/logo.svg?v=3';
  logo.alt = '';
  body.append(logo);
  overlay.append(body);

  let shape = shapeOf(from);
  const become = async (next: Shape, duration: number, easing: string) => {
    const animation = body.animate([frame(shape), frame(next)], { duration, easing });
    shape = next;
    Object.assign(body.style, frame(next));
    await done(animation, duration);
  };
  const turn = () => body.animate(COIN, { duration: TURN_MS, easing: 'cubic-bezier(.4,0,.5,1)' });
  /** The page below takes over: from here the overlay only carries the shape. */
  const handOver = (next: HTMLElement) => {
    page.classList.remove('morphing');
    overlay.classList.add('morph-over');
    unfold(next);
  };

  try {
    // 1. The words leave, the surface stays.
    const words = [...from.children].map((child) => child.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: 'forwards' }));
    await Promise.race([Promise.all(words.map((word) => word.finished.catch(() => undefined))), wait(400)]);
    Object.assign(body.style, frame(shape));
    document.body.append(overlay);
    page.classList.add('morphing');

    // 2. The surface folds into a disc in the middle of the screen; the turn begins on the way.
    logo.animate([{ opacity: 0, scale: 0.4 }, { opacity: 0, scale: 0.4, offset: 0.35 }, { opacity: 1, scale: 1 }], { duration: 420, easing: 'ease-out' });
    if (shape.height < DISC) await become(disc(shape.x, shape.y, shape.height), 240, ACCELERATE);
    const folded = become(disc(window.innerWidth / 2, window.innerHeight / 2), 380, EASE);
    await wait(280);
    let turning = turn();
    await folded;

    // 3. Building the next page is heavy. The turn already runs on the compositor and stays smooth.
    swapped = true;
    swap();
    const deadline = performance.now() + READY_TIMEOUT_MS;
    for (;;) {
      await wait(16);
      const flat = Number(turning.currentTime ?? TURN_MS) >= TAKE_OFF_MS || turning.playState === 'finished';
      if (flat && (ready() || performance.now() > deadline)) break;
      if (turning.playState === 'finished') turning = turn();
    }
    window.scrollTo(0, 0);

    // 4. The disc bursts open into the first surface of the next page.
    target = to() as HTMLElement | null;
    if (!target) {
      await done(overlay.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200 }), 200);
      return;
    }
    const goal = shapeOf(target);
    target.style.opacity = '0';
    if (goal.height < DISC) {
      const flight = 320;
      const burst = 400;
      const duration = flight + burst;
      const offset = flight / duration;
      const small = disc(goal.x, goal.y, goal.height);
      const opening = body.animate([{ ...frame(shape), easing: ACCELERATE }, { ...frame(small), offset, easing: BURST }, frame(goal)], { duration });
      Object.assign(body.style, frame(goal));
      // The logo rides along to its place in the menu bar.
      const place = [...target.querySelectorAll('svg')].find(visible)?.getBoundingClientRect();
      if (place) {
        const size = goal.height * LOGO_SHARE;
        // Centred by its margins, so it moves by half of `left`. A transform would run ahead of the bar.
        const landed = { left: `${2 * (place.left + place.width / 2 - goal.x)}px`, transform: `scale(${place.width / size})` };
        logo.animate([{ left: 0, transform: 'none' }, { left: 0, transform: 'none', offset, easing: BURST }, landed], { duration, fill: 'forwards' });
      }
      await wait(flight + burst * 0.3);
      handOver(target);
      await done(opening, burst);
    } else {
      logo.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' });
      await become(goal, 360, SPRING);
      handOver(target);
    }
    target.style.opacity = '';
    fill(target);
    await done(overlay.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140 }), 140);
  } finally {
    if (!swapped) swap();
    if (target) target.style.opacity = '';
    page.classList.remove('morphing');
    overlay.remove();
    running = false;
  }
}
