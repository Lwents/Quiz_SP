import type { CourseCurriculum, LessonSimple } from '../../shared/types';

/** The first lesson not finished yet, or nothing when the course is done or empty. */
export const nextLesson = (course?: CourseCurriculum): LessonSimple | undefined =>
  course?.topics.flatMap((topic) => topic.lessons ?? []).find((lesson) => !lesson.is_completed);

export const isUnderWay = (course?: CourseCurriculum) =>
  !!course && course.completed_lessons > 0 && course.completed_lessons < course.total_lessons;
