import { Link } from 'react-router-dom';
import { AnswerAccessPanel } from './AnswerAccessPanel';

export function AnswerAccessPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-4 px-4 py-8 sm:px-6">
      <Link to="/teacher/classes" className="text-sm font-semibold text-blue-600 hover:underline">← Lớp học</Link>
      <AnswerAccessPanel />
    </div>
  );
}
