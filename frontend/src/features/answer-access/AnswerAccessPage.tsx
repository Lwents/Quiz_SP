import { PageHead } from "../banners/PageHead";
import { Link } from 'react-router-dom';
import { AnswerAccessPanel } from './AnswerAccessPanel';

export function AnswerAccessPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-4 px-4 py-8 sm:px-6">
      <PageHead title="Quyền xem đáp án" about="Chọn đề thi và học viên được xem đáp án trước khi làm bài.">
        <Link to="/teacher/classes" className="staff-back">← Lớp học</Link>
      </PageHead>
      <AnswerAccessPanel />
    </div>
  );
}
