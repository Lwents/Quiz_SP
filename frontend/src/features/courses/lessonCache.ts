import { apiClient } from '../../shared/api/client';
import type { CourseCurriculum, LessonDetail } from '../../shared/types';

const TTL_MS = 5 * 60 * 1000;
const MAX_LESSONS = 60;
const MAX_CURRICULUMS = 20;

interface Entry<T> {
  value: T;
  at: number;
}

const lessonStore = new Map<string, Entry<LessonDetail>>();
const curriculumStore = new Map<string, Entry<CourseCurriculum>>();
const inflightLessons = new Map<string, Promise<LessonDetail>>();
const inflightCurriculums = new Map<string, Promise<CourseCurriculum>>();

const keyOf = (userId: string | undefined, id: string) => `${userId ?? 'anon'}:${id}`;

function readFresh<T>(store: Map<string, Entry<T>>, key: string): T | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() - entry.at > TTL_MS) {
    store.delete(key);
    return null;
  }
  return entry.value;
}

function writeBounded<T>(store: Map<string, Entry<T>>, key: string, value: T, max: number) {
  if (store.has(key)) store.delete(key);
  store.set(key, { value, at: Date.now() });
  while (store.size > max) {
    const oldest = store.keys().next().value;
    if (oldest !== undefined) store.delete(oldest);
    else break;
  }
}

export function getCachedLesson(userId: string | undefined, lessonId: string): LessonDetail | null {
  return readFresh(lessonStore, keyOf(userId, lessonId));
}

export function setCachedLesson(userId: string | undefined, lesson: LessonDetail) {
  writeBounded(lessonStore, keyOf(userId, lesson.id), lesson, MAX_LESSONS);
}

export function getCachedCurriculum(userId: string | undefined, subjectId: string): CourseCurriculum | null {
  return readFresh(curriculumStore, keyOf(userId, subjectId));
}

export function setCachedCurriculum(userId: string | undefined, curriculum: CourseCurriculum) {
  writeBounded(curriculumStore, keyOf(userId, curriculum.subject_id), curriculum, MAX_CURRICULUMS);
}

export function fetchLesson(userId: string | undefined, lessonId: string): Promise<LessonDetail> {
  const cached = getCachedLesson(userId, lessonId);
  if (cached) return Promise.resolve(cached);
  const key = keyOf(userId, lessonId);
  const pending = inflightLessons.get(key);
  if (pending) return pending;
  const req = apiClient
    .get<LessonDetail>(`/lessons/${lessonId}`)
    .then((res) => {
      setCachedLesson(userId, res.data);
      return res.data;
    })
    .finally(() => {
      inflightLessons.delete(key);
    });
  inflightLessons.set(key, req);
  return req;
}

export function prefetchLesson(userId: string | undefined, lessonId: string | undefined | null) {
  if (!lessonId) return;
  if (getCachedLesson(userId, lessonId)) return;
  const key = keyOf(userId, lessonId);
  if (inflightLessons.has(key)) return;
  void fetchLesson(userId, lessonId).catch(() => undefined);
}

export function fetchCurriculum(userId: string | undefined, subjectId: string, force = false): Promise<CourseCurriculum> {
  if (!force) {
    const cached = getCachedCurriculum(userId, subjectId);
    if (cached) return Promise.resolve(cached);
  }
  const key = keyOf(userId, subjectId);
  const pending = inflightCurriculums.get(key);
  if (pending) return pending;
  const req = apiClient
    .get<CourseCurriculum>(`/lessons/subject/${subjectId}`)
    .then((res) => {
      setCachedCurriculum(userId, res.data);
      return res.data;
    })
    .finally(() => {
      inflightCurriculums.delete(key);
    });
  inflightCurriculums.set(key, req);
  return req;
}

export function applyCompletionToCurriculum(
  curriculum: CourseCurriculum,
  lessonId: string,
  completed: boolean,
): CourseCurriculum {
  let changed = false;
  let completedCount = 0;
  let totalCount = 0;
  const topics = curriculum.topics.map((topic) => {
    let topicChanged = false;
    const lessons = topic.lessons.map((item) => {
      totalCount += 1;
      const nextCompleted = item.id === lessonId ? completed : item.is_completed;
      if (nextCompleted) completedCount += 1;
      if (nextCompleted !== item.is_completed) {
        topicChanged = true;
        changed = true;
        return { ...item, is_completed: nextCompleted };
      }
      return item;
    });
    return topicChanged ? { ...topic, lessons } : topic;
  });
  if (!changed) return curriculum;
  const total = totalCount || curriculum.total_lessons;
  const progress = total === 0 ? 0 : Math.round((completedCount / total) * 1000) / 10;
  return {
    ...curriculum,
    topics,
    completed_lessons: completedCount,
    progress_percent: progress,
  };
}

export function updateCachedCompletion(
  userId: string | undefined,
  subjectId: string | undefined,
  lessonId: string,
  completed: boolean,
) {
  const cachedLesson = getCachedLesson(userId, lessonId);
  if (cachedLesson) {
    setCachedLesson(userId, { ...cachedLesson, is_completed: completed });
  }
  if (subjectId) {
    const cachedCurriculum = getCachedCurriculum(userId, subjectId);
    if (cachedCurriculum) {
      setCachedCurriculum(userId, applyCompletionToCurriculum(cachedCurriculum, lessonId, completed));
    }
  }
}
