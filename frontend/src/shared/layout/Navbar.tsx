import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { useFeatureStore } from '../stores/featureStore';
import { useIssueReportStore } from '../stores/issueReportStore';
import { Logo } from '../components/Logo';
import './navbar.css';
import { NotificationInbox } from './NotificationInbox';
import { apiClient } from '../api/client';
import { homePath } from '../auth/homePath';
import { morphTransition } from '../motion/morph';
import { navItems, studentTabs } from './navItems';
import { StudentTabBar } from './StudentTabBar';
import {
  BookOpen,
  BookmarkCheck,
  Flag,
  LogOut,
  UserRound,
  BarChart3,
  Menu,
  Wrench,
  X,
} from 'lucide-react';

export const Navbar: React.FC<{ prepareTab: (path: string) => void }> = ({ prepareTab }) => {
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [menu, setMenu] = useState<{ page: typeof location; name: 'account' | 'navigation' } | null>(null);
  const activeMenu = menu?.page === location ? menu.name : null;
  const accountOpen = activeMenu === 'account';
  const mobileMenuOpen = activeMenu === 'navigation';
  const accountRef = useRef<HTMLDivElement>(null);
  const accountButtonRef = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const navButtonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!activeMenu) return;
    const panel = activeMenu === 'account' ? accountRef.current : navRef.current;
    const trigger = activeMenu === 'account' ? accountButtonRef.current : navButtonRef.current;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel?.contains(target) && !trigger?.contains(target)) setMenu(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setMenu(null); trigger?.focus(); }
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', escape); };
  }, [activeMenu]);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // Guard navigation when user is taking a quiz
  const isInQuiz = location.pathname.startsWith('/practice/') && location.pathname !== '/practice';
  const [showQuizLeaveModal, setShowQuizLeaveModal] = useState(false);
  const [pendingNav, setPendingNav] = useState<string>('');

  const isTeacher = user?.role === 'TEACHER';
  const isAdmin = user?.role === 'ADMIN';
  const isStudent = user?.role === 'STUDENT';
  const home = homePath(user?.role);
  const features = useFeatureStore((state) => state.features);
  const items = navItems(user?.role, features);
  const pillRef = useRef<HTMLSpanElement>(null);
  // The pill behind the current page slides to the next one.
  useLayoutEffect(() => {
    const nav = navRef.current;
    const pill = pillRef.current;
    if (!nav || !pill) return;
    const place = () => {
      const current = nav.querySelector<HTMLElement>('[aria-current]');
      pill.style.opacity = current ? '1' : '0';
      if (current) { pill.style.width = `${current.offsetWidth}px`; pill.style.transform = `translate(${current.offsetLeft}px, 0)`; }
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [location.pathname, location.search, user?.role, features]);
  const longMenu = isTeacher || isAdmin;
  const wideNav = longMenu
    ? 'xl:visible xl:opacity-100 xl:translate-y-0 xl:relative xl:inset-auto xl:flex xl:max-h-none xl:flex-row xl:items-center xl:overflow-visible xl:border-0 xl:bg-transparent xl:p-0 xl:shadow-none'
    : 'md:visible md:opacity-100 md:translate-y-0 md:relative md:inset-auto md:flex md:max-h-none md:flex-row md:items-center md:overflow-visible md:border-0 md:bg-transparent md:p-0 md:shadow-none';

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
      <header data-app-nav className="pointer-events-none sticky top-0 z-40 h-16 px-2 py-1.5 sm:px-6 lg:px-8">
        <div data-nav-shell className="pointer-events-auto mx-auto flex h-full max-w-7xl items-center justify-between rounded-full px-3 sm:px-5">
          <div className="flex min-w-0 items-center gap-4 lg:gap-8">
            <Link data-reveal
              to={home}
              onClick={(e) => handleGuardedNav(e, home)}
              className="lwent-brand inline-flex shrink-0 items-center rounded-xl"
            >
              <Logo />
            </Link>

            <nav ref={navRef} id="main-navigation" data-compact={!longMenu || undefined} data-reveal="children" aria-label="Điều hướng chính"
              onClick={(event) => { if ((event.target as HTMLElement).closest('a')) setMenu(null); }}
              className={`flex ${mobileMenuOpen ? '' : 'invisible opacity-0 -translate-y-2'} absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] flex-col gap-1 overflow-y-auto border-b border-slate-200 bg-white p-3 text-sm font-medium shadow-lg ${wideNav}`}>
              <span ref={pillRef} aria-hidden="true" className={`nav-pill absolute left-0 top-1/2 hidden h-9 -translate-y-1/2 rounded-full bg-blue-50 ${longMenu ? 'xl:block' : 'md:block'}`} />
              {items.map((item) => {
                const active = item.active(location.pathname, location.search);
                return (
                  <Link key={item.to} to={item.to} aria-current={active ? 'page' : undefined}
                    onPointerEnter={() => prepareTab?.(item.to)}
                    onFocus={() => prepareTab?.(item.to)}
                    onClick={(event) => handleGuardedNav(event, item.to)}
                    className={`relative flex items-center gap-2 rounded-full px-3.5 py-2 transition-colors ${active
                      ? `bg-blue-50 font-semibold text-blue-600 ${longMenu ? 'xl:bg-transparent' : 'md:bg-transparent'}`
                      : 'text-slate-600 hover:text-slate-900'}`}>
                    <item.icon className="size-4" />
                    {item.label}
                  </Link>
                );
              })}
              {!user && <Link to="/register" className="rounded-lg px-3.5 py-3 text-blue-700 md:hidden">Đăng ký tài khoản</Link>}
            </nav>
          </div>

          <div data-reveal="children" className="flex shrink-0 items-center gap-1 sm:gap-4">
            {user ? (
              <div className="flex items-center gap-1 sm:gap-3">
                <NotificationInbox />
                <div ref={accountRef} className="relative">
                <button
                  type="button" id="account-trigger" ref={accountButtonRef}
                  aria-label="Mở menu tài khoản" aria-expanded={accountOpen} aria-controls="account-dropdown"
                  onClick={() => setMenu(accountOpen ? null : { page: location, name: 'account' })}
                  className="flex items-center gap-2.5 p-1 -m-1 rounded-xl hover:bg-slate-100 transition group cursor-pointer"
                  title="Menu tài khoản"
                >
                  <div className={`hidden flex-col text-right ${isStudent ? 'lg:flex' : 'sm:flex'}`}>
                    <span className="max-w-44 truncate text-sm font-semibold text-slate-800 group-hover:text-blue-600 transition-colors">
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
                {accountOpen && <div id="account-dropdown" data-return-to="account-trigger" className="animate-in fade-in zoom-in-95 duration-150 origin-top-right absolute right-0 top-full mt-3 w-60 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                  <div className="border-b border-slate-100 px-3 py-2 text-sm"><p className="font-semibold truncate">{user.full_name}</p><p className="truncate text-xs text-slate-500">{user.email}</p></div>
                  <Link to="/profile" onClick={(event) => { setMenu(null); handleGuardedNav(event, '/profile'); }} className="flex items-center gap-2 rounded-lg px-3 py-3 text-sm text-slate-700 hover:bg-slate-50"><UserRound className="h-4 w-4" />Hồ sơ & cài đặt</Link>
                  {user.role === 'STUDENT' && <Link to="/dashboard" onClick={(event) => { setMenu(null); handleGuardedNav(event, '/dashboard'); }} className="flex items-center gap-2 rounded-lg px-3 py-3 text-sm text-slate-700 hover:bg-slate-50"><BarChart3 className="h-4 w-4" />Lịch sử làm bài</Link>}
                  {user.role === 'STUDENT' && <Link to="/review-bank" onClick={(event) => { setMenu(null); handleGuardedNav(event, '/review-bank'); }} className="flex items-center gap-2 rounded-lg px-3 py-3 text-sm text-slate-700 hover:bg-slate-50"><BookmarkCheck className="h-4 w-4" />Ôn câu sai &amp; đã ghim</Link>}
                  {isAdmin && <Link to="/tools/ttdpt" onClick={(event) => { setMenu(null); handleGuardedNav(event, '/tools/ttdpt'); }} className="flex items-center gap-2 rounded-lg px-3 py-3 text-sm text-slate-700 hover:bg-slate-50"><Wrench className="h-4 w-4" />Công cụ TTDPT</Link>}
                  <button type="button" onClick={() => { setMenu(null); useIssueReportStore.getState().openReport(); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-3 text-sm text-slate-700 hover:bg-slate-50"><Flag className="h-4 w-4" />Báo lỗi / Góp ý</button>
                  <button type="button" onClick={() => { setMenu(null); setShowLogoutConfirm(true); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-3 text-sm text-red-600 hover:bg-red-50"><LogOut className="h-4 w-4" />Đăng xuất</button>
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
            <button ref={navButtonRef} type="button" aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'} aria-expanded={mobileMenuOpen} aria-controls="main-navigation"
              onClick={() => setMenu(mobileMenuOpen ? null : { page: location, name: 'navigation' })} className={`flex h-11 w-11 items-center justify-center rounded-lg text-slate-700 hover:bg-slate-100 ${isStudent ? 'hidden' : longMenu ? 'xl:hidden' : 'md:hidden'}`}>
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>
      {isStudent && !isInQuiz && <StudentTabBar prepareTab={prepareTab} items={studentTabs(features)} pathname={location.pathname} />}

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
