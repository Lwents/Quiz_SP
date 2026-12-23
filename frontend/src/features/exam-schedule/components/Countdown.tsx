import React, { useCallback, useState } from 'react';
import { watchVisibility } from '../../../shared/motion/watchVisibility';
import { ExamClock } from './ExamClock';

/** Exam time as an absolute instant. Exams are scheduled in Vietnam time whatever the browser's time zone is. */
export const examInstant = (isoDate: string, time: string | null): number =>
  new Date(`${isoDate}T${time ?? '00:00'}:00+07:00`).getTime();

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Live countdown to the exam, ticking every second.
 * The ticket offers a choice of clock faces. List rows stay compact.
 */
export const Countdown: React.FC<{
  date: string;
  time: string | null;
  variant?: 'hero' | 'inline';
}> = ({ date, time, variant = 'inline' }) => {
  const deadline = examInstant(date, time);
  const [now, setNow] = useState(Date.now);
  // Only the visible clock needs ticks. Always catch up from wall time on return.
  const timerRef = useCallback((element: HTMLElement | null) => {
    if (!element) return;
    let timer: number | undefined;
    const tick = () => {
      const current = Date.now();
      setNow(current);
      if (current < deadline) timer = window.setTimeout(tick, 1000);
    };
    const stop = watchVisibility(element, visible => {
      window.clearTimeout(timer);
      if (visible) tick();
    });
    return () => {
      stop();
      window.clearTimeout(timer);
    };
  }, [deadline]);
  const diff = deadline - now;

  if (diff <= 0) {
    return <span className={variant === 'hero' ? 'text-xl font-bold text-red-600' : 'text-sm font-semibold text-red-600'} role="timer">{time ? 'Đã đến giờ thi' : 'Hôm nay là ngày thi'}</span>;
  }

  const total = Math.ceil(diff / 1000);
  const units = [
    { label: 'Ngày', value: Math.floor(total / 86400) },
    { label: 'Giờ', value: Math.floor((total % 86400) / 3600) },
    { label: 'Phút', value: Math.floor((total % 3600) / 60) },
    { label: 'Giây', value: total % 60 },
  ];
  const caption = time ? `đến giờ thi ${time}` : 'đến ngày thi';
  const spoken = `Còn ${units[0].value} ngày ${units[1].value} giờ ${units[2].value} phút ${units[3].value} giây ${caption}`;

  if (variant === 'inline') {
    return (
      <span ref={timerRef} className="inline-flex flex-col items-end leading-tight" role="timer" aria-label={spoken}>
        <span className="font-mono text-sm font-semibold tabular-nums text-slate-900">{units[0].value}n {pad(units[1].value)}:{pad(units[2].value)}:{pad(units[3].value)}</span>
        <span className="text-xs text-slate-400">{caption}</span>
      </span>
    );
  }

  return <ExamClock timerRef={timerRef} units={units} spoken={spoken} />;
};
