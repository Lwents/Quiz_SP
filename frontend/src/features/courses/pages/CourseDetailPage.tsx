import React, { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, Code2, FileCheck2, Network, Settings } from 'lucide-react';
import { apiClient } from '../../../shared/api/client';
import { subjectLook, subjectStyle } from '../../../shared/components/SubjectArt';
import { SubjectHero } from '../../../shared/components/SubjectCard';
import { useAuthStore } from '../../../shared/stores/authStore';
import type { CourseCurriculum } from '../../../shared/types';
import { ConfirmStartQuizModal, type ConfirmQuizInfo } from '../../quizzes/components/ConfirmStartQuizModal';
import { fetchQuizAttemptBundle, preloadQuizPlayer } from '../../quizzes/attemptStart';
import { quizRequest } from '../../quizzes/quizListRequest';
import { toast } from '../../../shared/stores/toastStore';
import { CourseRoute } from '../components/CourseRoute';
import { CourseUnlockPanel, courseLockedInfo } from '../components/CourseUnlockPanel';
import { getCachedCurriculum, prefetchLesson, setCachedCurriculum } from '../lessonCache';
import { nextLesson } from '../progress';

const backLink = <Link to="/courses" className="inline-flex min-h-11 items-center gap-2 text-white/90 hover:text-white"><ArrowLeft className="size-4" /> Tất cả môn học</Link>;

