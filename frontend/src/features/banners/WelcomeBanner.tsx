import './banners.css';
import { useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock } from 'lucide-react';
import { formatDay, type ExamEvent } from '../exam-schedule/api';
import { SCENES, type BannerId } from './catalog';
import { toProgress, type BannerCourse } from './progress';
import { useCalmMotion } from './useCalmMotion';
import { SceneArt } from './SceneArt';
import { StudyCity, Sky, skyNow } from './StudyCity';

const HOURS = [[5, 'Chào buổi sáng'], [11, 'Chào buổi trưa'], [13, 'Chào buổi chiều'], [18.5, 'Chào buổi tối']] as const;
function greeting(name?: string) {
  const now = new Date();
  const time = now.getHours() + now.getMinutes() / 60;
  const words = ([...HOURS].reverse().find(([from]) => time >= from) ?? HOURS[HOURS.length - 1])[1];
  return name ? `${words}, ${name}!` : words;
}

function NextExam({ exam }: { exam: ExamEvent }) {
  const when = exam.days_left === 0 ? 'Hôm nay' : exam.days_left === 1 ? 'Ngày mai' : `${exam.days_left} ngày nữa`;
  return (
    <Link to="/exam-schedule" className="banner-exam">
      <CalendarClock className="size-6 shrink-0" />
      <span className="min-w-0">
        <span className="block text-balance font-bold leading-snug">{when} thi {exam.subject_name}</span>
        <span className="mt-0.5 block text-sm">
          {[formatDay(exam.exam_date), exam.start_time, exam.room && `phòng ${exam.room}`, exam.per_day > 0 && !exam.studied && `ôn ${exam.per_day} câu mỗi ngày là kịp`].filter(Boolean).join(', ')}
        </span>
      </span>
    </Link>
  );
}

interface Props {
  name?: string;
  /** null while loading: the picture waits, so it does not change right after it appeared. */
  courses: BannerCourse[] | null;
  exam?: ExamEvent | null;
  /** Replaces the learning progress, for teachers. */
  note?: string;
  /** A building of the city was clicked. */
  onPick?: (courseId: string) => void;
}

function SceneBanner({ id, name, courses, exam, note }: Props & { id: Exclude<BannerId, 'city'> }) {
  const scene = SCENES[id];
  const progress = useMemo(() => toProgress(courses ?? []), [courses]);
  const calm = useCalmMotion<HTMLElement>(14, 8, progress);
  const line = !courses ? '\u00a0' : progress.total === 0 ? 'Các môn sắp có bài học.'
    : progress.finished ? `${scene.finished} Bạn học xong tất cả ${progress.total} bài rồi!` : scene.line(progress);
  return (
    <header ref={calm} className="banner" data-layout={scene.layout} style={{ '--background': scene.background, '--ink': scene.ink, '--chip': scene.chip } as CSSProperties}>
      <div className="banner-text">
        <h1>{greeting(name)}</h1>
        <p>{note ?? line}</p>
        {exam && <NextExam exam={exam} />}
      </div>
      {courses && <SceneArt scene={scene} progress={progress} />}
    </header>
  );
}

function CityBanner({ name, courses, exam, note, onPick }: Props) {
  const [sky] = useState(skyNow);
  const [pointed, setPointed] = useState<BannerCourse | null>(null);
  const { done, total, finished } = useMemo(() => toProgress(courses ?? []), [courses]);
  const calm = useCalmMotion<HTMLElement>(14, 8, courses);
  const line = !courses ? '\u00a0' : finished ? `Cả thành phố đã sáng đèn. Bạn học xong tất cả ${total} bài rồi!`
    : done > 0 ? `Bạn đã thắp sáng ${done} trên ${total} ô cửa. Học xong một bài là thêm một ô sáng đèn.`
      : 'Đây là thành phố của bạn. Mỗi môn là một tòa nhà, học xong một bài là một ô cửa sáng đèn.';
  return (
    <header ref={calm} className="city-sky" data-hour={sky.hour} style={{ '--ink': '#fff', '--chip': '#0b143359' } as CSSProperties}>
      <Sky {...sky} />
      <div className="px-6 pt-8 sm:px-10 lg:flex lg:min-h-[316px] lg:w-1/2 lg:flex-col lg:items-start lg:justify-center lg:py-10 lg:pr-4">
        <h1 className="text-3xl font-extrabold tracking-tight text-balance sm:text-4xl">{greeting(name)}</h1>
        <p className="mt-3 min-h-[2lh] max-w-md text-base text-white/90 sm:text-lg">
          {pointed ? <><strong className="font-bold text-white">{pointed.name}</strong><br />{note ? `${pointed.lessons.length} bài học` : `Đã sáng ${pointed.lessons.filter(Boolean).length} trên ${pointed.lessons.length} ô cửa`}</> : note ?? line}
        </p>
        {exam && <NextExam exam={exam} />}
      </div>
      <StudyCity courses={courses ?? []} onHover={setPointed} onPick={onPick && ((course) => onPick(course.id))} />
    </header>
  );
}

/** The greeting on the course page, over the picture the learner chose. `banner` is null until that is known. */
export function WelcomeBanner({ banner, ...props }: Props & { banner: BannerId | null }) {
  if (!banner) return <div className="skeleton min-h-[320px] !rounded-[28px]" />;
  return banner === 'city' ? <CityBanner {...props} /> : <SceneBanner key={banner} id={banner} {...props} />;
}
