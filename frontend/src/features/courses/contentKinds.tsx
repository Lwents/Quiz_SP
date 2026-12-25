import React from 'react';
import { BookOpen, FileCheck2, FileText, Network, PlayCircle } from 'lucide-react';
import type { CourseTopic, LessonSimple } from '../../shared/types';

export type ContentKind = 'video' | 'slide' | 'lab' | 'quiz' | 'reading';

interface KindMeta {
  label: string;
  title: string;
  badgeClass: string;
  iconClass: string;
  Icon: React.FC<{ className?: string }>;
}

const KIND_META: Record<ContentKind, KindMeta> = {
  video: {
    label: 'Video',
    title: 'Có video bài giảng',
    badgeClass: 'bg-rose-50 text-rose-700 ring-rose-200/80',
    iconClass: 'text-rose-500',
    Icon: PlayCircle,
  },
  slide: {
    label: 'Tài liệu',
    title: 'Có slide / tài liệu PDF',
    badgeClass: 'bg-sky-50 text-sky-700 ring-sky-200/80',
    iconClass: 'text-sky-600',
    Icon: FileText,
  },
  lab: {
    label: 'Thực hành',
    title: 'Có phòng thực hành mạng',
    badgeClass: 'bg-emerald-50 text-emerald-700 ring-emerald-200/80',
    iconClass: 'text-emerald-600',
    Icon: Network,
  },
  quiz: {
    label: 'Trắc nghiệm',
    title: 'Có đề luyện tập',
    badgeClass: 'bg-amber-50 text-amber-700 ring-amber-200/80',
    iconClass: 'text-amber-600',
    Icon: FileCheck2,
  },
  reading: {
    label: 'Bài đọc',
    title: 'Bài đọc lý thuyết',
    badgeClass: 'bg-slate-100 text-slate-600 ring-slate-200/80',
    iconClass: 'text-slate-400',
    Icon: BookOpen,
  },
};

export function isNetworkLabTopic(subjectCode: string | undefined, topicName: string | undefined): boolean {
  if (subjectCode !== 'COMP303') return false;
  const match = (topicName ?? '').match(/tuần\s*(\d+)/i);
  if (!match) return false;
  const week = Number(match[1]);
  return week >= 1 && week <= 4;
}

export function getLessonContentKinds(
  lesson: LessonSimple,
  topicSlideUrl?: string,
  hasNetworkLab = false,
): ContentKind[] {
  const kinds: ContentKind[] = [];
  if (lesson.video_url?.trim()) kinds.push('video');
  if (lesson.slide_url?.trim() || topicSlideUrl?.trim()) kinds.push('slide');
  if (hasNetworkLab) kinds.push('lab');
  if (kinds.length === 0) kinds.push('reading');
  return kinds;
}

export function getTopicContentKinds(topic: CourseTopic, subjectCode?: string): ContentKind[] {
  const lessons = topic.lessons ?? [];
  const quizzes = topic.quizzes ?? [];
  const hasVideo = lessons.some((l) => Boolean(l.video_url?.trim()));
  const hasSlide = Boolean(topic.slide_url?.trim()) || lessons.some((l) => Boolean(l.slide_url?.trim()));
  const hasLab = isNetworkLabTopic(subjectCode, topic.name) || subjectCode === 'AI-K74';
  const hasQuiz = quizzes.length > 0;

  const kinds: ContentKind[] = [];
  if (hasVideo) kinds.push('video');
  if (hasSlide) kinds.push('slide');
  if (hasLab) kinds.push('lab');
  if (hasQuiz) kinds.push('quiz');
  if (kinds.length === 0 && lessons.length > 0) kinds.push('reading');
  return kinds;
}

/** Compact icon+label pills used on topic/chapter headers and roadmap lesson rows. */
export const ContentKindBadges: React.FC<{
  kinds: ContentKind[];
  compact?: boolean;
  className?: string;
}> = ({ kinds, compact = false, className = '' }) => {
  if (kinds.length === 0) return null;
  return (
    <span className={`inline-flex flex-wrap items-center gap-1 ${className}`}>
      {kinds.map((kind) => {
        const { label, title, badgeClass, Icon } = KIND_META[kind];
        return (
          <span
            key={kind}
            title={title}
            className={`inline-flex items-center gap-1 rounded-md font-semibold ring-1 ring-inset ${badgeClass} ${
              compact ? 'px-1.5 py-0.5 text-[10px] leading-none' : 'px-2 py-0.5 text-[11px] leading-tight'
            }`}
          >
            <Icon className={compact ? 'size-2.5 shrink-0' : 'size-3 shrink-0'} />
            <span>{label}</span>
          </span>
        );
      })}
    </span>
  );
};

/** Subtle trailing icons used on dense sidebar lesson links. */
export const LessonKindIcons: React.FC<{
  kinds: ContentKind[];
  active?: boolean;
}> = ({ kinds, active = false }) => {
  if (kinds.length === 0) return null;
  return (
    <span className="ml-auto inline-flex shrink-0 items-center gap-1 pl-1">
      {kinds.map((kind) => {
        const { title, iconClass, Icon } = KIND_META[kind];
        return (
          <span key={kind} title={title} aria-label={title} className="inline-flex">
            <Icon className={`size-3.5 ${active ? 'text-white/85' : iconClass}`} />
          </span>
        );
      })}
    </span>
  );
};
