import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../../shared/api/client';
import { tabRequest } from '../../../shared/api/tabRequest';
import { apiErrorMessage } from '../../../shared/api/errorMessage';
import { toast } from '../../../shared/stores/toastStore';
import { dateTime } from '../../../shared/utils/format';
import type { MyClass } from '../types';
import { field, panel, primaryButton, secondaryButton } from '../ui';

function Status({ work }: { work: MyClass['assignments'][number] }) {
  const { result, due_at } = work;
  if (result.status === 'DONE') {
    return <span className="text-sm font-semibold text-emerald-700">Đã nộp · {result.percentage}%{result.late && <span className="text-red-600"> · nộp muộn</span>}</span>;
  }
  if (due_at && new Date(due_at) < new Date()) return <span className="text-sm font-semibold text-red-600">Quá hạn</span>;
  return <span className="text-sm font-semibold text-amber-700">{result.status === 'IN_PROGRESS' ? 'Đang làm dở' : 'Chưa làm'}</span>;
}

const myClassesRequest = tabRequest(() => apiClient.get<MyClass[]>('/classrooms/mine').then(({ data }) => data));

/** Student: classes joined with a code and the quizzes given there. */
export function MyClassesPage() {
  const [classes, setClasses] = useState<MyClass[] | null>(() => myClassesRequest.peek() ?? null);
  const [failed, setFailed] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setClasses(await myClassesRequest.take());
      setFailed(false);
    } catch {
      if (!myClassesRequest.peek()) setFailed(true);
    }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const join = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const { data } = await apiClient.post('/classrooms/join', { code });
      toast.success(`Đã vào lớp ${data.name}.`);
      setCode('');
      await load();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Không vào được lớp.'));
    } finally { setBusy(false); }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Lớp của tôi</h1>
          <p className="mt-1 text-sm text-slate-500">Bài giáo viên giao và kết quả của bạn</p>
        </div>
        <form onSubmit={join} className="flex w-full gap-2 sm:w-auto">
          <input aria-label="Mã lớp" className={`${field} font-mono uppercase placeholder:font-sans placeholder:normal-case sm:w-48`} required minLength={4} maxLength={32} placeholder="Nhập mã lớp" value={code} onChange={(e) => setCode(e.target.value)} />
          <button className={`${primaryButton} shrink-0`} disabled={busy}>Vào lớp</button>
        </form>
      </header>

      {failed ? (
        <div role="alert" className={`${panel} flex items-center justify-between gap-3 text-amber-900`}>Không tải được lớp học. <button type="button" className={secondaryButton} onClick={() => void load()}>Thử lại</button></div>
      ) : classes === null ? (
        <p className="py-12 text-center text-sm text-slate-500">Đang tải…</p>
      ) : classes.length === 0 ? (
        <p className={`${panel} py-12 text-center text-sm text-slate-500`}>Bạn chưa ở lớp nào. Hãy xin mã lớp từ giáo viên rồi nhập ở trên.</p>
      ) : classes.map((c) => (
        <section key={c.id} className={`${panel} space-y-3`}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{c.name}</h2>
              <p className="text-sm text-slate-500"><Link to={`/courses/${c.subject.id}`} className="font-semibold text-blue-700 hover:underline">{c.subject.name}</Link>{c.teacher_name && ` · Giáo viên: ${c.teacher_name}`}</p>
              {c.description && <p className="mt-1 text-sm text-slate-600">{c.description}</p>}
            </div>
            <button type="button" className="text-sm font-semibold text-slate-500 hover:text-red-600 cursor-pointer" onClick={() => {
              if (!window.confirm(`Rời lớp "${c.name}"?`)) return;
              apiClient.delete(`/classrooms/${c.id}/membership`).then(load, (e) => toast.error(apiErrorMessage(e, 'Không rời được lớp.')));
            }}>Rời lớp</button>
          </div>
          {c.assignments.length === 0 ? <p className="text-sm text-slate-500">Chưa có bài được giao.</p> : (
            <ul className="divide-y divide-slate-100">
              {c.assignments.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">{a.quiz_title}</p>
                    <p className="text-sm text-slate-500">{a.due_at ? `Hạn nộp: ${dateTime(a.due_at)}` : 'Không có hạn nộp'}{a.duration_minutes > 0 && ` · ${a.duration_minutes} phút`}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Status work={a} />
                    {a.result.best_attempt_id && <Link className={secondaryButton} to={`/results/${a.result.best_attempt_id}`}>Xem bài</Link>}
                    <Link className={a.result.status === 'DONE' ? secondaryButton : primaryButton} to={`/practice/${a.quiz_id}`}>{a.result.status === 'DONE' ? 'Làm lại' : a.result.status === 'IN_PROGRESS' ? 'Làm tiếp' : 'Làm bài'}</Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
    </div>
  );
}
