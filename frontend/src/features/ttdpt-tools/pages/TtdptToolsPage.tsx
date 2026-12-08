import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Activity, ArrowLeft, CirclePlay, FolderOpen, Square, Wrench } from 'lucide-react';
import { Link } from 'react-router-dom';
import { apiClient } from '../../../shared/api/client';
import { authErrorMessage } from '../../../shared/api/authErrors';
import { toast } from '../../../shared/stores/toastStore';
import { TTDPT_API, type ToolStatus, type TopicProgress } from '../api';
import { ResultBrowser } from '../components/ResultBrowser';

const phaseLabels: Record<TopicProgress['phase'], string> = {
  waiting: 'Chờ làm', already_passed: 'Đã qua từ trước', unknown: 'Chưa xác định', working: 'Đang làm',
  passed: 'Đã qua', limit: 'Hết số đề', stopped: 'Đã dừng', error: 'Gặp lỗi',
};
const jobLabels: Record<NonNullable<ToolStatus['passJob']>['status'], string> = {
  queued: 'Đang chờ đến lượt.',
  signing_in: 'Đang đăng nhập vào Learning2ne1…', scanning: 'Đang đọc danh sách bài luyện tập…',
  running: 'Đang làm các bài chưa qua.', complete: 'Trang học đã xác nhận qua tất cả các bài.',
  incomplete: 'Phiên đã kết thúc. Một số bài vẫn chưa qua.', stopped: 'Đã dừng phiên.',
  interrupted: 'Phiên bị gián đoạn.', error: 'Phiên gặp lỗi.',
};
const field = 'mt-1.5 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-3 focus:ring-blue-100 disabled:opacity-60';

