import React, { Suspense, lazy, useEffect, useRef } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, Link, useLocation } from 'react-router-dom';
import { Navbar } from './shared/layout/Navbar';
import { PresenceTracker } from './features/presence/PresenceTracker';
import { ToastContainer } from './shared/components/Toast';
import { PopupAnnouncements } from './features/announcements/PopupAnnouncements';
import { ChatWidget } from './features/chatbot/ChatWidget';
import { toast } from './shared/stores/toastStore';
import { LoginPage } from './features/auth/pages/LoginPage';
import { useAuthStore } from './shared/stores/authStore';
import { useFeature, useFeatureStore, type FeatureId } from './shared/stores/featureStore';
import { homePath } from './shared/auth/homePath';
import { morphRunning, prefersReducedMotion } from './shared/motion/morph';
import { growingArt } from './shared/motion/growArt';
import type { UserRole } from './shared/types';

// Each page is its own chunk, downloaded the first time it is opened.
const RegisterPage = lazy(() => import('./features/auth/pages/RegisterPage').then((m) => ({ default: m.RegisterPage })));
const VerifyEmailPage = lazy(() => import('./features/auth/pages/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage })));
const ExamSchedulePage = lazy(() => import('./features/exam-schedule/pages/ExamSchedulePage').then((m) => ({ default: m.ExamSchedulePage })));
const QuizListPage = lazy(() => import('./features/quizzes/pages/QuizListPage').then((m) => ({ default: m.QuizListPage })));
const QuizPlayerPage = lazy(() => import('./features/quizzes/pages/QuizPlayerPage').then((m) => ({ default: m.QuizPlayerPage })));
const ResultPage = lazy(() => import('./features/quizzes/pages/ResultPage').then((m) => ({ default: m.ResultPage })));
const DashboardPage = lazy(() => import('./features/dashboard/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const ProfilePage = lazy(() => import('./features/accounts/pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const TeacherDashboardPage = lazy(() => import('./features/dashboard/pages/TeacherDashboardPage').then((m) => ({ default: m.TeacherDashboardPage })));
const SubjectManagementPage = lazy(() => import('./features/courses/pages/SubjectManagementPage').then((m) => ({ default: m.SubjectManagementPage })));
const QuizEditorPage = lazy(() => import('./features/quizzes/pages/QuizEditorPage').then((m) => ({ default: m.QuizEditorPage })));
const QuizAnswersPage = lazy(() => import('./features/answer-access/QuizAnswersPage').then((m) => ({ default: m.QuizAnswersPage })));
const QuizPreviewPage = lazy(() => import('./features/quizzes/pages/QuizPreviewPage').then((m) => ({ default: m.QuizPreviewPage })));
const CourseListPage = lazy(() => import('./features/courses/pages/CourseListPage').then((m) => ({ default: m.CourseListPage })));
const CourseDetailPage = lazy(() => import('./features/courses/pages/CourseDetailPage').then((m) => ({ default: m.CourseDetailPage })));
const LessonPlayerPage = lazy(() => import('./features/courses/pages/LessonPlayerPage').then((m) => ({ default: m.LessonPlayerPage })));
const RouterSimPage = lazy(() => import('./features/network-lab/pages/RouterSimPage').then((m) => ({ default: m.RouterSimPage })));
const TtdptToolsPage = lazy(() => import('./features/ttdpt-tools/pages/TtdptToolsPage').then((m) => ({ default: m.TtdptToolsPage })));
const ToolsPage = lazy(() => import('./features/ttdpt-tools/pages/ToolsPage').then((m) => ({ default: m.ToolsPage })));
const OpenQuestionsPage = lazy(() => import('./features/answer-suggestions/pages/OpenQuestionsPage').then((m) => ({ default: m.OpenQuestionsPage })));
const SuggestionReviewPage = lazy(() => import('./features/answer-suggestions/pages/SuggestionReviewPage').then((m) => ({ default: m.SuggestionReviewPage })));
const ClassListPage = lazy(() => import('./features/teaching/pages/ClassListPage').then((m) => ({ default: m.ClassListPage })));
const ClassDetailPage = lazy(() => import('./features/teaching/pages/ClassDetailPage').then((m) => ({ default: m.ClassDetailPage })));
const MyClassesPage = lazy(() => import('./features/teaching/pages/MyClassesPage').then((m) => ({ default: m.MyClassesPage })));
const AnswerAccessPage = lazy(() => import('./features/answer-access/AnswerAccessPage').then((m) => ({ default: m.AnswerAccessPage })));
const AdminCenterPage = lazy(() => import('./features/admin/pages/AdminCenterPage').then((m) => ({ default: m.AdminCenterPage })));

const PageTitleHandler: React.FC = () => {
  const location = useLocation();

  useEffect(() => {
    const path = location.pathname;
    if (path.startsWith('/verify-email')) {
      document.title = 'Xác minh email | Lwent Pro';
    } else if (path.startsWith('/exam-schedule')) {
      document.title = 'Lịch thi | Lwent Pro';
    } else if (path.startsWith('/login')) {
      document.title = 'Đăng nhập | Lwent Pro';
    } else if (path.startsWith('/register')) {
      document.title = 'Đăng ký | Lwent Pro';
    } else if (path.startsWith('/courses/') && path.includes('/lessons/')) {
      document.title = 'Bài giảng | Lwent Pro';
    } else if (path.startsWith('/courses/')) {
      document.title = 'Chi tiết khóa học | Lwent Pro';
    } else if (path.startsWith('/network-lab')) {
      document.title = 'RouterSim | Lwent Pro';
    } else if (path === '/tools/ttdpt') {
      document.title = 'Công cụ TTDPT | Lwent Pro';
    } else if (path === '/tools') {
      document.title = 'Công cụ theo môn | Lwent Pro';
    } else if (path.startsWith('/courses')) {
      document.title = 'Khóa học môn học | Lwent Pro';
    } else if (path.includes('/preview')) {
      document.title = 'Xem trước đề thi | Lwent Pro';
    } else if (path.startsWith('/practice/')) {
      document.title = 'Làm bài thi | Lwent Pro';
    } else if (path.startsWith('/practice')) {
      document.title = 'Luyện tập & Đề thi | Lwent Pro';
    } else if (path.startsWith('/classes')) {
      document.title = 'Lớp của tôi | Lwent Pro';
    } else if (path.startsWith('/teacher/classes')) {
      document.title = 'Lớp học | Lwent Pro';
    } else if (path.startsWith('/teacher/subjects')) {
      document.title = 'Quản lý môn học | Lwent Pro';
    } else if (path.startsWith('/teacher')) {
      document.title = 'Quản trị đề thi | Lwent Pro';
    } else if (path.startsWith('/admin/analytics')) {
      document.title = 'Quản trị hệ thống | Lwent Pro';
    } else if (path.startsWith('/dashboard') || path.startsWith('/profile')) {
      document.title = 'Tiến độ & Thống kê | Lwent Pro';
    } else if (path.startsWith('/results')) {
      document.title = 'Kết quả thi | Lwent Pro';
    } else {
      document.title = 'Lwent Pro';
    }
  }, [location]);

  return null;
};

// Điều hướng trang chủ theo vai trò sau khi đăng nhập.
const RootRedirect: React.FC = () => {
  const { user, initialized } = useAuthStore();

  if (!initialized) {
    return <div className="py-12 text-center text-slate-500">Đang tải...</div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={homePath(user.role)} replace />;
};

const RequireLogin: React.FC = () => {
  const { user, initialized } = useAuthStore();
  const location = useLocation();
  if (!initialized) return <div className="py-12 text-center text-slate-500">Đang kiểm tra đăng nhập...</div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
};

// Giáo viên xem trước đề thay vì làm bài thật
const StudentPracticeGuard: React.FC = () => {
  const { user, initialized } = useAuthStore();
  const location = useLocation();

  if (!initialized) {
    return <div className="py-12 text-center text-slate-500">Đang tải...</div>;
  }

  if (user?.role === 'TEACHER') {
    const match = location.pathname.match(/^\/practice\/([^/]+)$/);
    if (match && match[1]) {
      return <Navigate to={`/teacher/quizzes/${match[1]}/preview`} replace />;
    }
    return <Navigate to="/teacher" replace />;
  }

  return <Outlet />;
};

const RoleRoute: React.FC<{ allowedRoles: UserRole[]; roleLabel: string }> = ({ allowedRoles, roleLabel }) => {
  const { user, initialized } = useAuthStore();

  if (!initialized) {
    return <div className="py-12 text-center text-slate-500">Đang kiểm tra quyền truy cập...</div>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (!allowedRoles.includes(user.role)) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-xl font-bold text-slate-900">Bạn không có quyền vào trang này</h1>
        <p className="text-slate-600">Trang này chỉ dành cho {roleLabel}.</p>
        <Link to={homePath(user.role)} className="inline-block rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700">
          Về trang của bạn
        </Link>
      </div>
    );
  }

  return <Outlet />;
};

/** A page that an administrator can hide from learners. */
const FeatureRoute: React.FC<{ feature: FeatureId }> = ({ feature }) => {
  const shown = useFeature(feature);
  const settled = useFeatureStore((state) => state.settled);
  if (shown) return <Outlet />;
  if (!settled) return <PageLoading />;
  return (
    <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
      <h1 className="text-xl font-bold text-slate-900">Trang này đang tạm ẩn</h1>
      <p className="text-slate-600">Quản trị viên chưa mở chức năng này cho học viên.</p>
      <Link to="/courses" className="inline-block rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700">Về Khóa học</Link>
    </div>
  );
};

const PageLoading: React.FC = () => (
  <div className="flex items-center justify-center py-24" role="status" aria-live="polite" data-page-loading>
    <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
    <span className="sr-only">Đang tải trang...</span>
  </div>
);

const AppFrame: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { pathname } = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const isNetworkLab = pathname.startsWith('/network-lab');
  const hasTabBar = useAuthStore((state) => state.user?.role === 'STUDENT') && !pathname.startsWith('/practice/');
  // Opacity only: a transform here would move the fixed bars of a page while it fades in.
  useEffect(() => {
    if (morphRunning() || growingArt() || prefersReducedMotion()) return;
    mainRef.current?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-out' });
  }, [pathname]);
  const isLogin = pathname === '/login' || pathname === '/login/' || pathname === '/register' || pathname === '/register/' || pathname.startsWith('/verify-email');
  return <div className={isNetworkLab ? 'min-h-screen bg-[#ece9d8]' : 'app-ui min-h-screen bg-(--soft-ground) flex flex-col text-slate-900 antialiased font-sans'}>
    <ToastContainer />
    <PopupAnnouncements />
    <ChatWidget />
    {!isNetworkLab && !isLogin && <Navbar />}
    <main ref={mainRef} className={isNetworkLab ? '' : `flex-1 ${hasTabBar ? 'has-tab-bar' : ''}`}>{children}</main>
  </div>;
};

export const App: React.FC = () => {
  const { initAuth } = useAuthStore();
  const userId = useAuthStore((state) => state.user?.id);
  const loadFeatures = useFeatureStore((state) => state.load);

  // Ask again when the learner comes back to the tab, so a change by an administrator reaches open pages.
  useEffect(() => {
    if (!userId) return;
    void loadFeatures();
    const refresh = () => { if (!document.hidden) void loadFeatures(); };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [userId, loadFeatures]);

  useEffect(() => {
    initAuth();

    // Override native browser alert to seamlessly use our beautiful Toast system
    window.alert = (message: any) => {
      const msgStr = typeof message === 'string' ? message : JSON.stringify(message);
      if (msgStr.toLowerCase().includes('lỗi') || msgStr.toLowerCase().includes('không thể') || msgStr.toLowerCase().includes('thất bại')) {
        toast.error(msgStr);
      } else if (msgStr.toLowerCase().includes('thành công') || msgStr.toLowerCase().includes('hoàn tất')) {
        toast.success(msgStr);
      } else if (msgStr.toLowerCase().includes('vui lòng') || msgStr.toLowerCase().includes('cảnh báo')) {
        toast.warning(msgStr);
      } else {
        toast.info(msgStr);
      }
    };
  }, [initAuth]);

  return (
    <BrowserRouter>
      <PresenceTracker />
      <PageTitleHandler />
      <AppFrame>
          <Suspense fallback={<PageLoading />}>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route element={<RequireLogin />}>
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/network-lab" element={<RouterSimPage />} />
              <Route element={<FeatureRoute feature="tools" />}>
                <Route path="/tools" element={<ToolsPage />} />
                <Route path="/tools/ttdpt" element={<TtdptToolsPage />} />
              </Route>
              {/* Learning pages: administrators run the system and have no part in the courses. */}
              <Route element={<RoleRoute allowedRoles={['STUDENT', 'TEACHER']} roleLabel="học viên và giáo viên" />}>
                <Route path="/courses" element={<CourseListPage />} />
                <Route path="/courses/:subjectId" element={<CourseDetailPage />} />
                <Route path="/courses/:subjectId/lessons/:lessonId" element={<LessonPlayerPage />} />
                <Route element={<StudentPracticeGuard />}>
                  <Route path="/practice" element={<QuizListPage />} />
                  <Route path="/practice/:quizId" element={<QuizPlayerPage />} />
                </Route>
                <Route path="/answers/:quizId" element={<QuizAnswersPage />} />
                <Route path="/results/:attemptId" element={<ResultPage />} />
                <Route element={<FeatureRoute feature="answer_suggestions" />}>
                  <Route path="/answers-needed" element={<OpenQuestionsPage />} />
                </Route>
                <Route element={<FeatureRoute feature="classes" />}>
                  <Route path="/classes" element={<MyClassesPage />} />
                </Route>
                <Route element={<FeatureRoute feature="exam_schedule" />}>
                  <Route path="/exam-schedule" element={<ExamSchedulePage />} />
                </Route>
                <Route path="/dashboard" element={<DashboardPage />} />
              </Route>
            </Route>
            <Route element={<RoleRoute allowedRoles={['TEACHER']} roleLabel="giáo viên" />}>
              <Route path="/teacher" element={<TeacherDashboardPage />} />
              <Route path="/teacher/subjects" element={<SubjectManagementPage />} />
              <Route path="/teacher/classes" element={<ClassListPage />} />
              <Route path="/teacher/classes/:classId" element={<ClassDetailPage />} />
              <Route path="/teacher/answer-access" element={<AnswerAccessPage />} />
              <Route path="/teacher/quizzes/new" element={<QuizEditorPage />} />
              <Route path="/teacher/quizzes/:id/edit" element={<QuizEditorPage />} />
              <Route path="/teacher/quizzes/:quizId/preview" element={<QuizPreviewPage />} />
              <Route path="/teacher/answer-suggestions" element={<SuggestionReviewPage />} />
            </Route>
            <Route element={<RoleRoute allowedRoles={['ADMIN']} roleLabel="quản trị viên" />}>
              <Route path="/admin/analytics" element={<AdminCenterPage />} />
              {/* Old link: backup now lives as a tab inside the admin center. */}
              <Route path="/settings/backup" element={<Navigate to="/admin/analytics?tab=backup" replace />} />
            </Route>
            <Route path="*" element={<RootRedirect />} />
          </Routes>
          </Suspense>
      </AppFrame>
    </BrowserRouter>
  );
};

export default App;
