import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { apiClient } from '../../../shared/api/client';
import { apiErrorMessage } from '../../../shared/api/errorMessage';
import { toast } from '../../../shared/stores/toastStore';
import type { Subject } from '../../../shared/types';
import type { Teacher } from '../types';
import { field, panel, primaryButton, secondaryButton } from '../ui';

const EMPTY = { id: '', code: '', name: '', description: '' };

/** Name, code and existence of the courses. What is inside a course belongs to its teachers. */
export function SubjectCatalog({ subjects, teachers, onChanged }: { subjects: Subject[]; teachers: Teacher[]; onChanged: () => void }) {
  const [form, setForm] = useState<typeof EMPTY | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (action: () => Promise<unknown>, done: string, failed: string) => {
    setBusy(true);
    try {
      await action();
      toast.success(done);
      setForm(null);
      onChanged();
    } catch (error) {
      toast.error(apiErrorMessage(error, failed));
    } finally { setBusy(false); }
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!form) return;
    const body = { name: form.name, code: form.code, description: form.description || null };
    void run(() => (form.id ? apiClient.put(`/subjects/${form.id}`, body) : apiClient.post('/subjects', body)),
      form.id ? 'Đã lưu môn học.' : 'Đã tạo môn học. Hãy giao môn cho giáo viên.', 'Không lưu được môn học.');
  };

  const remove = (subject: Subject) => {
    if (!window.confirm(`Xóa môn "${subject.name}"? Chủ đề, bài học và lớp học của môn sẽ mất.`)) return;
    void run(() => apiClient.delete(`/subjects/${subject.id}`), 'Đã xóa môn học.', 'Không xóa được môn học.');
  };

  return (
    <section className={`${panel} space-y-4`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Danh mục môn học</h2>
          <p className="text-sm text-slate-500">Tạo và đặt tên môn. Nội dung trong môn do giáo viên phụ trách.</p>
        </div>
        {!form && <button type="button" className={primaryButton} onClick={() => setForm(EMPTY)}><Plus className="h-4 w-4" /> Thêm môn</button>}
      </div>

      {form && (
        <form onSubmit={save} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700">Mã môn
            <input className={`${field} mt-1 font-normal uppercase`} required maxLength={50} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
          </label>
          <label className="text-sm font-semibold text-slate-700">Tên môn
            <input className={`${field} mt-1 font-normal`} required maxLength={255} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label className="text-sm font-semibold text-slate-700 sm:col-span-2">Mô tả (không bắt buộc)
            <textarea className={`${field} mt-1 font-normal`} rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button className={primaryButton} disabled={busy}>{busy ? 'Đang lưu…' : form.id ? 'Lưu môn học' : 'Tạo môn học'}</button>
            <button type="button" className={secondaryButton} disabled={busy} onClick={() => setForm(null)}>Hủy</button>
          </div>
        </form>
      )}

      {subjects.length === 0 ? <p className="text-sm text-slate-600">Chưa có môn học nào.</p> : (
        <ul className="divide-y divide-slate-100">
          {subjects.map((s) => {
            const names = teachers.filter((t) => t.subject_ids.includes(s.id)).map((t) => t.full_name);
            return (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="break-words font-semibold text-slate-900">{s.name} <span className="font-mono text-xs font-normal text-slate-500">{s.code}</span></p>
                  <p className={`text-sm ${names.length ? 'text-slate-500' : 'font-semibold text-amber-700'}`}>{names.length ? `Giáo viên: ${names.join(', ')}` : 'Chưa có giáo viên phụ trách'}</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" className={secondaryButton} disabled={busy} aria-label={`Sửa môn ${s.name}`} onClick={() => setForm({ id: s.id, code: s.code, name: s.name, description: s.description ?? '' })}><Pencil className="h-4 w-4" /> Sửa</button>
                  <button type="button" className={`${secondaryButton} text-red-600`} disabled={busy} aria-label={`Xóa môn ${s.name}`} onClick={() => remove(s)}><Trash2 className="h-4 w-4" /> Xóa</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
