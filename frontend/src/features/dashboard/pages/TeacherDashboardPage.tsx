import { toast } from '../../../shared/stores/toastStore';
import React, { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { RollingNumber } from '../../../shared/components/RollingNumber';
import { apiClient } from '../../../shared/api/client';
import { Quiz } from '../../../shared/types';
import { Plus, BookOpen, Edit, Trash2, Eye, Layers, Folder, ArrowLeft } from 'lucide-react';

const NO_SUBJECT = 'Chưa phân môn';

type QuizGroup = { name: string; quizzes: Quiz[] };

const statusClass = (status: string) =>
  status === 'PUBLISHED'
    ? 'bg-emerald-50 text-emerald-700'
    : status === 'DRAFT'
    ? 'bg-amber-50 text-amber-700'
    : 'bg-slate-100 text-slate-600';

/** Group exams by subject (A→Z, "no subject" last); inside a subject order by topic, then title. */
function groupBySubject(quizzes: Quiz[]): QuizGroup[] {
  const collator = new Intl.Collator('vi');
  const groups = new Map<string, QuizGroup>();
  for (const quiz of quizzes) {
    const name = quiz.subject?.name || NO_SUBJECT;
    const group = groups.get(name) ?? { name, quizzes: [] };
    group.quizzes.push(quiz);
    groups.set(name, group);
  }
  const sorted = [...groups.values()].sort((a, b) =>
    a.name === NO_SUBJECT ? 1 : b.name === NO_SUBJECT ? -1 : collator.compare(a.name, b.name));
  for (const group of sorted) {
    group.quizzes.sort((a, b) =>
      collator.compare(a.topic?.name ?? '', b.topic?.name ?? '') || collator.compare(a.title, b.title));
  }
  return sorted;
}

export const TeacherDashboardPage: React.FC = () => {
  const [overview, setOverview] = useState<any>(null);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [loading, setLoading] = useState(true);
  const [statsError, setStatsError] = useState(false);
  const [quizzesError, setQuizzesError] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const groups = useMemo(() => groupBySubject(quizzes), [quizzes]);
  // The open "folder" lives in the URL so refresh and the back button keep it.
  // If that subject no longer has exams (e.g. after a delete), fall back to the folder list.
  const requestedSubject = searchParams.get('subject');
  const openGroup = groups.find((g) => g.name === requestedSubject) ?? null;
  const openSubject = (name: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (name) next.set('subject', name);
    else next.delete('subject');
    setSearchParams(next);
  };

  useEffect(() => {
    fetchTeacherData();
  }, []);

  const fetchTeacherData = async () => {
    setLoading(true);
    try {
      const [statsRes, quizzesRes] = await Promise.allSettled([
        apiClient.get('/stats/teacher/overview'),
        apiClient.get('/quizzes'),
      ]);
      if (statsRes.status === 'fulfilled') {
        setOverview(statsRes.value.data);
        setStatsError(false);
      } else {
        setStatsError(true);
        console.error('Error fetching teacher overview:', statsRes.reason);
      }
      if (quizzesRes.status === 'fulfilled') {
        setQuizzes(quizzesRes.value.data);
        setQuizzesError(false);
      } else {
        setQuizzesError(true);
        console.error('Error fetching teacher quizzes:', quizzesRes.reason);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteQuiz = async (quizId: string) => {
    if (!confirm('Bạn có chắc chắn muốn xóa bài kiểm tra này?')) return;
    try {
      await apiClient.delete(`/quizzes/${quizId}`);
      setQuizzes((prev) => prev.filter((q) => q.id !== quizId));
    } catch {
      toast.error('Không thể xóa bài kiểm tra');
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12 text-center">
        <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
        <p className="text-sm text-slate-500 font-medium">Đang tải dữ liệu giảng dạy...</p>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {(statsError || quizzesError) && (
        <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-5 py-4 text-amber-900 flex flex-wrap items-center justify-between gap-3">
          <span>Không tải được {statsError && quizzesError ? 'số liệu và danh sách đề thi' : statsError ? 'số liệu' : 'danh sách đề thi'}. Dữ liệu chưa được xác nhận là trống.</span>
          <button type="button" onClick={fetchTeacherData} className="rounded-lg bg-amber-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-amber-800">Thử lại</button>
        </div>
      )}
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Quản lý & Soạn đề thi</h1>
          <p className="text-sm text-slate-500 mt-1">Quản lý môn học, ngân hàng câu hỏi, soạn đề thi và theo dõi kết quả học sinh</p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/teacher/subjects"
            className="px-4 py-2.5 border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-sm rounded-xl transition flex items-center gap-2 cursor-pointer shadow-xs"
          >
            <Layers className="w-4 h-4 text-blue-600" /> Quản lý môn học & chủ đề
          </Link>
          <Link
            to="/teacher/quizzes/new"
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded-xl transition shadow-xs flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Tạo bài kiểm tra mới
          </Link>
        </div>
      </div>

      {/* Navigation tabs for Teacher */}
      <div className="flex items-center gap-2 border-b border-slate-200 text-sm font-semibold">
        <Link
          to="/teacher"
          className="px-4 py-2.5 text-blue-600 border-b-2 border-blue-600 font-bold transition flex items-center gap-2"
        >
          <BookOpen className="w-4 h-4" /> Quản lý Đề thi (Quizzes)
        </Link>
        <Link
          to="/teacher/subjects"
          className="px-4 py-2.5 text-slate-500 hover:text-slate-800 transition flex items-center gap-2"
        >
          <Layers className="w-4 h-4" /> Quản lý Môn học & Chủ đề (Subjects)
        </Link>
      </div>

      {/* Metrics Grid */}
      <div className="stagger grid grid-cols-2 lg:grid-cols-4 gap-5">
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Tổng số đề thi</div>
          <div className="text-3xl font-black text-slate-900"><RollingNumber value={overview?.total_quizzes ?? '—'} /></div>
          <span className="text-xs text-emerald-600 mt-1 block">Đã publish: {overview?.published_quizzes ?? '—'}</span>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Ngân hàng câu hỏi</div>
          <div className="text-3xl font-black text-slate-900"><RollingNumber value={overview?.total_questions ?? '—'} /></div>
          <span className="text-xs text-slate-400 mt-1 block">Tất cả các dạng</span>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Học sinh tham gia</div>
          <div className="text-3xl font-black text-slate-900"><RollingNumber value={overview?.total_students ?? '—'} /></div>
          <span className="text-xs text-slate-400 mt-1 block">Tài khoản sinh viên</span>
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Lượt nộp bài</div>
          <div className="text-3xl font-black text-slate-900"><RollingNumber value={overview?.total_attempts ?? '—'} /></div>
          <span className="text-xs text-blue-600 mt-1 block">Đã hoàn thành chấm điểm</span>
        </div>
      </div>

      {/* Exam list: subject folders first, the exams of one subject once it is opened */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Danh sách các bài thi</h2>
          <Link
            to="/teacher/quizzes/new"
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" /> Thêm đề thi mới
          </Link>
        </div>

        {quizzesError ? (
          <p className="text-center py-12 text-amber-800">
            Không tải được danh sách đề thi. Hãy thử lại sau khi kiểm tra kết nối backend.
          </p>
        ) : quizzes.length === 0 ? (
          <p className="text-center py-12 text-slate-400">
            Chưa có bài thi nào. Hãy nhấn{' '}
            <Link to="/teacher/quizzes/new" className="text-blue-600 font-semibold underline">
              Tạo bài kiểm tra mới
            </Link>{' '}
            hoặc vào{' '}
            <Link to="/teacher/subjects" className="text-blue-600 font-semibold underline">
              Quản lý môn học
            </Link>{' '}
            để bắt đầu.
          </p>
        ) : (
          <>
            {!openGroup && (
              <div className="stagger grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3" aria-label="Các môn học">
                {groups.map((g) => {
                  const published = g.quizzes.filter((q) => q.status === 'PUBLISHED').length;
                  return (
                    <button
                      key={g.name}
                      type="button"
                      onClick={() => openSubject(g.name)}
                      className="group flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/40 cursor-pointer"
                    >
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 group-hover:bg-blue-100">
                        <Folder className="h-6 w-6" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold text-slate-900">{g.name}</span>
                        <span className="mt-1 block text-xs font-medium text-slate-500">
                          {g.quizzes.length} đề · {published} đang mở
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {openGroup && (
              <div className="flex items-center gap-3 border-b border-slate-100 px-6 py-3">
                <button
                  type="button"
                  onClick={() => openSubject(null)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Tất cả môn
                </button>
              </div>
            )}

            {(openGroup ? [openGroup] : []).map((group) => {
              const published = group.quizzes.filter((q) => q.status === 'PUBLISHED').length;
              return (
                <section key={group.name} aria-label={`Đề thi môn ${group.name}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-y border-slate-100 bg-slate-50/70 px-6 py-3">
                    <h3 className="text-sm font-bold text-slate-900">{group.name}</h3>
                    <span className="text-xs font-medium text-slate-500">
                      {group.quizzes.length} đề · {published} đang mở
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[920px] table-fixed text-left border-collapse text-sm">
                      <colgroup>
                        <col className="w-[29%]" />
                        <col className="w-[22%]" />
                        <col className="w-[10%]" />
                        <col className="w-[12%]" />
                        <col className="w-[14%]" />
                        <col className="w-[13%]" />
                      </colgroup>
                      <thead>
                        <tr className="border-b border-slate-100 text-slate-400 text-xs font-semibold uppercase tracking-wider">
                          <th className="py-3 px-6">Tiêu đề bài thi</th>
                          <th className="py-3 px-6">Chủ đề</th>
                          <th className="py-3 px-6">Số câu</th>
                          <th className="py-3 px-6">Thời lượng</th>
                          <th className="py-3 px-6">Trạng thái</th>
                          <th className="py-3 px-6 text-right whitespace-nowrap">Thao tác</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {group.quizzes.map((q) => (
                          <tr key={q.id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="py-4 px-6 font-bold text-slate-900">{q.title}</td>
                            <td className="py-4 px-6 text-slate-500">{q.topic?.name || '—'}</td>
                            <td className="py-4 px-6 font-semibold text-slate-700 whitespace-nowrap">{q.question_count ?? 0} câu</td>
                            <td className="py-4 px-6 text-slate-500 text-xs whitespace-nowrap">
                              {q.duration_minutes > 0 ? `${q.duration_minutes} phút` : 'Không giới hạn'}
                            </td>
                            <td className="py-4 px-6">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${statusClass(q.status)}`}>
                                {q.status}
                              </span>
                            </td>
                            <td className="py-4 px-6 text-right">
                              <div className="inline-flex items-center gap-2">
                                <Link
                                  to={`/teacher/quizzes/${q.id}/preview`}
                                  className="p-1.5 text-slate-400 hover:text-blue-600 rounded-lg hover:bg-slate-100"
                                  title="Xem trước đề thi"
                                >
                                  <Eye className="w-4 h-4" />
                                </Link>
                                <Link
                                  to={`/teacher/quizzes/${q.id}/edit`}
                                  className="p-1.5 text-slate-400 hover:text-amber-600 rounded-lg hover:bg-slate-100"
                                  title="Chỉnh sửa bài thi & câu hỏi"
                                >
                                  <Edit className="w-4 h-4" />
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteQuiz(q.id)}
                                  className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-slate-100 cursor-pointer"
                                  title="Xóa bài thi"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
};
