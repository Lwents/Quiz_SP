import { useEffect, useMemo, useState } from 'react';
import { apiClient } from '../../shared/api/client';
import { toast } from '../../shared/stores/toastStore';

interface QuizOption { id: string; title: string }
interface Student { id: string; email: string; full_name: string }

/** Staff: choose which students (teachers: of their own classes) may read a quiz's answers without taking it. */
export function AnswerAccessPanel() {
  const [quizzes, setQuizzes] = useState<QuizOption[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [quizId, setQuizId] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiClient.get('/quizzes')
      .then((res) => setQuizzes(res.data))
      .catch(() => toast.error('Không tải được danh sách đề.'));
  }, []);

  useEffect(() => {
    if (!quizId) return;
    let current = true;
    setBusy(true);
    Promise.all([apiClient.get('/answer-access/students', { params: { quiz_id: quizId } }), apiClient.get(`/answer-access/quiz/${quizId}`)])
      .then(([list, grants]) => {
        if (!current) return;
        const ids = new Set<string>(grants.data.user_ids);
        setStudents(list.data); setPicked(ids); setSaved(ids);
      })
      .catch(() => { if (current) { setStudents([]); toast.error('Không tải được quyền của đề này.'); } })
      .finally(() => { if (current) setBusy(false); });
    return () => { current = false; };
  }, [quizId]);

  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    return students.filter((s) => !words || s.email.toLowerCase().includes(words) || s.full_name.toLowerCase().includes(words));
  }, [students, search]);

  const toggle = (id: string) => setPicked((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  const dirty = picked.size !== saved.size || [...picked].some((id) => !saved.has(id));

  const save = async () => {
    setBusy(true);
    try {
      const res = await apiClient.put(`/answer-access/quiz/${quizId}`, { user_ids: [...picked] });
      const ids = new Set<string>(res.data.user_ids);
      setPicked(ids); setSaved(ids);
      toast.success(`Đã lưu: ${ids.size} học sinh được xem đáp án đề này.`);
    } catch {
      toast.error('Không lưu được. Hãy thử lại.');
    } finally { setBusy(false); }
  };

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Quyền xem đáp án</h2>
        <p className="text-sm text-slate-500">Học sinh được tick sẽ thấy nút "Xem đáp án" ở đề đó và đọc đáp án mà không cần làm bài. Có thể bỏ tick bất cứ lúc nào.</p>
      </div>
      <select value={quizId} onChange={(e) => setQuizId(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
        <option value="">— Chọn đề —</option>
        {quizzes.map((q) => <option key={q.id} value={q.id}>{q.title}</option>)}
      </select>

      {quizId && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm học sinh theo tên hoặc email..." className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <button type="button" onClick={() => setPicked((prev) => new Set([...prev, ...shown.map((s) => s.id)]))} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50">Chọn {search ? 'các bạn đang lọc' : 'tất cả'}</button>
            <button type="button" onClick={() => setPicked((prev) => { const next = new Set(prev); shown.forEach((s) => next.delete(s.id)); return next; })} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold hover:bg-slate-50">Bỏ chọn</button>
          </div>
          <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200">
            {shown.length === 0 && <li className="p-4 text-center text-sm text-slate-400">Không có học sinh nào.</li>}
            {shown.map((s) => (
              <li key={s.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2.5 hover:bg-slate-50">
                  <input type="checkbox" checked={picked.has(s.id)} onChange={() => toggle(s.id)} className="h-4 w-4" />
                  <span className="min-w-0 flex-1 truncate text-sm"><span className="font-semibold text-slate-900">{s.full_name}</span> <span className="text-slate-500">{s.email}</span></span>
                </label>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm text-slate-500">Đã chọn {picked.size}/{students.length} học sinh</span>
            <button type="button" disabled={busy || !dirty} onClick={save} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">{busy ? 'Đang lưu...' : 'Lưu'}</button>
          </div>
        </>
      )}
    </section>
  );
}
