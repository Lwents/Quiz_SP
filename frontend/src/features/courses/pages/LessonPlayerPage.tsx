import { subjectStyle } from '../../../shared/components/SubjectArt';
import { ConfirmStartQuizModal, ConfirmQuizInfo } from "../../quizzes/components/ConfirmStartQuizModal";
import { fetchQuizAttemptBundle, preloadQuizPlayer } from "../../quizzes/attemptStart";
import { LessonOutline } from '../components/LessonOutline';
import { isNetworkLabTopic } from '../contentKinds';
import { LessonVideo } from '../components/LessonVideo';
import { extractVideoHints, mergeVideoHintsIntoContent, type VideoHint } from '../components/videoHints';
import { useScreenStore } from '../../chatbot/screenStore';
import { courseLockedInfo } from '../components/CourseUnlockPanel';
import {
  applyCompletionToCurriculum,
  fetchCurriculum,
  fetchLesson,
  getCachedCurriculum,
  getCachedLesson,
  prefetchLesson,
  setCachedCurriculum,
  setCachedLesson,
  updateCachedCompletion,
} from '../lessonCache';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useParams, Link, useNavigate, useLocation } from 'react-router-dom';
import 'katex/dist/katex.min.css';
import { apiClient } from '../../../shared/api/client';
import { resolveMediaUrl } from '../../../shared/api/urls';
import { renderKatexCached, renderKatexStrictCached } from '../../../shared/utils/katexCache';
import { QuestionContent } from '../../../shared/components/QuestionContent';
import { LessonDetail, CourseCurriculum } from '../../../shared/types';
import { useAuthStore } from '../../../shared/stores/authStore';
import { useIssueReportStore } from '../../../shared/stores/issueReportStore';
import { toast } from '../../../shared/stores/toastStore';
import { consumeLessonTurn, whenPageTransitionIdle } from '../../../shared/motion/pageMotion';
import { prefersReducedMotion } from '../../../shared/motion/morph';
import {
  CheckCircle2,
  Clock,
  ArrowRight,
  Settings,
  PlayCircle,
  Award,
  ChevronLeft,
  ChevronRight,
  Check,
  ExternalLink,
  FileText,
  Flag,
} from 'lucide-react';

// Helper to render KaTeX formula safely using the shared in-memory cache
const renderKatexSafe = (formula: string, displayMode: boolean = false): string => {
  const cleaned = formula.trim().replace(/\\\\([a-zA-Z]+)/g, '\\$1');
  return renderKatexCached(cleaned, { displayMode });
};

const renderBareLatexCached = (token: string): string | null => renderKatexStrictCached(token);

// Convert YouTube watch URL to embed URL
const getEmbedUrl = (url: string | undefined): string | null => {
  if (!url) return null;
  if (url.includes('youtube.com/watch?v=')) {
    const vidId = url.split('v=')[1]?.split('&')[0];
    return vidId ? `https://www.youtube.com/embed/${vidId}` : null;
  }
  if (url.includes('youtu.be/')) {
    const vidId = url.split('youtu.be/')[1]?.split('?')[0];
    return vidId ? `https://www.youtube.com/embed/${vidId}` : null;
  }
  return url;
};

