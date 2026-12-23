import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { NavItem } from './navItems';

const SLIDE_MS = 270;
const QUIET_MS = 200;
const tabState = { fromStudentTab: true };

interface Props {
  items: NavItem[];
  pathname: string;
  prepareTab: (path: string) => void;
}

/** A single tap goes straight through. During a burst the pill follows every
 * tap, but only the final destination needs a page, requests and history entry. */
export function StudentTabBar({ items, pathname, prepareTab }: Props) {
  const navigate = useNavigate();
  const lastTap = useRef(-Infinity);
  const timer = useRef<number | undefined>(undefined);
  const [pending, setPending] = useState<string | null>(null);
  const at = items.findIndex(item => item.active(pending ?? pathname));
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Keep the pill at the intended destination through the outgoing slide.
  useEffect(() => {
    if (pending && pending === pathname && timer.current === undefined) setPending(null);
  }, [pathname, pending]);

  const select = (event: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const now = event.timeStamp;
    const rapid = now - lastTap.current < SLIDE_MS;
    lastTap.current = now;
    window.clearTimeout(timer.current);
    timer.current = undefined;
    if (event.currentTarget.href === window.location.href) {
      event.preventDefault();
      setPending(null);
      return;
    }
    setPending(path);
    if (!rapid) return;
    event.preventDefault();
    const from = window.location.href;
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      if (window.location.href !== from) {
        setPending(null);
        return;
      }
      prepareTab(path);
      void navigate(path, { state: tabState });
    }, QUIET_MS);
  };

  return (
    <nav aria-label="Trang chính" className="tab-bar md:hidden" style={{ '--tabs': items.length, '--at': Math.max(0, at), '--shown': at < 0 ? 0 : 1 } as React.CSSProperties}>
      {items.map((item, index) => (
        <Link key={item.to} to={item.to} state={tabState} aria-current={index === at ? 'page' : undefined}
          onPointerDown={event => {
            if (event.isPrimary && event.button === 0 && event.timeStamp - lastTap.current >= SLIDE_MS
              && item.to !== window.location.pathname) prepareTab(item.to);
          }}
          onClick={event => select(event, item.to)}>
          <item.icon className="size-5" />{item.short ?? item.label}
        </Link>
      ))}
    </nav>
  );
}
