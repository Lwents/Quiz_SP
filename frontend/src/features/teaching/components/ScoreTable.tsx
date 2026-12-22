import { Link } from 'react-router-dom';
import { UserMinus } from 'lucide-react';
import type { ClassDetail, ClassMember, WorkResult } from '../types';

function Score({ result }: { result: WorkResult }) {
  if (result.status === 'NOT_STARTED') return <span className="text-slate-400">Chưa làm</span>;
  if (result.status === 'IN_PROGRESS') return <span className="text-amber-700">Đang làm</span>;
  return (
    <span>
      <Link to={`/results/${result.best_attempt_id}`} title="Xem bài điểm cao nhất" className="font-semibold text-blue-700 hover:underline">{result.percentage}%</Link>
      <span className="block text-xs text-slate-500">{result.attempts} lượt{result.late && <span className="font-semibold text-red-600"> · nộp muộn</span>}</span>
    </span>
  );
}

export function ScoreTable({ room, busy, onRemove }: { room: ClassDetail; busy: boolean; onRemove: (member: ClassMember) => void }) {
  if (!room.members.length) return <p className="py-6 text-center text-sm text-slate-500">Lớp chưa có học viên.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-slate-500">
            <th className="py-2 pr-4 font-semibold">Học viên</th>
            {room.assignments.map((a) => <th key={a.id} className="min-w-36 px-3 py-2 align-bottom font-semibold">{a.quiz_title}</th>)}
            <th className="w-10 py-2"><span className="sr-only">Thao tác</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {room.members.map((m) => (
            <tr key={m.id}>
              <td className="py-3 pr-4"><span className="font-semibold text-slate-900">{m.full_name}</span><span className="block text-slate-500">{m.email}{!m.is_active && ' · đã khóa'}</span></td>
              {room.assignments.map((a) => <td key={a.id} className="px-3 py-3"><Score result={m.results[a.id]} /></td>)}
              <td className="py-3 text-right">
                <button type="button" disabled={busy} aria-label={`Đưa ${m.full_name} ra khỏi lớp`} title="Đưa ra khỏi lớp" onClick={() => onRemove(m)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-red-600 cursor-pointer"><UserMinus className="h-4 w-4" /></button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
