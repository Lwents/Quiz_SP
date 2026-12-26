import React, { Suspense, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, Link, useLocation, useMatch } from 'react-router-dom';
import { coursesRequest } from './features/courses/loadCourses';
import { scheduleRequest, subjectsRequest } from './features/exam-schedule/api';
import { quizRequest } from './features/quizzes/quizListRequest';
import { Navbar } from './shared/layout/Navbar';
import { PresenceTracker } from './features/presence/PresenceTracker';
import { ToastContainer } from './shared/components/Toast';
import { PopupAnnouncements } from './features/announcements/PopupAnnouncements';
import { ChatWidget } from './features/chatbot/ChatWidget';
import { IssueReportModal } from './features/issue-reports/IssueReportModal';
import { toast } from './shared/stores/toastStore';
import { LoginPage } from './features/auth/pages/LoginPage';
import { useAuthStore } from './shared/stores/authStore';
import { useFeature, useFeatureStore, type FeatureId } from './shared/stores/featureStore';
import { homePath } from './shared/auth/homePath';
import { usePageMotion } from './shared/motion/pageMotion';
import { watchExits } from './shared/motion/exitMotion';
import { isChunkLoadError, reloadForStaleChunk } from './shared/components/chunkRecovery';
import type { UserRole } from './shared/types';

class AppErrorBoundary extends React.Component<
  { resetKey?: string; children: React.ReactNode },
  { error: unknown }
> {
  state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown) {
    if (isChunkLoadError(error)) {
      reloadForStaleChunk();
    } else {
      console.error('Uncaught UI error:', error);
    }
  }

  componentDidUpdate(prevProps: { resetKey?: string }) {
    if (this.state.error && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ error: null });
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    const isChunk = isChunkLoadError(this.state.error);
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 px-5 py-16 text-center">
        <h1 className="text-xl font-extrabold text-slate-900">
          {isChunk ? 'Web vừa có bản cập nhật mới' : 'Trang gặp sự cố tạm thời'}
        </h1>
        <p className="text-sm leading-relaxed text-slate-600">
          {isChunk
            ? 'Trình duyệt cần tải lại phiên bản mới nhất để mở trang này mượt mà.'
            : 'Bạn hãy bấm tải lại trang hoặc quay về danh sách khóa học nhé.'}
        </p>
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="cursor-pointer rounded-full bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-blue-700"
          >
            Tải lại trang
          </button>
          <a
            href="/courses"
            className="rounded-full border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Về Khóa học
          </a>
        </div>
      </div>
    );
  }
}

// Resolve route modules directly during a view transition. The existing placeholder
// remains visible while a module is pending, without delaying the new page after it resolves.
function loadPage(load: () => Promise<{ default: React.ComponentType }>) {
  let ready: React.ComponentType | undefined;
  let pending: ReturnType<typeof load> | undefined;

  const resolve = () => pending ??= load().then(module => {
    ready = module.default;
    return module;
  }).catch(async error => {
    pending = undefined;
    // Retry once on transient network hiccup before treating it as a hard load failure.
    try {
      await new Promise((r) => { window.setTimeout(r, 250); });
      const retried = await load();
      ready = retried.default;
      return retried;
    } catch (retryError) {
      if (isChunkLoadError(retryError) || isChunkLoadError(error)) {
        reloadForStaleChunk();
      }
      throw retryError;
    }
  });

  function Page() {
    const [Component, setComponent] = React.useState(() => ready);
    const [failure, setFailure] = React.useState<{ cause: unknown }>();
    useEffect(() => {
      if (Component) return;
      let active = true;
      resolve().then(module => {
        if (active) setComponent(() => module.default);
      }, cause => {
        if (active) setFailure({ cause });
      });
      return () => { active = false; };
    }, [Component]);
    if (failure) throw failure.cause;
    return Component ? <Component /> : <PageLoading />;
  }
  return Object.assign(Page, {
    preload: () => { void resolve().catch(() => { /* retry on mount */ }); },
  });
}

