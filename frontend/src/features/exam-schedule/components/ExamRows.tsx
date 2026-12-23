import React from 'react';
import { Trash2 } from 'lucide-react';
import { DAILY, REMIND_CHOICES, type ExamDraft, type SubjectOption } from '../api';

export interface DraftRow extends ExamDraft { key: string; include: boolean }

let counter = 0;
export const newRow = (draft?: Partial<ExamDraft>): DraftRow => ({
  key: `row-${Date.now()}-${counter++}`, include: true, subject_name: '', subject_id: null,
  exam_date: '', start_time: null, room: null, exam_form: null, ...draft,
});

/** A complete date before today; the year is what people most often mistype. */
const isPast = (date: string) => date >= '2000' && date < new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });

const input = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100';
const label = 'mb-1 block text-xs font-semibold text-slate-500';

/** Editable rows used both to review what the AI read and to type an exam by hand. */
export const ExamRows: React.FC<{
  rows: DraftRow[];
  subjects: SubjectOption[];
  onChange: (rows: DraftRow[]) => void;
  selectable?: boolean;
}> = ({ rows, subjects, onChange, selectable = true }) => {
  const patch = (key: string, change: Partial<DraftRow>) => onChange(rows.map((r) => (r.key === key ? { ...r, ...change } : r)));

  return (
    <div className="space-y-3">
      {rows.map((row, index) => (
        <div key={row.key} className={`rounded-xl border p-3 sm:p-4 ${row.include ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50 opacity-60'}`}>
          <div className="mb-3 flex items-center justify-between gap-2">
            {selectable ? (
              <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                <input type="checkbox" checked={row.include} onChange={(e) => patch(row.key, { include: e.target.checked })} className="size-4 rounded border-slate-300" />
                Môn {index + 1}
              </label>
            ) : <span className="text-sm font-semibold text-slate-700">Môn {index + 1}</span>}
            {rows.length > 1 && (
              <button type="button" onClick={() => onChange(rows.filter((r) => r.key !== row.key))} className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Xóa dòng này">
                <Trash2 className="size-4" />
              </button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-6">
            <div className="sm:col-span-3">
              <label className={label} htmlFor={`${row.key}-name`}>Tên môn thi</label>
              <input id={`${row.key}-name`} className={input} value={row.subject_name} maxLength={200} placeholder="Ví dụ: Truyền thông đa phương tiện"
                onChange={(e) => patch(row.key, { subject_name: e.target.value })} />
            </div>
            <div className="sm:col-span-3">
              <label className={label} htmlFor={`${row.key}-subject`}>Liên kết môn trên hệ thống (để ôn ngay)</label>
              <select id={`${row.key}-subject`} className={input} value={row.subject_id ?? ''} onChange={(e) => patch(row.key, { subject_id: e.target.value || null })}>
                <option value="">Không liên kết</option>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className={label} htmlFor={`${row.key}-date`}>Ngày thi</label>
              <input id={`${row.key}-date`} type="date" className={input} value={row.exam_date} onChange={(e) => patch(row.key, { exam_date: e.target.value })} aria-describedby={isPast(row.exam_date) ? `${row.key}-past` : undefined} />
              {isPast(row.exam_date) && <p id={`${row.key}-past`} role="alert" className="mt-1 text-xs font-semibold text-amber-700">Ngày này đã qua. Bạn xem lại năm nhé.</p>}
            </div>
            <div className="sm:col-span-1">
              <label className={label} htmlFor={`${row.key}-time`}>Giờ</label>
              <input id={`${row.key}-time`} type="time" className={input} value={row.start_time ?? ''} onChange={(e) => patch(row.key, { start_time: e.target.value || null })} />
            </div>
            <div className="sm:col-span-1">
              <label className={label} htmlFor={`${row.key}-room`}>Phòng</label>
              <input id={`${row.key}-room`} className={input} value={row.room ?? ''} maxLength={100} onChange={(e) => patch(row.key, { room: e.target.value || null })} />
            </div>
            <div className="sm:col-span-2">
              <label className={label} htmlFor={`${row.key}-form`}>Hình thức thi</label>
              <input id={`${row.key}-form`} className={input} value={row.exam_form ?? ''} maxLength={100} placeholder="Trắc nghiệm, tự luận…" onChange={(e) => patch(row.key, { exam_form: e.target.value || null })} />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

/** Email reminder switch with the days-before milestones. */
export const ReminderPicker: React.FC<{
  enabled: boolean;
  days: number[];
  disabled?: boolean;
  onEnabled: (value: boolean) => void;
  onDays: (value: number[]) => void;
}> = ({ enabled, days, disabled, onEnabled, onDays }) => {
  const toggle = (day: number) => {
    const next = days.includes(day) ? days.filter((d) => d !== day) : [...days, day];
    if (next.length > 0 && next.length <= 5) onDays(next.sort((a, b) => b - a));
  };
  return (
    <div className="space-y-2">
      <label className={`flex items-center gap-2 text-sm font-semibold ${disabled ? 'text-slate-400' : 'text-slate-700'}`}>
        <input type="checkbox" className="size-4 rounded border-slate-300" checked={enabled && !disabled} disabled={disabled} onChange={(e) => onEnabled(e.target.checked)} />
        Nhắc tôi qua email
      </label>
      {enabled && !disabled && (
        <div className="flex flex-wrap items-center gap-2 pl-6">
          <span className="text-xs text-slate-500">Gửi trước ngày thi:</span>
          {[...REMIND_CHOICES, DAILY].map((day) => (
            <button key={day} type="button" onClick={() => toggle(day)} aria-pressed={days.includes(day)}
              className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${days.includes(day) ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 bg-white text-slate-600 hover:border-blue-400'}`}>
              {day === DAILY ? 'Mỗi ngày (14 ngày cuối)' : day === 0 ? 'Ngày thi' : `${day} ngày`}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
