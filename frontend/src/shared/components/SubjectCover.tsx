import type { LucideIcon } from 'lucide-react';
import { Clapperboard, Code2, Database, GraduationCap, Network, Scale, ShieldCheck, Sigma } from 'lucide-react';

/** Picture and colour follow the course, so it looks the same on every page. */
const LOOKS: { match: RegExp; icon: LucideIcon; color: string }[] = [
  { match: /kiểm thử|chất lượng/, icon: ShieldCheck, color: '#0f766e' },
  { match: /pháp luật|đạo đức/, icon: Scale, color: '#9a3412' },
  { match: /đa phương tiện|truyền thông/, icon: Clapperboard, color: '#a21a58' },
  { match: /toán|rời rạc|xác suất/, icon: Sigma, color: '#4338ca' },
  { match: /mạng/, icon: Network, color: '#1d4ed8' },
  { match: /dữ liệu/, icon: Database, color: '#0e7490' },
  { match: /lập trình|phần mềm/, icon: Code2, color: '#334155' },
];
const FALLBACK_COLORS = ['#1d4ed8', '#0f766e', '#a21a58', '#4338ca', '#9a3412'];

const lookOf = (name: string, code: string) => {
  const text = name.normalize('NFC').toLowerCase();
  const sum = [...code].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return LOOKS.find((look) => look.match.test(text))
    ?? { icon: GraduationCap, color: FALLBACK_COLORS[sum % FALLBACK_COLORS.length] };
};

type Props = {
  name: string;
  code: string;
  /** Short note in the corner, such as the number of chapters. */
  note?: React.ReactNode;
  /** Shows a progress ring around the picture. */
  percent?: number;
};

const RING = 2 * Math.PI * 34;

export function SubjectCover({ name, code, note, percent }: Props) {
  const { icon: Icon, color } = lookOf(name, code);
  return (
    <div className="rings flex h-32 items-center justify-between px-6 text-white" style={{ background: color, '--rings-size': '260px', '--rings-x': '-62px' } as React.CSSProperties}>
      <div className="flex h-full flex-col justify-between py-5">
        <span className="self-start rounded-lg bg-white/20 px-2.5 py-1 text-xs font-bold">{code}</span>
        {note && <span className="flex items-center gap-1.5 text-sm font-semibold">{note}</span>}
      </div>
      <div className="relative grid size-20 place-items-center" aria-hidden="true">
        {percent !== undefined && (
          <svg viewBox="0 0 80 80" className="absolute inset-0 -rotate-90" fill="none" strokeWidth="5">
            <circle cx="40" cy="40" r="34" stroke="#ffffff40" />
            {percent > 0 && <circle cx="40" cy="40" r="34" stroke="#fff" strokeLinecap="round" strokeDasharray={`${(RING * Math.min(percent, 100)) / 100} ${RING}`} />}
          </svg>
        )}
        <Icon className="size-9 transition-transform duration-300 group-hover:scale-110" strokeWidth={1.75} />
      </div>
    </div>
  );
}

/** Placeholder cards shown while the courses load. */
export function SubjectCardsLoading({ label }: { label: string }) {
  return (
    <div role="status" className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
      <span className="sr-only">{label}</span>
      {[0, 1, 2].map((key) => (
        <div key={key} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="skeleton h-32 rounded-none" />
          <div className="space-y-3 p-6"><div className="skeleton h-5 w-3/4" /><div className="skeleton h-3" /><div className="skeleton h-3 w-1/2" /><div className="skeleton mt-6 h-10" /></div>
        </div>
      ))}
    </div>
  );
}
