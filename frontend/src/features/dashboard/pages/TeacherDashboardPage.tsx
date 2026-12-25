import { PageHead } from '../../banners/PageHead';
import { toast } from '../../../shared/stores/toastStore';
import React, { useState, useEffect, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { StaffMetrics } from '../../../shared/components/StaffMetrics';
import { SubjectArt, subjectStyle } from '../../../shared/components/SubjectArt';
import { apiClient } from '../../../shared/api/client';
import { tabRequest } from '../../../shared/api/tabRequest';
import { Quiz } from '../../../shared/types';
import { Plus, FileText, Edit, Trash2, Eye, Layers, ArrowUpRight, ArrowLeft, Users, ListChecks, Send } from 'lucide-react';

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

const teacherDashboardRequest = tabRequest(() => Promise.allSettled([
  apiClient.get('/stats/teacher/overview'),
  apiClient.get('/quizzes'),
]));

export const TeacherDashboardPage: React.FC = () => {
  const initialTeacher = teacherDashboardRequest.peek();
  const initialOverview = initialTeacher?.[0].status === 'fulfilled' ? initialTeacher[0].value.data : null;
  const initialQuizzes = initialTeacher?.[1].status === 'fulfilled' ? initialTeacher[1].value.data : [];
  const [overview, setOverview] = useState<any>(() => initialOverview);
  const [quizzes, setQuizzes] = useState<Quiz[]>(() => initialQuizzes);
  const [loading, setLoading] = useState(() => !initialTeacher);
  const [statsError, setStatsError] = useState(false);
  const [quizzesError, setQuizzesError] = useState(false);
  const [stillArt] = useState(() => Boolean(document.documentElement.dataset.way));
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

  const fetchTeacherData = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [statsRes, quizzesRes] = await teacherDashboardRequest.take();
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

  useEffect(() => {
    void fetchTeacherData(Boolean(initialTeacher));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
          <button type="button" onClick={() => void fetchTeacherData(false)} className="rounded-lg bg-amber-900 px-3 py-1.5 text-sm font-semibold text-white hover:bg-amber-800">Thử lại</button>
        </div>
      )}
      <PageHead title="Quản lý đề thi" about="Chọn môn để xem, chỉnh sửa hoặc mở đề cho học viên.">
        <div className="staff-actions">
          <Link to="/teacher/subjects"><Layers size={17} /> Môn học</Link>
          <Link className="staff-primary" to="/teacher/quizzes/new"><Plus size={18} /> Tạo đề thi</Link>
        </div>
      </PageHead>

      <StaffMetrics items={[
        { label: 'Đề thi', value: overview?.total_quizzes ?? '—', icon: FileText, note: overview ? overview.published_quizzes + ' đề đang mở' : undefined },
        { label: 'Câu hỏi', value: overview?.total_questions ?? '—', icon: ListChecks },
        { label: 'Học viên', value: overview?.total_students ?? '—', icon: Users },
        { label: 'Lượt nộp bài', value: overview?.total_attempts ?? '—', icon: Send },
      ]} />

      {/* Exam list: subject folders first, the exams of one subject once it is opened */}
      <div>
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-extrabold tracking-tight">{openGroup ? 'Danh sách đề thi' : 'Đề thi theo môn'}</h2>
          {openGroup && <button type="button" onClick={() => openSubject(null)} className="staff-back">
            <ArrowLeft size={16} /> Tất cả môn
          </button>}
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
              <div className="stagger grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Các môn học">
                {groups.map((g) => {
                  const published = g.quizzes.filter((q) => q.status === 'PUBLISHED').length;
                  return (
                    <button
                      key={g.name}
                      type="button"
                      onClick={() => openSubject(g.name)}
                      className="exam-folder" data-exam-folder={g.name}
                      style={subjectStyle(g.name, g.quizzes[0]?.subject?.code)}
                    >
                      <span className="exam-folder-art">
                        <SubjectArt name={g.name} code={g.quizzes[0]?.subject?.code} className={stillArt ? 'art-still' : undefined} />
                      </span>
                      <span className="exam-folder-label">
                        <span>
                          <strong className="block text-lg font-extrabold leading-snug">{g.name}</strong>
                          <span className="mt-2 block text-sm font-medium">{g.quizzes.length} đề · {published} đang mở</span>
                        </span>
                        <span className="exam-folder-arrow"><ArrowUpRight size={19} /></span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {(openGroup ? [openGroup] : []).map((group) => {
              const published = group.quizzes.filter((q) => q.status === 'PUBLISHED').length;
              return (
                <section className="teacher-exams" data-exam-folder={group.name} style={subjectStyle(group.name, group.quizzes[0]?.subject?.code)} key={group.name} aria-label={`Đề thi môn ${group.name}`}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 px-6 py-4">
                    <h3 className="text-lg font-bold">{group.name}</h3>
                    <span className="text-sm font-medium">
                      {group.quizzes.length} đề · {published} đang mở
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[920px] table-fixed text-left border-collapse text-sm">
                      <colgroup>
                        <col className="w-[26%]" />
                        <col className="w-[22%]" />
                        <col className="w-[10%]" />
                        <col className="w-[12%]" />
                        <col className="w-[14%]" />
                        <col className="w-[16%]" />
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
                            <td className="py-4 px-6 text-slate-500">{q.topic?.name || 'Chưa có chủ đề'}</td>
                            <td className="py-4 px-6 font-semibold text-slate-700 whitespace-nowrap">{q.question_count ?? 0} câu</td>
                            <td className="py-4 px-6 text-slate-500 text-xs whitespace-nowrap">
                              {q.duration_minutes > 0 ? `${q.duration_minutes} phút` : 'Không giới hạn'}
                            </td>
                            <td className="py-4 px-6">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${statusClass(q.status)}`}>
                                {q.status === 'PUBLISHED' ? 'Đang mở' : q.status === 'DRAFT' ? 'Bản nháp' : 'Đã lưu trữ'}
                              </span>
                            </td>
                            <td className="py-4 px-3 text-right">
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
