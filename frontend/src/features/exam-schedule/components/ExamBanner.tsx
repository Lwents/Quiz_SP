import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CalendarClock } from 'lucide-react';
import { examApi, whenLabel, type ExamEvent } from '../api';

/** Reminder shown on the practice page: the next unrevised exam within two weeks, or a prompt to add the timetable. */
export const ExamBanner: React.FC = () => {
  const [state, setState] = useState<{ next: ExamEvent | null; empty: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    examApi.overview()
      .then((data) => {
        const next = data.events.find((e) => e.days_left >= 0 && e.days_left <= 14 && !e.studied) ?? null;
        if (alive) setState({ next, empty: data.events.length === 0 });
      })
      .catch(() => { if (alive) setState(null); });
    return () => { alive = false; };
  }, []);

  if (!state || (!state.next && !state.empty)) return null;
  const { next } = state;
  const hot = next ? next.days_left <= 3 : false;

  return (
    <div className={`flex flex-col items-start justify-between gap-3 rounded-2xl border p-4 shadow-xs sm:flex-row sm:items-center sm:p-5 ${hot ? 'border-red-200 bg-red-50/70' : 'border-blue-200 bg-blue-50/70'}`}>
      <div className="flex items-start gap-3">
        <div className={`flex size-10 shrink-0 items-center justify-center rounded-xl text-white ${hot ? 'bg-red-600' : 'bg-blue-600'}`}><CalendarClock className="size-5" /></div>
        <div>
          <h3 className="text-sm font-bold text-slate-900 sm:text-base">
            {next ? `Sắp thi ${next.subject_name}: ${whenLabel(next.days_left).toLowerCase()}` : 'Chưa có lịch thi nào'}
          </h3>
          <p className="mt-0.5 text-sm text-slate-600">
            {next ? 'Mở lịch thi để xem gợi ý ôn tập và đánh dấu môn đã ôn xong.' : 'Thêm lịch thi (chụp ảnh là AI đọc giúp) để nhận nhắc ôn tập qua email.'}
          </p>
        </div>
      </div>
      <Link to="/exam-schedule" className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition ${hot ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'}`}>
        {next ? 'Xem lịch thi' : 'Thêm lịch thi'} <ArrowRight className="size-4" />
      </Link>
    </div>
  );
};
