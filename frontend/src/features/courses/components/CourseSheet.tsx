import { useEffect, useRef, useState } from 'react';
import { ArrowRight, FileCheck2 } from 'lucide-react';
import { Sheet } from '../../../shared/components/Sheet';
import { SubjectArt, subjectLook, subjectStyle } from '../../../shared/components/SubjectArt';
import type { CourseCurriculum, Subject } from '../../../shared/types';
import { ContentKindBadges, getTopicContentKinds } from '../contentKinds';
import { nextLesson } from '../progress';

/** A quick look inside a course: every lesson is a window that lights up once it is finished. */
export function CourseSheet({ subject, course, onClose, onStudy, onPractice }: {
  subject: Subject | null;
  course?: CourseCurriculum;
  onClose: () => void;
  onStudy: (subject: Subject, picture: HTMLElement | null) => void;
  onPractice: (subject: Subject) => void;
}) {
  const art = useRef<HTMLDivElement>(null);
  // Keeps the last course on screen while the sheet slides away.
  const [shown, setShown] = useState<{ subject: Subject; course?: CourseCurriculum } | null>(null);
  useEffect(() => { if (subject) setShown({ subject, course }); }, [subject, course]);
  if (!shown) return null;
  const { subject: item, course: plan } = shown;
  const lesson = nextLesson(plan);

  return (
    <Sheet open={!!subject} onClose={onClose} label={item.name}
      top={<div ref={art} className="subject-cover relative h-44 overflow-hidden sm:h-52" style={{ backgroundColor: subjectLook(item.name, item.code).color }}><SubjectArt wide name={item.name} code={item.code} className="absolute inset-0 size-full" /></div>}>
      <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-balance text-slate-900">{item.name}</h2>
      {item.description && <p className="mt-2 text-slate-600">{item.description}</p>}
      {plan && plan.topics.length > 0 && (
        <ul className="my-5 divide-y divide-slate-200 border-y border-slate-200">
          {plan.topics.map((topic) => {
            const lessons = topic.lessons ?? [];
            const done = lessons.filter((entry) => entry.is_completed).length;
            const topicKinds = getTopicContentKinds(topic, plan.subject_code);
            return (
              <li key={topic.id} className="flex items-center justify-between gap-4 py-3">
                <span className="min-w-0">
                  <span className="block font-medium text-slate-800">{topic.name}</span>
                  {topicKinds.length > 0 && <ContentKindBadges kinds={topicKinds} compact className="mt-1" />}
                </span>
                <span className="flex max-w-[45%] shrink-0 flex-wrap justify-end gap-1.5" role="img" aria-label={`Đã học ${done} trên ${lessons.length} bài`}>
                  {lessons.map((entry) => <i key={entry.id} className="lesson-window" data-done={entry.is_completed || undefined} title={entry.title} />)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
      <div style={subjectStyle(item.name, item.code)} className="subject-theme sticky bottom-0 mt-auto flex flex-wrap gap-3 bg-white pt-3">
        <button type="button" onClick={() => onStudy(item, art.current)} className="inline-flex min-h-13 flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full bg-(--subject) px-6 font-bold text-white hover:bg-(--subject-dark)">
          {lesson && plan && plan.completed_lessons > 0 ? 'Học tiếp' : 'Vào học'} <ArrowRight className="size-5" />
        </button>
        {!!plan?.total_quizzes && (
          <button type="button" onClick={() => onPractice(item)} className="inline-flex min-h-13 flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full bg-(--subject-soft) px-6 font-bold text-(--subject-dark) hover:bg-(--subject-line)">
            <FileCheck2 className="size-5" /> Luyện {plan.total_quizzes} đề
          </button>
        )}
      </div>
    </Sheet>
  );
}
