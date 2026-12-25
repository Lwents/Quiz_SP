import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle, Search, ShieldAlert } from 'lucide-react';
import { apiClient } from '../../shared/api/client';
import { useAuthStore } from '../../shared/stores/authStore';
import { QuestionContent } from '../../shared/components/QuestionContent';
import { MathText } from '../../shared/components/MathText';
import { describeAnswer } from '../quizzes/describeAnswer';

interface AnswerQuestion {
  id: string;
  type: string;
  content: string;
  explanation?: string | null;
  config: Record<string, any>;
}
interface AnswerSheet { id: string; title: string; questions: AnswerQuestion[] }

/** The answer key of a quiz, for students the admin allowed to read it without taking the quiz. */
export const QuizAnswersPage: React.FC = () => {
  const { quizId } = useParams<{ quizId: string }>();
  const isAdmin = useAuthStore((state) => state.user?.role === 'ADMIN');
  const backPath = isAdmin ? '/admin/analytics?tab=issues' : '/practice';
  const [sheet, setSheet] = useState<AnswerSheet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);

  useEffect(() => {
    setSheet(null);
    setError(null);
    apiClient
      .get(`/answer-access/quiz/${quizId}/answers`)
      .then((res) => setSheet(res.data))
      .catch((err) => setError(typeof err.response?.data?.detail === 'string' ? err.response.data.detail : 'Không thể tải đáp án của đề này.'));
  }, [quizId]);

  const shown = useMemo(() => {
    const words = deferredSearch.trim().toLowerCase();
    return (sheet?.questions || []).map((q, index) => ({ q, index })).filter(({ q }) => !words || q.content.toLowerCase().includes(words));
  }, [sheet, deferredSearch]);

  if (error) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto"><ShieldAlert className="w-6 h-6" /></div>
        <h2 className="text-xl font-bold text-slate-900">Không xem được đáp án</h2>
        <p className="text-sm text-slate-600">{error}</p>
        <Link to={backPath} className="inline-block px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl">{isAdmin ? 'Quay lại Báo lỗi người dùng' : 'Quay lại luyện tập'}</Link>
      </div>
    );
  }
  if (!sheet) return <div data-page-loading className="py-20 text-center text-sm text-slate-500">Đang tải đáp án...</div>;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-4">
      <div className="flex items-center gap-3">
        <Link to={backPath} className="p-2 -ml-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg" title="Quay lại"><ArrowLeft className="w-5 h-5" /></Link>
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-slate-900 truncate">{sheet.title}</h1>
          <p className="text-xs text-slate-500">Đáp án đúng của {sheet.questions.length} câu. Xem không tính vào lượt làm bài.</p>
        </div>
      </div>

      <label className="relative block">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Tìm trong nội dung câu hỏi..."
          className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-3 text-sm"
        />
      </label>

      {shown.length === 0 && <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-400">Không có câu nào khớp.</div>}

      {shown.map(({ q, index }) => (
        <article key={q.id} className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3 [overflow-wrap:anywhere]">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs">Câu {index + 1}</span>
          </div>
          <QuestionContent content={q.content} imageUrl={q.config?.image_url} className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed" />
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 space-y-2 text-sm text-slate-800">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-emerald-700"><CheckCircle className="w-4 h-4" />Đáp án</div>
            {describeAnswer(q.config).map((block) => (
              <div key={block.title}>
                <div className="text-xs font-bold uppercase tracking-wide text-emerald-700">{block.title}</div>
                <ul className="mt-1 space-y-1">{block.lines.map((line, i) => <li key={i} className="font-semibold">{line}</li>)}</ul>
              </div>
            ))}
            {q.explanation && <p className="text-slate-600 italic"><strong>Giải thích:</strong> <MathText text={q.explanation} /></p>}
          </div>
        </article>
      ))}
    </div>
  );
};
