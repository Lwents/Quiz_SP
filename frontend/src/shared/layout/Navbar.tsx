import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { Logo } from '../components/Logo';
import { NotificationInbox } from './NotificationInbox';
import { apiClient } from '../api/client';
import { homePath } from '../auth/homePath';
import { morphTransition } from '../motion/morph';
import { LEARNER_TOOLS_LINK_ENABLED } from './menuFlags';
import {
  BookOpen,
  LogOut,
  Layers,
  GraduationCap,
  UserRound,
  BarChart3,
  Inbox,
  Menu,
  Wrench,
  X,
  CalendarClock,
  Users,
} from 'lucide-react';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const accountButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { setMobileMenuOpen(false); setAccountOpen(false); }, [location.pathname]);
  useEffect(() => {
    if (!accountOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!accountRef.current?.contains(event.target as Node)) setAccountOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setAccountOpen(false); accountButtonRef.current?.focus(); }
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', escape); };
  }, [accountOpen]);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // Guard navigation when user is taking a quiz
  const isInQuiz = location.pathname.startsWith('/practice/') && location.pathname !== '/practice';
  const [showQuizLeaveModal, setShowQuizLeaveModal] = useState(false);
  const [pendingNav, setPendingNav] = useState<string>('');

  const isTeacher = user?.role === 'TEACHER';
  const isAdmin = user?.role === 'ADMIN';
  const home = homePath(user?.role);
  // The teacher menu is longer, so it needs a wider screen before it fits on one line.
  const wideNav = isTeacher
    ? 'xl:static xl:flex xl:max-h-none xl:flex-row xl:items-center xl:overflow-visible xl:border-0 xl:bg-transparent xl:p-0 xl:shadow-none'
    : 'md:static md:flex md:max-h-none md:flex-row md:items-center md:overflow-visible md:border-0 md:bg-transparent md:p-0 md:shadow-none';

  const handleGuardedNav = (e: React.MouseEvent, targetPath: string) => {
    if (isInQuiz) {
      e.preventDefault();
      setPendingNav(targetPath);
      setShowQuizLeaveModal(true);
    }
  };

  const handleConfirmLeave = () => {
    setShowQuizLeaveModal(false);
    if (pendingNav) {
      navigate(pendingNav);
    }
  };

  const handleConfirmLogout = async () => {
    setShowLogoutConfirm(false);
    try { await apiClient.post('/auth/logout'); } catch { /* Clear the local session even if it has already expired. */ }
    await morphTransition({
      from: document.querySelector('[data-nav-shell]'),
      to: () => document.querySelector('.lwent-login-card'),
      swap: () => { logout(); navigate('/login'); },
      ready: () => !!document.querySelector('.lwent-login-card'),
    });
  };

  return (
    <>
      <header className="sticky top-0 z-40 h-16 bg-(--soft-ground) px-2 py-1.5 sm:px-6 lg:px-8">
        <div data-nav-shell className="soft-raised mx-auto flex h-full max-w-7xl items-center justify-between rounded-full px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-4 lg:gap-8">
            <Link data-reveal
              to={home}
              onClick={(e) => handleGuardedNav(e, home)}
              className="hover:opacity-90 transition-opacity"
            >
              <span className="hidden sm:block"><Logo size="md" showSubtitle={true} /></span>
              <span className="sm:hidden"><Logo size="sm" showSubtitle={false} /></span>
            </Link>

            <nav id="main-navigation" data-reveal="children" aria-label="Điều hướng chính"
              onClick={(event) => { if ((event.target as HTMLElement).closest('a')) setMobileMenuOpen(false); }}
              className={`${mobileMenuOpen ? 'flex' : 'hidden'} absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] flex-col gap-1 overflow-y-auto border-b border-slate-200 bg-white p-3 text-sm font-medium shadow-lg ${wideNav}`}>
              {isAdmin ? (
                /* Quản trị viên chỉ lo tài khoản và hệ thống */
                <Link
                  to="/admin/analytics"
                  onClick={(e) => handleGuardedNav(e, '/admin/analytics')}
                  className={`px-3.5 py-2 rounded-full transition-colors flex items-center gap-2 ${
                    location.pathname.startsWith('/admin/analytics')
                      ? 'text-blue-600 bg-blue-50 font-semibold'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <BarChart3 className="w-4 h-4" />
                  Quản trị hệ thống
                </Link>
              ) : isTeacher ? (
                /* Giáo viên lo nội dung môn, lớp và đề */
                <>
                  <Link
                    to="/teacher"
                    onClick={(e) => handleGuardedNav(e, '/teacher')}
                    className={`px-3.5 py-2 rounded-full transition-colors flex items-center gap-2 ${
                      location.pathname === '/teacher' || location.pathname.startsWith('/teacher/quizzes')
                        ? 'text-blue-600 bg-blue-50 font-semibold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <BookOpen className="w-4 h-4" />
                    Quản lý đề thi
                  </Link>

                  <Link
                    to="/teacher/subjects"
                    onClick={(e) => handleGuardedNav(e, '/teacher/subjects')}
                    className={`px-3.5 py-2 rounded-full transition-colors flex items-center gap-2 ${
                      location.pathname.startsWith('/teacher/subjects')
                        ? 'text-blue-600 bg-blue-50 font-semibold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Layers className="w-4 h-4" />
                    Môn học & Chủ đề
                  </Link>

                  <Link
                    to="/teacher/classes"
                    onClick={(e) => handleGuardedNav(e, '/teacher/classes')}
                    className={`px-3.5 py-2 rounded-full transition-colors flex items-center gap-2 ${
                      location.pathname.startsWith('/teacher/classes')
                        ? 'text-blue-600 bg-blue-50 font-semibold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    Lớp học
                  </Link>

                  <Link
                    to="/teacher/answer-suggestions"
                    onClick={(e) => handleGuardedNav(e, '/teacher/answer-suggestions')}
                    className={`px-3.5 py-2 rounded-full transition-colors flex items-center gap-2 ${
                      location.pathname.startsWith('/teacher/answer-suggestions')
                        ? 'text-blue-600 bg-blue-50 font-semibold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <Inbox className="w-4 h-4" />
                    Đáp án đề xuất
                  </Link>
                </>
              ) : (
                /* Menu học tập dành riêng cho STUDENT & Khách */
                <>
                  <Link
                    to="/courses"
                    onClick={(e) => handleGuardedNav(e, '/courses')}
                    className={`px-3.5 py-2 rounded-full transition-colors flex items-center gap-2 ${
                      location.pathname.startsWith('/courses')
                        ? 'text-blue-600 bg-blue-50 font-semibold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <GraduationCap className="w-4 h-4" />
                    Khóa học
                  </Link>

                  <Link
                    to="/practice"
                    onClick={(e) => handleGuardedNav(e, '/practice')}
                    className={`px-3.5 py-2 rounded-full transition-colors flex items-center gap-2 ${
                      location.pathname.startsWith('/practice')
                        ? 'text-blue-600 bg-blue-50 font-semibold'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <BookOpen className="w-4 h-4" />
                    Luyện tập
                  </Link>

                  {user && (
                    <Link
                      to="/classes"
                      onClick={(e) => handleGuardedNav(e, '/classes')}
                      className={`px-3.5 py-2 rounded-full transition-colors flex items-center gap-2 ${
                        location.pathname.startsWith('/classes')
                          ? 'text-blue-600 bg-blue-50 font-semibold'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      <Users className="w-4 h-4" />
                      Lớp của tôi
                    </Link>
                  )}

                  {user?.role === 'STUDENT' && LEARNER_TOOLS_LINK_ENABLED && (
                    <Link
                      to="/tools"
                      onClick={(event) => handleGuardedNav(event, '/tools')}
                      className={`px-3.5 py-2 rounded-full transition-colors flex items-center gap-2 ${
                        location.pathname.startsWith('/tools')
                          ? 'text-blue-600 bg-blue-50 font-semibold'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      <Wrench className="w-4 h-4" />
                      Công cụ
                    </Link>
                  )}

                  {user && (
                    <Link
                      to="/exam-schedule"
                      onClick={(e) => handleGuardedNav(e, '/exam-schedule')}
                      className={`px-3.5 py-2 rounded-full transition-colors flex items-center gap-2 ${
                        location.pathname.startsWith('/exam-schedule')
                          ? 'text-blue-600 bg-blue-50 font-semibold'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      <CalendarClock className="w-4 h-4" />
                      Lịch thi
                    </Link>
                  )}

                </>
              )}
              {!user && <Link to="/register" className="rounded-lg px-3.5 py-3 text-blue-700 md:hidden">Đăng ký tài khoản</Link>}
            </nav>
          </div>

          <div data-reveal="children" className="flex shrink-0 items-center gap-1 sm:gap-4">
            {user ? (
              <div className="flex items-center gap-1 sm:gap-3">
                <NotificationInbox />
                <div ref={accountRef} className="relative">
                <button
                  type="button" ref={accountButtonRef}
                  aria-label="Mở menu tài khoản" aria-expanded={accountOpen} aria-controls="account-dropdown"
                  onClick={() => setAccountOpen((open) => !open)}
                  className="flex items-center gap-2.5 p-1 -m-1 rounded-xl hover:bg-slate-100 transition group cursor-pointer"
                  title="Menu tài khoản"
                >
                  <div className="hidden sm:flex flex-col text-right">
                    <span className="text-sm font-semibold text-slate-800 group-hover:text-blue-600 transition-colors">
                      {user.full_name}
                    </span>
                    <span className="text-xs text-slate-500 font-medium">
                      {user.role === 'ADMIN' ? 'Quản trị viên' : user.role === 'TEACHER' ? 'Giáo viên' : 'Sinh viên'}
                    </span>
                  </div>
                  <div className="w-9 h-9 rounded-full overflow-hidden border border-slate-200 shadow-2xs bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-sm shrink-0 group-hover:ring-2 group-hover:ring-blue-500/30 transition">
                    {user.avatar_url ? (
                      <img src={user.avatar_url} alt={user.full_name} className="w-full h-full object-cover" />
                    ) : (
                      <span>{user.full_name ? user.full_name.charAt(0).toUpperCase() : 'U'}</span>
                    )}
                  </div>
                </button>
                {accountOpen && <div id="account-dropdown" className="animate-in fade-in zoom-in-95 duration-150 origin-top-right absolute right-0 top-full mt-3 w-60 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                  <div className="border-b border-slate-100 px-3 py-2 text-sm"><p className="font-semibold truncate">{user.full_name}</p><p className="truncate text-xs text-slate-500">{user.email}</p></div>
                  <Link to="/profile" onClick={(event) => { setAccountOpen(false); handleGuardedNav(event, '/profile'); }} className="flex items-center gap-2 rounded-lg px-3 py-3 text-sm text-slate-700 hover:bg-slate-50"><UserRound className="h-4 w-4" />Hồ sơ & cài đặt</Link>
                  {user.role === 'STUDENT' && <Link to="/dashboard" onClick={(event) => { setAccountOpen(false); handleGuardedNav(event, '/dashboard'); }} className="flex items-center gap-2 rounded-lg px-3 py-3 text-sm text-slate-700 hover:bg-slate-50"><BarChart3 className="h-4 w-4" />Lịch sử làm bài</Link>}
                  {isAdmin && <Link to="/tools/ttdpt" onClick={(event) => { setAccountOpen(false); handleGuardedNav(event, '/tools/ttdpt'); }} className="flex items-center gap-2 rounded-lg px-3 py-3 text-sm text-slate-700 hover:bg-slate-50"><Wrench className="h-4 w-4" />Công cụ TTDPT</Link>}
                  <button type="button" onClick={() => { setAccountOpen(false); setShowLogoutConfirm(true); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-3 text-sm text-red-600 hover:bg-red-50"><LogOut className="h-4 w-4" />Đăng xuất</button>
                </div>}
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="px-2 sm:px-4 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition"
                >
                  Đăng nhập
                </Link>
                <Link
                  to="/register"
                  className="hidden sm:inline-flex px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-xs transition"
                >
                  Đăng ký
                </Link>
              </div>
            )}
            <button type="button" aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'} aria-expanded={mobileMenuOpen} aria-controls="main-navigation"
              onClick={() => setMobileMenuOpen((open) => !open)} className={`flex h-11 w-11 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 ${isTeacher ? 'xl:hidden' : 'md:hidden'}`}>
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Leaving Quiz Confirmation Modal */}
      {showQuizLeaveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto w-full p-6 shadow-xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
              <BookOpen className="w-6 h-6" />
            </div>

            <div className="text-center">
              <h3 className="text-lg font-bold text-slate-900">Rời khỏi phòng thi?</h3>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                Bạn đang trong thời gian làm bài thi. Toàn bộ câu trả lời đã được hệ thống lưu lại an toàn.
                <br />
                <strong className="text-amber-600">Lưu ý quan trọng:</strong> Thời gian làm bài vẫn <span className="font-semibold text-rose-600 underline">tiếp tục đếm ngược và KHÔNG tạm dừng</span>. Bạn cần quay lại làm tiếp trước khi hết giờ!
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowQuizLeaveModal(false)}
                className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition cursor-pointer"
              >
                Ở lại làm tiếp
              </button>
              <button
                type="button"
                onClick={handleConfirmLeave}
                className="w-full py-2.5 px-4 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-xl text-sm transition shadow-xs cursor-pointer"
              >
                Rời phòng thi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Logout Confirmation Modal */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto w-full p-6 shadow-xl border border-slate-200 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
              <LogOut className="w-6 h-6" />
            </div>

            <div className="text-center">
              <h3 className="text-lg font-bold text-slate-900">Xác nhận đăng xuất</h3>
              <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                {isInQuiz ? (
                  <>
                    Bạn đang làm bài thi. Bài làm của bạn đã được lưu tạm. Bạn có chắc chắn muốn đăng xuất tài khoản{' '}
                    <strong className="text-slate-800">{user?.full_name}</strong> không?
                  </>
                ) : (
                  <>
                    Bạn có chắc chắn muốn đăng xuất khỏi tài khoản{' '}
                    <strong className="text-slate-800">{user?.full_name}</strong> không?
                  </>
                )}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => setShowLogoutConfirm(false)}
                className="w-full py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-sm transition cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleConfirmLogout}
                className="w-full py-2.5 px-4 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-xl text-sm transition shadow-xs cursor-pointer"
              >
                Đăng xuất
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
