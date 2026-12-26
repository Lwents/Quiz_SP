import { subjectStyle } from '../../../shared/components/SubjectArt';
import { ConfirmStartQuizModal, ConfirmQuizInfo } from "../components/ConfirmStartQuizModal";
import { useNavigate } from "react-router-dom";
import React, { useState, useEffect, useMemo, useDeferredValue } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiClient } from '../../../shared/api/client';
import { toast } from '../../../shared/stores/toastStore';
import { Quiz, Subject } from '../../../shared/types';
import { SubjectCard, SubjectCardsLoading, SubjectHero } from '../../../shared/components/SubjectCard';
import { growArt } from '../../../shared/motion/growArt';
import { PageHead } from '../../banners/PageHead';
import { quizRequest } from '../quizListRequest';
import { fetchQuizAttemptBundle, preloadQuizPlayer, type PreloadedAttemptBundle } from '../attemptStart';
import { QuizTicket } from '../components/QuizTicket';
import { useAuthStore } from '../../../shared/stores/authStore';
import { useFeature } from '../../../shared/stores/featureStore';
import {
  Search,
  BookOpen,
  ArrowLeft,
  Play,
  Wrench,
} from 'lucide-react';
import { AnswerSuggestionsBanner } from '../../answer-suggestions/components/AnswerSuggestionsBanner';
import { ExamBanner } from '../../exam-schedule/components/ExamBanner';

