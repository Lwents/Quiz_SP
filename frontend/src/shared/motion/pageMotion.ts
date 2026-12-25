import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useLocation, useNavigationType, type Location } from 'react-router-dom';
import { morphRunning, prefersReducedMotion } from './morph';
import { growingArt } from './growArt';

/**
 * Moving between pages goes both ways: going deeper brings the new page up over the old one, coming
 * back plays it in reverse, and pages side by side slide past each other. The browser animates
 * pictures of the two pages (view transitions), so the pages themselves stay where they are.
 */
type Way = 'forward' | 'back' | 'left' | 'right';

let activeViewTransition: ViewTransition | null = null;

/** Runs callback after any active document ViewTransition finishes so heavy embeds (like PDFium) never stall frames. */
export function whenPageTransitionIdle(cb: () => void, fallbackMs = 340): () => void {
  let cancelled = false;
  const run = () => { if (!cancelled) cb(); };
  const current = activeViewTransition;
  if (current) {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.requestAnimationFrame(run);
    };
    const guard = window.setTimeout(finish, 700);
    current.finished.catch(() => undefined).finally(() => {
      window.clearTimeout(guard);
      finish();
    });
    return () => {
      cancelled = true;
      window.clearTimeout(guard);
    };
  }
  const timer = window.setTimeout(run, fallbackMs);
  return () => {
    cancelled = true;
    window.clearTimeout(timer);
  };
}

/** Longest wait for the next page's code and data before it is shown as it is. */
const WAIT_MS = 700;
const TEACHER_MENU = ['/teacher', '/teacher/subjects', '/teacher/classes', '/teacher/answer-suggestions'];
const MENU = ['/courses', '/practice', '/classes', '/exam-schedule', '/dashboard', '/profile'];

/** What counts as another page: the address, and the parts of the query that swap the whole view. */
const pageOf = ({ pathname, search }: Location) => {
  const path = pathname.replace(/\/$/, '');
  // The profile owns its tab transitions. Keep the header and current scroll position in place.
  if (path === '/profile') return path;
  const query = new URLSearchParams(search);
  return `${path}|${query.get('subject') ?? ''}|${query.get('tab') ?? ''}`;
};

/** How far in a page is: lists, then what was picked from them, then work on it. */
function depth({ pathname, search }: Location) {
  if (TEACHER_MENU.includes(pathname)) return new URLSearchParams(search).has('subject') ? 2 : 1;
  if (pathname.startsWith('/teacher/')) return pathname.endsWith('/preview') ? 3 : 2;
  if (pathname.startsWith('/results') || pathname.startsWith('/answers/')) return 5;
  if (/^\/practice\/./.test(pathname)) return 4;
  const parts = pathname.split('/').filter(Boolean).length;
  if (pathname.startsWith('/courses')) return parts >= 4 ? 3 : parts;
  if (pathname === '/tools' || pathname === '/answers-needed') return 2;
  return parts + (new URLSearchParams(search).has('subject') ? 1 : 0);
}

/** Place from left to right among pages of the same depth. */
function order({ pathname }: Location) {
  if (TEACHER_MENU.includes(pathname)) return TEACHER_MENU.indexOf(pathname);
  return MENU.findIndex((start) => pathname.startsWith(start));
}

function wayBetween(from: Location, to: Location, wentBack: boolean): Way {
  if (from.pathname === '/admin/analytics' && to.pathname === from.pathname) {
    const items = [...document.querySelectorAll<HTMLOptionElement>('.admin-select option')].map(item => item.value);
    const rank = (page: Location) => items.indexOf(new URLSearchParams(page.search).get('tab') ?? 'overview');
    return rank(to) < rank(from) ? 'right' : 'left';
  }
  if (from.pathname.includes('/lessons/') && to.pathname.includes('/lessons/')) {
    const links = [...document.querySelectorAll<HTMLAnchorElement>('.lesson-outline nav a')];
    const current = links.findIndex((item) => item.pathname === from.pathname);
    const next = links.findIndex((item) => item.pathname === to.pathname);
    if (current >= 0 && next >= 0) return next < current ? 'right' : 'left';
  }
  if (depth(to) < depth(from)) return 'back';
  if (depth(to) > depth(from)) return 'forward';
  if (order(to) === order(from)) return wentBack ? 'right' : 'left';
  return order(to) < order(from) ? 'right' : 'left';
}

