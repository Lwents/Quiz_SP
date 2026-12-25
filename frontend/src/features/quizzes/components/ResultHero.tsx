import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, RotateCcw } from 'lucide-react';
import { RollingNumber } from '../../../shared/components/RollingNumber';
import { useAuthStore } from '../../../shared/stores/authStore';
import { toast } from '../../../shared/stores/toastStore';
import type { AttemptResult } from '../../../shared/types';
import { fetchQuizAttemptBundle, preloadQuizPlayer } from '../attemptStart';

const duration = (seconds: number) => `${Math.floor(seconds / 60)} phút ${seconds % 60} giây`;

export function ResultHero({ result }: { result: AttemptResult }) {
  const navigate = useNavigate();
  const isStudent = useAuthStore((state) => state.user?.role === 'STUDENT');
  const [retaking, setRetaking] = useState(false);
  const facts = [
    { label: 'Câu đúng', value: result.correct_count, dot: 'bg-emerald-600' },
    { label: 'Câu sai', value: result.incorrect_count, dot: 'bg-rose-600' },
    { label: 'Chưa trả lời', value: result.unanswered_count, dot: 'bg-slate-400' },
    { label: 'Thời gian làm', value: duration(result.duration_seconds), dot: 'bg-blue-700' },
  ];

  const handleRetake = async () => {
    if (retaking) return;
    setRetaking(true);
    try {
      const [, bundle] = await Promise.all([preloadQuizPlayer(), fetchQuizAttemptBundle(result.quiz_id)]);
      if (bundle.alreadyFinishedAttemptId) {
        navigate(`/results/${bundle.alreadyFinishedAttemptId}`);
      } else {
        navigate(`/practice/${result.quiz_id}`, { state: { preloadedAttempt: bundle } });
      }
    } catch (err: any) {
      toast.error(err.response?.data?.detail?.error?.message || 'Không thể bắt đầu bài làm');
      setRetaking(false);
    }
  };

  return (
    <section className="mb-10 overflow-hidden rounded-[28px] bg-white shadow-[0_24px_50px_-34px_#0f172a99]">
      <div className="themed rings px-6 py-8 sm:px-10 sm:py-10">
        <h1 className="max-w-xl text-xl font-bold leading-snug text-balance sm:text-2xl">{result.quiz_title}</h1>
        <p className="mt-5 text-7xl font-extrabold leading-none tracking-tighter sm:text-8xl"><RollingNumber value={result.score} /><span className="text-3xl font-bold tracking-tight sm:text-4xl"> / {result.max_score}</span></p>
        <p className="mt-4 text-lg font-bold">{result.passed ? 'Đạt' : 'Chưa đạt'}, đúng {result.percentage}%</p>
      </div>
      <div className="flex flex-wrap items-center gap-x-10 gap-y-5 px-6 py-6 sm:px-10">
        <dl className="grid w-full grid-cols-2 sm:w-auto sm:flex-1 gap-x-8 gap-y-4 sm:flex sm:flex-wrap">
          {facts.map((fact) => (
            <div key={fact.label}>
              <dt className="flex items-center gap-2 text-sm text-slate-600"><i className={`size-2.5 shrink-0 rounded-full ${fact.dot}`} />{fact.label}</dt>
              <dd className="mt-0.5 text-xl font-bold text-slate-900">{fact.value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-wrap items-center gap-2.5">
          {isStudent ? (
            <button
              type="button"
              disabled={retaking}
              onMouseEnter={() => { void preloadQuizPlayer(); }}
              onClick={() => void handleRetake()}
              data-quiz-entry={result.quiz_id}
              className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-blue-700 px-6 font-bold text-white hover:bg-blue-800 disabled:opacity-75"
            >
              {retaking ? <span className="size-4 rounded-full border-2 border-white border-t-transparent animate-spin" /> : <RotateCcw className="size-4" />}
              {retaking ? 'Đang mở...' : 'Làm lại'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate(`/teacher/quizzes/${result.quiz_id}/preview`)}
              className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-blue-700 px-6 font-bold text-white hover:bg-blue-800"
            >
              <Eye className="size-4" /> Xem đề &amp; đáp án
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
