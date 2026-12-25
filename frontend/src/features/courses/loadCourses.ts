import { tabRequest } from '../../shared/api/tabRequest';
import { apiClient } from '../../shared/api/client';
import type { CourseCurriculum, Subject } from '../../shared/types';

/** Every subject, and the lessons with their progress for each one that is open. */
export async function loadCourses(): Promise<{ subjects: Subject[]; courses: CourseCurriculum[] }> {
  const subjects: Subject[] = (await apiClient.get('/subjects')).data;
  // A locked course has no content to load until its password is given.
  const courses = await Promise.all(subjects.filter((subject) => subject.has_access !== false).map(async (subject) => {
    try { return (await apiClient.get<CourseCurriculum>(`/lessons/subject/${subject.id}`)).data; } catch { return null; }
  }));
  return { subjects, courses: courses.filter((course) => course !== null) };
}

export const coursesRequest = tabRequest(loadCourses, 'courses');
