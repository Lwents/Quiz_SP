import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../../shared/api/client';
import { Subject, CourseCurriculum } from '../../../shared/types';
import { useAuthStore } from '../../../shared/stores/authStore';
import {
  GraduationCap,
  BookOpen,
  ArrowRight,
  Settings,
  FileCheck2,
  Plus,
  Lock,
} from 'lucide-react';

export const CourseListPage: React.FC = () => {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'ADMIN';
  const isStaff = user?.role === 'ADMIN' || user?.role === 'TEACHER';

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

  const subjectThemes = [
    {
      badge: 'bg-blue-100 text-blue-800 border-blue-200',
      gradient: 'from-blue-600 to-indigo-600',
      border: 'hover:border-blue-400',
      bar: 'bg-blue-600',
    },
    {
      badge: 'bg-indigo-100 text-indigo-800 border-indigo-200',
      gradient: 'from-indigo-600 to-purple-600',
      border: 'hover:border-indigo-400',
      bar: 'bg-indigo-600',
    },
    {
      badge: 'bg-purple-100 text-purple-800 border-purple-200',
      gradient: 'from-purple-600 to-pink-600',
      border: 'hover:border-purple-400',
      bar: 'bg-purple-600',
    },
    {
      badge: 'bg-emerald-100 text-emerald-800 border-emerald-200',
      gradient: 'from-emerald-600 to-teal-600',
      border: 'hover:border-emerald-400',
      bar: 'bg-emerald-600',
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-blue-600 uppercase tracking-wider mb-1">
            <GraduationCap className="w-4 h-4" />
            Không gian Học tập & Khóa học Sư phạm
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Khóa học Môn học
          </h1>
          <p className="text-slate-500 text-sm mt-1 max-w-2xl">
            Lộ trình học tập bài bản với lý thuyết cô đọng, ví dụ trực quan dễ hiểu và bài kiểm tra củng cố kiến thức.
          </p>
        </div>

        {/* Admin Action: Tạo khóa học mới (Ẩn 2 tab Khóa học lý thuyết / Luyện đề trắc nghiệm) */}
        {isAdmin && (
          <div className="flex items-center gap-3 shrink-0 self-start md:self-auto">
            <Link
              to="/teacher/subjects"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs sm:text-sm shadow-xs transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>+ Tạo khóa học mới</span>
            </Link>
          </div>
        )}
      </div>

      {loading ? (
        <div className="text-center py-20 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
          <p className="text-sm text-slate-500 font-medium">Đang tải danh sách khóa học...</p>
        </div>
      ) : subjects.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-2xl border border-slate-200 shadow-xs">
          <BookOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">Chưa có khóa học nào</h3>
          <p className="text-sm text-slate-500 mt-1">Hệ thống đang chuẩn bị nội dung khóa học mới.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {subjects.map((sub, idx) => {
            const theme = subjectThemes[idx % subjectThemes.length];
            const curr = curriculums[sub.id];
            const totalLessons = curr?.total_lessons || 0;
            const completedLessons = curr?.completed_lessons || 0;
            const progressPct = curr?.progress_percent || 0;
            const topicsCount = curr?.topics?.length || 0;
            const totalQuizzes = curr?.total_quizzes || 0;

            return (
              <div
                key={sub.id}
                className={`bg-white rounded-2xl border border-slate-200/90 shadow-xs hover:shadow-md ${theme.border} transition-all duration-200 flex flex-col justify-between overflow-hidden group`}
              >
                {/* Card Top Banner */}
                <div className="p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2.5 py-1 text-xs font-mono font-bold rounded-lg border ${theme.badge}`}>
                      {sub.code}
                    </span>
                    {sub.is_locked && sub.has_access === false ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-md">
                        <Lock className="w-3 h-3" /> Cần mật khẩu
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 bg-slate-100 px-2.5 py-1 rounded-md">
                        {sub.is_locked && <Lock className="w-3 h-3" />}
                        {topicsCount} chương
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-xl font-bold text-slate-900 group-hover:text-blue-600 transition-colors">
                      {sub.name}
                    </h3>
                    <p className="text-xs text-slate-500 line-clamp-3 mt-2 leading-relaxed">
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

                  {/* Progress Bar (if logged in) */}
                  {user && totalLessons > 0 && (
                    <div className="space-y-1.5 pt-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-500 font-medium">Tiến độ học tập</span>
                        <span className="font-bold text-slate-700">
                          {completedLessons}/{totalLessons} bài ({progressPct}%)
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${theme.bar} rounded-full transition-all duration-500`}
                          style={{ width: `${progressPct}%` }}
                        ></div>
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

                  {isStaff && (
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
