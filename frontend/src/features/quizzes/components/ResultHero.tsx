import { Link } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
import { RollingNumber } from '../../../shared/components/RollingNumber';
import { Sky } from '../../../shared/components/Sky';
import type { AttemptResult } from '../../../shared/types';

const duration = (seconds: number) => `${Math.floor(seconds / 60)} phút ${seconds % 60} giây`;

/** The score over a landscape: the more answers are right, the higher the sun climbs. The sky is mirrored to keep it off the text. */
export function ResultHero({ result }: { result: AttemptResult }) {
  const facts = [
    { label: 'Câu đúng', value: result.correct_count, dot: 'bg-emerald-600' },
    { label: 'Câu sai', value: result.incorrect_count, dot: 'bg-rose-600' },
    { label: 'Chưa trả lời', value: result.unanswered_count, dot: 'bg-slate-400' },
    { label: 'Thời gian làm', value: duration(result.duration_seconds), dot: 'bg-blue-700' },
  ];
  return (
    <section className="mb-10 overflow-hidden rounded-[28px] bg-white shadow-[0_24px_50px_-34px_#0f172a99]">
      <div className="relative isolate px-6 pb-24 pt-8 text-[#12304a] sm:px-10 sm:pb-28 sm:pt-10">
        <Sky progress={0.05 + (result.percentage / 100) * 0.4} className="absolute inset-0 -z-10 -scale-x-100" />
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
        <Link to={`/practice/${result.quiz_id}`} className="inline-flex min-h-12 items-center gap-2 rounded-full bg-blue-700 px-6 font-bold text-white hover:bg-blue-800"><RotateCcw className="size-4" /> Làm lại</Link>
      </div>
    </section>
  );
}