const quizId = (page: Location) =>
  page.pathname.match(/^\/practice\/wrong\/([^/]+)\/?$/)?.[1]
  ?? page.pathname.match(/^\/practice\/([^/]+)\/?$/)?.[1];
const lessonSubject = (pathname: string) => pathname.match(/^\/courses\/([^/]+)\/lessons\/[^/]+\/?$/)?.[1];

interface LessonTurn {
  pathname: string;
  dir: -1 | 1;
  scrollY: number;
}
let pendingLessonTurn: LessonTurn | null = null;

/** Direction and scroll position for a same-course lesson turn handled inside LessonPlayerPage. */
export function consumeLessonTurn(pathname: string): LessonTurn | null {
  if (!pendingLessonTurn || pendingLessonTurn.pathname !== pathname) return null;
  const turn = pendingLessonTurn;
  pendingLessonTurn = null;
  return turn;
}

// Anchor the room to the same quiz in practice, a course route, or a lesson outline.
function quizOrigin(id: string) {
  const buttons = document.querySelectorAll<HTMLElement>('[data-quiz-entry]');
  for (const button of buttons) {
    if (button.dataset.quizEntry !== id) continue;
    const box = button.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    if (box.width && box.height && x > 0 && x < innerWidth && y > 0 && y < innerHeight) return x + 'px ' + y + 'px';
  }
  return '50% 50%';
}

function submitOrigin() {
  const buttons = document.querySelectorAll<HTMLElement>('[data-quiz-submit]');
  for (const button of buttons) {
    const box = button.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    if (box.width && box.height && x > 0 && x < innerWidth && y > 0 && y < innerHeight) return x + 'px ' + y + 'px';
  }
  return '50% 42%';
}

const loading = () => document.querySelector('[data-page-loading], main .skeleton, main [role=status] .animate-spin');

async function settled() {
  if (!loading()) return;
  const deadline = performance.now() + WAIT_MS;
  do {
    await new Promise((resolve) => { window.setTimeout(resolve, 16); });
  } while (loading() && performance.now() < deadline);
}

const historyIndex = () => (window.history.state as { idx?: number } | null)?.idx ?? 0;