// Professional Markdown Parser with KaTeX math, tables, alerts & lists
const renderLessonMarkdown = (content: string): React.ReactNode[] => {
  // 1. Extract block math $$...$$ first so multiline math is preserved
  const blockMathList: string[] = [];
  const processed = content.replace(/\$\$([\s\S]*?)\$\$/g, (_, math) => {
    const idx = blockMathList.length;
    blockMathList.push(math.trim());
    return `__BLOCK_MATH_${idx}__`;
  });

  const lines = processed.split('\n');
  const elements: React.ReactNode[] = [];
  let listItems: { text: string; num?: string }[] = [];
  let tableRows: string[][] = [];
  let codeLines: string[] | null = null;

  const renderInline = (text: string): React.ReactNode => {
    // Split by <br>, code, math, bold, italic, and block math tokens
    const tokenRegex = /(<br\s*\/?>|__BLOCK_MATH_\d+__|\[[^\]\n]+\]\(https?:\/\/[^\s)]+\)|`[^`\n]+?`|\$[^$\n]+?\$|\*\*[^*\n]+?\*\*|\*[^*\n]+?\*)/g;
    const parts = text.split(tokenRegex);

    return parts.map((part, index) => {
      if (!part) return null;

      const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (link) return <a key={`link-${index}`} href={link[2]} target="_blank" rel="noopener noreferrer" className="text-(--subject) underline hover:text-(--subject-dark)">{link[1]}</a>;

      // 1. <br> tags
      if (/^<br\s*\/?>$/i.test(part)) {
        return <br key={`br-${index}`} />;
      }

      // 2. Block math token embedded in inline text
      const blockMatch = part.match(/^__BLOCK_MATH_(\d+)__$/);
      if (blockMatch) {
        const bIdx = parseInt(blockMatch[1], 10);
        const math = blockMathList[bIdx] || '';
        const html = renderKatexSafe(math, true);
        return (
          <div
            key={`bm-inline-${index}`}
            className="my-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-center overflow-x-auto shadow-2xs"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      }

      // 3. Inline code
      if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
        return (
          <code key={`code-${index}`} className="font-mono text-xs bg-slate-100 text-slate-800 px-1.5 py-0.5 rounded border border-slate-200">
            {part.slice(1, -1)}
          </code>
        );
      }

      // 4. Inline math $...$
      if (part.startsWith('$') && part.endsWith('$') && part.length >= 2) {
        const rawMath = part.slice(1, -1);
        const html = renderKatexSafe(rawMath, false);
        return (
          <span
            key={`math-${index}`}
            className="inline-block px-1 mx-0.5 text-slate-900 font-medium align-baseline"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      }

      // 5. Bold **...** (render nested inline elements like math inside bold)
      if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
        return (
          <strong key={`bold-${index}`} className="font-bold text-slate-900">
            {renderInline(part.slice(2, -2))}
          </strong>
        );
      }

      // 6. Italic *...*
      if (part.startsWith('*') && part.endsWith('*') && part.length >= 3) {
        return (
          <em key={`italic-${index}`} className="italic text-slate-800">
            {renderInline(part.slice(1, -1))}
          </em>
        );
      }

      // 7. Plain text: check for bare LaTeX commands like \rightarrow, \equiv, \neg, etc.
      if (part.includes('\\')) {
        const bareLatexRegex = /(\\[a-zA-Z]+(?:\{[^{}]*\})?)/g;
        if (bareLatexRegex.test(part)) {
          const subParts = part.split(bareLatexRegex);
          return subParts.map((sp, spIdx) => {
            if (/^\\[a-zA-Z]+/.test(sp)) {
              const html = renderBareLatexCached(sp);
              if (html !== null) {
                return (
                  <span
                    key={`latex-${index}-${spIdx}`}
                    className="inline-block px-0.5 text-slate-900 font-medium align-baseline"
                    dangerouslySetInnerHTML={{ __html: html }}
                  />
                );
              }
            }
            return sp;
          });
        }
      }

      return part;
    });
  };

  const flushList = () => {
    if (listItems.length > 0) {
      const currentList = [...listItems];
      listItems = [];
      elements.push(
        <ul key={`list-${elements.length}`} className="space-y-2 my-3 pl-1">
          {currentList.map((item, i) => (
            <li key={i} className="flex items-start gap-2.5 text-sm sm:text-base text-slate-700 leading-relaxed">
              {item.num ? (
                <span className="font-bold text-(--subject) shrink-0 text-sm mt-0.5">{item.num}.</span>
              ) : (
                <span className="w-1.5 h-1.5 rounded-full bg-(--subject) mt-2.5 shrink-0"></span>
              )}
              <div className="flex-1">{renderInline(item.text)}</div>
            </li>
          ))}
        </ul>
      );
    }
  };

  const flushTable = () => {
    if (tableRows.length > 0) {
      const rows = [...tableRows];
      tableRows = [];
      const headers = rows[0];
      const body = rows.slice(1);
      elements.push(
        <div key={`tbl-${elements.length}`} className="overflow-x-auto my-4 border border-slate-200 rounded-xl bg-white shadow-2xs">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                {headers.map((h, i) => (
                  <th key={i} className="py-2.5 px-4 font-bold text-slate-700 text-xs sm:text-sm">
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {body.map((r, rIdx) => (
                <tr key={rIdx} className="hover:bg-slate-50/50 transition">
                  {r.map((c, cIdx) => (
                    <td key={cIdx} className="py-2.5 px-4 text-slate-800">
                      {renderInline(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
  };

  // A scrollable box, used to show a document's pages: ":::cuon Title" ... ":::"
  let box: { title: string; start: number } | null = null;
  lines.forEach((line, idx) => {
    const trimmed = line.trim();

    if (!codeLines && trimmed.startsWith(':::')) {
      flushList();
      flushTable();
      if (box) {
        const { title, start } = box;
        box = null;
        const inside = elements.splice(start);
        elements.push(
          <section key={`box-${idx}`} className="my-4 overflow-hidden rounded-xl border border-slate-200">
            {title && <div className="bg-slate-800 px-4 py-2.5 text-xs font-semibold text-white">{title}</div>}
            <div tabIndex={0} role="region" aria-label={title || 'Tài liệu'} className="max-h-[70vh] overflow-y-auto bg-slate-100 px-3">{inside}</div>
          </section>
        );
      } else if (trimmed.startsWith(':::cuon')) {
        box = { title: trimmed.slice(':::cuon'.length).trim(), start: elements.length };
      }
      return;
    }

    // A picture on its own line: ![caption](/path or https address)
    const picture = !codeLines && trimmed.match(/^!\[([^\]]*)\]\(((?:https?:\/\/|\/)[^\s)]+)\)$/);
    if (picture) {
      flushList();
      flushTable();
      elements.push(
        <figure key={`img-${idx}`} className="my-4">
          <a href={picture[2]} target="_blank" rel="noopener noreferrer">
            <img src={picture[2]} alt={picture[1]} loading="lazy" className="max-w-full rounded-xl border border-slate-200" />
          </a>
          {picture[1] && <figcaption className="mt-1.5 text-center text-xs text-slate-500">{picture[1]}</figcaption>}
        </figure>
      );
      return;
    }

    if (trimmed.startsWith('```')) {
      flushList();
      flushTable();
      if (codeLines) {
        elements.push(<pre key={`code-${idx}`} className="my-4 overflow-x-auto rounded-xl bg-slate-900 p-4 text-sm leading-6 text-slate-100"><code>{codeLines.join('\n')}</code></pre>);
        codeLines = null;
      } else {
        codeLines = [];
      }
      return;
    }
    if (codeLines) {
      codeLines.push(line);
      return;
    }

    // Check for markdown table row
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      flushList();
      // check if separator row | :-: | :-: |
      if (/^\|([\s\-:]+\|)+$/.test(trimmed)) {
        return;
      }
      const cells = trimmed.slice(1, -1).split('|').map(c => c.trim());
      tableRows.push(cells);
      return;
    }
    flushTable();

    // Use the same image viewer as quizzes so lesson illustrations can be
    // opened at full size on phones as well as desktop screens.
    if (/^!\[[^\]]*\]\((?:https?:\/\/|\/media\/)[^\s)]+\)$/.test(trimmed)) {
      flushList();
      elements.push(<QuestionContent key={`image-${idx}`} content={trimmed} />);
      return;
    }

    // Check for numbered list e.g. "1. Item" or bullet "- Item"
    const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
    if (numMatch) {
      listItems.push({ num: numMatch[1], text: numMatch[2] });
      return;
    }
    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      listItems.push({ text: trimmed.slice(2) });
      return;
    }

    flushList();

    if (!trimmed) {
      elements.push(<div key={`sp-${idx}`} className="h-2" />);
      return;
    }

    // Check for block math token
    const matchBlock = trimmed.match(/^__BLOCK_MATH_(\d+)__$/);
    if (matchBlock) {
      const blockIdx = parseInt(matchBlock[1], 10);
      const math = blockMathList[blockIdx] || '';
      const html = renderKatexSafe(math, true);
      elements.push(
        <div
          key={`bm-${idx}`}
          className="my-4 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-center overflow-x-auto shadow-2xs"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      );
      return;
    }

    if (trimmed.startsWith('# ')) {
      elements.push(
        <h2 key={`h1-${idx}`} className="text-xl sm:text-2xl font-extrabold text-slate-900 mt-6 mb-3 tracking-tight border-b border-slate-100 pb-2">
          {renderInline(trimmed.slice(2))}
        </h2>
      );
    } else if (trimmed.startsWith('## ')) {
      elements.push(
        <h2 key={`h2-${idx}`} className="text-lg sm:text-xl font-bold text-slate-900 mt-5 mb-2.5 tracking-tight flex items-center gap-2">
          <span className="w-1.5 h-4 bg-(--subject) rounded-full inline-block shrink-0"></span>
          <span>{renderInline(trimmed.slice(3))}</span>
        </h2>
      );
    } else if (trimmed.startsWith('### ')) {
      elements.push(
        <h3 key={`h3-${idx}`} className="text-sm sm:text-base font-bold text-slate-800 mt-4 mb-2">
          {renderInline(trimmed.slice(4))}
        </h3>
      );
    } else if (trimmed.startsWith('#### ')) {
      elements.push(
        <h4 key={`h4-${idx}`} className="text-xs sm:text-sm font-bold text-slate-700 mt-3 mb-1.5 uppercase tracking-wide">
          {renderInline(trimmed.slice(5))}
        </h4>
      );
    } else if (trimmed.startsWith('> [!NOTE]') || trimmed.startsWith('> [!IMPORTANT]')) {
      const isNote = trimmed.startsWith('> [!NOTE]');
      elements.push(
        <div key={`alert-${idx}`} className={`p-4 rounded-xl my-3 border ${isNote ? 'bg-(--subject-soft) border-(--subject-line) text-(--subject-dark)' : 'bg-amber-50/70 border-amber-200 text-amber-900'}`}>
          <span className="text-xs font-bold uppercase tracking-wider block mb-1">
            {isNote ? '💡 Ghi chú cốt lõi' : '⚠️ Chú ý quan trọng'}
          </span>
        </div>
      );
    } else if (trimmed.startsWith('> ')) {
      elements.push(
        <div key={`quote-${idx}`} className="p-3.5 my-2.5 rounded-xl bg-slate-50 border-l-4 border-(--subject) text-slate-700 text-sm italic">
          {renderInline(trimmed.slice(2))}
        </div>
      );
    } else if (trimmed === '---') {
      elements.push(<hr key={`hr-${idx}`} className="my-5 border-slate-200" />);
    } else {
      elements.push(
        <p key={`p-${idx}`} className="text-sm sm:text-base text-slate-700 leading-relaxed my-1.5">
          {renderInline(trimmed)}
        </p>
      );
    }
  });

  flushList();
  flushTable();
  const pendingCode = codeLines as string[] | null;
  if (pendingCode) elements.push(<pre key="code-last" className="my-4 overflow-x-auto rounded-xl bg-slate-900 p-4 text-sm leading-6 text-slate-100"><code>{pendingCode.join('\n')}</code></pre>);
  return elements;
};

