import { Link } from 'react-router-dom';
import type { NavItem } from './navItems';

/** Learners on a phone move between the main pages with their thumb. */
export function StudentTabBar({ items, pathname }: { items: NavItem[]; pathname: string }) {
  const at = items.findIndex((item) => item.active(pathname));
  return (
    <nav aria-label="Trang chính" className="tab-bar md:hidden" style={{ '--tabs': items.length, '--at': Math.max(0, at), '--shown': at < 0 ? 0 : 1 } as React.CSSProperties}>
      {items.map((item, index) => (
        <Link key={item.to} to={item.to} state={{ fromStudentTab: true }} aria-current={index === at ? 'page' : undefined}><item.icon className="size-5" />{item.short ?? item.label}</Link>
      ))}
    </nav>
  );
}
