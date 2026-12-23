import './profile.css';
import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

import { apiClient } from '../../../shared/api/client';
import { useAuthStore } from '../../../shared/stores/authStore';
import { toast } from '../../../shared/stores/toastStore';
import { BannerPicker } from '../../banners/BannerPicker';
import { ActivityHeatmap, ActivityDay } from '../components/ActivityHeatmap';
import {
  UserRound, ChartNoAxesColumn, Image, ShieldCheck, Camera, KeyRound, Check,
  RotateCcw, BookOpen, Award, Clock, TrendingUp, Palette, ChevronDown, Upload,
} from 'lucide-react';

// Save the illustration with the account, just like an uploaded photo.
const illustrations = import.meta.glob<string>('../avatars/*.svg', { query: '?raw', import: 'default', eager: true });
const AVATARS = Object.keys(illustrations).sort().map((key) => 'data:image/svg+xml;base64,' + btoa(illustrations[key]));

const PRESET_AVATARS = [
  'https://api.dicebear.com/7.x/bottts/svg?seed=student1&backgroundColor=b6e3f4',
  'https://api.dicebear.com/7.x/bottts/svg?seed=lwent_robot&backgroundColor=c0aede',
  'https://api.dicebear.com/7.x/bottts/svg?seed=super_quiz&backgroundColor=d1d4f9',
  'https://api.dicebear.com/7.x/bottts/svg?seed=scholar&backgroundColor=ffd5dc',
  'https://api.dicebear.com/7.x/bottts/svg?seed=coder_cat&backgroundColor=ffdfbf',
  'https://api.dicebear.com/7.x/adventurer/svg?seed=Felix&backgroundColor=b6e3f4',
  'https://api.dicebear.com/7.x/adventurer/svg?seed=Aneka&backgroundColor=c0aede',
  'https://api.dicebear.com/7.x/adventurer/svg?seed=Milo&backgroundColor=d1d4f9',
  'https://api.dicebear.com/7.x/adventurer/svg?seed=Oliver&backgroundColor=ffd5dc',
  'https://api.dicebear.com/7.x/adventurer/svg?seed=Luna&backgroundColor=ffdfbf',
];

/** The avatar travels with the account on every sign-in, so only a small square of it is kept. */
async function shrinkPicture(file: File, size = 256): Promise<string> {
  const picture = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = Math.min(size, picture.width, picture.height);
  const side = Math.min(picture.width, picture.height);
  const paint = canvas.getContext('2d')!;
  // JPEG has no transparency; without this a see-through background turns black.
  paint.fillStyle = '#fff';
  paint.fillRect(0, 0, canvas.width, canvas.height);
  paint.drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  picture.close();
  return canvas.toDataURL('image/jpeg', 0.85);
}

