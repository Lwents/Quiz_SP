import type { LucideIcon } from 'lucide-react';
import { BarChart3, BookOpen, CalendarClock, GraduationCap, Inbox, Layers, Users, Wrench } from 'lucide-react';
import type { UserRole } from '../types';
import { LEARNER_TOOLS_LINK_ENABLED } from './menuFlags';

export type NavItem = {
  to: string;
  label: string;
  /** Shorter name for the tab bar on phones. */
  short?: string;
  icon: LucideIcon;
  active: (pathname: string) => boolean;
};
const item = (to: string, label: string, icon: LucideIcon, short?: string): NavItem => ({ to, label, icon, short, active: (pathname) => pathname.startsWith(to) });

const TEACHER: NavItem[] = [
  { ...item('/teacher', 'Quản lý đề thi', BookOpen), active: (pathname) => pathname === '/teacher' || pathname.startsWith('/teacher/quizzes') },
  item('/teacher/subjects', 'Môn học & Chủ đề', Layers),
  item('/teacher/classes', 'Lớp học', Users),
  item('/teacher/answer-suggestions', 'Đáp án đề xuất', Inbox),
];
const ADMIN: NavItem[] = [item('/admin/analytics', 'Quản trị hệ thống', BarChart3)];
export const STUDENT_TABS: NavItem[] = [
  item('/courses', 'Khóa học', GraduationCap),
  item('/practice', 'Luyện tập', BookOpen),
  item('/classes', 'Lớp của tôi', Users, 'Lớp'),
  item('/exam-schedule', 'Lịch thi', CalendarClock),
];
const STUDENT: NavItem[] = LEARNER_TOOLS_LINK_ENABLED ? [...STUDENT_TABS, item('/tools', 'Công cụ', Wrench)] : STUDENT_TABS;

export const navItems = (role?: UserRole): NavItem[] => {
  if (role === 'ADMIN') return ADMIN;
  if (role === 'TEACHER') return TEACHER;
  return role === 'STUDENT' ? STUDENT : STUDENT_TABS.slice(0, 2);
};
