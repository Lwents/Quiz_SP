import type { LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { RollingNumber } from './RollingNumber';

type Metric = {
  label: string;
  value: number | string;
  icon: LucideIcon;
  note?: string;
  href?: string;
};

export function StaffMetrics({ items }: { items: Metric[] }) {
  return (
    <div className="staff-metrics stagger">
      {items.map(({ label, value, icon: Icon, note, href }) => {
        const body = (
          <>
            <div className="flex items-center gap-2">
              <span className="metric-icon"><Icon size={18} aria-hidden /></span>
              <span className="text-sm font-semibold">{label}</span>
              {href && <ArrowUpRight className="ml-auto shrink-0" size={16} aria-hidden />}
            </div>
            <strong className="block text-3xl font-extrabold tracking-tight"><RollingNumber value={value} /></strong>
            {note && <span className="text-xs font-medium text-slate-600">{note}</span>}
          </>
        );
        return href ? <Link key={label} to={href}>{body}</Link> : <section key={label}>{body}</section>;
      })}
    </div>
  );
}