// Each page is its own chunk, downloaded the first time it is opened.
const RegisterPage = loadPage(() => import('./features/auth/pages/RegisterPage').then((m) => ({ default: m.RegisterPage })));
const VerifyEmailPage = loadPage(() => import('./features/auth/pages/VerifyEmailPage').then((m) => ({ default: m.VerifyEmailPage })));
const ExamSchedulePage = loadPage(() => import('./features/exam-schedule/pages/ExamSchedulePage').then((m) => ({ default: m.ExamSchedulePage })));
const QuizListPage = loadPage(() => import('./features/quizzes/pages/QuizListPage').then((m) => ({ default: m.QuizListPage })));
const QuizPlayerPage = loadPage(() => import('./features/quizzes/pages/QuizPlayerPage').then((m) => ({ default: m.QuizPlayerPage })));
const ReviewBankPage = loadPage(() => import('./features/quizzes/pages/ReviewBankPage').then((m) => ({ default: m.ReviewBankPage })));
const WrongQuestionsPage = loadPage(() => import('./features/quizzes/pages/WrongQuestionsPage').then((m) => ({ default: m.WrongQuestionsPage })));
const ResultPage = loadPage(() => import('./features/quizzes/pages/ResultPage').then((m) => ({ default: m.ResultPage })));
const DashboardPage = loadPage(() => import('./features/dashboard/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const ProfilePage = loadPage(() => import('./features/accounts/pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const TeacherDashboardPage = loadPage(() => import('./features/dashboard/pages/TeacherDashboardPage').then((m) => ({ default: m.TeacherDashboardPage })));
const SubjectManagementPage = loadPage(() => import('./features/courses/pages/SubjectManagementPage').then((m) => ({ default: m.SubjectManagementPage })));
const QuizEditorPage = loadPage(() => import('./features/quizzes/pages/QuizEditorPage').then((m) => ({ default: m.QuizEditorPage })));
const QuizAnswersPage = loadPage(() => import('./features/answer-access/QuizAnswersPage').then((m) => ({ default: m.QuizAnswersPage })));
const QuizPreviewPage = loadPage(() => import('./features/quizzes/pages/QuizPreviewPage').then((m) => ({ default: m.QuizPreviewPage })));
const CourseListPage = loadPage(() => import('./features/courses/pages/CourseListPage').then((m) => ({ default: m.CourseListPage })));
const CourseDetailPage = loadPage(() => import('./features/courses/pages/CourseDetailPage').then((m) => ({ default: m.CourseDetailPage })));
const LessonPlayerPage = loadPage(() => import('./features/courses/pages/LessonPlayerPage').then((m) => ({ default: m.LessonPlayerPage })));
const RouterSimPage = loadPage(() => import('./features/network-lab/pages/RouterSimPage').then((m) => ({ default: m.RouterSimPage })));
const AiColabPage = loadPage(() => import('./features/ai-lab/pages/AiColabPage').then((m) => ({ default: m.AiColabPage })));
const TtdptToolsPage = loadPage(() => import('./features/ttdpt-tools/pages/TtdptToolsPage').then((m) => ({ default: m.TtdptToolsPage })));
const ToolsPage = loadPage(() => import('./features/ttdpt-tools/pages/ToolsPage').then((m) => ({ default: m.ToolsPage })));
const OpenQuestionsPage = loadPage(() => import('./features/answer-suggestions/pages/OpenQuestionsPage').then((m) => ({ default: m.OpenQuestionsPage })));
const SuggestionReviewPage = loadPage(() => import('./features/answer-suggestions/pages/SuggestionReviewPage').then((m) => ({ default: m.SuggestionReviewPage })));
const ClassListPage = loadPage(() => import('./features/teaching/pages/ClassListPage').then((m) => ({ default: m.ClassListPage })));
const ClassDetailPage = loadPage(() => import('./features/teaching/pages/ClassDetailPage').then((m) => ({ default: m.ClassDetailPage })));
const MyClassesPage = loadPage(() => import('./features/teaching/pages/MyClassesPage').then((m) => ({ default: m.MyClassesPage })));
const AnswerAccessPage = loadPage(() => import('./features/answer-access/AnswerAccessPage').then((m) => ({ default: m.AnswerAccessPage })));
const AdminCenterPage = loadPage(() => import('./features/admin/pages/AdminCenterPage').then((m) => ({ default: m.AdminCenterPage })));

const PageTitleHandler: React.FC = () => {
  const location = useLocation();

  useEffect(() => {
    const path = location.pathname;
    if (path.startsWith('/verify-email')) {
      document.title = 'Xác minh email | Lwent';
    } else if (path.startsWith('/exam-schedule')) {
      document.title = 'Lịch thi | Lwent';
    } else if (path.startsWith('/login')) {
      document.title = 'Đăng nhập | Lwent';
    } else if (path.startsWith('/register')) {
      document.title = 'Đăng ký | Lwent';
    } else if (path.startsWith('/courses/') && path.includes('/lessons/')) {
      document.title = 'Bài giảng | Lwent';
    } else if (path.startsWith('/courses/')) {
      document.title = 'Chi tiết khóa học | Lwent';
    } else if (path.startsWith('/network-lab')) {
      document.title = 'RouterSim | Lwent';
    } else if (path.startsWith('/ai-lab')) {
      document.title = 'AI Colab | Lwent';
    } else if (path === '/tools/ttdpt') {
      document.title = 'Công cụ TTDPT | Lwent';
    } else if (path === '/tools') {
      document.title = 'Công cụ theo môn | Lwent';
    } else if (path.startsWith('/courses')) {
      document.title = 'Khóa học môn học | Lwent';
    } else if (path.includes('/preview')) {
      document.title = 'Xem trước đề thi | Lwent';
    } else if (path.startsWith('/review-bank') || path.startsWith('/practice/wrong/')) {
      document.title = 'Ôn câu sai & đã ghim | Lwent';
    } else if (path.startsWith('/practice/')) {
      document.title = 'Làm bài thi | Lwent';
    } else if (path.startsWith('/practice')) {
      document.title = 'Luyện tập & Đề thi | Lwent';
    } else if (path.startsWith('/classes')) {
      document.title = 'Lớp của tôi | Lwent';
    } else if (path.startsWith('/teacher/classes')) {
      document.title = 'Lớp học | Lwent';
    } else if (path.startsWith('/teacher/subjects')) {
      document.title = 'Quản lý môn học | Lwent';
    } else if (path.startsWith('/teacher')) {
      document.title = 'Quản trị đề thi | Lwent';
    } else if (path.startsWith('/admin/analytics')) {
      document.title = 'Quản trị hệ thống | Lwent';
    } else if (path.startsWith('/dashboard')) {
      document.title = 'Lịch sử làm bài | Lwent';
    } else if (path.startsWith('/profile')) {
      document.title = 'Hồ sơ | Lwent';
    } else if (path.startsWith('/results')) {
      document.title = 'Kết quả thi | Lwent';
    } else {
      document.title = 'Lwent';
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

// Giáo viên và quản trị viên xem trước đề thay vì tạo lượt làm bài thật
const StudentPracticeGuard: React.FC = () => {
  const { user, initialized } = useAuthStore();
  const location = useLocation();

  if (!initialized) {
    return <div className="py-12 text-center text-slate-500">Đang tải...</div>;
  }

  if (user?.role === 'TEACHER' || user?.role === 'ADMIN') {
    const match = location.pathname.match(/^\/practice\/([^/]+)$/);
    if (match && match[1]) {
      return <Navigate to={`/teacher/quizzes/${match[1]}/preview${location.search}`} replace />;
    }
    return <Navigate to={user.role === 'ADMIN' ? '/admin/analytics?tab=issues' : '/teacher'} replace />;
  }

  return <Outlet />;
};

const RoleRoute: React.FC<{ allowedRoles: UserRole[]; roleLabel: string }> = ({ allowedRoles, roleLabel }) => {
  const { user, initialized } = useAuthStore();
  const { pathname, search, state } = useLocation();

  if (!initialized) {
    return <div className="py-12 text-center text-slate-500">Đang kiểm tra quyền truy cập...</div>;
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: pathname + search }} />;
  }
  if (!allowedRoles.includes(user.role)) {
    // The sign-in may have started on a link meant for a different account.
    if (state?.resumedAfterLogin === true) {
      return <Navigate to={homePath(user.role)} replace />;
    }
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

// Warm just the chosen tab, never start an attempt.
function prepareTab(path: string) {
  switch (path) {
    case '/courses':
      CourseListPage.preload();
      coursesRequest.prepare();
      break;
    case '/practice':
      QuizListPage.preload();
      quizRequest.prepare();
      break;
    case '/classes':
      MyClassesPage.preload();
      break;
    case '/exam-schedule':
      ExamSchedulePage.preload();
      scheduleRequest.prepare();
      subjectsRequest.prepare();
      break;
  }
}

const AppFrame: React.FC = () => {
  const { pathname } = useLocation();
  const isNetworkLab = pathname.startsWith('/network-lab');
  const isAiLab = pathname.startsWith('/ai-lab');
  const isFullLab = isNetworkLab || isAiLab;
  const matchQuiz = useMatch('/practice/:quizId');
  const matchWrongPractice = useMatch('/practice/wrong/:subjectId');
  const matchReviewSession = useMatch('/review-bank/:subjectId');
  const isQuiz = Boolean(matchQuiz || matchWrongPractice || matchReviewSession);
  const hasTabBar = useAuthStore((state) => state.user?.role === 'STUDENT') && !isQuiz && !isFullLab;
  const isLogin = pathname === '/login' || pathname === '/login/' || pathname === '/register' || pathname === '/register/' || pathname.startsWith('/verify-email');
  return <div className={isNetworkLab ? 'min-h-screen bg-[#ece9d8]' : isAiLab ? 'min-h-screen bg-[#f8f9fa]' : 'app-ui min-h-screen bg-(--soft-ground) flex flex-col text-slate-900 antialiased font-sans'}>
    <ToastContainer />
    <PopupAnnouncements />
    {!isAiLab && <ChatWidget />}
    <IssueReportModal />
    {!isFullLab && !isLogin && !isQuiz && <Navbar prepareTab={prepareTab} />}
    <main data-page-content data-staff={/^\/(teacher|admin)(\/|$)/.test(pathname) || undefined} className={isFullLab ? '' : `flex-1 ${hasTabBar ? 'has-tab-bar' : ''}`}>
      <AppErrorBoundary resetKey={pathname}>
        <Suspense fallback={<PageLoading />}><Outlet /></Suspense>
      </AppErrorBoundary>
    </main>
  </div>;
};

/** The routes, drawn one step behind the address so that the page being left can be animated out. */
const Pages: React.FC<{ children: React.ReactNode }> = ({ children }) => <Routes location={usePageMotion()}>{children}</Routes>;

export const App: React.FC = () => {
  const { initAuth } = useAuthStore();
  const userId = useAuthStore((state) => state.user?.id);
  const loadFeatures = useFeatureStore((state) => state.load);

  useEffect(watchExits, []);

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
    <AppErrorBoundary>
      <BrowserRouter>
      <PresenceTracker />
      <PageTitleHandler />
      <Pages>
          <Route element={<AppFrame />}>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route element={<RequireLogin />}>
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/network-lab" element={<RouterSimPage />} />
              <Route path="/ai-lab" element={<AiColabPage />} />
              <Route element={<FeatureRoute feature="tools" />}>
                <Route path="/tools" element={<ToolsPage />} />
                <Route path="/tools/ttdpt" element={<TtdptToolsPage />} />
              </Route>
              {/* Learning pages: students & teachers use them daily; administrators can also inspect them when verifying issue reports. */}
              <Route element={<RoleRoute allowedRoles={['STUDENT', 'TEACHER', 'ADMIN']} roleLabel="học viên, giáo viên và quản trị viên" />}>
                <Route path="/courses" element={<CourseListPage />} />
                <Route path="/courses/:subjectId" element={<CourseDetailPage />} />
                <Route path="/courses/:subjectId/lessons/:lessonId" element={<LessonPlayerPage />} />
                <Route element={<StudentPracticeGuard />}>
                  <Route path="/practice" element={<QuizListPage />} />
                  <Route path="/review-bank" element={<ReviewBankPage />} />
                  <Route path="/review-bank/:subjectId" element={<WrongQuestionsPage />} />
                  <Route path="/practice/wrong/:subjectId" element={<WrongQuestionsPage />} />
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
            <Route element={<RoleRoute allowedRoles={['TEACHER', 'ADMIN']} roleLabel="giáo viên và quản trị viên" />}>
              <Route path="/teacher/quizzes/:quizId/preview" element={<QuizPreviewPage />} />
            </Route>
            <Route element={<RoleRoute allowedRoles={['TEACHER']} roleLabel="giáo viên" />}>
              <Route path="/teacher" element={<TeacherDashboardPage />} />
              <Route path="/teacher/subjects" element={<SubjectManagementPage />} />
              <Route path="/teacher/classes" element={<ClassListPage />} />
              <Route path="/teacher/classes/:classId" element={<ClassDetailPage />} />
              <Route path="/teacher/answer-access" element={<AnswerAccessPage />} />
              <Route path="/teacher/quizzes/new" element={<QuizEditorPage />} />
              <Route path="/teacher/quizzes/:id/edit" element={<QuizEditorPage />} />
              <Route path="/teacher/answer-suggestions" element={<SuggestionReviewPage />} />
            </Route>
            <Route element={<RoleRoute allowedRoles={['ADMIN']} roleLabel="quản trị viên" />}>
              <Route path="/admin/analytics" element={<AdminCenterPage />} />
              {/* Old link: backup now lives as a tab inside the admin center. */}
              <Route path="/settings/backup" element={<Navigate to="/admin/analytics?tab=backup" replace />} />
            </Route>
            <Route path="*" element={<RootRedirect />} />
          </Route>
      </Pages>
    </BrowserRouter>
    </AppErrorBoundary>
  );
};

export default App;
