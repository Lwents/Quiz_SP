import { useLayoutEffect, useRef, useState } from 'react';

/** Mount art once, including rows about to appear in a back-navigation snapshot. */
export function useNearViewport<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [draw, setDraw] = useState(() => typeof IntersectionObserver === 'undefined');

  // Keep buttons, text and the grid in place. Create the SVG only as its row
  // approaches the viewport and keep it mounted so scrolling back won't replay it.
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || draw) return;
    const margin = 150;
    // A tab's new page stays live during its slide. Let the browser report the
    // visible rows together instead of forcing layout as the data arrives.
    if (!document.documentElement.hasAttribute('data-tab-swap')) {
      const box = element.getBoundingClientRect();
      const root = document.documentElement;
      const target = Number(root.dataset.targetScroll ?? window.scrollY);
      const offset = Math.min(target, Math.max(0, root.scrollHeight - window.innerHeight)) - window.scrollY;
      if (box.bottom >= offset - margin && box.top <= offset + window.innerHeight + margin) {
        setDraw(true);
        return;
      }
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setDraw(true);
    }, { rootMargin: String(margin) + 'px 0px' });
    observer.observe(element);
    return () => observer.disconnect();
  }, [draw]);

  return { ref, draw };
}
