import { Fold } from '../../../shared/components/Fold';
import { subjectStyle } from '../../../shared/components/SubjectArt';
import { PageHead } from '../../banners/PageHead';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, Plus, Users } from 'lucide-react';
import { apiClient } from '../../../shared/api/client';
import { apiErrorMessage } from '../../../shared/api/errorMessage';
import { useAuthStore } from '../../../shared/stores/authStore';
import { toast } from '../../../shared/stores/toastStore';
import type { Subject } from '../../../shared/types';
import type { ClassCard } from '../types';
import { field, panel, primaryButton, secondaryButton } from '../ui';

const EMPTY = { name: '', subject_id: '', description: '' };

/** The teacher's classes, and classes of their courses that lost their teacher. */
export function ClassListPage() {
  const me = useAuthStore((state) => state.user?.id);
  const navigate = useNavigate();
  const [classes, setClasses] = useState<ClassCard[] | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [failed, setFailed] = useState(false);
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);

  const load = () => {
    setFailed(false);
    Promise.all([
      apiClient.get<ClassCard[]>('/classrooms'),
      apiClient.get<Subject[]>('/subjects'),
    ])
      .then(([c, s]) => { setClasses(c.data); setSubjects(s.data); })
      .catch(() => setFailed(true));
  };
  useEffect(load, []);

  const create = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const { data } = await apiClient.post<ClassCard>('/classrooms', {
        name: form.name, subject_id: form.subject_id, description: form.description || null,
      });
      toast.success('Đã tạo lớp.');
      navigate(`/teacher/classes/${data.id}`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Không tạo được lớp.'));
    } finally { setBusy(false); }
  };

  const shown = (classes ?? []).filter((c) => c.is_archived === showArchived);
  const archivedCount = (classes ?? []).filter((c) => c.is_archived).length;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageHead title="Lớp học" about="Thêm học viên, giao đề và theo dõi điểm của từng lớp.">
        <div className="staff-actions">
          <Link to="/teacher/answer-access" className={secondaryButton}><Eye className="h-4 w-4" /> Quyền xem đáp án</Link>
          <button type="button" className="staff-primary" aria-expanded={creating} disabled={!subjects.length} onClick={() => setCreating(!creating)}>
            <Plus className={`h-4 w-4 transition-transform motion-reduce:transition-none ${creating ? "rotate-45" : ""}`} /> {creating ? 'Đóng' : 'Tạo lớp'}
          </button>
        </div>
      </PageHead>

      <Fold open={creating}>
        <form onSubmit={create} className={`${panel} grid gap-4 sm:grid-cols-2`}>
          <label className="text-sm font-semibold text-slate-700">Tên lớp
            <input className={`${field} mt-1 font-normal`} required maxLength={160} placeholder="Ví dụ: K72 CNTT, nhóm 2" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label className="text-sm font-semibold text-slate-700">Môn học
            <select className={`${field} mt-1 font-normal`} required value={form.subject_id} onChange={(e) => setForm({ ...form, subject_id: e.target.value })}>
              <option value="">Chọn môn</option>
              {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold text-slate-700">Ghi chú (không bắt buộc)
            <input className={`${field} mt-1 font-normal`} maxLength={2000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </label>
          <div className="sm:col-span-2"><button className={primaryButton} disabled={busy}>{busy ? 'Đang tạo…' : 'Tạo lớp'}</button></div>
        </form>
      </Fold>

      {failed ? (
        <div role="alert" className={`${panel} flex items-center justify-between gap-3 text-amber-900`}>
          Không tải được danh sách lớp. <button type="button" className={secondaryButton} onClick={load}>Thử lại</button>
        </div>
      ) : classes === null ? (
        <p className="py-12 text-center text-sm text-slate-500">Đang tải…</p>
      ) : !subjects.length ? (
        <p className={`${panel} text-center text-sm text-slate-600`}>Bạn chưa được giao môn nào. Hãy nhờ quản trị viên giao môn cho tài khoản của bạn.</p>
      ) : (
        <>
          {archivedCount > 0 && (
            <button type="button" className="text-sm font-semibold text-blue-600 hover:underline cursor-pointer" onClick={() => setShowArchived(!showArchived)}>
              {showArchived ? '← Lớp đang mở' : `Lớp đã lưu trữ (${archivedCount})`}
            </button>
          )}
          {shown.length === 0 ? (
            <p className={`${panel} py-12 text-center text-sm text-slate-500`}>Chưa có lớp nào. Bấm "Tạo lớp" để bắt đầu.</p>
          ) : (
            <div key={String(showArchived)} className="stagger grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {shown.map((c) => (
                <Link key={c.id} to={`/teacher/classes/${c.id}`} style={subjectStyle(c.subject.name)} className="staff-class">
                  <p className="text-xs font-semibold text-blue-700">{c.subject.name}</p>
                  <h2 className="mt-1 truncate font-bold text-slate-900">{c.name}</h2>
                  {c.teacher?.id !== me && <p className="mt-1 text-xs font-semibold text-amber-700">Lớp đang thiếu giáo viên</p>}
                  <p className="mt-3 flex items-center gap-1.5 text-sm text-slate-600">
                    <Users className="h-4 w-4" /> {c.member_count} học viên · {c.assignment_count} đề đã giao
                  </p>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
