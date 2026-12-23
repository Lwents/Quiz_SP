import { PageHead } from '../../banners/PageHead';
import { ArrowRight, BookOpen, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';

export function ToolsPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <PageHead title={<><Wrench className="size-8 shrink-0" />Công cụ theo môn</>} />
      <Link to="/tools/ttdpt" className="group flex max-w-2xl items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-blue-300 hover:bg-blue-50/40 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-600 sm:p-6">
        <BookOpen size={22} className="shrink-0 text-blue-700" />
        <div className="min-w-0 flex-1">
          <h2 className="font-bold text-slate-900">Truyền thông đa phương tiện</h2>
          <p className="mt-1 text-sm text-slate-600">COMP228 · Luyện tập và lưu kết quả trên Learning2ne1</p>
        </div>
        <ArrowRight size={19} className="shrink-0 text-blue-700 transition-transform group-hover:translate-x-1" />
      </Link>
    </div>
  );
}
