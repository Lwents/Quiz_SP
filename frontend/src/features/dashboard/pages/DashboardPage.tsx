import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Bookmark, Flame, Play, RotateCcw } from 'lucide-react';
import { apiClient } from '../../../shared/api/client';
import { tabRequest } from '../../../shared/api/tabRequest';
import { RollingNumber } from '../../../shared/components/RollingNumber';
import { subjectStyle } from '../../../shared/components/SubjectArt';
import { toast } from '../../../shared/stores/toastStore';
import type { WrongQuestionSubjectSummary } from '../../../shared/types';
import { ConfirmReviewModal, type ConfirmReviewTarget } from '../../quizzes/components/ConfirmReviewModal';
import { deleteReviewBankDraft, fetchWrongQuestionsSummary } from '../../quizzes/wrongQuestionsClient';
import { ScoreChart, dayOf, type AttemptSummary } from '../components/ScoreChart';

interface Stats {
  total_attempts: number;
  unique_quizzes_completed: number;
  average_percentage: number;
  total_study_time_seconds: number;
  recent_history: AttemptSummary[];
}

const dashboardRequest = tabRequest(() => apiClient.get<Stats>('/stats/student/dashboard').then(({ data }) => data), 'dashboard');

const clock = (seconds: number) => (seconds < 60 ? `${seconds} giây` : `${Math.floor(seconds / 60)} phút ${seconds % 60} giây`);
const scoreTone = (percentage: number) => (percentage >= 70 ? 'bg-emerald-100 text-emerald-900' : percentage >= 50 ? 'bg-amber-100 text-amber-900' : 'bg-rose-100 text-rose-900');

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState<Stats | null>(() => dashboardRequest.peek() ?? null);
  const [reviewSummaries, setReviewSummaries] = useState<WrongQuestionSubjectSummary[]>([]);
  const [pendingResume, setPendingResume] = useState<ConfirmReviewTarget | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    dashboardRequest.take()
      .then((data) => { if (alive) { setStats(data); setFailed(false); } })
      .catch(() => { if (alive && !dashboardRequest.peek()) setFailed(true); });
    fetchWrongQuestionsSummary()
      .then((data) => { if (alive) setReviewSummaries(data); })
      .catch(() => { if (alive) setReviewSummaries([]); });
    return () => { alive = false; };
  }, []);

  const frame = 'mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8';
  if (failed) return <p role="alert" className="py-24 text-center text-slate-600">Không tải được lịch sử làm bài. Hãy tải lại trang.</p>;
  if (!stats) return <div role="status" className={frame}><span className="sr-only">Đang tải số liệu học tập...</span><div className="skeleton h-60 rounded-[28px]" /><div className="skeleton h-80 rounded-[28px]" /></div>;

  const hours = Math.floor(stats.total_study_time_seconds / 3600);
  const minutes = Math.floor((stats.total_study_time_seconds % 3600) / 60);
  const history = stats.recent_history;

  return (
    <div className={frame}>
      <header className="rings flex flex-wrap items-end justify-between gap-x-12 gap-y-7 rounded-[28px] themed px-6 py-8 sm:px-10 sm:py-10" style={{ '--rings-size': '760px', '--rings-x': '-210px' } as React.CSSProperties}>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Lịch sử làm bài</h1>
          <p className="mt-3 text-7xl font-extrabold leading-none tracking-tighter sm:text-8xl"><RollingNumber value={stats.average_percentage} />%</p>
          <p className="mt-3 text-lg opacity-85">Điểm trung bình các lần nộp bài</p>
        </div>
        <dl className="flex flex-wrap gap-x-5 gap-y-4 pb-1 sm:gap-x-10">
          {[['Lần nộp bài', stats.total_attempts], ['Đề khác nhau', stats.unique_quizzes_completed], ['Thời gian làm', hours > 0 ? `${hours} giờ ${minutes} phút` : `${minutes} phút`]].map(([label, value]) => (
            <div key={label}><dt className="text-sm opacity-85">{label}</dt><dd className="mt-1 text-xl font-extrabold sm:text-2xl">{value}</dd></div>
          ))}
        </dl>
      </header>

      <section className="rounded-[28px] bg-white p-5 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900">Ôn câu sai &amp; câu đã ghim theo môn</h2>
            <p className="mt-0.5 text-sm text-slate-600">Chọn đúng môn cần ôn để làm lại những câu trả lời sai và câu đã ghim xem lại.</p>
          </div>
          <Link to="/review-bank" className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-slate-100 px-4 text-sm font-bold text-slate-800 hover:bg-slate-200">
            Mở kho ôn tập <ArrowRight className="size-4" />
          </Link>
        </div>

        {reviewSummaries.length === 0 ? (
          <p className="rounded-2xl border border-slate-200/80 bg-slate-50/70 px-5 py-4 text-sm text-slate-600">
            Chưa có câu sai hoặc câu đã ghim nào. Sau khi nộp đề hoặc bấm <strong>Ghim xem lại</strong>, các câu cần ôn sẽ tự gom theo từng môn ở đây.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {reviewSummaries.map((item) => {
              const wrongCount = item.wrong_question_count || 0;
              const pinnedCount = item.pinned_question_count || 0;
              const reviewCount = item.total_review_count ?? wrongCount;
              const name = item.subject_name || 'Môn học';
              const code = item.subject_code || '';
              const draft = item.draft && (item.draft.answered_count > 0 || item.draft.checked_count > 0) ? item.draft : null;
              const draftTotal = draft ? Math.max(draft.total_count, draft.answered_count, reviewCount) : reviewCount;
              return (
                <div
                  key={item.subject_id}
                  style={subjectStyle(name, code)}
                  className="subject-theme group relative flex flex-col justify-between gap-4 overflow-hidden rounded-[22px] border border-slate-200/80 bg-white p-5 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div className="absolute inset-x-0 top-0 h-1.5 bg-(--subject)" />
                  <div className="pt-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        {code && (
                          <span className="inline-block rounded-md bg-(--subject-soft) px-2 py-0.5 text-[11px] font-extrabold text-(--subject-dark)">
                            {code}
                          </span>
                        )}
                        <p className="mt-1.5 font-extrabold text-slate-900 leading-snug">{name}</p>
                      </div>
                      {draft ? (
                        <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-extrabold text-emerald-800 tabular-nums">
                          Dở {draft.answered_count}/{draftTotal}
                        </span>
                      ) : (
                        <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-extrabold text-slate-700 tabular-nums">
                          {reviewCount} câu
                        </span>
                      )}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {wrongCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                          <Flame className="size-3" /> {wrongCount} sai
                        </span>
                      )}
                      {pinnedCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                          <Bookmark className="size-3 fill-amber-500 text-amber-600" /> {pinnedCount} ghim
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onMouseEnter={() => { void import('../../quizzes/pages/WrongQuestionsPage').catch(() => {}); }}
                    onClick={() => {
                      if (draft) {
                        setPendingResume({
                          subjectId: item.subject_id,
                          subjectName: name,
                          subjectCode: code,
                          wrongCount,
                          pinnedCount,
                          reviewCount,
                          draft,
                        });
                      } else {
                        navigate(`/review-bank/${item.subject_id}`, { state: { returnTo: '/dashboard', initialMode: 'all' } });
                      }
                    }}
                    className={`inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 text-xs font-bold text-white transition ${
                      draft ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-(--subject) hover:bg-(--subject-dark)'
                    }`}
                  >
                    {draft ? (
                      <><Play className="size-3.5 fill-current" /> Làm tiếp ({draft.answered_count}/{draftTotal} câu)</>
                    ) : (
                      <><RotateCcw className="size-3.5" /> Ôn tập {reviewCount} câu</>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {history.length === 0 ? (
        <div className="rounded-[28px] bg-white px-6 py-16 text-center">
          <p className="text-slate-600">Bạn chưa nộp bài nào. Làm một đề, điểm sẽ hiện ở đây.</p>
          <Link to="/practice" className="mt-5 inline-flex min-h-11 items-center rounded-full bg-blue-700 px-6 font-bold text-white hover:bg-blue-800">Chọn đề</Link>
        </div>
      ) : (
        <section className="rounded-[28px] bg-white p-5 sm:p-8">
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">{history.length} lần gần nhất</h2>
          <ScoreChart attempts={history} />
          <div className="mt-8 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-slate-600"><tr className="border-b border-slate-200">
                <th className="py-3 pr-4 font-semibold">Đề</th><th className="hidden px-4 py-3 font-semibold sm:table-cell">Ngày</th><th className="hidden px-4 py-3 font-semibold md:table-cell">Điểm</th><th className="px-4 py-3 font-semibold">Tỷ lệ</th><th className="hidden px-4 py-3 font-semibold md:table-cell">Thời gian</th><th className="py-3 pl-4"><span className="sr-only">Mở bài</span></th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {history.map((attempt) => (
                  <tr key={attempt.attempt_id} className="text-slate-700">
                    <td className="py-3.5 pr-4 font-semibold text-slate-900">{attempt.quiz_title}
                      <span className="mt-1 block text-xs font-medium text-slate-500 sm:hidden">{dayOf(attempt.submitted_at)}</span>
                    </td>
                    <td className="hidden whitespace-nowrap px-4 sm:table-cell">{dayOf(attempt.submitted_at)}</td>
                    <td className="hidden whitespace-nowrap px-4 md:table-cell">{attempt.score} / {attempt.max_score}</td>
                    <td className="px-4"><span className={`rounded-full px-2.5 py-1 text-sm font-bold ${scoreTone(attempt.percentage)}`}>{attempt.percentage}%</span></td>
                    <td className="hidden whitespace-nowrap px-4 md:table-cell">{clock(attempt.duration_seconds)}</td>
                    <td className="pl-4 text-right"><Link state={{ returnTo: '/dashboard' }} to={`/results/${attempt.attempt_id}`} aria-label={`Xem bài ${attempt.quiz_title}`} className="inline-flex min-h-11 items-center gap-1 whitespace-nowrap font-bold text-blue-700 hover:text-blue-900">Xem <ArrowRight className="size-4" /></Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <ConfirmReviewModal
        target={pendingResume}
        onClose={() => setPendingResume(null)}
        onContinue={() => {
          if (!pendingResume) return;
          const sid = pendingResume.subjectId;
          setPendingResume(null);
          navigate(`/review-bank/${sid}`, { state: { returnTo: '/dashboard', initialMode: 'all' } });
        }}
        onRestart={async () => {
          if (!pendingResume) return;
          const sid = pendingResume.subjectId;
          try {
            await deleteReviewBankDraft(sid);
            setPendingResume(null);
            navigate(`/review-bank/${sid}`, { state: { returnTo: '/dashboard', initialMode: 'all' } });
          } catch (err: any) {
            toast.error(err?.response?.data?.detail?.error?.message || 'Không xóa được bài làm dở. Hãy thử lại.');
          }
        }}
      />
    </div>
  );
};
