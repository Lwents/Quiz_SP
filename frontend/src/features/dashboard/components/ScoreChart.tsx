import { Link } from 'react-router-dom';

export interface AttemptSummary { attempt_id: string; quiz_title: string; score: number; max_score: number; percentage: number; duration_seconds: number; submitted_at?: string }

export const dayOf = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' }) : '');

/** Score of each recent attempt, oldest first. The table below the chart holds the same numbers. */
export function ScoreChart({ attempts }: { attempts: AttemptSummary[] }) {
  const bars = [...attempts].reverse();
  return (
    <div className="relative mt-6 pl-10">
      {[100, 50, 0].map((level) => (
        <div key={level} aria-hidden="true" className="absolute inset-x-0 flex items-center gap-2 text-xs tabular-nums text-slate-500" style={{ top: `${(100 - level) * 1.8}px`, transform: 'translateY(-50%)' }}>
          <span className="w-8 text-right">{level}%</span><i className="h-px flex-1 bg-slate-200" />
        </div>
      ))}
      <ol className="relative flex h-[180px] items-end gap-1.5 sm:gap-3">
        {bars.map((attempt, index) => (
          <li key={attempt.attempt_id} className="group relative flex h-full min-w-0 flex-1 items-end justify-center">
            <Link state={{ returnTo: '/dashboard' }} to={`/results/${attempt.attempt_id}`} aria-label={`${attempt.quiz_title}: ${attempt.percentage}%`} className="absolute inset-0 z-10 rounded-lg" />
            <i className="score-bar w-full max-w-9 rounded-t bg-blue-600 transition-colors group-hover:bg-blue-800" style={{ height: `max(3px, ${attempt.percentage}%)`, '--i': index } as React.CSSProperties} />
            <div role="tooltip" className={`pointer-events-none absolute bottom-full z-20 mb-2 hidden w-56 rounded-xl bg-slate-900 p-3 text-sm text-white shadow-lg group-focus-within:block group-hover:block ${index < bars.length / 2 ? 'left-0' : 'right-0'}`}>
              <b className="block text-lg">{attempt.percentage}%</b>{attempt.quiz_title}<span className="mt-1 block text-slate-300">{dayOf(attempt.submitted_at)}</span>
            </div>
          </li>
        ))}
      </ol>
      <ol aria-hidden="true" className="mt-2 flex gap-1.5 text-center text-xs tabular-nums text-slate-600 sm:gap-3">
        {bars.map((attempt, index) => <li key={attempt.attempt_id} className={`min-w-0 flex-1 ${index % 2 ? 'max-sm:invisible' : ''}`}><span className="whitespace-nowrap">{dayOf(attempt.submitted_at)}</span></li>)}
      </ol>
    </div>
  );
}
