import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, CalendarPlus, ChevronDown, Download, Loader2, PartyPopper } from 'lucide-react';
import { toast } from '../../../shared/stores/toastStore';
import { errorMessage, examApi, formatDay, whenLabel, type ExamEvent, type ExamOverview, type SubjectOption } from '../api';
import { downloadIcs } from '../ics';
import { AddExams } from '../components/AddExams';
import { Countdown } from '../components/Countdown';
import { EventCard } from '../components/EventCard';

const HERO_TONE: Record<string, string> = {
  today: 'from-red-600 to-rose-600', urgent: 'from-red-500 to-orange-500', soon: 'from-amber-500 to-orange-500', later: 'from-blue-600 to-indigo-600',
};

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
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"><CalendarDays className="size-7 text-blue-600" /> Lịch thi của tôi</h1>
          <p className="mt-1 text-sm text-slate-500">Theo dõi ngày thi, đánh dấu môn đã ôn xong và nhận nhắc qua email.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {upcoming.length > 0 && (
            <button type="button" onClick={() => downloadIcs(upcoming)} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              <Download className="size-4" /> Thêm vào lịch (.ics)
            </button>
          )}
          <button type="button" onClick={() => setAdding(!showAdd)} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">
            <CalendarPlus className="size-4" /> Thêm lịch thi
          </button>
        </div>
      </header>

      {total > 0 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5" aria-label="Tiến độ ôn tập">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold text-slate-800">Đã ôn xong {studied}/{total} môn sắp thi</span>
            <span className="font-bold text-emerald-600">{percent}%</span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${percent}%` }} />
          </div>
        </section>
      )}

      {next ? (
        <section className={`rounded-2xl bg-gradient-to-r p-5 text-white shadow-sm sm:p-6 ${HERO_TONE[next.urgency] ?? HERO_TONE.later}`} aria-label="Môn thi tiếp theo">
          <p className="text-sm font-semibold opacity-90">Môn thi tiếp theo</p>
          <h2 className="mt-1 text-2xl font-bold sm:text-3xl">{next.subject_name}</h2>
          <p className="mt-1 text-sm opacity-95">{formatDay(next.exam_date)}{next.start_time ? ` · ${next.start_time}` : ''}{next.room ? ` · ${next.room}` : ''}</p>
          <div className="mt-4"><Countdown date={next.exam_date} time={next.start_time} variant="hero" /></div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span className="rounded-full bg-white/20 px-4 py-1.5 text-lg font-bold">{whenLabel(next.days_left)}</span>
            {next.per_day > 0 && <span className="text-sm opacity-95">Ôn khoảng {next.per_day} câu mỗi ngày</span>}
            {next.subject_id && <Link to={`/practice?subject=${next.subject_id}`} className="ml-auto rounded-xl bg-white px-4 py-2 text-sm font-bold text-slate-900 hover:bg-slate-100">Ôn ngay</Link>}
          </div>
        </section>
      ) : total > 0 ? (
        <section className="flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
          <PartyPopper className="size-7" /> <p className="font-semibold">Bạn đã ôn xong tất cả các môn sắp thi. Chúc bạn thi thật tốt!</p>
        </section>
      ) : null}

      {showAdd && (
        <AddExams subjects={subjects} aiAvailable={overview.ai_available} emailAvailable={overview.email_available}
          onSaved={() => { setAdding(false); void load(); }} onClose={overview.events.length ? () => setAdding(false) : undefined} />
      )}

      {overview.events.length === 0 && !showAdd && (
        <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-slate-500">Chưa có lịch thi nào. Bấm &quot;Thêm lịch thi&quot; để bắt đầu.</p>
      )}

      {overview.email_available === false && overview.events.length > 0 && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Hệ thống chưa cấu hình gửi email nên chưa gửi được thư nhắc. Bạn vẫn dùng được các chức năng còn lại.</p>
      )}

      {upcoming.length > 0 && (
        <section className="space-y-4" aria-label="Lịch thi sắp tới">
          {upcoming.map((event) => (
            <EventCard key={event.id} event={event} subjects={subjects} emailAvailable={overview.email_available} onChange={replace} onDelete={drop} />
          ))}
        </section>
      )}

      {past.length > 0 && (
        <section>
          <button type="button" onClick={() => setShowPast(!showPast)} aria-expanded={showPast} className="flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-slate-900">
            <ChevronDown className={`size-4 transition ${showPast ? 'rotate-180' : ''}`} /> Đã qua ({past.length})
          </button>
          {showPast && (
            <div className="mt-3 space-y-4">
              {past.map((event) => <EventCard key={event.id} event={event} subjects={subjects} emailAvailable={overview.email_available} onChange={replace} onDelete={drop} />)}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