export const CourseDetailPage: React.FC = () => {
  const { subjectId } = useParams<{ subjectId: string }>();
  const navigate = useNavigate();
  // The list passes the name along, so the banner is there before the course has loaded.
  const hint = useLocation().state as { name?: string; code?: string } | null;
  const userId = useAuthStore((state) => state.user?.id);
  const isTeacher = useAuthStore((state) => state.user?.role === 'TEACHER');
  const isAdmin = useAuthStore((state) => state.user?.role === 'ADMIN');
  const [course, setCourse] = useState<CourseCurriculum | null>(() => (subjectId ? getCachedCurriculum(userId, subjectId) : null));
  const [loading, setLoading] = useState(() => !(subjectId && getCachedCurriculum(userId, subjectId)));
  const [locked, setLocked] = useState<{ subjectName?: string } | null>(null);
  const [quiz, setQuiz] = useState<ConfirmQuizInfo | null>(null);

  const load = useCallback(async () => {
    const warm = subjectId ? getCachedCurriculum(userId, subjectId) : null;
    if (warm) {
      setCourse(warm);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setLocked(null);
    try {
      const { data } = await apiClient.get<CourseCurriculum>(`/lessons/subject/${subjectId}`);
      setCachedCurriculum(userId, data);
      setCourse(data);
    } catch (error) {
      if (!warm) setCourse(null);
      const lock = courseLockedInfo(error);
      if (lock) setLocked(lock); else console.error('Error fetching curriculum:', error);
    } finally {
      setLoading(false);
    }
  }, [subjectId, userId]);
  useEffect(() => { void load(); }, [load]);

  const primaryLesson = nextLesson(course ?? undefined) ?? course?.topics.flatMap((topic) => topic.lessons ?? [])[0];
  useEffect(() => {
    if (primaryLesson?.id) prefetchLesson(userId, primaryLesson.id);
  }, [userId, primaryLesson?.id]);

  if (locked && subjectId) return <CourseUnlockPanel subjectId={subjectId} subjectName={locked.subjectName} onUnlocked={load} />;

  if (!course && !loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-16 text-center">
        <BookOpen className="mx-auto size-12 text-slate-400" />
        <h1 className="text-xl font-bold text-slate-900">Không tìm thấy khóa học</h1>
        <p className="text-slate-600">Môn học không tồn tại hoặc đã bị gỡ khỏi hệ thống.</p>
        <Link to="/courses" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-blue-700 px-6 font-bold text-white hover:bg-blue-800"><ArrowLeft className="size-4" /> Tất cả môn học</Link>
      </div>
    );
  }

  const lesson = primaryLesson;
  const action = 'inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full px-6 font-bold transition-transform hover:-translate-y-0.5';

  return (
    <div className="subject-theme mx-auto max-w-5xl space-y-8 px-4 py-8 sm:px-6"
      style={subjectStyle(course?.subject_name ?? hint?.name ?? '', course?.subject_code ?? hint?.code)}>
      {/* One banner for both states: replacing it would cut the growing picture short. */}
      {course || hint?.name ? (
        <SubjectHero name={course?.subject_name ?? hint?.name ?? ''} code={course?.subject_code ?? hint?.code} back={backLink}>
          {course ? <>
            {course.subject_description && <p className="mt-3 max-w-xl leading-relaxed text-white/90">{course.subject_description}</p>}
            <p className="mt-4 font-semibold">{course.topics.length} chương, {course.total_lessons} bài, {course.total_quizzes} đề trắc nghiệm</p>
            {!isTeacher && !isAdmin && course.completed_lessons > 0 && (
              <div className="mt-3 flex items-center gap-3">
                <div className="h-2 w-52 overflow-hidden rounded-full bg-white/25" role="progressbar" aria-label="Đã học" aria-valuenow={course.progress_percent} aria-valuemin={0} aria-valuemax={100}><div className="h-full rounded-full bg-white transition-[width] duration-700" style={{ width: `${course.progress_percent}%` }} /></div>
                <span className="font-semibold">{course.completed_lessons}/{course.total_lessons} bài</span>
              </div>
            )}
            <div className="mt-6 flex flex-wrap gap-3">
              {lesson && (
                <Link
                  to={`/courses/${course.subject_id}/lessons/${lesson.id}`}
                  onPointerEnter={() => prefetchLesson(userId, lesson.id)}
                  onFocus={() => prefetchLesson(userId, lesson.id)}
                  className={`${action} bg-white text-slate-900`}
                >
                  {course.completed_lessons > 0 ? 'Học tiếp' : 'Bắt đầu học'} <ArrowRight className="size-5" />
                </Link>
              )}
              <Link
                to={`/practice?subject=${course.subject_id}`}
                onPointerEnter={() => quizRequest.prepare()}
                onFocus={() => quizRequest.prepare()}
                className={`${action} bg-black/25`}
              >
                <FileCheck2 className="size-5" /> Luyện đề
              </Link>
              {course.subject_code === 'COMP303' && (
                <Link to={`/network-lab?subject=${course.subject_id}`} className={`${action} bg-black/25`}><Network className="size-5" /> Phòng thực hành RouterSim</Link>
              )}
              {course.subject_code === 'AI-K74' && (
                <Link to={`/ai-lab?subject=${course.subject_id}`} className={`${action} bg-amber-400 text-slate-950 hover:bg-amber-300`}><Code2 className="size-5" /> Phòng thực hành AI (Colab)</Link>
              )}
              {isTeacher && <Link to="/teacher/subjects" className={`${action} bg-black/25`}><Settings className="size-5" /> Sửa bài học</Link>}
            </div>
          </> : <div className="h-40" role="status"><span className="sr-only">Đang tải khóa học...</span></div>}
        </SubjectHero>
      ) : <div className="skeleton h-72 rounded-[28px]" role="status"><span className="sr-only">Đang tải khóa học...</span></div>}

      {!course ? [0, 1, 2].map((key) => <div key={key} className="skeleton h-16 rounded-2xl" />) : (
        <section aria-labelledby="route-title">
          <h2 id="route-title" className="mb-6 text-2xl font-extrabold tracking-tight text-slate-900">Lộ trình học</h2>
          {course.topics.length === 0
            ? <p className="rounded-[28px] bg-white px-6 py-14 text-center text-slate-600">Môn này chưa có chương nào.</p>
            : <CourseRoute course={course} color={subjectLook(course.subject_name, course.subject_code).color} onQuiz={(q) => {
                if (isAdmin || isTeacher) {
                  void navigate(`/teacher/quizzes/${q.id}/preview`);
                } else {
                  setQuiz(q);
                }
              }} />}
        </section>
      )}

      <ConfirmStartQuizModal isOpen={!!quiz} onClose={() => setQuiz(null)} quiz={quiz}
        onConfirm={async () => {
          if (!quiz) return;
          const qid = quiz.id;
          const returnTo = `/courses/${subjectId}`;
          try {
            const [, bundle] = await Promise.all([preloadQuizPlayer(), fetchQuizAttemptBundle(qid)]);
            setQuiz(null);
            if (bundle.alreadyFinishedAttemptId) {
              void navigate(`/results/${bundle.alreadyFinishedAttemptId}`, { state: { returnTo } });
            } else {
              void navigate(`/practice/${qid}`, { state: { returnTo, preloadedAttempt: bundle } });
            }
          } catch (err: any) {
            toast.error(err.response?.data?.detail?.error?.message || 'Không thể bắt đầu bài làm');
          }
        }} />
    </div>
  );
};
