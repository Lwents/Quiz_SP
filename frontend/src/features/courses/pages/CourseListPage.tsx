import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, Settings } from 'lucide-react';
import { Segmented } from '../../../shared/components/Segmented';
import { SubjectCard, SubjectCardsLoading } from '../../../shared/components/SubjectCard';
import { growArt } from '../../../shared/motion/growArt';
import { useAuthStore } from '../../../shared/stores/authStore';
import { useFeature } from '../../../shared/stores/featureStore';
import type { CourseCurriculum, Subject } from '../../../shared/types';
import { USUAL_BANNER } from '../../banners/catalog';
import { toBannerCourses } from '../../banners/progress';
import { useBannerStore } from '../../banners/store';
import { WelcomeBanner } from '../../banners/WelcomeBanner';
import { examApi, type ExamEvent } from '../../exam-schedule/api';
import { CourseSheet } from '../components/CourseSheet';
import { setCachedCurriculum } from '../lessonCache';
import { coursesRequest } from '../loadCourses';
import { isUnderWay } from '../progress';

type Filter = 'all' | 'studying';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'Tất cả' },
  { value: 'studying', label: 'Đang học' },
];
const EMPTY: Record<Filter, string> = {
  all: 'Hệ thống đang chuẩn bị nội dung khóa học mới.',
  studying: 'Bạn chưa học dở môn nào. Mở một môn và học xong bài đầu tiên, môn đó sẽ hiện ở đây.',
};

export const CourseListPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const isTeacher = user?.role === 'TEACHER';
  const showExams = useFeature('exam_schedule');
  const { banner, load: loadBanner } = useBannerStore();
  const initialCourses = coursesRequest.peek();
  const [subjects, setSubjects] = useState<Subject[]>(() => initialCourses?.subjects ?? []);
  const [courses, setCourses] = useState<Record<string, CourseCurriculum>>(() =>
    initialCourses ? Object.fromEntries(initialCourses.courses.map((course) => [course.subject_id, course])) : {},
  );
  const [exams, setExams] = useState<ExamEvent[] | null>(null);
  const [loading, setLoading] = useState(() => !initialCourses);
  const [filter, setFilter] = useState<Filter>('all');
  const [opened, setOpened] = useState<Subject | null>(null);

  // Only learners choose a banner; teachers see the usual one.
  useEffect(() => { if (!isTeacher) void loadBanner(); }, [isTeacher, loadBanner]);

  useEffect(() => {
    let alive = true;
    coursesRequest.take()
      .then((loaded) => {
        if (!alive) return;
        loaded.courses.forEach((course) => setCachedCurriculum(user?.id, course));
        setSubjects(loaded.subjects);
        setCourses(Object.fromEntries(loaded.courses.map((course) => [course.subject_id, course])));
      })
      .catch((error) => console.error('Error fetching subjects:', error))
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [user?.id]);

  useEffect(() => {
    if (user?.role !== 'STUDENT' || !showExams) return;
    let alive = true;
    examApi.overview()
      .then((overview) => { if (alive) setExams(overview.events.filter((event) => event.days_left >= 0)); })
      .catch(() => { if (alive) setExams([]); });
    return () => { alive = false; };
  }, [user?.role, showExams]);

  const shown = useMemo(() => {
    if (filter === 'studying') return subjects.filter((subject) => isUnderWay(courses[subject.id]));
    return subjects;
  }, [filter, subjects, courses]);

  const bannerCourses = useMemo(() => (loading ? null : toBannerCourses(Object.values(courses), isTeacher)), [loading, courses, isTeacher]);

  const shownBanner = isTeacher ? USUAL_BANNER : banner;

  const study = (subject: Subject, picture: HTMLElement | null) =>
    growArt(picture, () => { void navigate(`/courses/${subject.id}`, { state: { name: subject.name, code: subject.code } }); });

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
      <WelcomeBanner banner={shownBanner} name={user?.full_name} courses={bannerCourses}
        exam={isTeacher || !showExams || exams === null || loading ? undefined : exams.find((exam) => !exam.studied)}
        note={isTeacher ? 'Các môn đang mở trên hệ thống, đúng như học viên nhìn thấy.' : undefined}
        onPick={(id) => setOpened(subjects.find((subject) => subject.id === id) ?? null)} />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Môn học</h2>
        {!isTeacher && subjects.length > 0 && <Segmented label="Lọc môn học" options={FILTERS} value={filter} onChange={setFilter} />}
      </div>

      {loading ? (
        <SubjectCardsLoading label="Đang tải danh sách khóa học..." />
      ) : shown.length === 0 ? (
        <div className="rounded-[28px] bg-white px-6 py-16 text-center">
          <BookOpen className="mx-auto mb-3 size-11 text-slate-400" />
          <p className="mx-auto max-w-md text-slate-600">{EMPTY[filter]}</p>
        </div>
      ) : (
        <div key={filter} className="stagger grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((subject) => {
            const course = courses[subject.id];
            const locked = subject.has_access === false;
            const lessons = course?.total_lessons ?? 0;
            return (
              <SubjectCard key={subject.id} name={subject.name} code={subject.code} locked={locked}
                note={locked ? 'Cần mật khẩu' : !isTeacher && course?.completed_lessons ? `${course.completed_lessons}/${lessons} bài` : [lessons > 0 && `${lessons} bài`, course?.total_quizzes && `${course.total_quizzes} đề`].filter(Boolean).join(', ') || 'Sắp có bài'}
                percent={!isTeacher && course?.completed_lessons ? course.progress_percent : undefined}
                action={locked ? 'Mở khóa' : 'Vào học'} onAction={(picture) => study(subject, picture)} onOpen={locked ? undefined : () => setOpened(subject)}
                corner={isTeacher && <Link to="/teacher/subjects" title="Quản lý môn học" aria-label={`Quản lý môn ${subject.name}`} className="grid size-11 place-items-center rounded-full bg-black/30 text-white hover:bg-black/45"><Settings className="size-5" /></Link>} />
            );
          })}
        </div>
      )}

      <CourseSheet subject={opened} course={opened ? courses[opened.id] : undefined} onClose={() => setOpened(null)}
        onStudy={study} onPractice={(subject) => void navigate(`/practice?subject=${subject.id}`)} />
    </div>
  );
};
