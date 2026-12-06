import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarPlus, ChevronDown, Download, Loader2, PartyPopper } from 'lucide-react';
import { toast } from '../../../shared/stores/toastStore';
import { errorMessage, examApi, formatDay, type ExamEvent, type ExamOverview, type SubjectOption } from '../api';
import { downloadIcs } from '../ics';
import { AddExams } from '../components/AddExams';
import { MonthCalendar } from '../components/MonthCalendar';
import { Countdown } from '../components/Countdown';
import { EventCard } from '../components/EventCard';

export const ExamSchedulePage: React.FC = () => {
  const [overview, setOverview] = useState<ExamOverview | null>(null);
  const [subjects, setSubjects] = useState<SubjectOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState<boolean | null>(null);
  const [showPast, setShowPast] = useState(false);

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

  if (loading) return <div className="flex justify-center py-24 text-slate-500"><Loader2 className="size-6 animate-spin" aria-label="Đang tải" /></div>;
  if (!overview) return <p className="py-24 text-center text-slate-500">Không tải được lịch thi.</p>;

  const total = upcoming.length;
  const studied = upcoming.filter((e) => e.studied).length;
  const percent = total ? Math.round((studied / total) * 100) : 0;
  const next = upcoming.find((e) => !e.studied) ?? null;
  const showAdd = adding ?? overview.events.length === 0;

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Lịch thi</h1>
          <p className="mt-1 text-sm text-slate-500">Theo dõi ngày thi, đánh dấu môn đã ôn xong và nhận nhắc qua email.</p>
        </div>
        <div className="flex items-center gap-2">
          {upcoming.length > 0 && (
            <button type="button" onClick={() => downloadIcs(upcoming)} className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100" title="Tải file .ics để thêm vào Google Calendar hoặc lịch điện thoại">
              <Download className="size-4" /> <span className="hidden sm:inline">Xuất .ics</span>
            </button>
          )}
          <button type="button" onClick={() => setAdding(!showAdd)} className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700">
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

      {upcoming.length > 0 && (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1.35fr_1fr]">
          <MonthCalendar events={overview.events} today={overview.today} />
          <div className="min-w-0 space-y-4">
            <section className="rounded-2xl border border-slate-200 bg-white p-5" aria-label="Môn thi tiếp theo">
              {next ? (
                <>
                  <p className="text-xs font-semibold uppercase tracking-wide text-blue-600">Môn thi tiếp theo</p>
                  <h2 className="mt-1 text-xl font-bold text-slate-900">{next.subject_name}</h2>
                  <p className="mt-0.5 text-sm text-slate-500">{[formatDay(next.exam_date), next.start_time, next.room, next.exam_form].filter(Boolean).join('  ·  ')}</p>
                  <div className="mt-4"><Countdown date={next.exam_date} time={next.start_time} variant="hero" /></div>
                  {(next.per_day > 0 || next.subject_id) && (
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      {next.per_day > 0 && <span className="text-sm text-slate-600">Ôn khoảng <strong className="text-slate-900">{next.per_day} câu mỗi ngày</strong> là kịp.</span>}
                      {next.subject_id && <Link to={`/practice?subject=${next.subject_id}`} className="ml-auto rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">Ôn ngay</Link>}
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-center gap-3 text-emerald-700"><PartyPopper className="size-6 shrink-0" /><p className="font-semibold">Bạn đã ôn xong tất cả các môn sắp thi. Chúc bạn thi thật tốt!</p></div>
              )}
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" aria-label="Lịch thi sắp tới">
              <div className="mb-3 flex items-center gap-3 text-sm" aria-label="Tiến độ ôn tập">
                <span className="shrink-0 font-medium text-slate-700">Đã ôn xong {studied}/{total}</span>
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${percent}%` }} />
                </div>
                <span className="w-9 shrink-0 text-right font-semibold tabular-nums text-slate-500">{percent}%</span>
              </div>
              <ul className="space-y-2.5">
                {upcoming.map((event) => (
                  <EventCard key={event.id} event={event} subjects={subjects} emailAvailable={overview.email_available} onChange={replace} onDelete={drop} />
                ))}
              </ul>
            </section>
          </div>
        </div>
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
