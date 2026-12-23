import type { LucideIcon } from 'lucide-react';
import { Activity, LayoutDashboard, Settings2, BookOpen, CalendarClock, GraduationCap, Inbox, Layers, Users, Wrench } from 'lucide-react';
import type { UserRole } from '../types';
import type { FeatureId, LearnerFeatures } from '../stores/featureStore';
import { LEARNER_TOOLS_LINK_ENABLED } from './menuFlags';

export type NavItem = {
  to: string;
  label: string;
  /** Shorter name for the tab bar on phones. */
  short?: string;
  icon: LucideIcon;
  active: (pathname: string, search?: string) => boolean;
  /** Left out while an administrator hides this feature. */
  feature?: FeatureId;
};
const item = (to: string, label: string, icon: LucideIcon, short?: string): NavItem => ({ to, label, icon, short, active: (pathname) => pathname.startsWith(to) });

const TEACHER: NavItem[] = [
  { ...item('/teacher', 'Quản lý đề thi', BookOpen), active: (pathname) => pathname === '/teacher' || pathname.startsWith('/teacher/quizzes') },
  item('/teacher/subjects', 'Môn học & Chủ đề', Layers),
  item('/teacher/classes', 'Lớp học', Users),
  item('/teacher/answer-suggestions', 'Đáp án đề xuất', Inbox),
];
const adminSections = [
  { label: 'Tổng quan', icon: LayoutDashboard, tabs: ['overview'] },
  { label: 'Tài khoản', icon: Users, tabs: ['users', 'no-access'] },
  { label: 'Môn học', icon: GraduationCap, tabs: ['teachers'] },
  { label: 'Hoạt động', icon: Activity, tabs: ['activity', 'active', 'sessions', 'reports'] },
  { label: 'Hệ thống', icon: Settings2, tabs: ['health', 'security', 'features', 'backup', 'notices', 'issues', 'ai', 'email'] },
];
const ADMIN: NavItem[] = adminSections.map(({ label, icon, tabs }) => ({
  label, icon,
  to: '/admin/analytics' + (tabs[0] === 'overview' ? '' : '?tab=' + tabs[0]),
  active: (path, search) => path === '/admin/analytics' && tabs.includes(new URLSearchParams(search).get('tab') || 'overview'),
}));
const STUDENT_TABS: NavItem[] = [
  item('/courses', 'Khóa học', GraduationCap),
  item('/practice', 'Luyện tập', BookOpen),
  { ...item('/classes', 'Lớp của tôi', Users, 'Lớp'), feature: 'classes' },
  { ...item('/exam-schedule', 'Lịch thi', CalendarClock), feature: 'exam_schedule' },
];
const STUDENT: NavItem[] = LEARNER_TOOLS_LINK_ENABLED ? [...STUDENT_TABS, { ...item('/tools', 'Công cụ', Wrench), feature: 'tools' }] : STUDENT_TABS;

const shown = (items: NavItem[], features: LearnerFeatures) => items.filter((entry) => !entry.feature || features[entry.feature]);

/** The main pages of a learner, for the tab bar on phones. */
export const studentTabs = (features: LearnerFeatures): NavItem[] => shown(STUDENT_TABS, features);

export const navItems = (role: UserRole | undefined, features: LearnerFeatures): NavItem[] => {
  if (role === 'ADMIN') return ADMIN;
  if (role === 'TEACHER') return TEACHER;
  return role === 'STUDENT' ? shown(STUDENT, features) : STUDENT_TABS.slice(0, 2);
};