/** Mount the heavy PDF iframe only after any ViewTransition or lesson turn finishes so PDFium never stalls GPU frames. */
const DeferredSlideFrame: React.FC<{ url: string; deferOnMobile?: boolean }> = React.memo(({ url, deferOnMobile = false }) => {
  const [mobileOptIn, setMobileOptIn] = useState(false);
  const [isMobile] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches);
  const holdForMobile = deferOnMobile && isMobile && !mobileOptIn;
  const [ready, setReady] = useState(() => !holdForMobile && prefersReducedMotion());

  useEffect(() => {
    setMobileOptIn(false);
  }, [url]);

  useEffect(() => {
    if (holdForMobile) {
      setReady(false);
      return;
    }
    if (prefersReducedMotion()) {
      setReady(true);
      return;
    }
    setReady(false);
    return whenPageTransitionIdle(() => setReady(true), 340);
  }, [url, holdForMobile]);

  if (holdForMobile) {
    return (
      <div className="flex flex-col items-center justify-center gap-2.5 bg-slate-50 px-4 py-6 text-center">
        <p className="text-xs text-slate-500">Slide PDF tạm thu gọn trên điện thoại để xem video mượt hơn.</p>
        <button
          type="button"
          onClick={() => setMobileOptIn(true)}
          className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 shadow-2xs hover:bg-slate-100"
        >
          <FileText className="size-3.5 text-(--subject)" />
          <span>Xem trước slide ngay tại đây</span>
        </button>
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="flex h-[72dvh] min-h-96 w-full items-center justify-center bg-slate-50 text-xs font-medium text-slate-400">
        Đang tải slide bài giảng…
      </div>
    );
  }

  return (
    <iframe
      src={`${url}#toolbar=1&navpanes=0`}
      title="Slide bài giảng"
      loading="lazy"
      className="block h-[72dvh] min-h-96 w-full border-0"
    />
  );
});

