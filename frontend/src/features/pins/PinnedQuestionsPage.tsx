import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Bookmark, BookmarkX, Eye, EyeOff, RotateCcw } from 'lucide-react';
import { QuestionContent } from '../../shared/components/QuestionContent';
import { MathText } from '../../shared/components/MathText';
import { toast } from '../../shared/stores/toastStore';
import { fetchPins, PinnedQuestion, setPin } from './api';

const asList = (value: unknown): string[] =>
  value === undefined || value === null ? [] : (Array.isArray(value) ? value : [value]).map(String);

const Answers: React.FC<{ item: PinnedQuestion; show: boolean }> = ({ item, show }) => {
  const { config } = item;
  const correct = asList(config.correct);

  if (Array.isArray(config.options) && config.options.length) {
    return (
      <ul className="space-y-2">
        {config.options.map((option: { id: string; text: string }, i: number) => {
          const right = show && (correct.includes(String(option.id)) || correct.includes(option.text));
          return (
            <li key={option.id ?? i} className={`flex gap-2 rounded-xl border px-4 py-2.5 text-sm ${right ? 'border-emerald-300 bg-emerald-50 font-semibold text-emerald-900' : 'border-slate-200 text-slate-700'}`}>
              <span className="font-bold">{String.fromCharCode(65 + i)}.</span>
              <span className="min-w-0 [overflow-wrap:anywhere]"><MathText text={option.text} /></span>
            </li>
          );
        })}
      </ul>
    );
  }

  const left: string[] = config.left_items || [];
  const rows: string[] = show
    ? config.pairs?.map((p: { left: string; right: string }) => `${p.left} → ${p.right}`)
      || config.correct_order?.map((v: string, i: number) => `${i + 1}. ${v}`)
      || asList(config.accepted_answers ?? config.correct)
    : [...left.map((v) => `Cột trái: ${v}`), ...(config.right_items || []).map((v: string) => `Cột phải: ${v}`), ...(config.items || [])];

  if (!rows.length) return show ? <p className="text-sm text-slate-500">Câu này chưa có đáp án xác nhận.</p> : null;
  return (
    <ul className={`space-y-1 rounded-xl border px-4 py-3 text-sm ${show ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-slate-200 text-slate-700'}`}>
      {rows.map((row, i) => <li key={i} className="[overflow-wrap:anywhere]"><MathText text={row} /></li>)}
    </ul>
  );
};

export const PinnedQuestionsPage: React.FC = () => {
  const [items, setItems] = useState<PinnedQuestion[] | null>(null);
  const [quizId, setQuizId] = useState('');
  const [shown, setShown] = useState<Record<string, boolean>>({});

  useEffect(() => {
    fetchPins().then(setItems).catch(() => { toast.error('Không tải được câu đã ghim.'); setItems([]); });
  }, []);

  const remove = async (item: PinnedQuestion) => {
    try {
      await setPin(item.question_id, item.quiz_id, false);
      setItems((current) => current?.filter((x) => x.question_id !== item.question_id) ?? null);
    } catch {
      toast.error('Chưa bỏ ghim được, thử lại nhé.');
    }
  };

  const quizzes = [...new Map((items ?? []).map((x) => [x.quiz_id, x.quiz_title])).entries()];
  const selected = quizzes.some(([id]) => id === quizId) ? quizId : '';
  const visible = (items ?? []).filter((x) => !selected || x.quiz_id === selected);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Link to="/practice" className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="size-4" /> Quay lại luyện tập
      </Link>
      <h1 className="flex items-center gap-2 text-2xl font-bold text-slate-900"><Bookmark className="size-6 fill-amber-500 text-amber-500" /> Câu đã ghim</h1>
      <p className="mt-1 mb-6 text-sm text-slate-500">Những câu bạn bấm "Ghim xem lại". Thử tự trả lời trước rồi hãy xem đáp án.</p>

      {items === null && <p className="text-sm text-slate-500">Đang tải…</p>}
      {items?.length === 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
          Chưa có câu nào. Khi làm bài, bấm <strong>Ghim xem lại</strong> ở câu bạn muốn quay lại.
        </div>
      )}

      {quizzes.length > 1 && (
        <select value={selected} onChange={(e) => setQuizId(e.target.value)} aria-label="Lọc theo đề" className="mb-4 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm sm:w-auto">
          <option value="">Tất cả đề ({items?.length})</option>
          {quizzes.map(([id, title]) => <option key={id} value={id}>{title} ({items?.filter((x) => x.quiz_id === id).length})</option>)}
        </select>
      )}

      <div className="space-y-4">
        {visible.map((item) => {
          const show = Boolean(shown[item.question_id]);
          return (
            <article key={item.question_id} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
              <div className="mb-3 flex items-start justify-between gap-3">
                <span className="text-xs font-semibold text-slate-500">{item.quiz_title}</span>
                <button type="button" onClick={() => void remove(item)} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-rose-50 hover:text-rose-700">
                  <BookmarkX className="size-4" /> Bỏ ghim
                </button>
              </div>
              <QuestionContent content={item.content} imageUrl={item.config.image_url} className="mb-4 text-base font-medium text-slate-900" />
              <Answers item={item} show={show} />
              {show && item.explanation && <p className="mt-3 rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs text-blue-900"><strong>Giải thích:</strong> {item.explanation}</p>}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {item.answer_revealed ? (
                  <button type="button" onClick={() => setShown((s) => ({ ...s, [item.question_id]: !show }))} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700">
                    {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />} {show ? 'Ẩn đáp án' : 'Xem đáp án'}
                  </button>
                ) : (
                  <span className="text-xs text-slate-500">Nộp bài đề này để xem đáp án.</span>
                )}
                <Link to={`/practice/${item.quiz_id}`} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  <RotateCcw className="size-4" /> Làm đề này
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
