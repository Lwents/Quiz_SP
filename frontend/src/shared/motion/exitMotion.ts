import { growingArt } from './growArt';
import { morphRunning, prefersReducedMotion } from './morph';

/** Dialogs, menus and drawers: the things that animate in and are removed from the page when closed. */
const LEAVES = '[data-exit], .animate-in.absolute, .animate-in.fixed, div.fixed.inset-0:not([aria-hidden])';
const EXIT_MS = 220;

/** Move the centre of a panel onto its trigger, even if the trigger was dragged. */
export function aimAtTrigger(panel: HTMLElement, trigger: HTMLElement) {
  const to = trigger.getBoundingClientRect();
  const from = panel.getBoundingClientRect();
  panel.style.setProperty('--return-x', (to.left + to.width / 2 - from.left - from.width / 2) + 'px');
  panel.style.setProperty('--return-y', (to.top + to.height / 2 - from.top - from.height / 2) + 'px');
}

/**
 * Gives them a way out. React removes a closed panel at once, so a copy that cannot be touched or
 * read takes its place just long enough to leave. Returns a function that stops watching.
 */
export function watchExits() {
  const observer = new MutationObserver((records) => {
    // A change of page has its own transition.
    if (prefersReducedMotion() || morphRunning() || growingArt() || document.documentElement.dataset.way || document.hidden) return;
    for (const record of records) {
      for (const node of record.removedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        if (!node.hasAttribute('data-exit') && !node.classList.contains('animate-in') && !node.classList.contains('fixed')) continue;
        if (node.classList.contains('exit-ghost') || !node.matches(LEAVES) || !record.target.isConnected) continue;
        const ghost = node.cloneNode(true) as HTMLElement;
        ghost.classList.add('exit-ghost');
        ghost.setAttribute('inert', '');
        ghost.setAttribute('aria-hidden', 'true');
        [ghost, ...ghost.querySelectorAll('[id]')].forEach((element) => {
          if (element instanceof HTMLElement) element.removeAttribute('id');
        });
        record.target.appendChild(ghost);
        const trigger = node.dataset.returnTo && document.getElementById(node.dataset.returnTo);
        if (trigger && trigger.getClientRects().length) {
          ghost.classList.add('return-to-trigger');
          aimAtTrigger(ghost, trigger);
          Promise.allSettled(ghost.getAnimations().map(animation => animation.finished)).then(() => ghost.remove());
        } else {
          window.setTimeout(() => ghost.remove(), EXIT_MS);
        }
      }
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  return () => observer.disconnect();
}
