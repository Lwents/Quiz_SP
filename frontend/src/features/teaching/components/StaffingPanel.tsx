import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../../shared/api/client';
import { apiErrorMessage } from '../../../shared/api/errorMessage';
import { toast } from '../../../shared/stores/toastStore';
import type { Subject } from '../../../shared/types';
import type { Teacher } from '../types';
import { panel, primaryButton, secondaryButton } from '../ui';
import { SubjectCatalog } from './SubjectCatalog';

function TeacherRow({ teacher, subjects, onSaved }: { teacher: Teacher; subjects: Subject[]; onSaved: (ids: string[]) => void }) {
  const [picked, setPicked] = useState(() => new Set(teacher.subject_ids));
  const [busy, setBusy] = useState(false);
  const dirty = picked.size !== teacher.subject_ids.length || teacher.subject_ids.some((id) => !picked.has(id));
  const toggle = (id: string) => setPicked((prev) => { const next = new Set(prev); if (!next.delete(id)) next.add(id); return next; });

  const save = async () => {
    setBusy(true);
    try {
      const { data } = await apiClient.put(`/teaching/teachers/${teacher.id}/subjects`, { subject_ids: [...picked] });
      onSaved(data.subject_ids);
      toast.success(`Đã lưu môn của ${teacher.full_name}.`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Không lưu được. Hãy thử lại.'));
    } finally { setBusy(false); }
  };

  return (
    <article className="space-y-3 rounded-xl border border-slate-200 p-4">
      <div>
        <h3 className="font-bold text-slate-900">{teacher.full_name}</h3>
        <p className="break-all text-sm text-slate-500">{teacher.email}{!teacher.is_active && ' · đã khóa'}</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {subjects.map((s) => (
          <label key={s.id} className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="h-4 w-4" checked={picked.has(s.id)} onChange={() => toggle(s.id)} /> {s.name}
          </label>
        ))}
      </div>
      <button type="button" className={primaryButton} disabled={busy || !dirty} onClick={() => void save()}>{busy ? 'Đang lưu…' : 'Lưu môn'}</button>
    </article>
  );
}

/** Administrator: the list of courses, and which teacher is responsible for each. */
export function StaffingPanel() {
  const [teachers, setTeachers] = useState<Teacher[] | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [failed, setFailed] = useState(false);

  const load = () => {
    setFailed(false);
    Promise.all([apiClient.get<Teacher[]>('/teaching/teachers'), apiClient.get<Subject[]>('/subjects')])
      .then(([t, s]) => { setTeachers(t.data); setSubjects(s.data); })
      .catch(() => setFailed(true));
  };
  useEffect(load, []);

  if (failed) return <section className={panel}><button type="button" className={secondaryButton} onClick={load}>Không tải được. Thử lại</button></section>;
  if (teachers === null) return <section className={panel}><p className="text-sm text-slate-500">Đang tải…</p></section>;
  return (
    <div className="space-y-5">
      <SubjectCatalog subjects={subjects} teachers={teachers} onChanged={load} />
      <section className={`${panel} space-y-4`}>
        <div>
          <h2 className="text-lg font-bold text-slate-900">Giao môn cho giáo viên</h2>
          <p className="text-sm text-slate-500">Giáo viên soạn bài, ra đề, mở lớp và cấp quyền xem đáp án trong môn được giao. Khi bỏ môn của một giáo viên, lớp của họ chuyển cho các giáo viên còn lại của môn.</p>
        </div>
        {teachers.length === 0 ? <p className="text-sm text-slate-600">Chưa có giáo viên. Vào <Link className="font-semibold text-blue-700 underline" to="/admin/analytics?tab=users">Quản lý tài khoản</Link> để tạo tài khoản với vai trò Giáo viên, hoặc đổi vai trò của tài khoản có sẵn.</p>
          : teachers.map((t) => <TeacherRow key={t.id + subjects.map((s) => s.id).join()} teacher={t} subjects={subjects} onSaved={(ids) => setTeachers((prev) => prev!.map((x) => (x.id === t.id ? { ...x, subject_ids: ids } : x)))} />)}
      </section>
    </div>
  );
}
