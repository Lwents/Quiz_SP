import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HelpCircle, ArrowRight } from 'lucide-react';
import { apiClient } from '../../../shared/api/client';

interface OpenGroup { subject_name?: string | null; questions: { auto_verify?: boolean }[] }

/** Khối nhắc học viên bổ sung đáp án cho các câu chưa có đáp án đúng. Ẩn khi không có câu nào. */
export const AnswerSuggestionsBanner: React.FC<{ subjectName?: string }> = ({ subjectName }) => {
  const [groups, setGroups] = useState<OpenGroup[]>([]);

  useEffect(() => {
    let alive = true;
    apiClient.get('/answer-suggestions/open')
      .then((res) => { if (alive) setGroups(res.data?.groups ?? []); })
      .catch(() => { if (alive) setGroups([]); });
    return () => { alive = false; };
  }, []);

  const subjectGroups = groups.filter((g) => !subjectName || g.subject_name === subjectName);
  const count = subjectGroups.reduce((sum, g) => sum + g.questions.length, 0);
  const automatic = subjectGroups.some((g) => g.questions.some((question) => question.auto_verify));
  if (count === 0) return null;

  return (
    <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 shadow-xs sm:flex-row sm:items-center sm:p-5">
      <div className="flex items-start gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white"><HelpCircle className="size-5" /></div>
        <div>
          <h3 className="text-sm font-bold text-slate-900 sm:text-base">Bổ sung đáp án: còn {count} câu chưa có đáp án đúng</h3>
          <p className="mt-0.5 text-sm text-slate-600">{automatic ? 'Gửi đáp án để kiểm chứng trên Learning2ne1 và bổ sung vào đề luyện tập.' : 'Bạn biết đáp án câu nào thì bấm vào để gửi. Giáo viên sẽ kiểm tra rồi mới đưa vào đề.'}</p>
        </div>
      </div>
      <Link to="/answers-needed" className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700">
        Bổ sung đáp án <ArrowRight className="size-4" />
      </Link>
    </div>
  );
};
