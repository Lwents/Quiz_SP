import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, ClipboardPaste, Loader2, PenLine, Plus, Sparkles, X } from 'lucide-react';
import { toast } from '../../../shared/stores/toastStore';
import { DEFAULT_REMIND_DAYS, errorMessage, examApi, type SubjectOption } from '../api';
import { imageToDataUrl } from '../image';
import { ExamRows, ReminderPicker, newRow, type DraftRow } from './ExamRows';

type Mode = 'image' | 'text' | 'manual';

const TABS: Array<{ id: Mode; label: string; Icon: React.FC<{ className?: string }> }> = [
  { id: 'image', label: 'Ảnh lịch thi (AI)', Icon: Camera },
  { id: 'text', label: 'Dán nội dung', Icon: ClipboardPaste },
  { id: 'manual', label: 'Nhập tay', Icon: PenLine },
];

export const AddExams: React.FC<{
  subjects: SubjectOption[];
  aiAvailable: boolean;
  emailAvailable: boolean;
  onSaved: () => void;
  onClose?: () => void;
}> = ({ subjects, aiAvailable, emailAvailable, onSaved, onClose }) => {
  const [mode, setMode] = useState<Mode>(aiAvailable ? 'image' : 'manual');
  const [rows, setRows] = useState<DraftRow[]>(aiAvailable ? [] : [newRow()]);
  const [source, setSource] = useState<'ai' | 'manual'>(aiAvailable ? 'ai' : 'manual');
  const [reading, setReading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [emailOn, setEmailOn] = useState(emailAvailable);
  const [days, setDays] = useState<number[]>(DEFAULT_REMIND_DAYS);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const switchMode = (next: Mode) => {
    setMode(next);
    setSource(next === 'manual' ? 'manual' : 'ai');
    setRows(next === 'manual' ? [newRow()] : []);
  };

  const withMatches = (exams: Awaited<ReturnType<typeof examApi.extract>>) => exams.map((exam) => newRow(exam));

  const readImage = useCallback(async (file: Blob) => {
    setReading(true);
    setRows([]);
    try {
      const dataUrl = await imageToDataUrl(file);
      setPreview(dataUrl);
      const exams = await examApi.extract({ image: dataUrl });
      if (exams.length === 0) toast.error('AI không thấy môn thi nào trong ảnh. Hãy thử ảnh rõ hơn hoặc nhập tay.');
      else toast.success(`AI đọc được ${exams.length} môn. Hãy kiểm tra lại trước khi lưu.`);
      setRows(withMatches(exams));
    } catch (err: any) {
      toast.error(err?.response ? errorMessage(err) : err?.message || 'Không đọc được ảnh.');
    } finally {
      setReading(false);
    }
  }, []);

  // Paste a screenshot straight from the clipboard while the photo tab is open.
  useEffect(() => {
    if (mode !== 'image') return undefined;
    const onPaste = (event: ClipboardEvent) => {
      const file = Array.from(event.clipboardData?.files ?? []).find((f) => f.type.startsWith('image/'));
      if (file) { event.preventDefault(); void readImage(file); }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [mode, readImage]);

  const readText = async () => {
    if (!text.trim()) { toast.error('Hãy dán nội dung lịch thi trước.'); return; }
    setReading(true);
    try {
      const exams = await examApi.extract({ text });
      if (exams.length === 0) toast.error('AI không thấy môn thi nào trong nội dung này.');
      else toast.success(`AI đọc được ${exams.length} môn. Hãy kiểm tra lại trước khi lưu.`);
      setRows(withMatches(exams));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setReading(false);
    }
  };

  const chosen = rows.filter((r) => r.include);

  const save = async () => {
    const bad = chosen.find((r) => !r.subject_name.trim() || !r.exam_date);
    if (chosen.length === 0) { toast.error('Chưa có môn nào để lưu.'); return; }
    if (bad) { toast.error('Mỗi môn cần có tên môn và ngày thi.'); return; }
    setSaving(true);
    try {
      await examApi.createMany(chosen.map((r) => ({
        subject_name: r.subject_name.trim(), subject_id: r.subject_id, exam_date: r.exam_date,
        start_time: r.start_time, room: r.room, exam_form: r.exam_form,
        email_reminder: emailOn && emailAvailable, remind_days: days, source,
      })));
      toast.success(`Đã lưu ${chosen.length} lịch thi.`);
      setRows(mode === 'manual' ? [newRow()] : []);
      setPreview(null);
      setText('');
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err, 'Không lưu được lịch thi.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6" aria-labelledby="add-exam-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="add-exam-title" className="text-lg font-bold text-slate-900">Thêm lịch thi</h2>
          <p className="mt-0.5 text-sm text-slate-500">Chụp hoặc dán lịch thi, AI sẽ đọc giúp bạn. Bạn luôn được xem và sửa lại trước khi lưu.</p>
        </div>
        {onClose && <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100" aria-label="Đóng"><X className="size-5" /></button>}
      </div>

      <div role="tablist" className="mt-4 flex flex-wrap gap-2">
        {TABS.map(({ id, label, Icon }) => (
          <button key={id} type="button" role="tab" aria-selected={mode === id} onClick={() => switchMode(id)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${mode === id ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
            <Icon className="size-4" /> {label}
          </button>
        ))}
      </div>

      {mode !== 'manual' && !aiAvailable && (
        <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Chức năng AI chưa được bật trên hệ thống. Bạn vẫn có thể dùng tab &quot;Nhập tay&quot;.</p>
      )}

      {mode === 'image' && aiAvailable && (
        <div className="mt-4">
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files[0]; if (f) void readImage(f); }}
            className={`flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center transition ${dragging ? 'border-blue-500 bg-blue-50' : 'border-slate-300 bg-slate-50'}`}>
            {preview ? <img src={preview} alt="Ảnh lịch thi đã chọn" className="max-h-48 rounded-lg border border-slate-200" /> : <Camera className="size-9 text-slate-400" />}
            <p className="text-sm text-slate-600">{reading ? 'AI đang đọc lịch thi…' : 'Kéo ảnh vào đây, bấm chọn ảnh, hoặc dán ảnh chụp màn hình (Ctrl+V)'}</p>
            <button type="button" disabled={reading} onClick={() => fileInput.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
              {reading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} {preview ? 'Chọn ảnh khác' : 'Chọn ảnh lịch thi'}
            </button>
            <input ref={fileInput} type="file" accept="image/*" className="sr-only" aria-label="Chọn ảnh lịch thi"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void readImage(f); e.target.value = ''; }} />
          </div>
          <p className="mt-2 text-xs text-slate-500">Ảnh chỉ được gửi tới AI để đọc chữ, hệ thống không lưu lại ảnh.</p>
        </div>
      )}

      {mode === 'text' && aiAvailable && (
        <div className="mt-4 space-y-3">
          <label className="block text-sm font-semibold text-slate-700" htmlFor="exam-text">Dán lịch thi (chép từ cổng sinh viên, tin nhắn, email…)</label>
          <textarea id="exam-text" value={text} onChange={(e) => setText(e.target.value)} rows={6} maxLength={6000}
            placeholder={'Ví dụ:\nTruyền thông đa phương tiện - 22/12/2026 - 7h30 - P.301 - Trắc nghiệm\nToán rời rạc - 25/12/2026 - 13h30'}
            className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100" />
          <button type="button" disabled={reading} onClick={() => void readText()}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">
            {reading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} Đọc bằng AI
          </button>
        </div>
      )}

      {rows.length > 0 && (
        <div className="mt-5 space-y-4">
          <ExamRows rows={rows} subjects={subjects} onChange={setRows} selectable={mode !== 'manual'} />
          {mode === 'manual' && (
            <button type="button" onClick={() => setRows([...rows, newRow()])} className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline">
              <Plus className="size-4" /> Thêm môn
            </button>
          )}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <ReminderPicker enabled={emailOn} days={days} disabled={!emailAvailable} onEnabled={setEmailOn} onDays={setDays} />
            {!emailAvailable && <p className="mt-2 text-xs text-slate-500">Hệ thống chưa cấu hình gửi email nên chưa thể nhắc qua thư.</p>}
          </div>
          <button type="button" disabled={saving || chosen.length === 0} onClick={() => void save()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60 sm:w-auto">
            {saving && <Loader2 className="size-4 animate-spin" />} Lưu {chosen.length} lịch thi
          </button>
        </div>
      )}
    </section>
  );
};