export const LessonPlayerPage: React.FC = () => {
  const { subjectId, lessonId } = useParams<{ subjectId: string; lessonId: string }>();
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const userId = user?.id;
  const isTeacher = user?.role === 'TEACHER';
  const isAdmin = user?.role === 'ADMIN';
  const autoEditHints = isTeacher && new URLSearchParams(search).get('editHints') === '1';
  const rawStartTime = Number(new URLSearchParams(search).get('t'));
  const initialVideoTime = Number.isFinite(rawStartTime) && rawStartTime > 0 ? rawStartTime : undefined;

  const [lesson, setLesson] = useState<LessonDetail | null>(() => (lessonId ? getCachedLesson(userId, lessonId) : null));
  const [curriculum, setCurriculum] = useState<CourseCurriculum | null>(() => (subjectId ? getCachedCurriculum(userId, subjectId) : null));
  const loading = lesson?.id !== lessonId;
  const [failedId, setFailedId] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [selectedQuizForConfirm, setSelectedQuizForConfirm] = useState<ConfirmQuizInfo | null>(null);
  const paperRef = useRef<HTMLElement>(null);
  const paperAnimRef = useRef<Animation | null>(null);
  const lastAnimatedId = useRef<string | null>(null);
  const recordedViewIdRef = useRef<string | null>(null);

  const handleOpenQuizConfirm = useCallback((qz: { id: string; title: string; duration_minutes: number; pass_score?: number }) => {
    if (isAdmin || isTeacher) {
      navigate(`/teacher/quizzes/${qz.id}/preview`);
      return;
    }
    setSelectedQuizForConfirm({
      id: qz.id,
      title: qz.title,
      duration_minutes: qz.duration_minutes,
      pass_score: qz.pass_score,
    });
    setQuizModalOpen(true);
  }, [isAdmin, isTeacher, navigate]);

  const handlePrefetchLesson = useCallback((targetLessonId: string) => {
    prefetchLesson(userId, targetLessonId);
  }, [userId]);

  const handleConfirmStart = async () => {
    if (!selectedQuizForConfirm) return;
    const qid = selectedQuizForConfirm.id;
    const returnTo = `/courses/${subjectId}/lessons/${lessonId}`;
    try {
      const [, bundle] = await Promise.all([preloadQuizPlayer(), fetchQuizAttemptBundle(qid)]);
      setQuizModalOpen(false);
      if (bundle.alreadyFinishedAttemptId) {
        navigate(`/results/${bundle.alreadyFinishedAttemptId}`, { state: { returnTo } });
      } else {
        navigate(`/practice/${qid}`, { state: { returnTo, preloadedAttempt: bundle } });
      }
    } catch (err: any) {
      toast.error(err.response?.data?.detail?.error?.message || 'Không thể bắt đầu bài làm');
    }
  };

  // Load course curriculum only when switching subjects, never on every lesson turn.
  useEffect(() => {
    if (!subjectId) return;
    let active = true;
    const cached = getCachedCurriculum(userId, subjectId);
    if (cached) setCurriculum(cached);
    fetchCurriculum(userId, subjectId).then((plan) => {
      if (active) setCurriculum(plan);
    }).catch((error) => {
      if (!active) return;
      const lock = courseLockedInfo(error);
      if (lock) navigate(`/courses/${lock.subjectId || subjectId}`, { replace: true });
    });
    return () => { active = false; };
  }, [subjectId, userId, navigate]);

  // Load lesson detail from cache immediately if warm, otherwise join or start a single fetch.
  useEffect(() => {
    if (!lessonId || !subjectId) return;
    let active = true;
    const cached = getCachedLesson(userId, lessonId);
    if (cached) {
      setFailedId(null);
      setLesson(cached);
      return;
    }
    fetchLesson(userId, lessonId).then((detail) => {
      if (!active) return;
      setFailedId(null);
      setLesson(detail);
    }).catch((error) => {
      if (!active) return;
      const lock = courseLockedInfo(error);
      if (lock) navigate(`/courses/${lock.subjectId || subjectId}`, { replace: true });
      else setFailedId(lessonId);
    });
    return () => { active = false; };
  }, [lessonId, subjectId, userId, navigate]);

  // Warm adjacent lessons during idle time so next/previous clicks render in 0ms.
  useEffect(() => {
    if (!lesson) return;
    const nextId = lesson.next_lesson?.id;
    const prevId = lesson.prev_lesson?.id;
    if (!nextId && !prevId) return;
    const run = () => {
      prefetchLesson(userId, nextId);
      prefetchLesson(userId, prevId);
    };
    const ric = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void });
    if (ric.requestIdleCallback) {
      const id = ric.requestIdleCallback(run, { timeout: 500 });
      return () => ric.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(run, 150);
    return () => window.clearTimeout(timer);
  }, [lesson?.id, lesson?.next_lesson?.id, lesson?.prev_lesson?.id, userId]);

  // GPU-composited slide transition when turning between lessons of the same course.
  useLayoutEffect(() => {
    if (!lesson?.id) return;
    if (lastAnimatedId.current === null) {
      lastAnimatedId.current = lesson.id;
      return;
    }
    if (lastAnimatedId.current === lesson.id) return;
    lastAnimatedId.current = lesson.id;
    const turn = consumeLessonTurn(pathname);
    if (turn && window.scrollY !== turn.scrollY) {
      window.scrollTo(0, turn.scrollY);
    }
    if (prefersReducedMotion() || !paperRef.current) return;
    const dir = turn?.dir ?? 1;
    paperAnimRef.current?.cancel();
    paperAnimRef.current = paperRef.current.animate(
      [
        { opacity: 0.12, transform: `translate3d(${dir * 56}px, 0, 0)` },
        { opacity: 1, transform: 'translate3d(0, 0, 0)' },
      ],
      { duration: 310, easing: 'cubic-bezier(0.22, 0.8, 0.24, 1)' },
    );
  }, [lesson?.id, pathname]);

  // Record one lesson view when the student/viewer opens this lesson (skip admin inspection).
  useEffect(() => {
    if (!lesson || !lessonId || lesson.id !== lessonId || !user || isAdmin) return;
    if (recordedViewIdRef.current === lessonId) return;
    recordedViewIdRef.current = lessonId;

    let active = true;
    apiClient.post<{ lesson_id: string; view_count: number }>(`/lessons/${lessonId}/view`)
      .then((res) => {
        if (!active || typeof res.data?.view_count !== 'number') return;
        const nextViews = res.data.view_count;
        setLesson((prev) => {
          if (!prev || prev.id !== lessonId) return prev;
          const updated = { ...prev, view_count: nextViews };
          setCachedLesson(userId, updated);
          return updated;
        });
        setCurriculum((prev) => {
          if (!prev) return prev;
          const updated: CourseCurriculum = {
            ...prev,
            topics: prev.topics.map((t) => ({
              ...t,
              lessons: t.lessons.map((l) => (l.id === lessonId ? { ...l, view_count: nextViews } : l)),
            })),
          };
          setCachedCurriculum(userId, updated);
          return updated;
        });
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [lesson?.id, lessonId, user, userId]);

  const handleToggleComplete = async () => {
    if (!lesson) return;
    if (!user) {
      toast.warning('Vui lòng đăng nhập để lưu tiến độ học tập của bạn!', 'Yêu cầu đăng nhập');
      return;
    }

    const targetId = lesson.id;
    const previous = lesson.is_completed;
    const optimistic = !previous;

    setCompleting(true);
    setLesson((prev) => prev?.id === targetId ? { ...prev, is_completed: optimistic } : prev);
    setCurriculum((prev) => prev ? applyCompletionToCurriculum(prev, targetId, optimistic) : prev);
    updateCachedCompletion(userId, subjectId, targetId, optimistic);

    try {
      const res = await apiClient.post(`/lessons/${targetId}/toggle-complete`);
      const confirmed = Boolean(res.data.completed);
      if (confirmed !== optimistic) {
        setLesson((prev) => prev?.id === targetId ? { ...prev, is_completed: confirmed } : prev);
        setCurriculum((prev) => prev ? applyCompletionToCurriculum(prev, targetId, confirmed) : prev);
        updateCachedCompletion(userId, subjectId, targetId, confirmed);
      }
    } catch {
      setLesson((prev) => prev?.id === targetId ? { ...prev, is_completed: previous } : prev);
      setCurriculum((prev) => prev ? applyCompletionToCurriculum(prev, targetId, previous) : prev);
      updateCachedCompletion(userId, subjectId, targetId, previous);
      toast.error('Không thể cập nhật tiến độ học tập', 'Lỗi lưu tiến độ');
    } finally {
      setCompleting(false);
    }
  };

  const { cleanContent: lessonBodyContent, hints: videoHints } = useMemo(
    () => extractVideoHints(lesson?.content || ''),
    [lesson?.id, lesson?.content],
  );

  const handleAskVideoHint = useCallback((hint: VideoHint) => {
    useScreenStore.getState().askClaude(
      `Giải thích thật ngắn gọn (tối đa 4 gạch đầu dòng), đi thẳng vào thao tác thực hành cho mốc video ${hint.timeLabel}: ${hint.title}`,
      `${hint.title}\n${hint.detail}`,
    );
  }, []);

  const handleSaveVideoHints = useCallback(async (nextHints: VideoHint[]) => {
    if (!lesson) return;
    const nextContent = mergeVideoHintsIntoContent(lesson.content || '', nextHints);
    try {
      await apiClient.put(`/lessons/${lesson.id}`, { content: nextContent });
      const updated = { ...lesson, content: nextContent };
      setLesson(updated);
      setCachedLesson(userId, updated);
      toast.success('Đã lưu gợi ý và khung đỏ trên video!');
    } catch (err: any) {
      toast.error(err.response?.data?.detail?.error?.message || 'Không thể lưu gợi ý video');
      throw err;
    }
  }, [lesson, userId]);

  const renderedContent = useMemo(
    () => (lesson ? renderLessonMarkdown(lessonBodyContent) : null),
    [lesson?.id, lessonBodyContent],
  );

  const resolvedSlideUrl = useMemo(
    () => (lesson?.slide_url ? resolveMediaUrl(lesson.slide_url) : null),
    [lesson?.slide_url],
  );

  const themeStyle = useMemo(
    () => (curriculum ? subjectStyle(curriculum.subject_name, curriculum.subject_code) : undefined),
    [curriculum?.subject_name, curriculum?.subject_code],
  );

  if (failedId === lessonId) return (
    <div role="alert" className="mx-auto max-w-xl space-y-4 py-16 text-center">
      <p>Không tải được bài học.</p>
      <Link to={`/courses/${subjectId}`} className="font-bold underline">Về lộ trình khóa học</Link>
    </div>
  );
  if (!lesson || !curriculum) return (
    <div className="lesson-layout" data-page-loading role="status">
      <span className="sr-only">Đang tải bài giảng…</span>
      <div className="skeleton h-44" /><div className="skeleton h-80" />
    </div>
  );

  const activeTopic = curriculum.topics.findIndex((item) => item.id === lesson.topic_id || item.lessons.some((entry) => entry.id === lesson.id));
  const topicLabel = lesson.topic_name?.replace(/^chương\s+\d+\s*[:.–-]\s*/i, '').trim();
  const showTopic = topicLabel && topicLabel.toLowerCase() !== lesson.title.trim().toLowerCase();
  const summary = lesson.description?.trim();
  const repeatedGoal = summary && lesson.content?.split('\n').some((line) =>
    line.replace(/\*/g, '').replace(/^\s*Mục tiêu\s*:\s*/i, '').trim() === summary);
  const embedVideoUrl = getEmbedUrl(lesson.video_url);
  const showNetworkLab = isNetworkLabTopic(curriculum?.subject_code, lesson.topic_name);
  const showAiLab = curriculum?.subject_code === 'AI-K74';

  return (
    <div className="subject-theme" style={themeStyle}>
      {/* Thanh quản lý cho quản trị viên và giáo viên của môn */}
      {(isTeacher || isAdmin) && (
        <div className="bg-slate-900 text-white px-4 py-2.5 border-b border-indigo-500/30 shadow-xs">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              <span className="font-semibold text-indigo-200">
                {isAdmin ? 'Chế độ kiểm tra (Quản trị viên):' : 'Chế độ xem trước:'}
              </span>
              <span className="text-slate-300 hidden sm:inline">
                {isAdmin
                  ? 'Bạn đang xem bài giảng ở chế độ chỉ đọc để đối chiếu báo lỗi.'
                  : 'Bạn đang xem bài học này dưới góc nhìn học viên.'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {isAdmin ? (
                <Link
                  to="/admin/analytics?tab=issues"
                  className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-md font-bold transition flex items-center gap-1.5"
                >
                  <Flag className="w-3 h-3" />
                  Quay lại Báo lỗi người dùng
                </Link>
              ) : (
                <Link
                  to={`/teacher/subjects`}
                  className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-md font-bold transition flex items-center gap-1.5"
                >
                  <Settings className="w-3 h-3" />
                  Quản trị môn học & Sửa bài
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="lesson-layout">
        <LessonOutline
          course={curriculum}
          lessonId={lessonId ?? lesson.id}
          onQuiz={handleOpenQuizConfirm}
          onPrefetch={handlePrefetchLesson}
        />
        <article ref={paperRef} data-page-loading={loading || undefined} aria-busy={loading}
          className="lesson-paper min-w-0 space-y-6 rounded-[24px] border border-slate-200 bg-white p-5 sm:p-8 lg:p-9">
          <header className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
              <div className="flex items-center gap-3">
                {activeTopic >= 0 && <span className="rounded-full bg-(--subject-soft) px-3 py-1.5 font-bold text-(--subject-dark)">Chương {activeTopic + 1}</span>}
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <Clock className="size-4" /> {lesson.duration_minutes} phút
                </span>
              </div>
              {!isAdmin && (
                <button type="button" disabled={completing || loading} aria-pressed={lesson.is_completed}
                  onClick={handleToggleComplete}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-(--subject) px-4 font-bold text-white transition-colors hover:bg-(--subject-dark) aria-pressed:bg-(--subject-soft) aria-pressed:text-(--subject-dark) disabled:opacity-60">
                  {lesson.is_completed ? <CheckCircle2 className="size-4" /> : <Check className="size-4" />}
                  {lesson.is_completed ? 'Đã hoàn thành' : <><span className="hidden sm:inline">Đánh dấu hoàn thành</span><span className="sm:hidden">Hoàn thành</span></>}
                </button>
              )}
            </div>
            <div>
              {showTopic && <p className="mb-1 text-sm font-semibold text-(--subject)">{topicLabel}</p>}
              <h1 className="text-balance text-2xl font-extrabold leading-tight tracking-tight text-slate-950 sm:text-[32px]">{lesson.title}</h1>
            </div>
            {summary && !repeatedGoal && ![lesson.topic_name, lesson.title].includes(summary) && (
              <p className="border-l-[3px] border-(--subject) pl-4 text-base leading-relaxed text-slate-600">{summary}</p>
            )}
            {showNetworkLab && (
                <Link to={`/network-lab?subject=${subjectId}`} className="inline-flex items-center gap-2 rounded-xl bg-(--subject) px-4 py-2.5 text-sm font-bold text-white hover:bg-(--subject-dark)">
                  <PlayCircle className="h-4 w-4" /> Mở phòng thực hành mạng
                </Link>
              )}
            {showAiLab && (
                <Link
                  to={`/ai-lab?subject=${subjectId}&topic=${encodeURIComponent(lesson.topic_name || '')}`}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition hover:from-amber-600 hover:to-orange-600"
                >
                  <PlayCircle className="h-4 w-4" /> Mở phòng thực hành AI (Colab)
                </Link>
              )}
          </header>
          {/* Video Player (nếu có video_url) */}
          {embedVideoUrl && (/\.(mp4|webm)$/i.test(embedVideoUrl) ? (
            <LessonVideo
              key={embedVideoUrl}
              src={embedVideoUrl}
              hints={videoHints}
              initialTime={initialVideoTime}
              onAskAI={handleAskVideoHint}
              canEditHints={isTeacher}
              defaultEditMode={autoEditHints}
              onSaveHints={handleSaveVideoHints}
            />
          ) : (
            <div className="rounded-2xl overflow-hidden shadow-sm border border-slate-200 bg-black aspect-video">
              <iframe
                src={embedVideoUrl}
                title={lesson.title}
                className="w-full h-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              ></iframe>
            </div>
          ))}

          {resolvedSlideUrl && (
            <section className="overflow-hidden rounded-2xl border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <FileText className="size-5 text-(--subject)" /> Slide bài giảng
                </h2>
                <a href={resolvedSlideUrl} target="_blank" rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center gap-2 rounded-full bg-(--subject) px-4 text-sm font-bold text-white hover:bg-(--subject-dark)">
                  Mở PDF <ExternalLink className="size-4" />
                </a>
              </div>
              <DeferredSlideFrame url={resolvedSlideUrl} deferOnMobile={Boolean(embedVideoUrl)} />
            </section>
          )}

          {/* Lecture Theory Content */}
          <article className="lesson-text max-w-none border-t border-slate-100 pt-5 text-slate-800">
            {renderedContent}
          </article>

          {/* Củng cố kiến thức: Bài thi trắc nghiệm (nếu có) */}
          {lesson.quiz_info && (
            <div className="p-5 rounded-2xl bg-(--subject-soft) border border-(--subject-line) shadow-2xs space-y-3">
              <div className="flex items-center gap-2 text-(--subject-dark) font-bold text-sm">
                <Award className="w-5 h-5 text-(--subject)" />
                Bài kiểm tra củng cố kiến thức cho bài học này
              </div>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">{lesson.quiz_info.title}</h4>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Thời gian: {lesson.quiz_info.duration_minutes} phút • Điểm đạt: {lesson.quiz_info.pass_score}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenQuizConfirm(lesson.quiz_info!)}
                  className="px-4 py-2 bg-(--subject) hover:bg-(--subject-dark) text-white font-bold text-xs rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
                >
                  <span>{isAdmin || isTeacher ? 'Xem trước đề kiểm tra' : 'Làm bài kiểm tra ngay'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Bottom Actions & Prev/Next Navigation */}
          <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              {!isAdmin && (
                <button
                  type="button"
                  onClick={handleToggleComplete}
                  disabled={completing || loading}
                  className={`flex-1 sm:flex-none px-5 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer shadow-xs ${
                    lesson.is_completed
                      ? 'bg-(--subject-soft) text-(--subject-dark) hover:bg-(--subject-line)'
                      : 'bg-(--subject) hover:bg-(--subject-dark) text-white'
                  }`}
                >
                  {lesson.is_completed ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Đã học xong bài này</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Đánh dấu hoàn thành bài học</span>
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => useIssueReportStore.getState().openReport({
                  category: 'display',
                  contextLabel: `${curriculum.subject_name} · ${lesson.title}`,
                  lessonId: lesson.id,
                })}
                title="Báo lỗi bài học này"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
              >
                <Flag className="size-3.5" />
                <span>Báo lỗi</span>
              </button>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
              {lesson.prev_lesson ? (
                <Link
                  to={`/courses/${subjectId}/lessons/${lesson.prev_lesson.id}`}
                  onPointerEnter={() => handlePrefetchLesson(lesson.prev_lesson!.id)}
                  onFocus={() => handlePrefetchLesson(lesson.prev_lesson!.id)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs sm:text-sm rounded-xl transition flex items-center gap-1.5"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Bài trước</span>
                </Link>
              ) : (
                <div></div>
              )}

              {lesson.next_lesson ? (
                <Link
                  to={`/courses/${subjectId}/lessons/${lesson.next_lesson.id}`}
                  onPointerEnter={() => handlePrefetchLesson(lesson.next_lesson!.id)}
                  onFocus={() => handlePrefetchLesson(lesson.next_lesson!.id)}
                  className="px-5 py-2.5 bg-(--subject) hover:bg-(--subject-dark) text-white font-bold text-xs sm:text-sm rounded-full transition flex items-center gap-1.5 shadow-xs"
                >
                  <span>Bài tiếp theo</span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              ) : (
                <Link
                  to={`/courses/${subjectId}`}
                  state={{ name: curriculum.subject_name, code: curriculum.subject_code }}
                  className="px-5 py-2.5 bg-(--subject) hover:bg-(--subject-dark) text-white font-bold text-xs sm:text-sm rounded-full transition flex items-center gap-1.5 shadow-xs"
                >
                  <span>Về lộ trình</span>
                  <CheckCircle2 className="w-4 h-4" />
                </Link>
              )}
            </div>
          </div>
        </article>
      </div>
      {/* Modal Xác nhận làm bài thi */}
      <ConfirmStartQuizModal
        isOpen={quizModalOpen}
        onClose={() => setQuizModalOpen(false)}
        onConfirm={handleConfirmStart}
        quiz={selectedQuizForConfirm}
      />
    </div>
  );
};
