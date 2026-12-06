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

/** Live countdown to the exam: days, hours, minutes and seconds, ticking every second. */
export const Countdown: React.FC<{
  date: string;
  time: string | null;
  variant?: 'hero' | 'compact';
}> = ({ date, time, variant = 'compact' }) => {
  const now = useNow();
  const diff = examInstant(date, time) - now;

  if (diff <= 0) {
    return <p className={variant === 'hero' ? 'text-xl font-bold' : 'text-sm font-semibold text-red-600'} role="timer">{time ? 'Đã đến giờ thi' : 'Hôm nay là ngày thi'}</p>;
  }

  const total = Math.floor(diff / 1000);
  const units = [
    { label: 'Ngày', value: Math.floor(total / 86400) },
    { label: 'Giờ', value: Math.floor((total % 86400) / 3600) },
    { label: 'Phút', value: Math.floor((total % 3600) / 60) },
    { label: 'Giây', value: total % 60 },
  ];
  const caption = time ? `đến giờ thi ${time}` : 'đến ngày thi';

  if (variant === 'compact') {
    return (
      <p className="mt-2 inline-flex items-center gap-2 text-sm text-slate-700" role="timer" aria-label={`Còn ${units[0].value} ngày ${units[1].value} giờ ${units[2].value} phút ${caption}`}>
        <span aria-hidden>⏱</span>
        <span className="font-mono font-bold tabular-nums">{units[0].value} ngày {pad(units[1].value)}:{pad(units[2].value)}:{pad(units[3].value)}</span>
        <span className="text-slate-500">{caption}</span>
      </p>
    );
  }

  return (
    <div role="timer" aria-label={`Còn ${units[0].value} ngày ${units[1].value} giờ ${units[2].value} phút ${caption}`}>
      <div className="flex gap-2 sm:gap-3">
        {units.map((u) => (
          <div key={u.label} className="min-w-16 rounded-xl bg-white/20 px-3 py-2 text-center sm:min-w-20 sm:px-4 sm:py-3">
            <div className="font-mono text-3xl font-bold tabular-nums sm:text-4xl">{pad(u.value)}</div>
            <div className="text-xs font-semibold uppercase opacity-90">{u.label}</div>
          </div>
        ))}
      </div>
      <p className="mt-2 text-sm opacity-95">{caption}</p>
    </div>
  );
};
