import { subjectLook } from '../../shared/components/SubjectArt';
import type { CourseCurriculum } from '../../shared/types';

/** One course as the banners see it: its lessons in order, true once finished. */
export interface BannerCourse {
  id: string;
  name: string;
  color: string;
  lessons: boolean[];
}

/** Courses without lessons have nothing to grow, so they are left out. Teachers see everything finished. */
export const toBannerCourses = (courses: CourseCurriculum[], allDone = false): BannerCourse[] =>
  courses.map((course) => ({
    id: course.subject_id,
    name: course.subject_name,
    color: subjectLook(course.subject_name, course.subject_code).color,
    lessons: course.topics.flatMap((topic) => topic.lessons ?? []).map((lesson) => allDone || !!lesson.is_completed),
  })).filter((course) => course.lessons.length > 0);

/** Half-finished studies, so the small pictures in the settings show what a banner can become. */
export const SAMPLE_COURSES: BannerCourse[] = ([
  ['Pháp luật', 6, 4, '#ef7f45'], ['Kiểm thử', 7, 3, '#17b897'], ['Trí tuệ nhân tạo', 47, 22, '#8f6bf2'],
  ['Mạng nâng cao', 15, 8, '#29a9e0'], ['Toán rời rạc', 12, 9, '#f2b632'], ['Quản trị mạng', 6, 3, '#ee5d8c'],
] as const).map(([name, total, done, color]) => ({ id: name, name, color, lessons: Array.from({ length: total }, (_, at) => at < done) }));

export interface SceneCourse {
  name: string;
  color: string;
  total: number;
  done: number;
  /** done / total */
  share: number;
}

export interface Progress {
  courses: SceneCourse[];
  /** Every lesson of the shown courses, course by course, finished ones first. */
  lessons: { color: string; done: boolean }[];
  total: number;
  done: number;
  share: number;
  percent: number;
  finished: boolean;
}

/** Bright on both the light and the dark scenes, unlike the colours of the course cards. */
const COLORS = ['#ef7f45', '#17b897', '#8f6bf2', '#29a9e0', '#f2b632', '#ee5d8c', '#5b8cff', '#7cc24a', '#c98a5a', '#35c3c1'];

export function toProgress(all: BannerCourse[]): Progress {
  const courses = all.map((course, at) => {
    const done = course.lessons.filter(Boolean).length;
    return { name: course.name, color: COLORS[at % COLORS.length], total: course.lessons.length, done, share: done / course.lessons.length };
  });
  const total = all.reduce((sum, course) => sum + course.lessons.length, 0);
  const done = all.reduce((sum, course) => sum + course.lessons.filter(Boolean).length, 0);
  return {
    courses,
    lessons: courses.flatMap((course) => Array.from({ length: course.total }, (_, at) => ({ color: course.color, done: at < course.done }))),
    total,
    done,
    share: total ? done / total : 0,
    percent: total ? Math.floor((done / total) * 100) : 0,
    finished: total > 0 && done === total,
  };
}
