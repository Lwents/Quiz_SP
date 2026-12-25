import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, ChevronDown, FileCheck2, List } from 'lucide-react';
import { SubjectArt } from '../../../shared/components/SubjectArt';
import { Sheet } from '../../../shared/components/Sheet';
import type { CourseCurriculum, CourseTopic } from '../../../shared/types';
import {
  ContentKindBadges,
  LessonKindIcons,
  getLessonContentKinds,
  getTopicContentKinds,
  isNetworkLabTopic,
} from '../contentKinds';

type Props = {
  course: CourseCurriculum;
  lessonId: string;
  onQuiz: (quiz: CourseTopic['quizzes'][number]) => void;
  onPrefetch?: (lessonId: string) => void;
};

function Chapters({ course, lessonId, onQuiz, onPrefetch, close, visible = true }: Props & { close?: () => void; visible?: boolean }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const list = useRef<HTMLElement>(null);

  // Ensure the chapter holding the newly selected lesson opens without remounting the list.
  useEffect(() => {
    const activeTopic = course.topics.find((topic) => topic.lessons.some((item) => item.id === lessonId));
    if (!activeTopic) return;
    setExpanded((prev) => (prev[activeTopic.id] === false ? { ...prev, [activeTopic.id]: true } : prev));
  }, [course.topics, lessonId]);

  useLayoutEffect(() => {
    if (!visible) return;
    const frame = requestAnimationFrame(() => {
      const active = list.current?.querySelector<HTMLElement>('[aria-current="page"]');
      if (!active) return;
      const scroller = close ? list.current?.parentElement : list.current;
      if (!scroller) return;
      const box = active.getBoundingClientRect();
      const viewport = scroller.getBoundingClientRect();
      if (box.top < viewport.top || box.bottom > viewport.bottom) {
        scroller.scrollTop += box.top - viewport.top - viewport.height / 3;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [lessonId, visible, close]);

  return (
    <nav ref={list} aria-label="Các chương" className={`divide-y divide-slate-100 px-3 ${close ? '' : 'min-h-0 overflow-y-auto overscroll-contain'}`}>
      {course.topics.map((topic, index) => {
        const current = topic.lessons.some((item) => item.id === lessonId);
        const open = expanded[topic.id] ?? current;
        const name = topic.name.replace(/^chương\s+\d+\s*[:.–-]\s*/i, '');
        const done = topic.lessons.filter((item) => item.is_completed).length;
        const topicKinds = getTopicContentKinds(topic, course.subject_code);
        const hasLab = isNetworkLabTopic(course.subject_code, topic.name);
        return (
          <section key={topic.id} className="py-1.5">
            <button type="button" aria-expanded={open}
              onClick={() => setExpanded((prev) => ({ ...prev, [topic.id]: !open }))}
              className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-2 py-3 text-left hover:bg-slate-50">
              <span className="min-w-0 flex-1">
                <span className={`mb-1 block text-[11px] font-bold uppercase tracking-wider ${current ? 'text-(--subject)' : 'text-slate-500'}`}>
                  Chương {index + 1}{topic.lessons.length > 0 && <span className="ml-2 font-medium tabular-nums tracking-normal">{done}/{topic.lessons.length} bài</span>}
                </span>
                <span className="block text-sm font-bold leading-snug text-slate-900">{name}</span>
                {topicKinds.length > 0 && <ContentKindBadges kinds={topicKinds} compact className="mt-1.5" />}
              </span>
              <ChevronDown className={`size-4 shrink-0 text-slate-500 motion-safe:transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            <div className="route-fold" data-open={open} inert={!open}>
              <div className="space-y-1">
                {topic.lessons.map((item, i) => {
                  const active = item.id === lessonId;
                  const lessonKinds = getLessonContentKinds(item, topic.slide_url, hasLab);
                  return (
                    <Link key={item.id} to={`/courses/${course.subject_id}/lessons/${item.id}`} onClick={close}
                      onPointerEnter={() => onPrefetch?.(item.id)}
                      onFocus={() => onPrefetch?.(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`flex min-h-11 items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold leading-relaxed transition-colors ${active
                        ? 'bg-(--subject) text-white' : 'text-slate-600 hover:bg-(--subject-soft) hover:text-(--subject-dark)'}`}>
                      <span className={`grid size-5 shrink-0 place-items-center rounded-full border text-[11px] ${active ? 'border-white/60' : 'border-(--subject-line) text-(--subject)'}`}>
                        {item.is_completed ? <Check className="size-3" aria-label="Đã học" /> : i + 1}
                      </span>
                      <span className="min-w-0 flex-1">{item.title}</span>
                      <LessonKindIcons kinds={lessonKinds} active={active} />
                    </Link>
                  );
                })}
                {topic.quizzes.map((quiz) => (
                  <button key={quiz.id} data-quiz-entry={quiz.id} type="button" onClick={() => { close?.(); onQuiz(quiz); }}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-xl bg-(--subject-soft) px-3 py-2.5 text-left text-[13px] font-semibold text-(--subject-dark) hover:bg-(--subject-line)">
                    <FileCheck2 className="size-4 shrink-0" /> {quiz.title}
                  </button>
                ))}
              </div>
            </div>
          </section>
        );
      })}
    </nav>
  );
}

export const LessonOutline = React.memo(function LessonOutline(props: Props) {
  const { course } = props;
  const [show, setShow] = useState(false);
  const [mountedSheet, setMountedSheet] = useState(false);
  const [stillArt] = useState(() => Boolean(document.documentElement.dataset.way));
  const openSheet = () => {
    setMountedSheet(true);
    setShow(true);
  };
  const title = course.subject_name;
  const code = course.subject_code;
  return (
    <aside className="lesson-outline overflow-hidden rounded-[24px] border border-slate-200 bg-white lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100dvh-6rem)] lg:flex-col">
      <div className="lesson-cover relative isolate shrink-0 overflow-hidden bg-(--subject) text-white" data-subject-hero={code || title}>
        <div className="relative z-10 w-[61%] py-4 pl-5">
          <Link to={`/courses/${course.subject_id}`} state={{ name: title, code }} className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/90 hover:text-white">
            <ArrowLeft className="size-4" /> Lộ trình khóa học
          </Link>
          <h2 className="mt-2 text-lg font-extrabold leading-tight tracking-tight text-balance">{title}</h2>
          <p className="mt-1.5 text-xs font-medium text-white/85">{code}</p>
        </div>
        <SubjectArt wide name={title} code={code} className={`absolute inset-y-0 -right-[1%] h-full w-[43%] ${stillArt ? 'art-still' : ''}`} />
      </div>
      <div className="flex shrink-0 items-center gap-4 border-b border-slate-100 px-5 py-4">
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex items-center justify-between gap-1 text-xs font-semibold">
            <span>Đã học {course.completed_lessons}/{course.total_lessons} bài</span>
            <span className="text-(--subject)">{course.progress_percent}%</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-(--subject-line)">
            <div className="h-full rounded-full bg-(--subject) motion-safe:transition-[width]" style={{ width: `${course.progress_percent}%` }} />
          </div>
        </div>
        <button type="button" onClick={openSheet} aria-label="Mở danh sách bài học"
          className="flex min-h-10 items-center gap-2 rounded-full bg-(--subject-soft) px-3 text-xs font-bold text-(--subject-dark) lg:hidden">
          <List className="size-4" /> Mục lục
        </button>
      </div>
      <div className="hidden min-h-0 flex-1 flex-col lg:flex">
        <Chapters {...props} />
      </div>
      <Sheet open={show} onClose={() => setShow(false)} label="Mục lục"
        top={<h2 className="bg-(--subject) px-6 py-5 text-lg font-bold text-white">Mục lục</h2>}>
        {mountedSheet && <Chapters {...props} visible={show} close={() => setShow(false)} />}
      </Sheet>
    </aside>
  );
});
