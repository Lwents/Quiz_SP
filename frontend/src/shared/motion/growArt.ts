import { flushSync } from 'react-dom';
import { prefersReducedMotion } from './morph';

/** Longest wait for the next page (its code and first render) before the picture is let go. */
const WAIT_MS = 1200;

let running = false;
export const growingArt = () => running;
/**
 * Opens a course: its picture grows out of the card and becomes the banner of the next page.
 * The next page marks that banner with data-subject-hero (see SubjectHero).
 */
export function growArt(picture: HTMLElement | null | undefined, change: () => void) {
  if (!picture || running || !document.startViewTransition || document.hidden || prefersReducedMotion()) { change(); return; }
  running = true;
  let navigated = false;
  const runChange = () => {
    if (navigated) return;
    navigated = true;
    change();
  };
  picture.style.viewTransitionName = 'subject-art';
  try {
    const transition = document.startViewTransition(async () => {
      picture.style.viewTransitionName = '';
      flushSync(runChange);
      const deadline = performance.now() + WAIT_MS;
      while (!document.querySelector('[data-subject-hero]') && performance.now() < deadline) {
        await new Promise((resolve) => { window.setTimeout(resolve, 16); });
      }
      // A course can already have its picture while the outline is still loading.
      // Give local data a short chance to replace the placeholder before taking the snapshot.
      const outlineDeadline = Math.min(deadline, performance.now() + 70);
      while (document.querySelector('[data-subject-hero] [role="status"]') && performance.now() < outlineDeadline) {
        await new Promise((resolve) => { window.setTimeout(resolve, 8); });
      }
      window.scrollTo(0, 0);
    });
    transition.ready.catch(() => undefined);
    transition.finished.catch(() => undefined).finally(() => {
      picture.style.viewTransitionName = '';
      running = false;
      runChange();
    });
  } catch {
    picture.style.viewTransitionName = '';
    running = false;
    runChange();
  }
}