export const QuizListPage: React.FC = () => {
  const navigate = useNavigate();
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [selectedQuizForConfirm, setSelectedQuizForConfirm] = useState<ConfirmQuizInfo | null>(null);

  const handleOpenQuizConfirm = (
    qz: { id: string; title: string; duration_minutes: number; pass_score?: number; max_attempts?: number; allow_restart?: boolean; question_count?: number },
    inProgress?: boolean,
  ) => {
    setSelectedQuizForConfirm({
      id: qz.id,
      title: qz.title,
      duration_minutes: qz.duration_minutes,
      pass_score: qz.pass_score,
      max_attempts: qz.max_attempts,
      allow_restart: qz.allow_restart,
      question_count: qz.question_count,
      isInProgress: inProgress,
    });
    setQuizModalOpen(true);
  };

  const [searchParams, setSearchParams] = useSearchParams();
  const selectedSubject = searchParams.get('subject') || '';

  const openQuiz = (qid: string, preloadedAttempt?: PreloadedAttemptBundle) => {
    const returnTo = selectedSubject ? `/practice?subject=${encodeURIComponent(selectedSubject)}` : '/practice';
    if (preloadedAttempt?.alreadyFinishedAttemptId) {
      navigate(`/results/${preloadedAttempt.alreadyFinishedAttemptId}`, { state: { returnTo } });
      return;
    }
    navigate(`/practice/${qid}`, { state: { returnTo, preloadedAttempt } });
  };

  const handleRestart = async () => {
    if (!selectedQuizForConfirm) return;
    const qid = selectedQuizForConfirm.id;
    try {
      await apiClient.delete(`/attempts/quiz/${qid}/in-progress`);
      const [, bundle] = await Promise.all([preloadQuizPlayer(), fetchQuizAttemptBundle(qid)]);
      setQuizModalOpen(false);
      openQuiz(qid, bundle);
    } catch (err: any) {
      toast.error(err.response?.data?.detail?.error?.message || 'Không xóa được bài cũ. Hãy thử lại.');
    }
  };

  const handleConfirmStart = async () => {
    if (!selectedQuizForConfirm) return;
    const qid = selectedQuizForConfirm.id;
    try {
      const [, bundle] = await Promise.all([preloadQuizPlayer(), fetchQuizAttemptBundle(qid)]);
      setQuizModalOpen(false);
      openQuiz(qid, bundle);
    } catch (err: any) {
      toast.error(err.response?.data?.detail?.error?.message || 'Không thể bắt đầu bài làm');
    }
  };
  const initialQuizData = quizRequest.peek();
  const [allQuizzes, setAllQuizzes] = useState<Quiz[]>(() => initialQuizData?.[0].data ?? []);
  const [subjects, setSubjects] = useState<Subject[]>(() => initialQuizData?.[1].data ?? []);
  const [activeQuizIds, setActiveQuizIds] = useState<string[]>(() => initialQuizData?.[2].data || []);
  const [answerQuizIds, setAnswerQuizIds] = useState<string[]>(() => initialQuizData?.[3].data?.quiz_ids || []);
  const [loading, setLoading] = useState(() => !initialQuizData);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const { user } = useAuthStore();
  const showTools = useFeature('tools');
  const showExams = useFeature('exam_schedule');
  const showSuggestions = useFeature('answer_suggestions');

  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('');

  // Initial fetch of all quizzes, subjects, and active in-progress attempts
  useEffect(() => {
    let active = true;
    quizRequest.take()
      .then(([quizzes, subjects, attempts, answers]) => {
        if (!active) return;
        setAllQuizzes(quizzes.data);
        setSubjects(subjects.data);
        setActiveQuizIds(attempts.data || []);
        setAnswerQuizIds(answers.data?.quiz_ids || []);
      })
      .catch(err => console.error('Error fetching initial data:', err))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
  };

  const handleSelectSubject = (subId: string) => {
    if (subId) {
      setSearchParams({ subject: subId });
    } else {
      setSearchParams({});
    }
  };

  const handleBackToSubjects = () => {
    setSearch('');
    setSelectedDifficulty('');
    setSearchParams({});
  };

  // Count quizzes per subject
  const quizCountBySubject = useMemo(() => {
    const counts: Record<string, number> = {};
    allQuizzes.forEach((q) => {
      if (q.subject_id) counts[q.subject_id] = (counts[q.subject_id] || 0) + 1;
    });
    return counts;
  }, [allQuizzes]);

  // Only subjects that already have quizzes are listed; a locked course stays visible so it can be
  // unlocked, and the subject opened via ?subject= is kept.
  const visibleSubjects = useMemo(() => subjects.filter(
    (s) => s.has_access === false || s.id === selectedSubject || (quizCountBySubject[s.id] || 0) > 0,
  ), [subjects, selectedSubject, quizCountBySubject]);

  // Filter already-loaded quizzes locally so opening a subject or toggling difficulty is instant (0ms).
  const shownQuizzes = useMemo(() => {
    if (!selectedSubject) return [];
    const term = deferredSearch.trim().toLowerCase();
    return allQuizzes.filter((q) => {
      if (q.subject_id !== selectedSubject) return false;
      if (selectedDifficulty && q.difficulty !== selectedDifficulty) return false;
      if (term && !q.title.toLowerCase().includes(term) && !(q.description || '').toLowerCase().includes(term)) return false;
      return true;
    });
  }, [allQuizzes, selectedSubject, selectedDifficulty, deferredSearch]);
  const activeSubjectObj = subjects.find((s) => s.id === selectedSubject);
  // Inside a subject only its own unfinished quiz is offered.
  const inProgressQuiz = allQuizzes.find((q) => activeQuizIds.includes(q.id) && (!selectedSubject || q.subject_id === selectedSubject));

  const pendingSubjectId = selectedQuizForConfirm && allQuizzes.find((quiz) => quiz.id === selectedQuizForConfirm.id)?.subject_id;
  const themeSubject = activeSubjectObj ?? subjects.find((subject) => subject.id === pendingSubjectId);
  return (
    <div className="subject-theme max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8"
      style={themeSubject && subjectStyle(themeSubject.name, themeSubject.code)}>
      {!selectedSubject && (
        <PageHead title="Luyện tập" about="Chọn môn để xem các đề trắc nghiệm.">
          {user?.role === 'STUDENT' && showTools && (
            <Link to="/tools" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-blue-700 hover:text-blue-900">
              <Wrench className="size-4" /> Công cụ theo môn
            </Link>
          )}
        </PageHead>
      )}

      {inProgressQuiz && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[28px] bg-amber-300 p-5 text-amber-950 sm:px-7">
          <div className="min-w-0">
            <p className="text-sm font-semibold">Bài đang làm dở. Câu đã trả lời được giữ nguyên{inProgressQuiz.duration_minutes > 0 && ', đồng hồ vẫn chạy'}.</p>
            <p className="mt-0.5 text-lg font-bold">{inProgressQuiz.title}</p>
          </div>
          <button type="button" data-quiz-entry={inProgressQuiz.id} onClick={() => handleOpenQuizConfirm(inProgressQuiz, true)} className="inline-flex min-h-12 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-amber-950 px-6 font-bold text-white hover:bg-black">
            <Play className="size-4 fill-white" /> Làm tiếp
          </button>
        </div>
      )}

      {loading ? (
        <SubjectCardsLoading label="Đang tải danh mục bài thi..." />
      ) : !selectedSubject ? (
        visibleSubjects.length === 0 ? (
          <div className="rounded-[28px] bg-white px-6 py-16 text-center">
            <BookOpen className="mx-auto mb-3 size-11 text-slate-400" />
            <p className="text-slate-600">Chưa có môn nào có đề thi.</p>
          </div>
        ) : (
          <div className="stagger grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleSubjects.map((sub) => {
              // Quizzes of a locked course stay hidden until it is unlocked on the course page.
              const locked = sub.has_access === false;
              const quizCount = quizCountBySubject[sub.id] || 0;
              return (
                <SubjectCard key={sub.id} name={sub.name} code={sub.code} locked={locked}
                  note={locked ? 'Cần mật khẩu' : `${quizCount} đề`}
                  action={locked ? 'Mở khóa' : 'Xem đề'}
                  onAction={(picture) => (locked ? navigate(`/courses/${sub.id}`) : growArt(picture, () => handleSelectSubject(sub.id)))} />
              );
            })}
          </div>
        )
      ) : (
        /* STEP 2: ĐÃ CHỌN MÔN HỌC - HIỂN THỊ DANH SÁCH QUIZ CỦA MÔN ĐÓ */
        <div className="space-y-6">
          <SubjectHero name={activeSubjectObj?.name ?? 'Đề trắc nghiệm'} code={activeSubjectObj?.code}
            back={<button type="button" onClick={handleBackToSubjects} className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-white/90 hover:text-white"><ArrowLeft className="size-4" /> Chọn môn khác</button>}>
            {activeSubjectObj?.description && <p className="mt-3 max-w-xl leading-relaxed text-white/90">{activeSubjectObj.description}</p>}
            <p className="mt-4 font-semibold">{shownQuizzes.length} đề</p>
          </SubjectHero>

          {/* Filter and Search Bar */}
          <div className="rounded-[24px] bg-white p-3 sm:p-4">
            <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-8 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm kiếm bài tập theo tên..."
                  className="w-full pl-10 pr-4 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-(--subject) bg-white"
                />
              </div>

              <div className="sm:col-span-3">
                <select
                  value={selectedDifficulty}
                  onChange={(e) => setSelectedDifficulty(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-(--subject) bg-white"
                >
                  <option value="">Tất cả độ khó</option>
                  <option value="EASY">Dễ</option>
                  <option value="MEDIUM">Trung bình</option>
                  <option value="HARD">Khó</option>
                </select>
              </div>

              <div className="sm:col-span-1">
                <button
                  type="submit"
                  className="w-full py-2 bg-(--subject) hover:bg-(--subject-dark) text-white font-semibold text-sm rounded-xl transition shadow-xs flex items-center justify-center cursor-pointer"
                >
                  Lọc
                </button>
              </div>
            </form>
          </div>

          {shownQuizzes.length === 0 ? (
            <div className="rounded-[28px] bg-white px-6 py-16 text-center">
              <BookOpen className="mx-auto mb-3 size-11 text-slate-400" />
              <p className="text-slate-600">Không có đề nào khớp. Thử bỏ bớt bộ lọc.</p>
            </div>
          ) : (
            <div className="stagger grid grid-cols-1 gap-4 lg:grid-cols-2">
              {shownQuizzes.map((quiz) => (
                <QuizTicket key={quiz.id} quiz={quiz} subjectName={activeSubjectObj?.name ?? ''} subjectCode={activeSubjectObj?.code} inProgress={activeQuizIds.includes(quiz.id)}
                  canSeeAnswers={answerQuizIds.includes(quiz.id)} onStart={(inProgress) => handleOpenQuizConfirm(quiz, inProgress)} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Reminders come after the quizzes: useful, but not why the page was opened. */}
      {user && showExams && <ExamBanner />}
      {user && showSuggestions && <AnswerSuggestionsBanner subjectName={selectedSubject ? activeSubjectObj?.name : undefined} />}

      {/* Modal Xác nhận làm bài thi */}
      <ConfirmStartQuizModal
        isOpen={quizModalOpen}
        onClose={() => setQuizModalOpen(false)}
        onConfirm={handleConfirmStart}
        onRestart={handleRestart}
        quiz={selectedQuizForConfirm}
      />
    </div>
  );
};
