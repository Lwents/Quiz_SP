import React, { useMemo } from 'react';
import type { ExamEvent } from '../api';

const WEEKDAYS = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const MAX_MONTHS = 4;

const pad = (n: number) => String(n).padStart(2, '0');

interface Month { year: number; month: number } // month is 1-12

/** Months from the current one through the month of the last upcoming exam, at most MAX_MONTHS. */
function monthsToShow(today: string, events: ExamEvent[]): Month[] {
  const [ty, tm] = today.split('-').map(Number);
  const dates = events.filter((e) => e.days_left >= 0).map((e) => e.exam_date.split('-').map(Number));
  const last = dates.reduce((acc, [y, m]) => (y * 12 + m > acc ? y * 12 + m : acc), ty * 12 + tm);
  const count = Math.min(MAX_MONTHS, last - (ty * 12 + tm) + 1);
  return Array.from({ length: count }, (_, i) => {
    const index = ty * 12 + (tm - 1) + i;
    return { year: Math.floor(index / 12), month: (index % 12) + 1 };
  });
}

/** Month grids (Monday first) with the exam days highlighted, so clustered exams are visible at a glance. */
export const MonthCalendar: React.FC<{ events: ExamEvent[]; today: string }> = ({ events, today }) => {
  const months = useMemo(() => monthsToShow(today, events), [today, events]);
  const byDate = useMemo(() => {
    const map = new Map<string, ExamEvent[]>();
    for (const event of events) map.set(event.exam_date, [...(map.get(event.exam_date) ?? []), event]);
    return map;
  }, [events]);
  const [ty, tm, td] = today.split('-').map(Number);

  return (
    <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" aria-label="Lịch tháng">
      {months.map(({ year, month }, index) => {
        const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
        const offset = (first + 6) % 7;
        const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
        return (
          <div key={`${year}-${month}`} className={index > 0 ? 'mt-6' : ''}>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-base font-bold text-slate-900">Tháng {month}, {year}</h2>
              {index === 0 && <span className="text-xs text-slate-500">Hôm nay: {pad(td)}/{pad(tm)}/{ty}</span>}
            </div>
            <div className="grid grid-cols-7 gap-1" role="grid" aria-label={`Tháng ${month} năm ${year}`}>
              {WEEKDAYS.map((w) => <div key={w} className="py-1 text-center text-[11px] font-semibold text-slate-400">{w}</div>)}
              {Array.from({ length: offset }, (_, i) => <div key={`o${i}`} />)}
              {Array.from({ length: days }, (_, i) => {
                const day = i + 1;
                const key = `${year}-${pad(month)}-${pad(day)}`;
                const list = byDate.get(key) ?? [];
                const isToday = key === today;
                const allDone = list.length > 0 && list.every((e) => e.studied);
                const tone = list.length === 0 ? 'bg-slate-50' : allDone ? 'bg-emerald-50 border-emerald-200' : 'bg-red-50 border-red-200';
                return (
                  <div key={key} role="gridcell" aria-current={isToday ? 'date' : undefined}
                    title={list.map((e) => `${e.start_time ?? ''} ${e.subject_name}`.trim()).join('\n') || undefined}
                    className={`min-h-[3.25rem] overflow-hidden rounded-lg border p-1 text-xs sm:min-h-16 sm:p-1.5 ${tone} ${isToday ? 'border-blue-600 ring-1 ring-blue-600' : list.length ? '' : 'border-transparent'}`}>
                    <span className={`font-semibold ${list.length ? 'text-slate-900' : 'text-slate-400'}`}>{day}</span>
                    {list.map((e) => (
                      <span key={e.id} className={`mt-0.5 block truncate text-[10.5px] font-semibold leading-tight ${e.studied ? 'text-emerald-700 line-through' : 'text-red-700'}`}>
                        <span className="hidden sm:inline">{e.start_time ? `${e.start_time} ` : ''}{e.subject_name}</span>
                        <span className="sm:hidden" aria-hidden>●</span>
                      </span>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </section>
  );
};
