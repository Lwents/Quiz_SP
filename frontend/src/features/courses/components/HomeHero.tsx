import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import LoginAvatar from '../../../shared/components/LoginAvatar';
import { RollingNumber } from '../../../shared/components/RollingNumber';
import type { CourseCurriculum } from '../../../shared/types';
import { formatDay, type ExamEvent } from '../../exam-schedule/api';
import { nextLesson } from '../progress';

function NextExam({ exam }: { exam: ExamEvent }) {
  const today = exam.days_left === 0;
  return (
    <Link to="/exam-schedule" className="flex items-center gap-5 border-t border-white/25 py-5 lg:border-l lg:border-t-0 lg:py-9 lg:pl-9">
      {!today && <span className="text-7xl font-extrabold leading-none tracking-tighter sm:text-8xl"><RollingNumber value={exam.days_left} /></span>}
      <span className="min-w-0">
        <span className="block text-balance text-lg font-bold leading-snug sm:text-xl">{today ? 'Hôm nay thi' : 'ngày nữa thi'} {exam.subject_name}</span>
        <span className="mt-1.5 block text-sm text-blue-100">{[formatDay(exam.exam_date), exam.start_time, exam.room && `phòng ${exam.room}`].filter(Boolean).join(', ')}</span>
        {exam.per_day > 0 && !exam.studied && <span className="mt-1 block text-sm text-blue-100">Mỗi ngày {exam.per_day} câu là kịp.</span>}
      </span>
    </Link>
  );
}

/** Greeting with the two things a learner needs first: where to go on, and how long until the next exam. */
export function HomeHero({ name, courses, exam, note }: {
  name?: string;
  courses: CourseCurriculum[];
  /** null: no exam ahead. undefined: still loading. */
  exam: ExamEvent | null | undefined;
  /** Replaces the learning progress, for teachers. */
  note?: ReactNode;
}) {
  const done = courses.reduce((total, course) => total + course.completed_lessons, 0);
  const total = courses.reduce((sum, course) => sum + course.total_lessons, 0);
  // Go on with the course that is furthest along; a new learner starts with the first one.
  const [course] = courses.filter((item) => nextLesson(item)).sort((a, b) => b.completed_lessons - a.completed_lessons);
  const lesson = nextLesson(course);

  return (
    <header className="rings grid grid-cols-1 items-center gap-x-9 rounded-[28px] bg-blue-700 px-6 text-white sm:px-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]" style={{ '--rings-size': '760px', '--rings-x': '-210px' } as React.CSSProperties}>
      <div className="py-8 sm:py-10">
        <h1 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">{name ? `Chào ${name}!` : 'Khóa học'}</h1>
        <p className="mt-2 max-w-xl text-base text-blue-100">
          {note ?? (done > 0 ? `Bạn đã học xong ${done} trên ${total} bài.` : 'Chọn một môn để bắt đầu bài học đầu tiên.')}
        </p>
        {!note && course && lesson && (
          <Link to={`/courses/${course.subject_id}/lessons/${lesson.id}`} className="mt-6 inline-flex max-w-full items-center gap-3 rounded-full bg-white py-2 pl-6 pr-2 text-blue-800 transition-transform hover:-translate-y-0.5">
            <span className="min-w-0 text-left">
              <span className="block text-sm font-bold">{done > 0 ? 'Học tiếp' : 'Bắt đầu học'}</span>
              <span className="block truncate text-sm text-slate-600">{lesson.title}</span>
            </span>
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-blue-700 text-white"><ArrowRight className="size-5" /></span>
          </Link>
        )}
      </div>
      {exam ? <NextExam exam={exam} /> : exam === null && (
        <div className="hidden w-44 self-end justify-self-end lg:mr-6 lg:block [&_.login-avatar]:m-0 [&_.login-avatar]:w-full [&_.login-avatar]:max-w-none [&_.login-avatar]:translate-y-5"><LoginAvatar covering={false} watching={false} gaze={0} /></div>
      )}
    </header>
  );
}
