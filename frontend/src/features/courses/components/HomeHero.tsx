import { useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock } from 'lucide-react';
import type { CourseCurriculum } from '../../../shared/types';
import { formatDay, type ExamEvent } from '../../exam-schedule/api';
import { StudyCity } from './StudyCity';

const HOURS = [
  { from: 5, hour: 'dawn', greeting: 'Chào buổi sáng' },
  { from: 8, hour: 'day', greeting: 'Chào buổi sáng' },
  { from: 11, hour: 'day', greeting: 'Chào buổi trưa' },
  { from: 13, hour: 'day', greeting: 'Chào buổi chiều' },
  { from: 17, hour: 'dusk', greeting: 'Chào buổi chiều' },
  { from: 18.5, hour: 'night', greeting: 'Chào buổi tối' },
];

/** The sky outside right now. `at` is how far the sun or the moon has travelled. */
function skyNow() {
  const now = new Date();
  const time = now.getHours() + now.getMinutes() / 60;
  const part = [...HOURS].reverse().find((item) => time >= item.from) ?? HOURS[HOURS.length - 1];
  const at = part.hour === 'night' ? ((time - 18.5 + 24) % 24) / 10.5 : (time - 5) / 13.5;
  return { ...part, at };
}

const STARS = [[8, 12], [21, 78], [34, 9], [44, 30], [52, 14], [61, 34], [68, 10], [77, 22], [85, 8], [93, 28], [97, 12]];

function NextExam({ exam }: { exam: ExamEvent }) {
  const when = exam.days_left === 0 ? 'Hôm nay' : exam.days_left === 1 ? 'Ngày mai' : `${exam.days_left} ngày nữa`;
  return (
    <Link to="/exam-schedule" className="mt-6 inline-flex max-w-full items-center gap-3.5 rounded-[20px] bg-[#0b1433]/35 py-3 pl-4 pr-5 hover:bg-[#0b1433]/50">
      <CalendarClock className="size-6 shrink-0 text-[#ffd27a]" />
      <span className="min-w-0">
        <span className="block text-balance font-bold leading-snug">{when} thi {exam.subject_name}</span>
        <span className="mt-0.5 block text-sm text-white/85">
          {[formatDay(exam.exam_date), exam.start_time, exam.room && `phòng ${exam.room}`, exam.per_day > 0 && !exam.studied && `ôn ${exam.per_day} câu mỗi ngày là kịp`].filter(Boolean).join(', ')}
        </span>
      </span>
    </Link>
  );
}

/** Greeting over the learner's own city: a building for each course, a lit window for each finished lesson. */
export function HomeHero({ name, courses, exam, note, onPick }: {
  name?: string;
  courses: CourseCurriculum[];
  /** null: no exam ahead. undefined: still loading. */
  exam: ExamEvent | null | undefined;
  /** Replaces the learning progress, for teachers. */
  note?: ReactNode;
  onPick: (course: CourseCurriculum) => void;
}) {
  const [sky] = useState(skyNow);
  const [pointed, setPointed] = useState<CourseCurriculum | null>(null);
  const done = courses.reduce((sum, course) => sum + course.completed_lessons, 0);
  const total = courses.reduce((sum, course) => sum + course.total_lessons, 0);
  const progress = total > 0 && done >= total ? `Cả thành phố đã sáng đèn. Bạn học xong tất cả ${total} bài rồi!`
    : done > 0 ? `Bạn đã thắp sáng ${done} trên ${total} ô cửa. Học xong một bài là thêm một ô sáng đèn.`
      : 'Đây là thành phố của bạn. Mỗi môn là một tòa nhà, học xong một bài là một ô cửa sáng đèn.';

  return (
    <header className="city-sky" data-hour={sky.hour}>
      <span className="city-orb" style={{ '--at': sky.at } as CSSProperties} />
      {sky.hour === 'night'
        ? STARS.map(([left, top], index) => <i key={left} className="city-star" style={{ left: `${left}%`, top: `${top}%`, '--i': index } as CSSProperties} />)
        : [[56, 16], [82, 30]].map(([left, top]) => <i key={left} className="city-cloud" style={{ left: `${left}%`, top: `${top}%` }} />)}
      <div className="px-6 pt-8 sm:px-10 lg:flex lg:min-h-[316px] lg:w-1/2 lg:flex-col lg:items-start lg:justify-center lg:py-10 lg:pr-4">
        <h1 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">{name ? `${sky.greeting}, ${name}!` : sky.greeting}</h1>
        <p className="mt-3 min-h-[2lh] max-w-md text-base text-white/90 sm:text-lg">
          {pointed ? <><strong className="font-bold text-white">{pointed.subject_name}</strong><br />{note ? `${pointed.total_lessons} bài học` : `Đã sáng ${pointed.completed_lessons} trên ${pointed.total_lessons} ô cửa`}</> : note ?? progress}
        </p>
        {exam && <NextExam exam={exam} />}
      </div>
      <div className="city-view"><StudyCity courses={courses} allLit={!!note} onHover={setPointed} onPick={onPick} /></div>
    </header>
  );
}
