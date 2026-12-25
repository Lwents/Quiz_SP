import { useLayoutEffect, useState, type ReactNode } from 'react';
import { ArrowRight, Lock } from 'lucide-react';
import { useFeature } from '../stores/featureStore';
import { useNearViewport } from '../motion/useNearViewport';
import { growingArt } from '../motion/growArt';
import { SubjectArt, subjectStyle } from './SubjectArt';

// Pause live drawings outside the viewport without re-rendering the grid on scroll.
const visibility = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
  for (const entry of entries) entry.target.toggleAttribute('data-art-visible', entry.isIntersecting);
});

type CardProps = {
  name: string;
  code: string;
  note: ReactNode;
  /** Shows how much of the course is done. */
  percent?: number;
  locked?: boolean;
  action: string;
  /** The button. `picture` is the card itself, for growArt. */
  onAction: (picture: HTMLElement) => void;
  /** Tapping the rest of the card. Without it the whole card does the same as the button. */
  onOpen?: () => void;
  /** Small corner link, such as course settings for teachers. */
  corner?: ReactNode;
};

/** A course as a picture card: its own drawing and colour, with the facts on a glass label. */
export function SubjectCard({ name, code, note, percent, locked, action, onAction, onOpen, corner }: CardProps) {
  const { ref, draw } = useNearViewport<HTMLElement>();
  const autoplay = useFeature('auto_subject_art');
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element || !draw || !visibility) return;
    visibility.observe(element);
    return () => visibility.unobserve(element);
  }, [ref, draw]);
  const card = (event: React.MouseEvent) => event.currentTarget.closest<HTMLElement>('[data-subject-card]')!;
  return (
    <article ref={ref} data-art-auto={autoplay || undefined} data-art-visible={!visibility || undefined} data-subject-card={code || name} className="subject-card" style={subjectStyle(name, code)}>
      {draw && <SubjectArt name={name} code={code} className="-z-10 size-full min-h-0" />}
      <button type="button" className="absolute inset-0 cursor-pointer rounded-[inherit]" aria-label={onOpen ? `Xem nhanh môn ${name}` : `${action}: ${name}`}
        onClick={(event) => (onOpen ? onOpen() : onAction(card(event)))} />
      {corner && <div className="absolute right-3 top-3">{corner}</div>}
      <div className="subject-label pointer-events-none relative mx-3 mb-3 rounded-[20px] p-4">
        <h3 className="line-clamp-2 text-lg font-bold leading-snug text-balance">{name}</h3>
        <div className="mt-2.5 flex items-end justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-sm font-medium">{locked && <Lock className="size-4 shrink-0" />}{note}</p>
            {percent !== undefined && (
              <div className="mt-2 h-1.5 max-w-40 overflow-hidden rounded-full bg-white/25" role="progressbar" aria-label="Đã học" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-white" style={{ width: `${percent}%` }} />
              </div>
            )}
          </div>
          <button type="button" onClick={(event) => onAction(card(event))} className="subject-action pointer-events-auto" aria-label={`${action}: ${name}`}>
            {action} <ArrowRight className="size-4" />
          </button>
        </div>
      </div>
    </article>
  );
}

/** The banner of a course page. A card's picture grows into it (see growArt) or returns from a lesson. */
export function SubjectHero({ name, code, back, children }: { name: string; code?: string; back: ReactNode; children?: ReactNode }) {
  const [still] = useState(() => growingArt() || Boolean(document.documentElement.dataset.way));
  return (
    <header data-subject-hero={code || name} className="subject-hero" style={subjectStyle(name, code)}>
      <SubjectArt wide name={name} code={code} className={`subject-hero-art ${still ? 'art-still' : ''}`} />
      <div className="relative max-w-2xl">
        <div className="text-sm font-semibold">{back}</div>
        <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-balance sm:text-4xl">{name}</h1>
        {children}
      </div>
    </header>
  );
}

/** Placeholder cards shown while the courses load. */
export function SubjectCardsLoading({ label }: { label: string }) {
  return (
    <div role="status" className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      <span className="sr-only">{label}</span>
      {[0, 1, 2].map((key) => <div key={key} className="skeleton h-[340px] rounded-[28px]" />)}
    </div>
  );
}
