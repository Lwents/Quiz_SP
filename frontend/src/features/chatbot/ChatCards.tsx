import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, ClipboardCheck, FileCheck2, GraduationCap } from 'lucide-react';
import { MarkdownAnswer } from '../../shared/components/MarkdownAnswer';
import { AIPracticeQuestion, type AIPracticeData } from '../quizzes/components/AIPracticeQuestion';

interface ActionCardData {
  label: string;
  to: string;
  kind?: 'lesson' | 'quiz' | 'course' | 'result';
}

type Segment =
  | { type: 'markdown'; content: string }
  | { type: 'action'; data: ActionCardData }
  | { type: 'quiz'; data: AIPracticeData };

const SAFE_INTERNAL_PATH = /^\/(courses|practice|exam-schedule|results|dashboard|profile|network-lab|tools)(\/[a-zA-Z0-9_?=&%-]+)*$/;
const BLOCK_PATTERN = /```(action|quiz)\s*\n([\s\S]*?)```/g;

function parseAction(raw: string): ActionCardData | null {
  try {
    const obj = JSON.parse(raw.trim());
    if (!obj || typeof obj.label !== 'string' || typeof obj.to !== 'string') return null;
    const label = obj.label.trim();
    const to = obj.to.trim();
    if (!label || !SAFE_INTERNAL_PATH.test(to)) return null;
    const kind = ['lesson', 'quiz', 'course', 'result'].includes(obj.kind) ? obj.kind : undefined;
    return { label, to, kind };
  } catch {
    return null;
  }
}

function parseQuiz(raw: string): AIPracticeData | null {
  try {
    const obj = JSON.parse(raw.trim());
    if (!obj || typeof obj.question !== 'string' || !Array.isArray(obj.options) || typeof obj.correct !== 'string') return null;
    const options = obj.options
      .filter((o: unknown): o is { id: string; text: string } =>
        Boolean(o && typeof (o as { id?: unknown }).id === 'string' && typeof (o as { text?: unknown }).text === 'string'))
      .map((o: { id: string; text: string }) => ({ id: o.id.trim(), text: o.text.trim() }))
      .filter((o: { id: string; text: string }) => o.id && o.text);
    if (options.length < 2) return null;
    return {
      question: obj.question.trim(),
      options,
      correct: obj.correct.trim(),
      explanation: typeof obj.explanation === 'string' ? obj.explanation.trim() : '',
    };
  } catch {
    return null;
  }
}

function parseAssistantSegments(content: string): Segment[] {
  const segments: Segment[] = [];
  let cursor = 0;
  BLOCK_PATTERN.lastIndex = 0;

  for (const match of content.matchAll(BLOCK_PATTERN)) {
    const start = match.index ?? 0;
    const kind = match[1];
    const body = match[2];
    const parsed = kind === 'action' ? parseAction(body) : parseQuiz(body);
    if (!parsed) continue;

    const before = content.slice(cursor, start).trim();
    if (before) segments.push({ type: 'markdown', content: before });
    if (kind === 'action') segments.push({ type: 'action', data: parsed as ActionCardData });
    else segments.push({ type: 'quiz', data: parsed as AIPracticeData });
    cursor = start + match[0].length;
  }

  const tail = content.slice(cursor).trim();
  if (tail) segments.push({ type: 'markdown', content: tail });
  return segments.length ? segments : [{ type: 'markdown', content }];
}

const ActionCard: React.FC<{ data: ActionCardData; onNavigate?: () => void }> = ({ data, onNavigate }) => {
  const navigate = useNavigate();
  const Icon = data.kind === 'quiz'
    ? FileCheck2
    : data.kind === 'result'
      ? ClipboardCheck
      : data.kind === 'course'
        ? GraduationCap
        : BookOpen;

  return (
    <button
      type="button"
      onClick={() => {
        navigate(data.to);
        onNavigate?.();
      }}
      className="my-2 flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-2.5 text-left text-xs font-bold text-blue-800 transition-colors hover:border-blue-300 hover:bg-blue-100/80"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-blue-600 text-white">
          <Icon className="size-3.5" />
        </span>
        <span className="truncate">{data.label}</span>
      </span>
      <ArrowRight className="size-4 shrink-0 text-blue-600" />
    </button>
  );
};

/** Renders assistant replies with Markdown, clickable Lwent action cards, and interactive practice quizzes. */
export const AssistantReplyContent = React.memo(function AssistantReplyContent({
  content,
  onNavigate,
}: {
  content: string;
  onNavigate?: () => void;
}) {
  const segments = useMemo(() => parseAssistantSegments(content), [content]);

  return (
    <div className="space-y-2">
      {segments.map((seg, index) => {
        if (seg.type === 'action') {
          return <ActionCard key={index} data={seg.data} onNavigate={onNavigate} />;
        }
        if (seg.type === 'quiz') {
          return <AIPracticeQuestion key={index} data={seg.data} />;
        }
        return <MarkdownAnswer key={index} content={seg.content} />;
      })}
    </div>
  );
});
