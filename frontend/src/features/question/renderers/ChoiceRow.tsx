import type { ReactNode } from 'react';
import { Check } from 'lucide-react';
import { cn } from '../../../shared/utils/cn';

const TONES = {
  plain: 'border-slate-200 bg-white hover:border-slate-400',
  checked: 'border-blue-700 bg-blue-50 text-blue-950 shadow-[0_12px_26px_-16px_#1d4ed8a6]',
  correct: 'border-emerald-600 bg-emerald-50 text-emerald-950',
  wrong: 'border-rose-500 bg-rose-50 text-rose-950',
};
const MARKS = { plain: '', checked: 'border-blue-700 bg-blue-700', correct: 'border-emerald-700 bg-emerald-700', wrong: 'border-rose-600 bg-rose-600' };

/** One answer to pick. The real radio or checkbox stays in place for keyboards and screen readers. */
export function ChoiceRow({ type, name, checked, disabled, result, onChange, children }: {
  type: 'radio' | 'checkbox';
  name: string;
  checked: boolean;
  disabled?: boolean;
  /** Set when the answers are shown. */
  result?: 'correct' | 'wrong';
  onChange: () => void;
  children: ReactNode;
}) {
  const tone = result ?? (checked ? 'checked' : 'plain');
  return (
    <label data-checked={checked || undefined} data-disabled={disabled || undefined}
      className={cn('choice relative flex min-h-14 cursor-pointer select-none items-center gap-4 rounded-[20px] border-2 px-4 py-3 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue-500', TONES[tone], disabled && 'cursor-not-allowed opacity-70')}>
      <input type={type} name={name} checked={checked} disabled={disabled} onChange={onChange} className="absolute size-7 cursor-[inherit] opacity-0" />
      <span aria-hidden="true" className={cn('choice-mark grid size-7 shrink-0 place-items-center border-2 border-slate-400 text-white', type === 'radio' ? 'rounded-full' : 'rounded-lg', checked && MARKS[tone])}>
        <Check className="size-4" strokeWidth={4} />
      </span>
      <span className="min-w-0 flex-1 text-base font-medium leading-relaxed [overflow-wrap:anywhere]">{children}</span>
      {result && <span className={cn('shrink-0 rounded-full px-2.5 py-1 text-xs font-bold', result === 'correct' ? 'bg-emerald-200 text-emerald-900' : 'bg-rose-200 text-rose-900')}>{result === 'correct' ? 'Đáp án đúng' : 'Đã chọn'}</span>}
    </label>
  );
}
