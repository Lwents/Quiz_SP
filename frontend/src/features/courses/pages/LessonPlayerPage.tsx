import { subjectStyle } from '../../../shared/components/SubjectArt';
import { ConfirmStartQuizModal, ConfirmQuizInfo } from "../../quizzes/components/ConfirmStartQuizModal";
import { LessonOutline } from '../components/LessonOutline';
import { LessonVideo } from '../components/LessonVideo';
import { courseLockedInfo } from '../components/CourseUnlockPanel';
import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { apiClient } from '../../../shared/api/client';
import { resolveMediaUrl } from '../../../shared/api/urls';
import { QuestionContent } from '../../../shared/components/QuestionContent';
import { LessonDetail, CourseCurriculum } from '../../../shared/types';
import { useAuthStore } from '../../../shared/stores/authStore';
import { toast } from '../../../shared/stores/toastStore';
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
} from 'lucide-react';

// Helper to render KaTeX formula safely
const renderKatexSafe = (formula: string, displayMode: boolean = false): string => {
  let cleaned = formula.trim();
  cleaned = cleaned.replace(/\\\\([a-zA-Z]+)/g, '\\$1');
  try {
    return katex.renderToString(cleaned, { displayMode, throwOnError: false, trust: false, maxExpand: 100, maxSize: 12 });
  } catch {
    return cleaned.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
  }
};

