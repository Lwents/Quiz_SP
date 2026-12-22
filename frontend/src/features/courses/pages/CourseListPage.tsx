import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../../shared/api/client';
import { Subject, CourseCurriculum } from '../../../shared/types';
import { useAuthStore } from '../../../shared/stores/authStore';
import LoginAvatar from '../../../shared/components/LoginAvatar';
import { SubjectCardsLoading, SubjectCover } from '../../../shared/components/SubjectCover';
import {
  BookOpen,
  ArrowRight,
  Settings,
  FileCheck2,
  Lock,
} from 'lucide-react';

export const CourseListPage: React.FC = () => {
  const { user } = useAuthStore();
  const isTeacher = user?.role === 'TEACHER';

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [curriculums, setCurriculums] = useState<Record<string, CourseCurriculum>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchCoursesData();
  }, []);

  const fetchCoursesData = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/subjects');
      setSubjects(res.data);

      // Fetch curriculum stats for each subject
      const currMap: Record<string, CourseCurriculum> = {};
      await Promise.all(
        res.data.map(async (sub: Subject) => {
          // A locked course's curriculum is only available after unlocking.
          if (sub.has_access === false) return;
          try {
            const cRes = await apiClient.get(`/lessons/subject/${sub.id}`);
            currMap[sub.id] = cRes.data;
          } catch (err) {
            console.error(`Error loading curriculum for ${sub.id}:`, err);
          }
        })
      );
      setCurriculums(currMap);
    } catch (err) {
      console.error('Error fetching subjects:', err);
    } finally {
      setLoading(false);
    }
  };

  const lessonsDone = Object.values(curriculums).reduce((total, item) => total + (item.completed_lessons || 0), 0);
  const lessonsTotal = Object.values(curriculums).reduce((total, item) => total + (item.total_lessons || 0), 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <header className="rings flex items-center justify-between gap-6 rounded-3xl bg-blue-700 px-6 text-white sm:px-10" style={{ '--rings-size': '620px', '--rings-x': '-190px' } as React.CSSProperties}>
        <div className="py-8 sm:py-10">
          <h1 className="text-2xl font-extrabold tracking-tight text-balance sm:text-4xl">
            {user ? `Chào ${user.full_name}!` : 'Khóa học'}
          </h1>
          <p className="mt-2 max-w-xl text-sm text-blue-100 sm:text-base">
            {isTeacher ? 'Các môn đang mở trên hệ thống, đúng như học viên nhìn thấy.'
              : lessonsDone > 0 ? `Bạn đã học xong ${lessonsDone} trên ${lessonsTotal} bài. Chọn một môn để học tiếp.`
              : 'Chọn một môn để bắt đầu bài học đầu tiên.'}
          </p>
        </div>
        <div className="hidden w-40 shrink-0 self-end sm:block lg:mr-6 [&_.login-avatar]:m-0 [&_.login-avatar]:w-full [&_.login-avatar]:max-w-none [&_.login-avatar]:translate-y-5"><LoginAvatar covering={false} watching={false} gaze={0} /></div>
      </header>

      <h2 className="text-xl font-bold text-slate-900">Môn học</h2>

      {loading ? (
        <SubjectCardsLoading label="Đang tải danh sách khóa học..." />
      ) : subjects.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">Chưa có khóa học nào</h3>
          <p className="text-sm text-slate-500 mt-1">Hệ thống đang chuẩn bị nội dung khóa học mới.</p>
        </div>
      ) : (
        <div className="stagger grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {subjects.map((sub) => {
            const curr = curriculums[sub.id];
            const totalLessons = curr?.total_lessons || 0;
            const completedLessons = curr?.completed_lessons || 0;
            const progressPct = curr?.progress_percent || 0;
            const topicsCount = curr?.topics?.length || 0;
            const totalQuizzes = curr?.total_quizzes || 0;

            return (
              <div
                key={sub.id}
                className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs transition-all duration-200 hover:-translate-y-1 hover:shadow-lg"
              >
                <SubjectCover name={sub.name} code={sub.code} percent={user && totalLessons > 0 ? progressPct : undefined}
                  note={sub.is_locked && sub.has_access === false
                    ? <><Lock className="size-4" /> Cần mật khẩu</>
                    : <>{sub.is_locked && <Lock className="size-4" />}{topicsCount} chương</>} />
                <div className="flex-1 space-y-4 p-6">
                  <div>
                    <h3 className="text-xl font-bold text-slate-900 group-hover:text-blue-600 transition-colors">
                      {sub.name}
                    </h3>
                    <p className="text-sm text-slate-600 line-clamp-3 mt-2 leading-relaxed">
                      {sub.description || 'Học phần nền tảng hỗ trợ ôn luyện kiến thức và thực hành.'}
                    </p>
                  </div>

                  {/* Course Details Pills (unknown until a locked course is unlocked) */}
                  {sub.has_access === false ? (
                    <p className="flex items-center gap-1.5 pt-2 text-xs font-medium text-amber-700">
                      <Lock className="w-3.5 h-3.5" />
                      Nhập mật khẩu để xem bài học và đề kiểm tra
                    </p>
                  ) : (
                  <div className="flex items-center gap-3 pt-2 text-xs font-semibold text-slate-600">
                    <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100">
                      <BookOpen className="w-3.5 h-3.5 text-blue-600" />
                      <span>{totalLessons} bài học</span>
                    </div>
                    <div className="flex items-center gap-1.5 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100">
                      <FileCheck2 className="w-3.5 h-3.5 text-indigo-600" />
                      <span>{totalQuizzes} đề kiểm tra</span>
                    </div>
                  </div>
                  )}

                  {/* The ring on the cover shows the same number */}
                  {user && totalLessons > 0 && (
                    <div className="space-y-1.5 pt-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-600 font-medium">Đã học</span>
                        <span className="font-bold text-slate-700">
                          {completedLessons}/{totalLessons} bài ({progressPct}%)
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Card Actions Footer */}
                <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
                  <Link
                    to={`/courses/${sub.id}`}
                    className="flex-1 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm rounded-xl transition shadow-xs flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {sub.has_access === false ? (
                      <>
                        <Lock className="w-4 h-4" />
                        <span>Nhập mật khẩu để vào học</span>
                      </>
                    ) : (
                      <>
                        <span>Vào học khóa học</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </Link>

                  <Link
                    to={`/practice?subject=${sub.id}`}
                    className="p-2.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition border border-slate-200/80 bg-white"
                    title="Luyện đề trắc nghiệm môn này"
                  >
                    <FileCheck2 className="w-4 h-4" />
                  </Link>

                  {isTeacher && (
                    <Link
                      to="/teacher/subjects"
                      className="p-2.5 text-slate-500 hover:text-slate-800 hover:bg-slate-200 rounded-xl transition border border-slate-200 bg-white"
                      title="Quản lý môn học"
                    >
                      <Settings className="w-4 h-4" />
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