export const ProfilePage: React.FC = () => {
  const { user, setAuth, token, refreshToken } = useAuthStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [params, setParams] = useSearchParams();
  const tabs = [
    { id: 'profile', label: 'Hồ sơ', icon: UserRound },
    { id: 'stats', label: 'Tiến độ', icon: ChartNoAxesColumn },
    ...(user?.role === 'STUDENT' ? [{ id: 'banner', label: 'Khung chào', icon: Image }] : []),
    { id: 'security', label: 'Bảo mật', icon: ShieldCheck },
  ];
  const activeTab = tabs.find((tab) => tab.id === params.get('tab'))?.id ?? 'profile';
  const [panel, setPanel] = useState(activeTab);
  const tabsRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const nav = tabsRef.current;
    const choice = nav?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (!nav || !choice) return;
    const place = () => {
      nav.style.setProperty('--tab-x', choice.offsetLeft + 'px');
      nav.style.setProperty('--tab-width', choice.offsetWidth + 'px');
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(nav);
    for (const button of nav.children) observer.observe(button);
    return () => observer.disconnect();
  }, [activeTab]);

  const direction = Math.sign(tabs.findIndex(t => t.id === activeTab) - tabs.findIndex(t => t.id === panel));
  useLayoutEffect(() => {
    const content = panelRef.current;
    if (!content || !direction) return;
    const motion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // A shorter tab would otherwise clamp scrollY and move the tabs under the pointer.
    const top = content.getBoundingClientRect().top;
    content.style.minHeight = window.scrollY > 0 && top > 0 ? `max(0px, 100dvh - ${top}px - 32px)` : '';
    const distance = direction * 16;
    content.style.setProperty('--panel-from', distance + 'px');
    const leave = content.animate(
      [{ opacity: 1, translate: '0' }, { opacity: 0, translate: -distance + 'px' }],
      { duration: motion ? 105 : 0, easing: 'ease-in', fill: 'forwards' },
    );
    leave.onfinish = () => setPanel(activeTab);
    return () => { leave.onfinish = null; leave.cancel(); };
  }, [activeTab, direction]);

  // Profile edit states
  const [draftName, setFullName] = useState<string>();
  const fullName = draftName ?? user?.full_name ?? '';
  const [draftAvatar, setAvatarUrl] = useState<string>();
  const avatarUrl = draftAvatar ?? user?.avatar_url ?? '';
  const [moreAvatars, setMoreAvatars] = useState(false);
  const [customAvatarInput, setCustomAvatarInput] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Change password states
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Stats and Heatmap states
  const [stats, setStats] = useState<any>(null);
  const [heatmapActivities, setHeatmapActivities] = useState<ActivityDay[]>([]);
  const [loadingStats, setLoadingStats] = useState(true);

  useEffect(() => {
    if (activeTab !== 'stats' || !loadingStats) return;
    let active = true;
    void Promise.all([
      apiClient.get('/stats/student/dashboard').catch(() => ({ data: null })),
      apiClient.get('/users/activity-heatmap').catch(() => ({ data: null })),
    ]).then(([dashboard, heatmap]) => {
      if (!active) return;
      setStats(dashboard.data);
      setHeatmapActivities(heatmap.data?.activities ?? []);
      setLoadingStats(false);
    });
    return () => { active = false; };
  }, [activeTab, loadingStats]);

  // Update profile
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      toast.error('Họ và tên không được để trống');
      return;
    }

    setSavingProfile(true);
    try {
      const res = await apiClient.patch('/users/profile', {
        full_name: fullName.trim(),
        avatar_url: avatarUrl,
      });

      if (user && token && refreshToken) {
        setAuth(res.data, token, refreshToken);
        setFullName(undefined);
        setAvatarUrl(undefined);
      }
      toast.success('Đã lưu thay đổi hồ sơ.');
    } catch (err: any) {
      toast.error(err.response?.data?.detail?.error?.message || 'Không thể lưu thay đổi');
    } finally {
      setSavingProfile(false);
    }
  };

  // Change password
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      toast.error('Vui lòng nhập mật khẩu hiện tại');
      return;
    }
    if (newPassword.length < 6) {
      toast.error('Mật khẩu mới phải từ 6 ký tự trở lên');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('Mật khẩu xác nhận không khớp');
      return;
    }

    setSavingPassword(true);
    try {
      await apiClient.post('/users/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      toast.success('Đổi mật khẩu thành công!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      toast.error(err.response?.data?.detail?.error?.message || 'Không thể đổi mật khẩu');
    } finally {
      setSavingPassword(false);
    }
  };

  // Handle local image file upload (convert to Base64)
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    if (!file.type.startsWith('image/')) {
      toast.error('Vui lòng chọn tệp hình ảnh hợp lệ');
      return;
    }

    if (file.size > 15 * 1024 * 1024) {
      toast.error('Kích thước ảnh tối đa là 15MB');
      return;
    }

    shrinkPicture(file)
      .then((picture) => {
        setAvatarUrl(picture);
        if (activeTab !== 'profile') setParams({ tab: 'profile' }, { replace: true });
        toast.info('Đã chọn ảnh đại diện mới. Bấm "Lưu thay đổi" để áp dụng!');
      })
      .catch(() => toast.error('Không đọc được ảnh này. Hãy chọn ảnh khác.'));
  };

  const displayName = fullName.trim() || user?.full_name || 'Người dùng';
  const editPhoto = () => fileInputRef.current?.click();
  const passwordForm = (
    <form onSubmit={handleChangePassword} className="account-form" aria-labelledby="security-title">
      <h2 id="security-title"><KeyRound /> Mật khẩu và bảo mật</h2>
      <label>Mật khẩu hiện tại
        <input type="password" autoComplete="current-password" required placeholder="••••••••"
          value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} />
      </label>
      <label>Mật khẩu mới
        <input type="password" autoComplete="new-password" required minLength={6} placeholder="Ít nhất 6 ký tự"
          value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
      </label>
      <label>Xác nhận mật khẩu
        <input type="password" autoComplete="new-password" required placeholder="Nhập lại mật khẩu mới"
          value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
      </label>
      <button type="submit" disabled={savingPassword} className="account-action secondary">
        <ShieldCheck />{savingPassword ? 'Đang cập nhật…' : 'Đổi mật khẩu'}
      </button>
    </form>
  );

  const avatarChoice = (url: string, index: number) => (
    <button key={url} type="button" className="avatar-choice" aria-label={'Ảnh đại diện ' + (index + 1)}
      aria-pressed={avatarUrl === url} disabled={savingProfile} onClick={() => setAvatarUrl(url)}>
      <img src={url} alt="" />
    </button>
  );

  return (
    <div className="account-sheet">
      <header className="account-header">
        <div className="account-identity">
          <div className="account-photo">
            {avatarUrl ? <img src={avatarUrl} alt="" /> : <span>{displayName.charAt(0).toUpperCase()}</span>}
            <button type="button" aria-label="Tải ảnh đại diện mới" disabled={savingProfile} onClick={editPhoto}>
              <Camera />
            </button>
            <input type="file" ref={fileInputRef} onChange={handleFileChange} accept="image/*" hidden />
          </div>
          <div className="min-w-0">
            <h1>{displayName}</h1>
            <span>{user?.email}</span>
          </div>
        </div>
        <nav ref={tabsRef} aria-label="Mục hồ sơ" className="account-tabs">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" aria-pressed={activeTab === id}
              onClick={() => { if (activeTab !== id) setParams({ tab: id }, { replace: true, preventScrollReset: true }); }}>
              <Icon />{label}
            </button>
          ))}
        </nav>
      </header>

      <div ref={panelRef} className="account-panel" inert={panel !== activeTab}>
        <div key={panel} className="account-pane">
          {panel === 'profile' && (
            <div className="account-columns">
              <div className="account-info">
                <form id="profile-info" onSubmit={handleSaveProfile} className="account-form" aria-labelledby="account-title">
                  <h2 id="account-title"><UserRound /> Thông tin tài khoản</h2>
                  <label>Họ và tên hiển thị
                    <input type="text" autoComplete="name" required value={fullName} disabled={savingProfile}
                      onChange={(e) => setFullName(e.target.value)} />
                  </label>
                  <label>Email đăng nhập
                    <input type="email" autoComplete="username" readOnly value={user?.email || ''} />
                  </label>
                </form>
                <section className="account-avatars" aria-labelledby="avatar-title">
                  <div className="avatar-bar">
                    <h2 id="avatar-title"><Palette /> Ảnh đại diện</h2>
                    <button type="button" className="account-action secondary" disabled={savingProfile} onClick={editPhoto}>
                      <Upload /> Tải lên
                    </button>
                  </div>
                  <div className="avatar-list">{AVATARS.map(avatarChoice)}</div>
                  <div id="avatar-extras" hidden={!moreAvatars}>
                    {moreAvatars && <>
                      <div className="avatar-list extra">
                        {PRESET_AVATARS.map((url, i) => avatarChoice(url, i + AVATARS.length))}
                      </div>
                      <form className="avatar-link" onSubmit={(e) => {
                        e.preventDefault();
                        setAvatarUrl(customAvatarInput.trim());
                        setCustomAvatarInput('');
                      }}>
                        <input type="url" aria-label="Đường dẫn ảnh" placeholder="Dán đường dẫn ảnh…" required
                          value={customAvatarInput} onChange={(e) => setCustomAvatarInput(e.target.value)} />
                        <button type="submit" className="account-action secondary" disabled={savingProfile}>Dùng ảnh</button>
                        {avatarUrl && <button type="button" className="text-rose-700 text-sm font-semibold" disabled={savingProfile}
                          onClick={() => setAvatarUrl('')}>Xóa ảnh, dùng chữ cái đầu</button>}
                      </form>
                    </>}
                  </div>
                </section>
                <div className="avatar-options">
                  <button type="button" aria-expanded={moreAvatars} aria-controls="avatar-extras"
                    onClick={() => setMoreAvatars(!moreAvatars)}>
                    {moreAvatars ? 'Thu gọn' : 'Thêm lựa chọn'} <ChevronDown />
                  </button>
                  <button type="submit" form="profile-info" disabled={savingProfile} className="account-action">
                    <Check />{savingProfile ? 'Đang lưu…' : 'Lưu thay đổi'}
                  </button>
                </div>
              </div>
              {passwordForm}
            </div>
          )}
          {panel === 'security' && <div className="account-security">{passwordForm}</div>}

          {panel === 'stats' && loadingStats && (
            <div className="skeleton h-60 rounded-3xl" role="status"><span className="sr-only">Đang tải tiến độ…</span></div>
          )}
          {panel === 'stats' && !loadingStats && (
            <div className="space-y-8">
              {/* BẢNG HOẠT ĐỘNG KIỂU GITHUB (ACTIVITY HEATMAP) */}
              <ActivityHeatmap activities={heatmapActivities} />

              {/* 4 Thẻ thống kê tổng quan */}
              <div className="grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-xs">
                  <div className="flex items-center justify-between text-slate-500 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">Lượt thi đã làm</span>
                    <RotateCcw className="w-4 h-4 text-blue-500" />
                  </div>
                  <div className="text-3xl font-black text-slate-900">{stats?.total_attempts ?? 0}</div>
                  <span className="text-xs text-slate-400 mt-1 block">Tổng số lần nộp bài</span>
                </div>

                <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-xs">
                  <div className="flex items-center justify-between text-slate-500 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">Đề thi đã học</span>
                    <BookOpen className="w-4 h-4 text-emerald-500" />
                  </div>
                  <div className="text-3xl font-black text-slate-900">{stats?.unique_quizzes_completed ?? 0}</div>
                  <span className="text-xs text-slate-400 mt-1 block">Chủ đề / đề khác nhau</span>
                </div>

                <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-xs">
                  <div className="flex items-center justify-between text-slate-500 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">Điểm trung bình</span>
                    <Award className="w-4 h-4 text-amber-500" />
                  </div>
                  <div className="text-3xl font-black text-slate-900">{stats?.average_percentage ?? 0}%</div>
                  <span className="text-xs text-slate-400 mt-1 block">Tỷ lệ trả lời chính xác</span>
                </div>

                <div className="bg-white p-6 rounded-3xl border border-slate-200/90 shadow-xs">
                  <div className="flex items-center justify-between text-slate-500 mb-2">
                    <span className="text-xs font-bold uppercase tracking-wider">Thời gian học</span>
                    <Clock className="w-4 h-4 text-purple-500" />
                  </div>
                  <div className="text-3xl font-black text-slate-900">
                    {Math.round((stats?.total_study_time_seconds ?? 0) / 60)}{' '}
                    <span className="text-lg font-bold text-slate-500">phút</span>
                  </div>
                  <span className="text-xs text-slate-400 mt-1 block">Tích lũy thời gian làm bài</span>
                </div>
              </div>

              {/* Lịch sử các lần làm bài gần đây */}
              <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xs p-6 sm:p-8 space-y-4">
                <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-blue-600" />
                  Lịch sử các lần làm bài gần đây
                </h2>

                {!stats?.recent_history?.length ? (
                  <div className="text-center py-12 text-slate-400 text-sm">
                    {stats ? 'Bạn chưa làm bài trắc nghiệm nào. Hãy bắt đầu ngay!' : 'Chưa tải được lịch sử làm bài.'}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-400 text-xs font-semibold uppercase tracking-wider">
                          <th className="py-3 px-4">Tên bài kiểm tra</th>
                          <th className="py-3 px-4">Điểm số</th>
                          <th className="py-3 px-4">Tỷ lệ</th>
                          <th className="py-3 px-4">Thời gian</th>
                          <th className="py-3 px-4 text-right">Chi tiết</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {stats?.recent_history?.map((item: any) => (
                          <tr key={item.attempt_id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="py-3.5 px-4 font-semibold text-slate-900">{item.quiz_title}</td>
                            <td className="py-3.5 px-4 font-bold text-slate-800">
                              {item.score} / {item.max_score}
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                  item.percentage >= 70
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : item.percentage >= 50
                                    ? 'bg-amber-50 text-amber-700'
                                    : 'bg-rose-50 text-rose-700'
                                }`}
                              >
                                {item.percentage}%
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-slate-500 font-mono text-xs">
                              {item.duration_seconds}s
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <Link
                                to={`/results/${item.attempt_id}`}
                                state={{ returnTo: '/profile?tab=stats' }}
                                className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-800 font-semibold text-xs"
                              >
                                Xem bài &rarr;
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {panel === 'banner' && <BannerPicker />}
        </div>
      </div>
    </div>
  );
};
