import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarPlus, ChevronDown, Download } from 'lucide-react';
import { toast } from '../../../shared/stores/toastStore';
import { errorMessage, examApi, type ExamEvent, type ExamOverview, type SubjectOption } from '../api';
import { downloadIcs } from '../ics';
import { AddExams } from '../components/AddExams';
import { MonthCalendar } from '../components/MonthCalendar';
import { ExamTicket } from '../components/ExamTicket';
import { FlapBoard } from '../components/FlapBoard';
import { EventCard } from '../components/EventCard';

export const ExamSchedulePage: React.FC = () => {
  const [overview, setOverview] = useState<ExamOverview | null>(null);
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState<boolean | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [pickedId, setPickedId] = useState<string>();

  const load = useCallback(async () => {
    try {
      setOverview(await examApi.overview());
    } catch (err) {
      toast.error(errorMessage(err, 'Không tải được lịch thi.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    examApi.subjects().then(setSubjects).catch(() => setSubjects([]));
  }, [load]);

  const replace = (event: ExamEvent) => { void load(); setOverview((o) => (o ? { ...o, events: o.events.map((e) => (e.id === event.id ? event : e)) } : o)); };
  const drop = (id: string) => { void load(); setOverview((o) => (o ? { ...o, events: o.events.filter((e) => e.id !== id) } : o)); };

  const { upcoming, past } = useMemo(() => {
    const events = overview?.events ?? [];
    return { upcoming: events.filter((e) => e.days_left >= 0), past: events.filter((e) => e.days_left < 0).reverse() };
  }, [overview]);

  const frame = 'mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8';
  if (loading) return <div role="status" className={frame}><span className="sr-only">Đang tải lịch thi...</span><div className="skeleton h-14 max-w-sm" /><div className="skeleton h-72 rounded-[28px]" /></div>;
  if (!overview) return <p className="py-24 text-center text-slate-500">Không tải được lịch thi.</p>;

  const total = upcoming.length;
  const studied = upcoming.filter((e) => e.studied).length;
  const percent = total ? Math.round((studied / total) * 100) : 0;
  const picked = upcoming.find((e) => e.id === pickedId) ?? upcoming.find((e) => !e.studied) ?? upcoming[0];
  const showAdd = adding ?? overview.events.length === 0;

  return (
    <div className={`stagger ${frame}`}>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">Lịch thi</h1>
          <p className="mt-1 text-sm text-slate-500">Theo dõi ngày thi, đánh dấu môn đã ôn xong và nhận nhắc qua email.</p>
        </div>
        <div className="flex items-center gap-2">
          {upcoming.length > 0 && (
            <button type="button" onClick={() => downloadIcs(upcoming)} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100" title="Tải file .ics để thêm vào Google Calendar hoặc lịch điện thoại">
              <Download className="size-4" /> <span className="hidden sm:inline">Xuất .ics</span>
            </button>
          )}
          <button type="button" onClick={() => setAdding(!showAdd)} className="inline-flex items-center gap-2 min-h-11 cursor-pointer rounded-full bg-blue-700 px-5 text-sm font-bold text-white hover:bg-blue-800">
            <CalendarPlus className="size-4" /> Thêm lịch thi
          </button>
        </div>
      </header>

      {showAdd && (
        <AddExams subjects={subjects} aiAvailable={overview.ai_available} emailAvailable={overview.email_available}
          onSaved={() => { setAdding(false); void load(); }} onClose={overview.events.length ? () => setAdding(false) : undefined} />
      )}

      {overview.events.length === 0 && !showAdd && (
        <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-slate-500">Chưa có lịch thi nào. Bấm &quot;Thêm lịch thi&quot; để bắt đầu.</p>
      )}

      {overview.email_available === false && overview.events.length > 0 && (
        <p className="text-sm text-amber-700">Hệ thống chưa cấu hình gửi email nên chưa gửi được thư nhắc.</p>
      )}

      {picked && (
        <>
          <FlapBoard events={upcoming} selected={picked.id} onSelect={(event) => setPickedId(event.id)} />
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.35fr_1fr]">
            <div className="min-w-0 space-y-6">
              <ExamTicket key={picked.id} event={picked} />
              <section className="rounded-[28px] bg-white p-4 sm:p-6" aria-label="Lịch thi sắp tới">
                <div className="mb-4 flex items-center gap-3 text-sm">
                  <span className="shrink-0 font-semibold text-slate-800">Đã ôn xong {studied}/{total} môn</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label="Tiến độ ôn tập" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                    <div className="h-full rounded-full bg-emerald-600 transition-[width] duration-500" style={{ width: `${percent}%` }} />
                  </div>
                </div>
                <ul className="space-y-2.5">
                  {upcoming.map((event) => (
                    <EventCard key={event.id} event={event} subjects={subjects} emailAvailable={overview.email_available} onChange={replace} onDelete={drop} />
                  ))}
                </ul>
              </section>
            </div>
            <MonthCalendar events={overview.events} today={overview.today} />
          </div>
        </>
      )}

      {past.length > 0 && (
        <section>
          <button type="button" onClick={() => setShowPast(!showPast)} aria-expanded={showPast} className="flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-800">
            <ChevronDown className={`size-4 transition ${showPast ? 'rotate-180' : ''}`} /> Đã qua ({past.length})
          </button>
          {showPast && (
            <ul className="mt-3 space-y-2.5">
              {past.map((event) => <EventCard key={event.id} event={event} subjects={subjects} emailAvailable={overview.email_available} onChange={replace} onDelete={drop} />)}
            </ul>
          )}
        </section>
      )}
    </div>
  );
};