export function TtdptToolsPage() {
  const [status, setStatus] = useState<ToolStatus | null>(null);
  const [connectionError, setConnectionError] = useState('');
  const [actionError, setActionError] = useState('');
  const [pending, setPending] = useState(false);
  const [revision, setRevision] = useState(0);
  const [path, setPath] = useState('');
  const job = status?.passJob;
  const submitted = job?.topics.reduce((sum, topic) => sum + topic.submitted, 0) ?? 0;
  const resultFolder = status?.canViewResults ? job?.folder : undefined;
  const queuePosition = status?.queuePosition ?? null;
  const queued = queuePosition !== null;
  const working = Boolean(status?.running) && !queued;
  const wasQueued = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    let timer: number;
    async function refresh() {
      let delay = 6_000;
      try {
        const { data } = await apiClient.get<ToolStatus>(`${TTDPT_API}/status`, { signal: controller.signal });
        if (controller.signal.aborted) return;
        const waiting = data.queuePosition != null;
        if (wasQueued.current && !waiting) {
          if (data.running) {
            toast.info('Công cụ đã tự động bắt đầu lượt làm bài của bạn.', 'Đã đến lượt bạn');
          } else if (data.passJob && ['complete', 'incomplete', 'error'].includes(data.passJob.status)) {
            toast.info('Xem trạng thái trong phần Tiến độ.', 'Lượt chờ của bạn đã được xử lý');
          }
        }
        wasQueued.current = waiting;
        setStatus(data);
        setConnectionError('');
        if (data.running || waiting) delay = 2_000;
      } catch (err) {
        if (!controller.signal.aborted) setConnectionError(authErrorMessage(err, 'Không kết nối được công cụ TTDPT.'));
      }
      if (!controller.signal.aborted) timer = window.setTimeout(refresh, delay);
    }
    void refresh();
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [revision]);

  async function runAction(action: 'start' | 'stop', payload: object, form?: HTMLFormElement) {
    setPending(true);
    setActionError('');
    try {
      const { data } = await apiClient.post<{ queuePosition?: number | null; cancelled?: boolean }>(`${TTDPT_API}/${action}`, payload);
      if (form) (form.elements.namedItem('password') as HTMLInputElement).value = '';
      if (action === 'start') {
        const position = data.queuePosition ?? null;
        wasQueued.current = position !== null;
        setStatus((current) => current && {
          ...current, running: position === null, stopping: false, queuePosition: position, passJob: null,
        });
      } else if (data.cancelled) {
        wasQueued.current = false;
        setStatus((current) => current && {
          ...current, running: false, stopping: false, queuePosition: null,
          passJob: { status: 'stopped', topics: [], message: 'Đã hủy lượt chờ.' },
        });
      } else {
        setStatus((current) => current && { ...current, running: true, stopping: true, queuePosition: null });
      }
    } catch (err) {
      setActionError(authErrorMessage(err, 'Không gửi được yêu cầu.'));
    } finally {
      setPending(false);
      setRevision((value) => value + 1);
    }
  }

  function start(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || working || queued || !status?.enabled) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    void runAction('start', {
      username: data.get('username'), password: data.get('password'), maxRounds: Number(data.get('maxRounds')),
    }, form);
  }

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6 sm:py-9">
      <Link to="/tools" className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-blue-700"><ArrowLeft size={16} /> Công cụ theo môn</Link>
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-blue-100 bg-linear-to-br from-blue-50 via-white to-cyan-50 px-5 py-6 sm:px-7">
        <div className="flex min-w-0 items-start gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-700 text-white"><Wrench size={21} /></span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Công cụ TTDPT</h1>
            <p className="mt-1 text-sm text-slate-600">Truyền thông đa phương tiện · COMP228</p>
          </div>
        </div>
        {status?.enabled && <span role="status" className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${working ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-slate-200 bg-white text-slate-600'}`}><span className={`size-2 rounded-full ${working ? 'bg-emerald-500' : 'bg-slate-400'}`} />{status.stopping ? 'Đang dừng' : working ? 'Đang chạy' : queued ? 'Đang chờ' : 'Sẵn sàng'}</span>}
      </header>

      {!status && !connectionError && <p role="status" className="text-sm text-slate-600">Đang kết nối công cụ…</p>}
      {connectionError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{connectionError}</p>}
      {status && !status.enabled && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">Công cụ TTDPT chưa được cấu hình trên máy chủ.</p>}

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6" aria-labelledby="ttdpt-start">
          <h2 id="ttdpt-start" className="text-lg font-bold">Tự động làm bài chưa qua</h2>
          <p className="mt-1 text-sm text-slate-600">Dùng tài khoản Learning2ne1 của bạn. Công cụ làm các bài chưa qua và hiển thị tiến độ tại đây.</p>
          <form onSubmit={start} autoComplete="off" className="mt-4 space-y-3">
            <fieldset disabled={working || queued || pending || !status?.enabled || Boolean(connectionError)} className="space-y-3">
              <label className="block text-sm font-semibold text-slate-700">Tài khoản Learning2ne1<input name="username" type="text" maxLength={250} spellCheck={false} autoCapitalize="none" required className={field} /></label>
              <label className="block text-sm font-semibold text-slate-700">Mật khẩu<input name="password" type="password" maxLength={1024} required className={field} /></label>
              <label hidden className="block text-sm font-semibold text-slate-700">Số đề tối đa mỗi bài<input name="maxRounds" type="number" min={1} max={20} step={1} defaultValue={20} required className={field} /></label>
              <button type="submit" className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"><CirclePlay size={17} /> Quét và làm bài</button>
            </fieldset>
            {(working || queued) && <button type="button" disabled={pending || status?.stopping} onClick={() => void runAction('stop', {})} className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50"><Square size={15} /> {queued ? 'Hủy lượt chờ' : 'Dừng an toàn'}</button>}
            {actionError && <p role="alert" className="text-sm text-red-700">{actionError}</p>}
          </form>
        </section>

        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6" aria-labelledby="ttdpt-progress">
          <h2 id="ttdpt-progress" className="flex items-center gap-2 text-lg font-bold"><Activity size={20} className="text-blue-700" /> Tiến độ</h2>
          {job?.status === 'error' ? (
            <p role="alert" className="mt-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{job.message || jobLabels.error}</p>
          ) : (
            <p role="status" className="mt-2 text-sm text-slate-600">
              {queued ? `Bạn đang ở vị trí số ${queuePosition} trong hàng chờ. Công cụ sẽ tự bắt đầu khi đến lượt.`
                : status?.stopping ? 'Đang hoàn tất thao tác hiện tại trước khi dừng.'
                  : job?.message || (job ? jobLabels[job.status] : working ? 'Đang khởi động phiên…' : 'Chưa có phiên luyện tập.')}
            </p>
          )}
          {job && job.topics.length > 0 && <div className="mt-4 overflow-x-auto"><table className="w-full min-w-110 text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-600"><tr><th scope="col" className="pb-2 pr-3">Bài luyện tập</th><th scope="col" className="pb-2 px-2">Đã thử mở</th><th scope="col" className="pb-2 px-2">Đã nộp</th><th scope="col" className="pb-2 pl-2">Cao nhất</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {job.topics.map((topic) => <tr key={topic.id}>
                <th scope="row" className="py-2.5 pr-3 font-semibold"><span>{topic.name}</span><span className="mt-0.5 block text-xs font-normal text-slate-600">{phaseLabels[topic.phase]}</span>{topic.message && <span className="mt-0.5 block text-xs font-normal text-slate-500">{topic.message}</span>}</th>
                <td className="px-2 tabular-nums">{topic.opened}</td><td className="px-2 tabular-nums">{topic.submitted}</td><td className="pl-2 font-semibold tabular-nums">{topic.best === null ? '—' : `${topic.scoreSource === 'detail_count' ? '≈ ' : ''}${topic.best.toLocaleString('vi-VN')}%`}</td>
              </tr>)}
            </tbody>
          </table></div>}
          {resultFolder && submitted > 0 && <a href="#ttdpt-results" onClick={() => setPath(resultFolder)} className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline"><FolderOpen size={16} /> Xem kết quả phiên này</a>}
          {status?.enabled && <details className="mt-4 border-t border-slate-200 pt-3"><summary className="cursor-pointer text-sm font-semibold text-slate-700">Nhật ký</summary><pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap wrap-anywhere rounded-xl bg-slate-900 p-3 text-xs text-slate-100">{status.logs.join('\n') || 'Chưa có nhật ký.'}</pre></details>}
        </section>
      </div>
      {status?.enabled && status.canViewResults && <ResultBrowser key={path} path={path} onPathChange={setPath} version={submitted} />}
    </div>
  );
}
