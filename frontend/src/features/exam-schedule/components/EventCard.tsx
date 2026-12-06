import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ChevronDown, Circle, Mail, Pencil, Trash2 } from 'lucide-react';
import { toast } from '../../../shared/stores/toastStore';
import { errorMessage, examApi, formatDay, whenLabel, type ExamEvent, type SubjectOption, type Urgency } from '../api';
import { Countdown } from './Countdown';
import { ExamRows, ReminderPicker, newRow, type DraftRow } from './ExamRows';

// One accent per state: a thin stripe and a small chip, never a filled block.
const TONE: Record<Urgency, { stripe: string; chip: string }> = {
  done: { stripe: 'border-l-emerald-500', chip: 'bg-emerald-50 text-emerald-700' },
  past: { stripe: 'border-l-slate-300', chip: 'bg-slate-100 text-slate-500' },
  today: { stripe: 'border-l-red-500', chip: 'bg-red-50 text-red-700' },
  urgent: { stripe: 'border-l-red-500', chip: 'bg-red-50 text-red-700' },
  soon: { stripe: 'border-l-amber-500', chip: 'bg-amber-50 text-amber-700' },
  later: { stripe: 'border-l-slate-300', chip: 'bg-slate-100 text-slate-600' },
};

/** One exam as a quiet row. Details (study tip, email reminders, edit, delete) open on demand. */
export const EventCard: React.FC<{
  event: ExamEvent;
  subjects: SubjectOption[];
  emailAvailable: boolean;
  onChange: (event: ExamEvent) => void;
  onDelete: (id: string) => void;
}> = ({ event, subjects, emailAvailable, onChange, onDelete }) => {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<DraftRow[] | null>(null);
  const tone = TONE[event.urgency];
  const live = !event.studied && event.days_left >= 0;
  const meta = [formatDay(event.exam_date), event.start_time, event.room, event.exam_form].filter(Boolean).join('  ·  ');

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
    <li className={`overflow-hidden rounded-xl border border-l-4 border-slate-200 bg-white ${tone.stripe}`}>
      <div className="flex items-center gap-3 p-3 sm:px-4 sm:py-3.5">
        <button type="button" disabled={busy} aria-pressed={event.studied}
          aria-label={event.studied ? `Bỏ đánh dấu đã ôn xong môn ${event.subject_name}` : `Đánh dấu đã ôn xong môn ${event.subject_name}`}
          onClick={() => void patch({ studied: !event.studied }, event.studied ? undefined : 'Đã ôn xong. Hệ thống sẽ ngừng nhắc môn này.')}
          className={`shrink-0 rounded-full transition ${event.studied ? 'text-emerald-600' : 'text-slate-300 hover:text-emerald-500'}`}>
          {event.studied ? <CheckCircle2 className="size-7" /> : <Circle className="size-7" />}
        </button>

        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span className="min-w-0 flex-1">
            <span className={`block truncate text-base font-semibold ${event.studied ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{event.subject_name}</span>
            <span className="mt-0.5 block truncate text-sm text-slate-500">{meta}</span>
          </span>
          <span className="hidden shrink-0 text-right sm:block">
            {live ? <Countdown date={event.exam_date} time={event.start_time} variant="inline" /> : (
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${tone.chip}`}>{event.studied ? 'Đã ôn xong' : whenLabel(event.days_left)}</span>
            )}
          </span>
          <ChevronDown className={`size-4 shrink-0 text-slate-400 transition ${open ? 'rotate-180' : ''}`} aria-hidden />
        </button>
      </div>

      {open && (
        <div className="space-y-4 border-t border-slate-100 bg-slate-50/60 px-4 py-4 sm:pl-[3.75rem]">
          <div className="flex flex-wrap items-center gap-3 sm:hidden">
            {live ? <Countdown date={event.exam_date} time={event.start_time} variant="inline" /> : (
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${tone.chip}`}>{event.studied ? 'Đã ôn xong' : whenLabel(event.days_left)}</span>
            )}
          </div>

          {event.per_day > 0 && (
            <p className="text-sm text-slate-600">
              Gợi ý: ôn khoảng <strong className="text-slate-900">{event.per_day} câu mỗi ngày</strong> để làm hết {event.question_total} câu của môn.
            </p>
          )}

          {live && (
            <div>
              <ReminderPicker enabled={event.email_reminder} days={event.remind_days} disabled={!emailAvailable || busy}
                onEnabled={(value) => void patch({ email_reminder: value }, value ? 'Đã bật nhắc qua email.' : undefined)}
                onDays={(value) => void patch({ remind_days: value })} />
              {event.email_reminder && emailAvailable && (
                <button type="button" disabled={busy} onClick={() => void sendTest()} className="mt-2 inline-flex items-center gap-1.5 pl-6 text-xs font-semibold text-blue-700 hover:underline disabled:opacity-60">
                  <Mail className="size-3.5" /> Gửi thử một email cho tôi
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {event.subject_id && live && (
              <Link to={`/practice?subject=${event.subject_id}`} className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white hover:bg-slate-700">
                Ôn ngay <ArrowRight className="size-4" />
              </Link>
            )}
            <button type="button"
              onClick={() => setEditing(editing ? null : [newRow({ subject_name: event.subject_name, subject_id: event.subject_id, exam_date: event.exam_date, start_time: event.start_time, room: event.room, exam_form: event.exam_form })])}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-200/60"><Pencil className="size-4" /> Sửa</button>
            <button type="button" onClick={() => void remove()} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-red-50 hover:text-red-600"><Trash2 className="size-4" /> Xóa</button>
          </div>

          {editing && (
            <div className="space-y-3 pt-1">
              <ExamRows rows={editing} subjects={subjects} onChange={setEditing} selectable={false} />
              <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={() => void saveEdit()} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">Lưu thay đổi</button>
                <button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-white">Hủy</button>
              </div>
            </div>
          )}
        </div>
      )}
    </li>
  );
};
