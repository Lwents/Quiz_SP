import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Eye, Play } from 'lucide-react';
import { subjectLook } from '../../../shared/components/SubjectArt';
import type { DifficultyLevel, Quiz } from '../../../shared/types';

const DIFFICULTY: Record<DifficultyLevel, string> = { EASY: 'Dễ', MEDIUM: 'Trung bình', HARD: 'Nâng cao' };

/** One quiz as an exam ticket: what it is on the left, how many questions and the way in on the stub. */
export function QuizTicket({ quiz, subjectName, subjectCode, inProgress, canSeeAnswers, onStart }: {
  quiz: Quiz;
  subjectName: string;
  subjectCode?: string;
  inProgress: boolean;
  canSeeAnswers: boolean;
  onStart: (inProgress: boolean) => void;
}) {
  return (
    <div className="drop-shadow-[0_8px_14px_#0f172a14] transition-[filter] duration-300 hover:drop-shadow-[0_16px_22px_#0f172a26]">
      <article className="ticket ticket-quiz flex h-full min-h-44 rounded-[20px] bg-white" style={{ '--subject': subjectLook(subjectName, subjectCode).color } as CSSProperties}>
        <div className="flex min-w-0 flex-1 flex-col p-5 sm:p-6">
          <h3 className="text-lg font-bold leading-snug text-slate-900">{quiz.title}</h3>
          {quiz.description && <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">{quiz.description}</p>}
          <p className="mt-auto pt-4 text-sm font-medium text-slate-700">
            {quiz.duration_minutes > 0 ? `${quiz.duration_minutes} phút` : 'Không giới hạn giờ'}, {(DIFFICULTY[quiz.difficulty] ?? DIFFICULTY.MEDIUM).toLowerCase()}
          </p>
          {canSeeAnswers && (
            <Link to={`/answers/${quiz.id}`} className="-mb-2 mt-1 inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-bold text-emerald-700 hover:text-emerald-900"><Eye className="size-4" /> Xem đáp án</Link>
          )}
        </div>
        <div className={`flex w-28 shrink-0 flex-col items-center justify-between border-l-2 border-dashed p-3 sm:w-[148px] sm:p-4 text-center ${inProgress ? 'border-amber-600/50 bg-amber-300 text-amber-950' : 'border-white/50 bg-(--subject) text-white'}`}>
          <p className="my-auto"><span className="block text-5xl font-extrabold leading-none tracking-tighter">{quiz.question_count ?? 0}</span><span className="text-sm font-semibold">câu</span></p>
          <button data-quiz-entry={quiz.id} type="button" onClick={() => onStart(inProgress)} aria-label={`${inProgress ? 'Làm tiếp' : 'Làm bài'}: ${quiz.title}`}
            className={`inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-sm font-bold ${inProgress ? 'bg-amber-950 text-white' : 'bg-white text-slate-900'}`}>
            {inProgress ? <><Play className="size-4 fill-current max-sm:hidden" /> Làm tiếp</> : <>Làm bài <ArrowRight className="size-4 max-sm:hidden" /></>}
          </button>
        </div>
      </article>
    </div>
  );
}
