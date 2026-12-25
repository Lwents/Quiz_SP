import { Fold } from '../../../shared/components/Fold';
import { PageHead } from '../../banners/PageHead';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarPlus, ChevronDown, Download } from 'lucide-react';
import { toast } from '../../../shared/stores/toastStore';
import { errorMessage, examApi, scheduleRequest, subjectsRequest, type ExamEvent, type ExamOverview, type SubjectOption } from '../api';
import { downloadIcs } from '../ics';
import { AddExams } from '../components/AddExams';
import { MonthCalendar } from '../components/MonthCalendar';
import { EmptyTicket, ExamTicket } from '../components/ExamTicket';
import { FlapBoard } from '../components/FlapBoard';
import { EventCard } from '../components/EventCard';

export const ExamSchedulePage: React.FC = () => {
  const initialOverview = scheduleRequest.peek() ?? null;
  const [overview, setOverview] = useState<ExamOverview | null>(() => initialOverview);
  const [subjects, setSubjects] = useState<SubjectOption[]>(() => subjectsRequest.peek() ?? []);
  const [loading, setLoading] = useState(() => !initialOverview);
  const [adding, setAdding] = useState<boolean | null>(null);
  const [showPast, setShowPast] = useState(false);
  const [pickedId, setPickedId] = useState<string>();

  const load = useCallback(async () => {
    try {
      setOverview(await examApi.overview());
    } catch (err) {
      toast.error(errorMessage(err, 'Không tải được lịch thi.'));
    }
  }, []);

  useEffect(() => {
    let active = true;
    scheduleRequest.take()
      .then(data => { if (active) setOverview(data); })
      .catch(err => { if (active) toast.error(errorMessage(err, 'Không tải được lịch thi.')); })
      .finally(() => { if (active) setLoading(false); });
    subjectsRequest.take()
      .then(data => { if (active) setSubjects(data); })
      .catch(() => { /* The form also accepts a typed subject. */ });
    return () => { active = false; };
  }, []);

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
      <PageHead title="Lịch thi" about="Theo dõi ngày thi, đánh dấu môn đã ôn xong và nhận nhắc qua email.">
        <div className="flex items-center gap-2">
          {upcoming.length > 0 && (
            <button type="button" onClick={() => downloadIcs(upcoming)} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white/90 px-4 text-sm font-medium text-slate-700 hover:bg-white" title="Tải file .ics để thêm vào Google Calendar hoặc lịch điện thoại">
              <Download className="size-4" /> <span className="hidden sm:inline">Xuất .ics</span>
            </button>
          )}
          <button type="button" aria-expanded={showAdd} onClick={() => setAdding(!showAdd)} className="inline-flex items-center gap-2 min-h-11 cursor-pointer rounded-full bg-blue-700 px-5 text-sm font-bold text-white hover:bg-blue-800">
            <CalendarPlus className="size-4" /> Thêm lịch thi
          </button>
        </div>
      </PageHead>

      <Fold open={showAdd}>
        <AddExams subjects={subjects} aiAvailable={overview.ai_available} emailAvailable={overview.email_available}
          onSaved={() => { setAdding(false); void load(); }} onClose={overview.events.length ? () => setAdding(false) : undefined} />
      </Fold>

      {overview.email_available === false && overview.events.length > 0 && (
        <p className="text-sm text-amber-700">Hệ thống chưa cấu hình gửi email nên chưa gửi được thư nhắc.</p>
      )}

      <FlapBoard events={upcoming} selected={picked?.id} onSelect={(event) => setPickedId(event.id)} />
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.35fr_1fr]">
        <div className="min-w-0 space-y-6">
          {picked ? <ExamTicket key={picked.id} event={picked} /> : <EmptyTicket onAdd={showAdd ? undefined : () => setAdding(true)} />}
          {picked && <section className="rounded-[28px] bg-white p-4 sm:p-6" aria-label="Lịch thi sắp tới">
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
          </section>}
        </div>
        <MonthCalendar events={overview.events} today={overview.today} />
      </div>

      {past.length > 0 && (
        <section>
          <button type="button" onClick={() => setShowPast(!showPast)} aria-expanded={showPast} className="flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-800">
            <ChevronDown className={`size-4 transition ${showPast ? 'rotate-180' : ''}`} /> Đã qua ({past.length})
          </button>
          <Fold open={showPast}>
            <ul className="mt-3 space-y-2.5">
              {past.map((event) => <EventCard key={event.id} event={event} subjects={subjects} emailAvailable={overview.email_available} onChange={replace} onDelete={drop} />)}
            </ul>
          </Fold>
        </section>
      )}
    </div>
  );
};