/** The location the routes should draw: it follows the address once the old page has been pictured. */
export function usePageMotion() {
  const location = useLocation();
  const navigation = useNavigationType();
  const [shown, setShown] = useState(location);
  const latest = useRef(location);
  const drawn = useRef(shown);
  useLayoutEffect(() => { latest.current = location; drawn.current = shown; }, [location, shown]);
  const index = useRef(historyIndex());
  const scrolls = useRef(new Map<string, number>());
  const running = useRef<ViewTransition | null>(null);

  useLayoutEffect(() => {
    const previous = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    return () => { history.scrollRestoration = previous; };
  }, []);

  useLayoutEffect(() => {
    const from = drawn.current;
    if (location === from) return;
    const wentBack = historyIndex() < index.current;
    index.current = historyIndex();
    if (pageOf(from) === pageOf(location)) { setShown(location); return; }
    const way = wayBetween(from, location, wentBack);
    // Leaving a course: its banner shrinks back into the card it grew from.
    const shrink = way === 'back' && document.querySelector<HTMLElement>('[data-subject-hero]')?.dataset.subjectHero;
    // Let the destination fill in during the slide between tabs. Returning an
    // illustration to its card still needs the card's position, as does history.
    const tabTap = !shrink && navigation !== 'POP' && location.state?.fromStudentTab === true;
    const scrollY = !tabTap && (way === 'back' || wentBack) ? scrolls.current.get(pageOf(location)) ?? 0 : 0;
    scrolls.current.set(pageOf(from), window.scrollY);
    // Turning between lessons of the same course animates only the lesson paper on the GPU,
    // avoiding a full-page View Transition freeze and cross-process PDF iframe snapshotting.
    const fromSubject = lessonSubject(from.pathname);
    if (fromSubject && fromSubject === lessonSubject(location.pathname)) {
      if (running.current) {
        try { running.current.skipTransition(); } catch { /* already finished */ }
        running.current = null;
      }
      pendingLessonTurn = { pathname: location.pathname, dir: way === 'right' ? -1 : 1, scrollY };
      setShown(location);
      return;
    }
    // Signing in and opening a course have their own transitions.
    if (morphRunning() || growingArt()) {
      // Clear any lingering fade-out animation on main content so it can never stay stuck invisible.
      document.querySelector<HTMLElement>('[data-page-content]')?.getAnimations().forEach((anim) => anim.cancel());
      setShown(location);
      return;
    }
    const entering = (way === 'forward' || from.pathname.startsWith('/results/')) && quizId(location);
    const submitting = Boolean(quizId(from)) && location.pathname.startsWith('/results/');
    const leaving = way === 'back' && quizId(from);
    const origin = entering ? quizOrigin(entering) : submitting ? submitOrigin() : 'center';
    const adminTurn = from.pathname === '/admin/analytics' && location.pathname === from.pathname;
    const liveSlide = tabTap || adminTurn;
    const restore = async () => {
      if (!liveSlide) await settled();
      if (latest.current === location) window.scrollTo(0, scrollY);
    };
    if (prefersReducedMotion() || document.hidden) {
      setShown(location);
      void restore();
      return;
    }
    if (liveSlide || !document.startViewTransition) {
      // A document snapshot takes hit testing away from the tab bar. Animate
      // only the live content so another tap can still reach the real link.
      if (running.current) running.current.skipTransition();
      const root = document.documentElement;
      if (liveSlide) root.setAttribute('data-tab-swap', '');
      const slide = way === 'right' ? -1 : 1;
      // Overview has a different header and tool layout. Between tools keep both still.
      const isOverview = (page: Location) => (new URLSearchParams(page.search).get('tab') || 'overview') === 'overview';
      const panelOnly = adminTurn && !isOverview(from) && !isOverview(location);
      const main = document.querySelector<HTMLElement>(panelOnly ? '.admin-content' : '[data-page-content]');
      const leave = main?.animate?.([{ opacity: 1 }, { opacity: 0, transform: liveSlide ? 'translateX(' + (-24 * slide) + 'px)' : leaving ? 'scale(.87)' : 'none' }],
        { duration: liveSlide ? 75 : leaving ? 200 : 130, fill: 'forwards', easing: 'ease-in' });
      let enter: Animation | undefined;
      void (async () => {
        try {
          await leave?.finished.catch(() => undefined);
          if (latest.current !== location) return;
          flushSync(() => setShown(location));
          await restore();
        } finally {
          leave?.cancel();
        }
        if (latest.current === location) enter = main?.animate?.([
          { opacity: 0, transform: liveSlide ? 'translateX(' + (48 * slide) + 'px)' : entering || leaving ? 'scale(.88)' : 'none', transformOrigin: origin },
          { opacity: 1, transform: 'none', transformOrigin: origin },
        ], { duration: tabTap ? 195 : 250, easing: liveSlide ? 'cubic-bezier(.22,.8,.24,1)' : 'ease-out' });
        if (liveSlide) {
          await enter?.finished.catch(() => undefined);
          if (latest.current === location) root.removeAttribute('data-tab-swap');
        }
      })();
      return () => {
        leave?.cancel();
        enter?.cancel();
        if (liveSlide) root.removeAttribute('data-tab-swap');
      };
    }
    let card: HTMLElement | undefined;
    const root = document.documentElement;
    root.dataset.way = way;
    // IntersectionObserver runs after the view-transition snapshot. Let cards
    // prepare the visible row before scroll restoration and capture.
    root.dataset.targetScroll = String(scrollY);
    if (entering || leaving || submitting) {
      root.dataset.quizMotion = entering ? 'open' : submitting ? 'submit' : 'close';
      root.style.setProperty('--quiz-origin', origin);
    } else delete root.dataset.quizMotion;
    const lessonCount = [from, location].filter((page) => page.pathname.includes('/lessons/')).length;
    if (lessonCount && from.pathname.startsWith('/courses/') && location.pathname.startsWith('/courses/')) {
      root.dataset.reader = lessonCount === 2 ? 'turn' : 'open';
    } else delete root.dataset.reader;
    const folder = from.pathname === '/teacher' && location.pathname === '/teacher'
      ? new URLSearchParams(location.search).get('subject') ?? new URLSearchParams(from.search).get('subject') : null;
    const markFolder = () => {
      if (!folder) return;
      const target = [...document.querySelectorAll<HTMLElement>('[data-exam-folder]')]
        .find(item => item.dataset.examFolder === folder);
      if (!target) return;
      // Stop the card cascade at its resting position for the return snapshot.
      for (const motion of target.getAnimations()) {
        if (motion instanceof CSSAnimation && motion.animationName === 'motion-rise') motion.finish();
      }
      target.style.viewTransitionName = 'exam-folder';
      return target;
    };
    const oldFolder = markFolder();
    let newFolder: HTMLElement | undefined;
    if (running.current) {
      try { running.current.skipTransition(); } catch { /* already finished */ }
    }
    const cleanupTransition = () => {
      if (card) card.style.viewTransitionName = '';
      if (oldFolder) oldFolder.style.viewTransitionName = '';
      if (newFolder) newFolder.style.viewTransitionName = '';
      delete root.dataset.way;
      delete root.dataset.targetScroll;
      delete root.dataset.quizMotion;
      root.style.removeProperty('--quiz-origin');
      delete root.dataset.reader;
    };
    let transition: ViewTransition;
    try {
      transition = document.startViewTransition(async () => {
        if (latest.current !== location) return;
        flushSync(() => setShown(location));
        await restore();
        if (latest.current !== location) return;
        newFolder = markFolder();
        if (leaving || shrink) {
          // Measure the resting position, after the list's entrance stagger.
          document.querySelectorAll('main .stagger > *').forEach(item => {
            for (const motion of item.getAnimations()) {
              if (motion instanceof CSSAnimation && motion.animationName === 'motion-rise') motion.finish();
            }
          });
          if (leaving) root.style.setProperty('--quiz-origin', quizOrigin(leaving));
        }
        if (shrink && !document.querySelector('[data-subject-hero]')) {
          card = Array.from(document.querySelectorAll<HTMLElement>('[data-subject-card]')).find((item) => item.dataset.subjectCard === shrink);
          if (card) card.style.viewTransitionName = 'subject-art';
        }
      });
    } catch {
      cleanupTransition();
      setShown(location);
      void restore();
      return;
    }
    running.current = transition;
    activeViewTransition = transition;
    transition.ready.catch(() => undefined);
    transition.finished.catch(() => undefined).finally(() => {
      if (card) card.style.viewTransitionName = '';
      if (oldFolder) oldFolder.style.viewTransitionName = '';
      if (newFolder) newFolder.style.viewTransitionName = '';
      if (activeViewTransition === transition) activeViewTransition = null;
      if (running.current === transition) {
        cleanupTransition();
      }
    });
  }, [location, navigation]);

  return shown;
}
