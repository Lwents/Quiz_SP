import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Circle, Clock, MapPin, Mail, Pencil, Trash2 } from 'lucide-react';
import { toast } from '../../../shared/stores/toastStore';
import { errorMessage, examApi, formatDay, parseDay, whenLabel, type ExamEvent, type SubjectOption, type Urgency } from '../api';
import { Countdown } from './Countdown';
import { ExamRows, ReminderPicker, newRow, type DraftRow } from './ExamRows';

const TONE: Record<Urgency, { badge: string; block: string }> = {
  done: { badge: 'bg-emerald-100 text-emerald-800', block: 'bg-emerald-600' },
  past: { badge: 'bg-slate-100 text-slate-600', block: 'bg-slate-400' },
  today: { badge: 'bg-red-100 text-red-800', block: 'bg-red-600' },
  urgent: { badge: 'bg-red-100 text-red-800', block: 'bg-red-500' },
  soon: { badge: 'bg-amber-100 text-amber-800', block: 'bg-amber-500' },
  later: { badge: 'bg-blue-100 text-blue-800', block: 'bg-blue-600' },
};

export const EventCard: React.FC<{
  event: ExamEvent;
  subjects: SubjectOption[];
  emailAvailable: boolean;
  onChange: (event: ExamEvent) => void;
  onDelete: (id: string) => void;
}> = ({ event, subjects, emailAvailable, onChange, onDelete }) => {
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<DraftRow[] | null>(null);
  const tone = TONE[event.urgency];
  const date = parseDay(event.exam_date);

  const patch = async (change: Partial<ExamEvent>, success?: string) => {
    setBusy(true);
    try {
      onChange(await examApi.update(event.id, change));
      if (success) toast.success(success);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const sendTest = async () => {
    setBusy(true);
    try { toast.success(await examApi.testEmail(event.id)); } catch (err) { toast.error(errorMessage(err)); } finally { setBusy(false); }
  };

  const remove = async () => {
    if (!window.confirm(`Xóa lịch thi môn ${event.subject_name}?`)) return;
    try { await examApi.remove(event.id); onDelete(event.id); toast.success('Đã xóa lịch thi.'); } catch (err) { toast.error(errorMessage(err)); }
  };

  const saveEdit = async () => {
    const row = editing?.[0];
    if (!row || !row.subject_name.trim() || !row.exam_date) { toast.error('Cần có tên môn và ngày thi.'); return; }
    await patch({
      subject_name: row.subject_name.trim(), subject_id: row.subject_id, exam_date: row.exam_date,
      start_time: row.start_time ?? '', room: row.room ?? '', exam_form: row.exam_form ?? '',
    } as Partial<ExamEvent>, 'Đã cập nhật lịch thi.');
    setEditing(null);
  };

  return (
    <article className={`rounded-2xl border bg-white p-4 shadow-xs sm:p-5 ${event.studied ? 'border-emerald-200' : 'border-slate-200'}`}>
      <div className="flex gap-4">
        <div className={`flex size-16 shrink-0 flex-col items-center justify-center rounded-xl text-white ${tone.block}`} aria-hidden>
          <span className="text-2xl font-bold leading-none">{date.getDate()}</span>
          <span className="mt-0.5 text-xs font-semibold uppercase">Th {date.getMonth() + 1}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className={`text-base font-bold sm:text-lg ${event.studied ? 'text-slate-500 line-through' : 'text-slate-900'}`}>{event.subject_name}</h3>
            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${tone.badge}`}>{event.studied ? 'Đã ôn xong' : whenLabel(event.days_left)}</span>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
            <span>{formatDay(event.exam_date)}</span>
            {event.start_time && <span className="inline-flex items-center gap-1"><Clock className="size-3.5" />{event.start_time}</span>}
            {event.room && <span className="inline-flex items-center gap-1"><MapPin className="size-3.5" />{event.room}</span>}
            {event.exam_form && <span>{event.exam_form}</span>}
          </p>
          {!event.studied && event.days_left >= 0 && <Countdown date={event.exam_date} time={event.start_time} />}
          {event.per_day > 0 && (
            <p className="mt-2 rounded-lg bg-indigo-50 px-3 py-2 text-sm text-indigo-900">
              Gợi ý: ôn khoảng <strong>{event.per_day} câu mỗi ngày</strong> để làm hết {event.question_total} câu của môn.
            </p>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button type="button" disabled={busy} onClick={() => void patch({ studied: !event.studied }, event.studied ? undefined : 'Đã đánh dấu ôn xong. Hệ thống sẽ ngừng nhắc môn này.')}
          aria-pressed={event.studied}
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${event.studied ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}>
          {event.studied ? <CheckCircle2 className="size-4" /> : <Circle className="size-4" />} {event.studied ? 'Đã ôn xong' : 'Đánh dấu đã ôn xong'}
        </button>
        {event.subject_id && !event.studied && event.days_left >= 0 && (
          <Link to={`/practice?subject=${event.subject_id}`} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-700">
            Ôn ngay <ArrowRight className="size-4" />
          </Link>
        )}
        <span className="flex-1" />
        <button type="button" onClick={() => setEditing(editing ? null : [newRow({ subject_name: event.subject_name, subject_id: event.subject_id, exam_date: event.exam_date, start_time: event.start_time, room: event.room, exam_form: event.exam_form })])}
          className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label={`Sửa lịch thi ${event.subject_name}`}><Pencil className="size-4" /></button>
        <button type="button" onClick={() => void remove()} className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600" aria-label={`Xóa lịch thi ${event.subject_name}`}><Trash2 className="size-4" /></button>
      </div>

      {editing && (
        <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
          <ExamRows rows={editing} subjects={subjects} onChange={setEditing} selectable={false} />
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => void saveEdit()} className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">Lưu thay đổi</button>
            <button type="button" onClick={() => setEditing(null)} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Hủy</button>
          </div>
        </div>
      )}

      {!event.studied && event.days_left >= 0 && (
        <div className="mt-4 border-t border-slate-100 pt-4">
          <ReminderPicker enabled={event.email_reminder} days={event.remind_days} disabled={!emailAvailable || busy}
            onEnabled={(value) => void patch({ email_reminder: value }, value ? 'Đã bật nhắc qua email.' : undefined)}
            onDays={(value) => void patch({ remind_days: value })} />
          {event.email_reminder && emailAvailable && (
            <button type="button" disabled={busy} onClick={() => void sendTest()} className="mt-2 inline-flex items-center gap-2 pl-6 text-xs font-semibold text-blue-700 hover:underline disabled:opacity-60">
              <Mail className="size-3.5" /> Gửi thử một email nhắc cho tôi
            </button>
          )}
        </div>
      )}
    </article>
  );
};
