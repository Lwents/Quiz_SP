import React, { useEffect, useState } from 'react';

/** Exam time as an absolute instant. Exams are scheduled in Vietnam time whatever the browser's time zone is. */
export const examInstant = (isoDate: string, time: string | null): number =>
  new Date(`${isoDate}T${time ?? '00:00'}:00+07:00`).getTime();

const pad = (n: number) => String(n).padStart(2, '0');

function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/**
 * Live countdown to the exam, ticking every second.
 * `hero` shows four big tiles (days, hours, minutes, seconds); `inline` is a one-line clock for list rows.
 */
export const Countdown: React.FC<{
  date: string;
  time: string | null;
  variant?: 'hero' | 'inline';
}> = ({ date, time, variant = 'inline' }) => {
  const now = useNow();
  const diff = examInstant(date, time) - now;

  if (diff <= 0) {
    return <span className={variant === 'hero' ? 'text-xl font-bold text-red-600' : 'text-sm font-semibold text-red-600'} role="timer">{time ? 'Đã đến giờ thi' : 'Hôm nay là ngày thi'}</span>;
  }

  const total = Math.floor(diff / 1000);
  const units = [
    { label: 'Ngày', value: Math.floor(total / 86400) },
    { label: 'Giờ', value: Math.floor((total % 86400) / 3600) },
    { label: 'Phút', value: Math.floor((total % 3600) / 60) },
    { label: 'Giây', value: total % 60 },
  ];
  const caption = time ? `đến giờ thi ${time}` : 'đến ngày thi';
  const spoken = `Còn ${units[0].value} ngày ${units[1].value} giờ ${units[2].value} phút ${caption}`;

  if (variant === 'inline') {
    return (
      <span className="inline-flex flex-col items-end leading-tight" role="timer" aria-label={spoken}>
        <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">{units[0].value}n {pad(units[1].value)}:{pad(units[2].value)}:{pad(units[3].value)}</span>
        <span className="text-xs text-slate-400">{caption}</span>
      </span>
    );
  }

  return (
    <div role="timer" aria-label={spoken}>
      <div className="grid grid-cols-4 gap-2">
        {units.map((u) => (
          <div key={u.label} className="rounded-xl bg-slate-100 py-2.5 text-center">
            <div className="font-mono text-2xl font-bold tabular-nums text-slate-900 sm:text-3xl">{pad(u.value)}</div>
            <div className="mt-0.5 text-[11px] font-medium text-slate-500">{u.label}</div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-500">{caption}</p>
    </div>
  );
};
