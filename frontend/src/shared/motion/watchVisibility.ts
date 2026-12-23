/** Run continuous work only while the element and its browser tab are visible. */
export function watchVisibility(element: Element, onChange: (visible: boolean) => void) {
  let inView = typeof IntersectionObserver === 'undefined';
  let active = true;
  const sync = () => {
    if (active) onChange(inView && !document.hidden);
  };
  const observer = inView ? null : new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    sync();
  });
  observer?.observe(element);
  document.addEventListener('visibilitychange', sync);
  if (!observer || document.hidden) sync();
  return () => {
    active = false;
    observer?.disconnect();
    document.removeEventListener('visibilitychange', sync);
  };
}
