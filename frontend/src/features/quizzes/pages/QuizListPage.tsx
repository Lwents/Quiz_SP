import { ConfirmStartQuizModal, ConfirmQuizInfo } from "../components/ConfirmStartQuizModal";
import { useNavigate } from "react-router-dom";
import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiClient } from '../../../shared/api/client';
import { toast } from '../../../shared/stores/toastStore';
import { Quiz, Subject } from '../../../shared/types';
import { SubjectCard, SubjectCardsLoading, SubjectHero } from '../../../shared/components/SubjectCard';
import { growArt } from '../../../shared/motion/growArt';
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

  const handleOpenQuizConfirm = (qz: { id: string; title: string; duration_minutes: number; pass_score?: number; question_count?: number }, inProgress?: boolean) => {
    setSelectedQuizForConfirm({
      id: qz.id,
      title: qz.title,
      duration_minutes: qz.duration_minutes,
      pass_score: qz.pass_score,
      question_count: qz.question_count,
      isInProgress: inProgress,
    });
    setQuizModalOpen(true);
  };

  const handleRestart = async () => {
    if (!selectedQuizForConfirm) return;
    const qid = selectedQuizForConfirm.id;
    try {
      await apiClient.delete(`/attempts/quiz/${qid}/in-progress`);
      setQuizModalOpen(false);
      navigate(`/practice/${qid}`);
    } catch {
      toast.error('Không xóa được bài cũ. Hãy thử lại.');
    }
  };

  const handleConfirmStart = () => {
    if (selectedQuizForConfirm) {
      const qid = selectedQuizForConfirm.id;
      setQuizModalOpen(false);
      navigate(`/practice/${qid}`);
    }
  };
  const [searchParams, setSearchParams] = useSearchParams();
  const subjectParam = searchParams.get('subject') || '';

  const [allQuizzes, setAllQuizzes] = useState<Quiz[]>([]);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [activeQuizIds, setActiveQuizIds] = useState<string[]>([]);
  const [answerQuizIds, setAnswerQuizIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const { user } = useAuthStore();
  const showTools = useFeature('tools');
  const showExams = useFeature('exam_schedule');
  const showSuggestions = useFeature('answer_suggestions');

  const [selectedSubject, setSelectedSubject] = useState<string>(subjectParam);
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('');

  // Sync state with URL params
  useEffect(() => {
    setSelectedSubject(subjectParam);
  }, [subjectParam]);

  // Initial fetch of all quizzes, subjects, and active in-progress attempts
  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchInitialData = async () => {
    setLoading(true);
    try {
      const [quizzesRes, subjectsRes, activeRes, answerRes] = await Promise.all([
        apiClient.get('/quizzes'),
        apiClient.get('/subjects'),
        apiClient.get('/attempts/my-active').catch(() => ({ data: [] })),
        apiClient.get('/answer-access/mine').catch(() => ({ data: { quiz_ids: [] } })),
      ]);
      setAllQuizzes(quizzesRes.data);
      setQuizzes(quizzesRes.data);
      setSubjects(subjectsRes.data);
      setActiveQuizIds(activeRes.data || []);
      setAnswerQuizIds(answerRes.data?.quiz_ids || []);
    } catch (err) {
      console.error('Error fetching initial data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch filtered quizzes when subject or difficulty changes
  useEffect(() => {
    if (selectedSubject) {
      fetchFilteredQuizzes();
    }
  }, [selectedSubject, selectedDifficulty]);

  const fetchFilteredQuizzes = async () => {
    if (!selectedSubject) return;
    try {
      const [res, activeRes] = await Promise.all([
        apiClient.get('/quizzes', {
          params: {
            subject_id: selectedSubject,
            difficulty: selectedDifficulty || undefined,
            search: search || undefined,
          },
        }),
        apiClient.get('/attempts/my-active').catch(() => ({ data: [] })),
      ]);
      setQuizzes(res.data);
      setActiveQuizIds(activeRes.data || []);
    } catch (err) {
      console.error('Error fetching quizzes:', err);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchFilteredQuizzes();
  };

  const handleSelectSubject = (subId: string) => {
    setSelectedSubject(subId);
    if (subId) {
      setSearchParams({ subject: subId });
    } else {
      setSearchParams({});
    }
  };

  const handleBackToSubjects = () => {
    setSelectedSubject('');
    setSearchParams({});
  };

  // Count quizzes per subject
  const quizCountBySubject: Record<string, number> = {};
  allQuizzes.forEach((q) => {
    if (q.subject_id) {
      quizCountBySubject[q.subject_id] = (quizCountBySubject[q.subject_id] || 0) + 1;
    }
  });

  // Only subjects that already have quizzes are listed; a locked course stays visible so it can be
  // unlocked, and the subject opened via ?subject= is kept.
  const visibleSubjects = subjects.filter(
    (s) => s.has_access === false || s.id === selectedSubject || (quizCountBySubject[s.id] || 0) > 0,
  );

  // The list of the previous course may still be on screen while this one loads.
  const shownQuizzes = quizzes.filter((q) => q.subject_id === selectedSubject);
  const activeSubjectObj = subjects.find((s) => s.id === selectedSubject);
  const inProgressQuiz = allQuizzes.find((q) => activeQuizIds.includes(q.id));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {!selectedSubject && (
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">Luyện tập</h1>
            <p className="mt-2 text-slate-600">Chọn môn để xem các đề trắc nghiệm.</p>
          </div>
          {user?.role === 'STUDENT' && showTools && (
            <Link to="/tools" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-blue-700 hover:text-blue-900">
              <Wrench className="size-4" /> Công cụ theo môn
            </Link>
          )}
        </div>
      )}

      {inProgressQuiz && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-[28px] bg-amber-300 p-5 text-amber-950 sm:px-7">
          <div className="min-w-0">
            <p className="text-sm font-semibold">Bài đang làm dở. Câu đã trả lời được giữ nguyên{inProgressQuiz.duration_minutes > 0 && ', đồng hồ vẫn chạy'}.</p>
            <p className="mt-0.5 text-lg font-bold">{inProgressQuiz.title}</p>
          </div>
          <button type="button" onClick={() => handleOpenQuizConfirm(inProgressQuiz, true)} className="inline-flex min-h-12 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-amber-950 px-6 font-bold text-white hover:bg-black">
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
              return (
                <SubjectCard key={sub.id} name={sub.name} code={sub.code} locked={locked}
                  note={locked ? 'Cần mật khẩu' : `${quizCountBySubject[sub.id] || 0} đề`} action={locked ? 'Mở khóa' : 'Xem đề'}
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

          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {visibleSubjects.map((s) => (
              <button key={s.id} type="button" aria-pressed={selectedSubject === s.id} onClick={() => handleSelectSubject(s.id)}
                className={`min-h-11 cursor-pointer whitespace-nowrap rounded-full px-4 text-sm font-semibold transition-colors ${selectedSubject === s.id ? 'bg-slate-900 text-white' : 'bg-white text-slate-700 hover:text-slate-950'}`}>
                {s.name}
              </button>
            ))}
          </div>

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
                  className="w-full pl-10 pr-4 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                />
              </div>

              <div className="sm:col-span-3">
                <select
                  value={selectedDifficulty}
                  onChange={(e) => setSelectedDifficulty(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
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
                  className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded-xl transition shadow-xs flex items-center justify-center cursor-pointer"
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