export const LessonPlayerPage: React.FC = () => {
  const { subjectId, lessonId } = useParams<{ subjectId: string; lessonId: string }>();
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const isTeacher = user?.role === 'TEACHER';

  const [lesson, setLesson] = useState<LessonDetail | null>(null);
  const [curriculum, setCurriculum] = useState<CourseCurriculum | null>(null);
  const loading = lesson?.id !== lessonId;
  const [failedId, setFailedId] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [selectedQuizForConfirm, setSelectedQuizForConfirm] = useState<ConfirmQuizInfo | null>(null);

  const handleOpenQuizConfirm = (qz: { id: string; title: string; duration_minutes: number; pass_score?: number }) => {
    setSelectedQuizForConfirm({
      id: qz.id,
      title: qz.title,
      duration_minutes: qz.duration_minutes,
      pass_score: qz.pass_score,
    });
    setQuizModalOpen(true);
  };

  const handleConfirmStart = () => {
    if (selectedQuizForConfirm) {
      const qid = selectedQuizForConfirm.id;
      setQuizModalOpen(false);
      navigate(`/practice/${qid}`, { state: { returnTo: `/courses/${subjectId}/lessons/${lessonId}` } });
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    if (!lessonId || !subjectId) return;
    Promise.all([
      apiClient.get<LessonDetail>(`/lessons/${lessonId}`, { signal }),
      apiClient.get<CourseCurriculum>(`/lessons/subject/${subjectId}`, { signal }),
    ]).then(([detail, plan]) => {
      if (signal.aborted) return;
      setFailedId(null);
      setLesson(detail.data);
      setCurriculum(plan.data);
    }).catch((error) => {
      if (signal.aborted) return;
      const lock = courseLockedInfo(error);
      if (lock) navigate(`/courses/${lock.subjectId || subjectId}`, { replace: true });
      else setFailedId(lessonId);
    });
    return () => controller.abort();
  }, [lessonId, subjectId, navigate]);

  const handleToggleComplete = async () => {
    if (!lesson) return;
    if (!user) {
      toast.warning('Vui lòng đăng nhập để lưu tiến độ học tập của bạn!', 'Yêu cầu đăng nhập');
      return;
    }

    setCompleting(true);
    try {
      const res = await apiClient.post(`/lessons/${lesson.id}/toggle-complete`);
      setLesson((prev) => prev?.id === lesson.id ? { ...prev, is_completed: res.data.completed } : prev);

      // Refresh curriculum to update overall progress
      if (subjectId) {
        const cRes = await apiClient.get(`/lessons/subject/${subjectId}`);
        setCurriculum((prev) => prev?.subject_id === subjectId ? cRes.data : prev);
      }
    } catch {
      toast.error('Không thể cập nhật tiến độ học tập', 'Lỗi lưu tiến độ');
    } finally {
      setCompleting(false);
    }
  };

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
  const renderLessonMarkdown = (content: string) => {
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
        const bareLatexRegex = /(\\[a-zA-Z]+(?:\{[^{}]*\})?)/g;
        if (bareLatexRegex.test(part)) {
          const subParts = part.split(bareLatexRegex);
          return subParts.map((sp, spIdx) => {
            if (/^\\[a-zA-Z]+/.test(sp)) {
              try {
                const html = katex.renderToString(sp, { throwOnError: true, trust: false, maxExpand: 100, maxSize: 12 });
                return (
                  <span
                    key={`latex-${index}-${spIdx}`}
                    className="inline-block px-0.5 text-slate-900 font-medium align-baseline"
                    dangerouslySetInnerHTML={{ __html: html }}
                  />
                );
              } catch {
                return sp;
              }
            }
            return sp;
          });
        }

        return part;
      });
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

  return (
    <div className="subject-theme"
      style={subjectStyle(curriculum.subject_name, curriculum.subject_code)}>
      {/* Thanh quản lý cho quản trị viên và giáo viên của môn */}
      {isTeacher && (
        <div className="bg-slate-900 text-white px-4 py-2.5 border-b border-indigo-500/30 shadow-xs">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              <span className="font-semibold text-indigo-200">Chế độ xem trước:</span>
              <span className="text-slate-300 hidden sm:inline">Bạn đang xem bài học này dưới góc nhìn học viên.</span>
            </div>

            <div className="flex items-center gap-2">
              <Link
                to={`/teacher/subjects`}
                className="px-3 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-md font-bold transition flex items-center gap-1.5"
              >
                <Settings className="w-3 h-3" />
                Quản trị môn học & Sửa bài
              </Link>
            </div>
          </div>
        </div>
      )}

      <div className="lesson-layout">
        <LessonOutline course={curriculum} lessonId={lesson.id} onQuiz={handleOpenQuizConfirm} />
        <article key={lesson.id} data-page-loading={loading || undefined} aria-busy={loading}
          className="lesson-paper min-w-0 space-y-6 rounded-[24px] border border-slate-200 bg-white p-5 sm:p-8 lg:p-9">
          <header className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
              <div className="flex items-center gap-3">
                {activeTopic >= 0 && <span className="rounded-full bg-(--subject-soft) px-3 py-1.5 font-bold text-(--subject-dark)">Chương {activeTopic + 1}</span>}
                <span className="inline-flex items-center gap-1.5 text-slate-600">
                  <Clock className="size-4" /> {lesson.duration_minutes} phút
                </span>
              </div>
              <button type="button" disabled={completing || loading} aria-pressed={lesson.is_completed}
                onClick={handleToggleComplete}
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-(--subject) px-4 font-bold text-white transition-colors hover:bg-(--subject-dark) aria-pressed:bg-(--subject-soft) aria-pressed:text-(--subject-dark) disabled:opacity-60">
                {lesson.is_completed ? <CheckCircle2 className="size-4" /> : <Check className="size-4" />}
                {lesson.is_completed ? 'Đã hoàn thành' : <><span className="hidden sm:inline">Đánh dấu hoàn thành</span><span className="sm:hidden">Hoàn thành</span></>}
              </button>
            </div>
            <div>
              {showTopic && <p className="mb-1 text-sm font-semibold text-(--subject)">{topicLabel}</p>}
              <h1 className="text-balance text-2xl font-extrabold leading-tight tracking-tight text-slate-950 sm:text-[32px]">{lesson.title}</h1>
            </div>
            {summary && !repeatedGoal && ![lesson.topic_name, lesson.title].includes(summary) && (
              <p className="border-l-[3px] border-(--subject) pl-4 text-base leading-relaxed text-slate-600">{summary}</p>
            )}
            {curriculum?.subject_code === 'COMP303' && (
                <Link to={`/network-lab?subject=${subjectId}`} onClick={() => { if (!document.fullscreenElement) void document.documentElement.requestFullscreen().catch(() => {}); }} className="inline-flex items-center gap-2 rounded-xl bg-(--subject) px-4 py-2.5 text-sm font-bold text-white hover:bg-(--subject-dark)">
                  <PlayCircle className="h-4 w-4" /> Mở phòng thực hành mạng
                </Link>
              )}
          </header>
          {/* Video Player (nếu có video_url) */}
          {embedVideoUrl && (/\.(mp4|webm)$/i.test(embedVideoUrl) ? (
            <LessonVideo key={embedVideoUrl} src={embedVideoUrl} />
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

          {lesson.slide_url && (
            <section className="overflow-hidden rounded-2xl border border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <FileText className="size-5 text-(--subject)" /> Slide bài giảng
                </h2>
                <a href={resolveMediaUrl(lesson.slide_url)} target="_blank" rel="noopener noreferrer"
                  className="inline-flex min-h-10 items-center gap-2 rounded-full bg-(--subject) px-4 text-sm font-bold text-white hover:bg-(--subject-dark)">
                  Mở PDF <ExternalLink className="size-4" />
                </a>
              </div>
              <iframe
                src={`${resolveMediaUrl(lesson.slide_url)}#toolbar=1&navpanes=0`}
                title="Slide bài giảng"
                className="block h-[72dvh] min-h-96 w-full border-0"
              ></iframe>
            </section>
          )}

          {/* Lecture Theory Content */}
          <article className="lesson-text max-w-none border-t border-slate-100 pt-5 text-slate-800">
            {renderLessonMarkdown(lesson.content)}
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
                  <span>Làm bài kiểm tra ngay</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Bottom Actions & Prev/Next Navigation */}
          <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-4">
            <button
              type="button"
              onClick={handleToggleComplete}
              disabled={completing || loading}
              className={`w-full sm:w-auto px-5 py-2.5 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer shadow-xs ${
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

            <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
              {lesson.prev_lesson ? (
                <Link
                  to={`/courses/${subjectId}/lessons/${lesson.prev_lesson.id}`}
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
                  className="px-5 py-2.5 bg-(--subject) hover:bg-(--subject-dark) text-white font-bold text-xs sm:text-sm rounded-full transition flex items-center gap-1.5 shadow-xs"
                >
                  <span>Bài tiếp theo</span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              ) : (
                <Link
                  to={`/courses/${subjectId}`}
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
