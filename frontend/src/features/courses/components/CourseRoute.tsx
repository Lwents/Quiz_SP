import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check, ChevronDown, FileCheck2, FileText } from 'lucide-react';
import { resolveMediaUrl } from '../../../shared/api/urls';
import { useAuthStore } from '../../../shared/stores/authStore';
import { createSpring } from '../../../shared/motion/spring';
import type { CourseCurriculum, CourseTopic } from '../../../shared/types';
import type { ConfirmQuizInfo } from '../../quizzes/components/ConfirmStartQuizModal';
import {
  ContentKindBadges,
  getLessonContentKinds,
  getTopicContentKinds,
  isNetworkLabTopic,
} from '../contentKinds';
import { prefetchLesson } from '../lessonCache';
import { nextLesson } from '../progress';

/**
 * The course as a metro line: chapters are the big stops, lessons the small ones, quizzes hang off
 * the end of their chapter. The train waits at the next lesson and the travelled part is solid.
 */
export function CourseRoute({ course, color, onQuiz }: { course: CourseCurriculum; color: string; onQuiz: (quiz: ConfirmQuizInfo) => void }) {
  const userId = useAuthStore((state) => state.user?.id);
  const list = useRef<HTMLOListElement>(null);
  const travelled = useRef<HTMLDivElement>(null);
  const train = useRef<HTMLDivElement>(null);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const next = nextLesson(course);

  const placed = useRef(false);
  const motionRef = useRef<ReturnType<typeof createSpring> | null>(null);

  useLayoutEffect(() => {
    const line = list.current;
    // A course with quizzes only has no journey to show.
    if (!line || course.total_lessons === 0) return;
    const apply = (y: number) => {
      if (travelled.current) travelled.current.style.transform = `scaleY(${Math.max(0, y)})`;
      if (train.current) train.current.style.transform = `translate3d(0, ${y - 17}px, 0)`;
    };
    const measure = () => {
      const stops = [...line.querySelectorAll<HTMLElement>('[data-stop]')].filter((item) => !item.closest('[data-open="false"]'));
      // A closed chapter hides its lessons; the train then waits at the chapter.
      const stop = stops.find((item) => item.dataset.stop === 'next') ?? stops.find((item) => item.dataset.stop === 'next-topic') ?? stops.at(-1);
      if (!stop) return null;
      const box = stop.getBoundingClientRect();
      return box.top + box.height / 2 - line.getBoundingClientRect().top;
    };
    const motion = motionRef.current ?? createSpring(apply, { stiffness: 22, damping: 9 });
    motionRef.current = motion;
    const initialY = measure();
    if (initialY !== null) {
      if (!placed.current) {
        // Place the train immediately on mount so view transitions capture its exact stop instead of jumping from y=0.
        placed.current = true;
        motion.set(initialY);
      } else {
        motion.to(initialY);
      }
    }
    let frame = 0;
    const scheduleDrive = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const y = measure();
        if (y !== null) motion.to(y);
      });
    };
    const observer = new ResizeObserver(scheduleDrive);
    observer.observe(line);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [course, closed]);

  useLayoutEffect(() => () => {
    motionRef.current?.stop();
    motionRef.current = null;
    placed.current = false;
  }, []);

  const topicRow = (topic: CourseTopic, index: number) => {
    const lessons = topic.lessons ?? [];
    const quizzes = topic.quizzes ?? [];
    const done = lessons.filter((lesson) => lesson.is_completed).length;
    const complete = lessons.length > 0 && done === lessons.length;
    const open = !closed[topic.id];
    const topicKinds = getTopicContentKinds(topic, course.subject_code);
    const hasLab = isNetworkLabTopic(course.subject_code, topic.name);
    return (
      <li key={topic.id} className="pb-7">
        <div className="flex items-start gap-3 sm:gap-5">
          <span data-stop={lessons.some((lesson) => lesson.id === next?.id) ? 'next-topic' : 'topic'}
            className={`relative z-10 grid size-11 shrink-0 place-items-center rounded-full border-4 border-(--subject) text-base font-extrabold ${complete ? 'bg-(--subject) text-white' : 'bg-white text-(--subject)'}`}>
            {complete ? <Check className="size-5" strokeWidth={3.5} /> : index + 1}
          </span>
          <button type="button" aria-expanded={open} onClick={() => setClosed((current) => ({ ...current, [topic.id]: open }))} className="flex min-h-11 min-w-0 flex-1 cursor-pointer items-center gap-3 text-left">
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-bold leading-snug text-slate-900">{topic.name}</span>
              <span className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-slate-600">
                <span>{lessons.length > 0 ? `Đã học ${done}/${lessons.length} bài` : 'Bài giảng đang được bổ sung'}{quizzes.length > 0 && `, ${quizzes.length} đề`}</span>
                {topicKinds.length > 0 && <ContentKindBadges kinds={topicKinds} compact />}
              </span>
            </span>
            <ChevronDown className={`size-5 shrink-0 text-slate-500 transition-transform duration-300 ${open ? 'rotate-180' : ''}`} />
          </button>
        </div>
        <div className="route-fold" data-open={open} inert={!open}>
          <ul className="mt-2 space-y-1.5">
            {topic.slide_url && (
              <li className="pl-14 sm:pl-16">
                <a href={resolveMediaUrl(topic.slide_url)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-slate-700 hover:text-slate-950"><FileText className="size-4 text-(--subject)" /> Slide bài giảng (PDF)</a>
              </li>
            )}
            {lessons.map((lesson) => {
              const current = lesson.id === next?.id;
              const lessonKinds = getLessonContentKinds(lesson, topic.slide_url, hasLab);
              return (
                <li key={lesson.id}>
                  <Link
                    to={`/courses/${course.subject_id}/lessons/${lesson.id}`}
                    onPointerEnter={() => prefetchLesson(userId, lesson.id)}
                    onFocus={() => prefetchLesson(userId, lesson.id)}
                    className="group flex items-center gap-3 sm:gap-5"
                  >
                    <span className="grid w-11 shrink-0 place-items-center">
                      <i data-stop={current ? 'next' : 'lesson'} className={`relative z-10 grid size-6 place-items-center rounded-full border-4 border-(--subject) transition-transform duration-300 group-hover:scale-125 ${lesson.is_completed ? 'bg-(--subject) text-white' : 'bg-white'}`}>
                        {lesson.is_completed && <Check className="size-3" strokeWidth={5} />}
                      </i>
                    </span>
                    <span className={`flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl px-4 py-2.5 transition-colors ${current ? 'bg-white shadow-[0_10px_24px_-16px_#0f172a66]' : 'group-hover:bg-white'}`}>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-slate-900">{lesson.title}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
                          <span>{current ? `${course.completed_lessons > 0 ? 'Học tiếp ở đây' : 'Bắt đầu ở đây'}, ` : ''}{lesson.duration_minutes} phút</span>
                          <ContentKindBadges kinds={lessonKinds} compact className="sm:hidden" />
                        </span>
                      </span>
                      <ContentKindBadges kinds={lessonKinds} className="hidden shrink-0 sm:inline-flex" />
                      <ArrowRight className="size-5 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-(--subject)" />
                    </span>
                  </Link>
                </li>
              );
            })}
            {quizzes.map((quiz) => (
              <li key={quiz.id}>
                <button data-quiz-entry={quiz.id} type="button" onClick={() => onQuiz(quiz)} className="group flex w-full cursor-pointer items-center gap-3 text-left sm:gap-5">
                  <span className="grid w-11 shrink-0 place-items-center"><i data-stop="quiz" className="relative z-10 grid size-8 place-items-center rounded-lg bg-(--subject) text-white"><FileCheck2 className="size-4" /></i></span>
                  <span className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-2xl px-4 py-2.5 transition-colors group-hover:bg-white">
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold text-slate-900">{quiz.title}</span>
                      <span className="text-sm text-slate-600">{quiz.duration_minutes > 0 ? `${quiz.duration_minutes} phút` : 'Không giới hạn giờ'}, đạt từ {quiz.pass_score} điểm</span>
                    </span>
                    <span className="shrink-0 text-sm font-bold text-(--subject)">Làm đề</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </li>
    );
  };

  return (
    <div className="relative" style={{ '--subject': color } as CSSProperties}>
      <div className="absolute bottom-7 left-[18px] top-5 w-2 rounded-full bg-(--subject) opacity-20" aria-hidden="true" />
      <div ref={travelled} className="absolute left-[18px] top-0 h-px w-2 origin-top rounded-full bg-(--subject) will-change-transform" aria-hidden="true" />
      {next && (
        <div ref={train} className="route-train absolute left-[7px] top-0 z-20 grid h-[34px] w-[30px] content-center justify-items-center gap-1 rounded-[10px] border-[3px] border-white bg-(--subject) shadow-md will-change-transform" aria-hidden="true">
          <i className="h-2 w-4 rounded-[3px] bg-white" /><i className="h-1 w-4 rounded-full bg-white/70" />
        </div>
      )}
      <ol ref={list}>{course.topics.map(topicRow)}</ol>
    </div>
  );
}
