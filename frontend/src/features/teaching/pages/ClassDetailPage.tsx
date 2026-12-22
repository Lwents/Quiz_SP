import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Archive, ArrowLeft, Copy, Download, RefreshCw, Trash2 } from 'lucide-react';
import { apiClient } from '../../../shared/api/client';
import { apiErrorMessage } from '../../../shared/api/errorMessage';
import { useAuthStore } from '../../../shared/stores/authStore';
import { toast } from '../../../shared/stores/toastStore';
import { exportCsv } from '../../../shared/utils/csv';
import { dateTime } from '../../../shared/utils/format';
import type { Quiz } from '../../../shared/types';
import { ScoreTable } from '../components/ScoreTable';
import type { Assignment, ClassDetail, Teacher } from '../types';
import { field, panel, primaryButton, secondaryButton } from '../ui';

/** datetime-local value (browser time) ↔ ISO time with zone. */
const toIso = (local: string) => (local ? new Date(local).toISOString() : null);
const toLocal = (iso: string | null) => {
  if (!iso) return '';
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

export function ClassDetailPage() {
  const { classId } = useParams();
  const navigate = useNavigate();
  const isAdmin = useAuthStore((state) => state.user?.role === 'ADMIN');
  const [room, setRoom] = useState<ClassDetail | null>(null);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [emails, setEmails] = useState('');
  const [quizId, setQuizId] = useState('');
  const [due, setDue] = useState('');

  const load = useCallback(async () => {
    try {
      setRoom((await apiClient.get<ClassDetail>(`/classrooms/${classId}`)).data);
      setError('');
    } catch (e) { setError(apiErrorMessage(e, 'Không tải được lớp học.')); }
  }, [classId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    apiClient.get<Quiz[]>('/quizzes').then((r) => setQuizzes(r.data)).catch(() => toast.error('Không tải được danh sách đề.'));
    if (isAdmin) apiClient.get<Teacher[]>('/teaching/teachers').then((r) => setTeachers(r.data)).catch(() => undefined);
  }, [isAdmin]);

  const run = async (action: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await action();
      if (done) toast.success(done);
      await load();
    } catch (e) {
      toast.error(apiErrorMessage(e, 'Không thực hiện được. Hãy thử lại.'));
    } finally { setBusy(false); }
  };

  if (error) {
    return (
      <div className="mx-auto max-w-xl space-y-4 px-4 py-16 text-center">
        <p className="text-slate-700">{error}</p>
        <Link to="/teacher/classes" className={secondaryButton}>Về danh sách lớp</Link>
      </div>
    );
  }
  if (!room) return <p className="py-16 text-center text-sm text-slate-500">Đang tải…</p>;

  const url = `/classrooms/${room.id}`;
  const given = new Set(room.assignments.map((a) => a.quiz_id));
  const available = quizzes.filter((q) => (q.subject_id ?? q.subject?.id) === room.subject.id && q.status === 'PUBLISHED' && !given.has(q.id));

  const addMembers = (event: FormEvent) => {
    event.preventDefault();
    const list = emails.split(/[\s,;]+/).filter(Boolean);
    if (!list.length) return;
    void run(async () => {
      const { data } = await apiClient.post(`${url}/members`, { emails: list });
      if (data.added.length) toast.success(`Đã thêm ${data.added.length} học viên.`);
      if (data.not_found.length) toast.warning(`Không có tài khoản học viên: ${data.not_found.join(', ')}`);
      else if (!data.added.length) toast.info('Các học viên này đã ở trong lớp.');
      setEmails(data.not_found.join('\n'));
    });
  };

  const assign = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await apiClient.post(`${url}/assignments`, { quiz_id: quizId, due_at: toIso(due) });
      setQuizId(''); setDue('');
    }, 'Đã giao đề cho lớp.');
  };

  const changeDue = (assignment: Assignment, value: string) => {
    if (value === toLocal(assignment.due_at)) return;
    void run(() => apiClient.patch(`${url}/assignments/${assignment.id}`, { due_at: toIso(value) }), 'Đã đổi hạn nộp.');
  };

  const exportScores = () => exportCsv('bang-diem-lop.csv', [
    ['Họ tên', 'Email', ...room.assignments.map((a) => `${a.quiz_title} (%)`)],
    ...room.members.map((m) => [m.full_name, m.email, ...room.assignments.map((a) => {
      const r = m.results[a.id];
      return r.percentage === null ? 'Chưa nộp' : `${r.percentage}${r.late ? ' (muộn)' : ''}`;
    })]),
  ]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <header className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div className="flex min-w-0 items-start gap-3">
          <Link to="/teacher/classes" aria-label="Về danh sách lớp" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><ArrowLeft className="h-5 w-5" /></Link>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-blue-700">{room.subject.name}</p>
            <h1 className="break-words text-2xl font-bold tracking-tight text-slate-900">{room.name}</h1>
            {room.description && <p className="mt-1 text-sm text-slate-500">{room.description}</p>}
            {room.is_archived && <p className="mt-2 text-sm font-semibold text-amber-700">Lớp đã lưu trữ: học viên không còn thấy lớp này.</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondaryButton} disabled={busy} onClick={() => {
            const name = window.prompt('Tên lớp', room.name)?.trim();
            if (name && name !== room.name) void run(() => apiClient.patch(url, { name }), 'Đã đổi tên lớp.');
          }}>Đổi tên</button>
          <button type="button" className={secondaryButton} disabled={busy} onClick={() => void run(() => apiClient.patch(url, { is_archived: !room.is_archived }), room.is_archived ? 'Đã mở lại lớp.' : 'Đã lưu trữ lớp.')}>
            <Archive className="h-4 w-4" /> {room.is_archived ? 'Mở lại lớp' : 'Lưu trữ'}
          </button>
          <button type="button" className={`${secondaryButton} text-red-600`} disabled={busy} onClick={() => {
            if (!window.confirm(`Xóa lớp "${room.name}"? Danh sách lớp và đề đã giao sẽ mất. Bài làm của học viên vẫn giữ.`)) return;
            setBusy(true);
            apiClient.delete(url).then(() => { toast.success('Đã xóa lớp.'); navigate('/teacher/classes'); })
              .catch((e) => { toast.error(apiErrorMessage(e, 'Không xóa được lớp.')); setBusy(false); });
          }}><Trash2 className="h-4 w-4" /> Xóa lớp</button>
        </div>
      </header>

      <section className={`${panel} flex flex-wrap items-center gap-x-6 gap-y-3`}>
        <div>
          <p className="text-sm text-slate-500">Mã vào lớp</p>
          <p className="font-mono text-2xl font-bold tracking-widest text-slate-900">{room.join_code}</p>
        </div>
        <button type="button" className={secondaryButton} onClick={() => navigator.clipboard.writeText(room.join_code).then(() => toast.success('Đã chép mã lớp.'), () => toast.error('Trình duyệt không cho chép. Hãy chép tay.'))}><Copy className="h-4 w-4" /> Chép mã</button>
        <button type="button" className={secondaryButton} disabled={busy} onClick={() => { if (window.confirm('Đổi mã lớp? Mã cũ sẽ không vào lớp được nữa.')) void run(() => apiClient.post(`${url}/join-code`), 'Đã đổi mã lớp.'); }}><RefreshCw className="h-4 w-4" /> Đổi mã</button>
        <p className="text-sm text-slate-500">Học viên vào mục "Lớp của tôi" rồi nhập mã này.</p>
        {isAdmin && (
          <label className="text-sm text-slate-500">Giáo viên phụ trách
            <select className={`${field} mt-1`} disabled={busy} value={room.teacher?.id ?? ''} onChange={(e) => void run(() => apiClient.patch(url, { teacher_id: e.target.value }), 'Đã chuyển lớp.')}>
              {!room.teacher && <option value="">Chưa có</option>}
              {teachers.filter((t) => t.id === room.teacher?.id || (t.is_active && t.subject_ids.includes(room.subject.id))).map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
            </select>
          </label>
        )}
      </section>

      {!room.is_archived && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={assign} className={`${panel} space-y-3`}>
            <h2 className="font-bold text-slate-900">Giao đề</h2>
            <select aria-label="Đề cần giao" className={field} required value={quizId} onChange={(e) => setQuizId(e.target.value)}>
              <option value="">{available.length ? 'Chọn đề đã xuất bản' : 'Không còn đề đã xuất bản nào của môn này'}</option>
              {available.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}
            </select>
            <label className="block text-sm text-slate-600">Hạn nộp (bỏ trống nếu không có hạn)
              <input type="datetime-local" className={`${field} mt-1`} value={due} onChange={(e) => setDue(e.target.value)} />
            </label>
            <button className={primaryButton} disabled={busy || !quizId}>Giao cho lớp</button>
          </form>
          <form onSubmit={addMembers} className={`${panel} space-y-3`}>
            <h2 className="font-bold text-slate-900">Thêm học viên</h2>
            <textarea aria-label="Email học viên" className={field} rows={3} placeholder="Dán email học viên, mỗi dòng một email" value={emails} onChange={(e) => setEmails(e.target.value)} />
            <button className={primaryButton} disabled={busy || !emails.trim()}>Thêm vào lớp</button>
          </form>
        </div>
      )}

      {room.assignments.length > 0 && (
        <section className={`${panel} space-y-3`}>
          <h2 className="font-bold text-slate-900">Đề đã giao</h2>
          <ul className="divide-y divide-slate-100">
            {room.assignments.map((a) => {
              const done = room.members.filter((m) => m.results[a.id].status === 'DONE').length;
              return (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <Link to={`/teacher/quizzes/${a.quiz_id}/preview`} className="font-semibold text-slate-900 hover:text-blue-700">{a.quiz_title}</Link>
                    <p className="text-sm text-slate-500">
                      Giao lúc {dateTime(a.assigned_at)} · {done}/{room.members.length} đã nộp
                      {a.quiz_status !== 'PUBLISHED' && <span className="font-semibold text-amber-700"> · Đề đang ẩn với học viên</span>}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-sm text-slate-600">Hạn nộp
                      <input key={a.due_at} type="datetime-local" className={`${field} mt-1`} disabled={busy} defaultValue={toLocal(a.due_at)} onBlur={(e) => changeDue(a, e.target.value)} />
                    </label>
                    <button type="button" aria-label={`Thu hồi đề ${a.quiz_title}`} title="Thu hồi đề" disabled={busy} className="mt-5 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-red-600 cursor-pointer"
                      onClick={() => { if (window.confirm(`Thu hồi "${a.quiz_title}" khỏi lớp? Bài đã làm vẫn giữ.`)) void run(() => apiClient.delete(`${url}/assignments/${a.id}`), 'Đã thu hồi đề.'); }}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section className={`${panel} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-slate-900">Học viên và điểm ({room.members.length})</h2>
          {room.members.length > 0 && <button type="button" className={secondaryButton} onClick={exportScores}><Download className="h-4 w-4" /> Xuất bảng điểm</button>}
        </div>
        <ScoreTable room={room} busy={busy} onRemove={(member) => {
          if (window.confirm(`Đưa ${member.full_name} ra khỏi lớp?`)) void run(() => apiClient.delete(`${url}/members/${member.id}`), 'Đã đưa học viên ra khỏi lớp.');
        }} />
      </section>
    </div>
  );
}
