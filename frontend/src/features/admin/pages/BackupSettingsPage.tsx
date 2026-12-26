import React, { useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import { useNavigate } from 'react-router-dom';
import { Download, FileJson, Upload, AlertTriangle, Database, CheckCircle2, Cloud, RefreshCw } from 'lucide-react';
import { apiClient } from '../../../shared/api/client';
import { useAuthStore } from '../../../shared/stores/authStore';
import { toast } from '../../../shared/stores/toastStore';

type R2BackupConfig = {
  enabled: boolean;
  endpoint: string;
  bucket: string;
  prefix: string;
  retention_days: number;
  schedule_hour_vn: number;
};

type R2BackupState = {
  last_run_date_vn?: string | null;
  last_run_at?: string | null;
  last_status?: string | null;
  last_key?: string | null;
  last_size_bytes?: number | null;
  last_total_rows?: number | null;
  last_deleted_count?: number | null;
  last_error?: string | null;
};

type R2BackupFile = {
  key: string;
  size: number;
  last_modified?: string | null;
};

type R2Overview = {
  config: R2BackupConfig;
  access_key_configured: boolean;
  secret_key_configured: boolean;
  ready: boolean;
  state: R2BackupState;
  files: R2BackupFile[];
  list_error?: string | null;
};

const formatBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

type BackupSummary = {
  format: string;
  version: number;
  created_at: string;
  checksum: string;
  counts: Record<string, number>;
  total_rows: number;
  included_tables: string[];
  database_complete: boolean;
  initialized_missing_tables?: string[];
  content_groups: Record<string, string[]>;
  external_files_included: boolean;
};

const tableLabels: Record<string, string> = {
  users: 'Tài khoản',
  user_preferences: 'Tùy chọn tài khoản',
  subject_teachers: 'Giảng viên phụ trách',
  classrooms: 'Lớp học',
  classroom_members: 'Thành viên lớp',
  classroom_assignments: 'Bài tập được giao',
  exam_events: 'Lịch thi',
  subjects: 'Môn học',
  topics: 'Chủ đề',
  lessons: 'Bài học',
  questions: 'Câu hỏi',
  quizzes: 'Đề thi',
  quiz_questions: 'Câu hỏi trong đề',
  attempts: 'Lượt làm bài',
  attempt_answers: 'Câu trả lời',
  user_lesson_progress: 'Tiến độ bài học',
};

const errorMessage = (error: any, fallback: string) => {
  const detail = error?.response?.data?.detail;
  return typeof detail === 'string' ? detail : detail?.error?.message || fallback;
};

interface Props {
  /** Rendered as a tab inside the admin center: no page margins, tab-style heading. */
  embedded?: boolean;
}

export const BackupSettingsPage: React.FC<Props> = ({ embedded = false }) => {
  const navigate = useNavigate();
  const logout = useAuthStore((state) => state.logout);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<BackupSummary | null>(null);
  const [currentData, setCurrentData] = useState<BackupSummary | null>(null);
  const [lastExport, setLastExport] = useState<BackupSummary | null>(null);
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState<'export' | 'preview' | 'restore' | 'r2-save' | 'r2-run' | 'r2-download' | null>(null);
  const [r2Overview, setR2Overview] = useState<R2Overview | null>(null);
  const [r2Form, setR2Form] = useState<R2BackupConfig>({
    enabled: false,
    endpoint: '',
    bucket: '',
    prefix: 'daily/',
    retention_days: 7,
    schedule_hour_vn: 3,
  });
  const [r2AccessKey, setR2AccessKey] = useState('');
  const [r2SecretKey, setR2SecretKey] = useState('');

  const loadR2Overview = () => {
    apiClient.get<R2Overview>('/backups/r2')
      .then((res) => {
        setR2Overview(res.data);
        setR2Form(res.data.config);
      })
      .catch(() => setR2Overview(null));
  };

  useEffect(() => {
    apiClient.get<BackupSummary>('/backups/status')
      .then((response) => setCurrentData(response.data))
      .catch(() => setCurrentData(null));
    loadR2Overview();
  }, []);

  const saveR2Config = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('r2-save');
    try {
      const res = await apiClient.put<R2Overview>('/backups/r2', {
        ...r2Form,
        ...(r2AccessKey.trim() ? { access_key_id: r2AccessKey.trim() } : {}),
        ...(r2SecretKey.trim() ? { secret_access_key: r2SecretKey.trim() } : {}),
      });
      setR2Overview(res.data);
      setR2Form(res.data.config);
      setR2AccessKey('');
      setR2SecretKey('');
      toast.success('Đã lưu cấu hình sao lưu tự động Cloudflare R2');
    } catch (error) {
      toast.error(errorMessage(error, 'Không lưu được cấu hình Cloudflare R2'));
    } finally {
      setBusy(null);
    }
  };

  const runR2BackupNow = async () => {
    setBusy('r2-run');
    try {
      const res = await apiClient.post<{
        key: string;
        size_bytes: number;
        total_rows: number;
        deleted_count: number;
      }>('/backups/r2/run');
      const pruned = res.data.deleted_count > 0 ? ` · đã tự xóa ${res.data.deleted_count} bản cũ quá hạn` : '';
      toast.success(`Đã sao lưu ${res.data.total_rows} bản ghi lên R2 (${formatBytes(res.data.size_bytes)})${pruned}`);
      loadR2Overview();
    } catch (error) {
      toast.error(errorMessage(error, 'Sao lưu lên Cloudflare R2 thất bại'));
      loadR2Overview();
    } finally {
      setBusy(null);
    }
  };

  const downloadFromR2 = async (key: string) => {
    setBusy('r2-download');
    try {
      const response = await apiClient.get('/backups/r2/download', {
        params: { key },
        responseType: 'blob',
      });
      const filename = key.split('/').pop() || 'quiz-sp-backup.json';
      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      toast.error(errorMessage(error, 'Không tải được bản sao lưu từ R2'));
    } finally {
      setBusy(null);
    }
  };

  const downloadBackup = async () => {
    setBusy('export');
    setLastExport(null);
    let stage = 'tạo bản sao lưu';
    try {
      const response = await apiClient.get('/backups/export', { responseType: 'blob' });
      const disposition = response.headers['content-disposition'] as string | undefined;
      const serverFilename = disposition?.match(/filename="?([^";]+)"?/i)?.[1];
      const filename = serverFilename || `quiz-sp-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      const exportedFile = new File([response.data], filename, { type: 'application/json' });

      // Do not announce or download a backup until the server has read it back,
      // verified its checksum, schema, references and row counts.
      stage = 'kiểm tra bản sao lưu';
      const verifyForm = new FormData();
      verifyForm.append('file', exportedFile);
      const verification = await apiClient.post<BackupSummary>('/backups/preview', verifyForm, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (!verification.data.database_complete || verification.data.initialized_missing_tables?.length) {
        throw new Error('Bản sao lưu không chứa đủ dữ liệu cơ sở dữ liệu');
      }

      const url = URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setLastExport(verification.data);
      toast.success(`Đã sao lưu và kiểm tra ${verification.data.total_rows} bản ghi`);
    } catch (error) {
      const response = isAxiosError(error) ? error.response : undefined;
      const status = response ? ` (HTTP ${response.status})` : '';
      let data = response?.data;
      // The export endpoint returns a Blob even when the server sends a JSON error.
      if (data instanceof Blob && data.type.includes('json')) {
        data = await data.text().then(JSON.parse).catch(() => null);
      }
      const detail = typeof data?.detail === 'string' ? data.detail : data?.detail?.error?.message;
      const reason = detail || (!isAxiosError(error) && error instanceof Error ? error.message : '');
      toast.error(`Không thể ${stage}${status}.${reason ? ' ' + reason : ''}`);
    } finally {
      setBusy(null);
    }
  };

  const previewBackup = async () => {
    if (!file) return;
    setBusy('preview');
    setPreview(null);
    setConfirmation('');
    try {
      const form = new FormData();
      form.append('file', file);
      const response = await apiClient.post<BackupSummary>('/backups/preview', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setPreview(response.data);
      if (response.data.database_complete) toast.success('Tệp sao lưu hợp lệ');
    } catch (error) {
      toast.error(errorMessage(error, 'Không thể đọc tệp sao lưu'));
    } finally {
      setBusy(null);
    }
  };

  const restoreBackup = async () => {
    if (!file || !preview || confirmation.trim().toUpperCase() !== 'KHOI PHUC') return;
    setBusy('restore');
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('confirmation', 'REPLACE');
      await apiClient.post('/backups/restore', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      logout();
      navigate('/login', { replace: true });
      toast.success('Đã khôi phục dữ liệu. Vui lòng đăng nhập bằng tài khoản trong bản sao lưu.');
    } catch (error) {
      toast.error(errorMessage(error, 'Không thể khôi phục dữ liệu; dữ liệu hiện tại vẫn được giữ nguyên'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={embedded ? 'space-y-5' : 'max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6'}>
      <div>
        {embedded ? (
          <h2 className="text-xl font-bold">Sao lưu & khôi phục</h2>
        ) : (
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Database className="w-6 h-6 text-blue-600" /> Cấu hình sao lưu dữ liệu
          </h1>
        )}
        <p className={embedded ? 'mt-1 text-sm text-slate-500' : 'text-slate-600 mt-2'}>Sao lưu toàn bộ dữ liệu Quiz_SP và chuyển sang bản cài đặt khác bằng một tệp JSON.</p>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 flex gap-3">
        <AlertTriangle className="w-5 h-5 shrink-0" />
        <p>Tệp sao lưu chứa tài khoản, bài giảng, câu hỏi, đáp án, đề thi, bài làm, điểm và mã băm mật khẩu. Hãy giữ tệp riêng tư. Nội dung bài giảng và các đường dẫn PDF/video được lưu; bản thân tệp bên ngoài hoặc video từ dịch vụ khác không được sao chép.</p>
      </div>

      {currentData && (
        <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold flex items-center gap-2"><CheckCircle2 className="w-5 h-5 text-green-600" /> Phạm vi dữ liệu hiện tại</h2>
              <p className="text-sm text-slate-600 mt-1">Đủ {currentData.included_tables.length} bảng · tổng cộng {currentData.total_rows} bản ghi.</p>
            </div>
            <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-bold text-green-700 border border-green-200">Toàn bộ CSDL</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-sm">
            {Object.entries(currentData.counts).map(([name, count]) => (
              <div key={name} className="rounded-lg bg-slate-50 px-3 py-2 border border-slate-200">
                <span className="text-slate-600">{tableLabels[name] ?? name}</span>
                <span className="block text-lg font-bold text-slate-900">{count}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2">
              <Cloud className="w-5 h-5 text-blue-600" /> Sao lưu tự động hằng ngày lên Cloudflare R2
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Mỗi ngày hệ thống tự xuất toàn bộ CSDL lên Cloudflare R2 và tự xóa các bản sao lưu cũ hơn {r2Form.retention_days} ngày theo vòng lặp hàng tuần.
            </p>
          </div>
          {r2Overview && (
            <span className={`rounded-full px-3 py-1 text-xs font-bold border ${
              r2Overview.config.enabled && r2Overview.ready
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}>
              {r2Overview.config.enabled && r2Overview.ready ? 'Đang bật tự động' : 'Đang tắt / chưa cấu hình'}
            </span>
          )}
        </div>

        <form onSubmit={saveR2Config} className="space-y-4">
          <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={r2Form.enabled}
              onChange={(e) => setR2Form({ ...r2Form, enabled: e.target.checked })}
              className="size-4 rounded border-slate-300 text-blue-600"
            />
            <span>Bật tự động sao lưu hằng ngày lên R2</span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-sm">
            <label className="block space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Endpoint S3 của R2</span>
              <input
                type="url"
                placeholder="https://<account-id>.r2.cloudflarestorage.com"
                value={r2Form.endpoint}
                onChange={(e) => setR2Form({ ...r2Form, endpoint: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Tên Bucket</span>
              <input
                type="text"
                placeholder="lwent-backups"
                value={r2Form.bucket}
                onChange={(e) => setR2Form({ ...r2Form, bucket: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Thư mục lưu (Prefix)</span>
              <input
                type="text"
                placeholder="daily/"
                value={r2Form.prefix}
                onChange={(e) => setR2Form({ ...r2Form, prefix: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
              <span className="text-[11px] text-slate-500">Chỉ tự xóa tệp sao lưu đúng tên trong thư mục này, không đụng tệp khác.</span>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Giờ chạy (VN)</span>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={r2Form.schedule_hour_vn}
                  onChange={(e) => setR2Form({ ...r2Form, schedule_hour_vn: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                <span className="text-[11px] text-slate-500">0–23h (mặc định 3h)</span>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Giữ tối đa (ngày)</span>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={r2Form.retention_days}
                  onChange={(e) => setR2Form({ ...r2Form, retention_days: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
                <span className="text-[11px] text-slate-500">Mặc định 7 ngày</span>
              </label>
            </div>
            <label className="block space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Access Key ID {r2Overview?.access_key_configured ? '· (Đã lưu)' : ''}
              </span>
              <input
                type="password"
                autoComplete="off"
                placeholder={r2Overview?.access_key_configured ? 'Để trống nếu giữ nguyên khóa cũ' : 'Nhập R2 Access Key ID'}
                value={r2AccessKey}
                onChange={(e) => setR2AccessKey(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Secret Access Key {r2Overview?.secret_key_configured ? '· (Đã lưu)' : ''}
              </span>
              <input
                type="password"
                autoComplete="off"
                placeholder={r2Overview?.secret_key_configured ? 'Để trống nếu giữ nguyên khóa cũ' : 'Nhập R2 Secret Access Key'}
                value={r2SecretKey}
                onChange={(e) => setR2SecretKey(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={busy !== null}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
            >
              {busy === 'r2-save' ? 'Đang lưu...' : 'Lưu cấu hình R2'}
            </button>
            <button
              type="button"
              disabled={busy !== null || !r2Overview?.ready}
              onClick={() => void runR2BackupNow()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 px-4 py-2 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${busy === 'r2-run' ? 'animate-spin' : ''}`} />
              {busy === 'r2-run' ? 'Đang sao lưu lên R2...' : 'Sao lưu lên R2 ngay'}
            </button>
          </div>
        </form>

        {r2Overview?.state.last_run_at && (
          <div className={`rounded-xl border p-3.5 text-xs sm:text-sm ${
            r2Overview.state.last_status === 'ok'
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}>
            <p className="font-semibold">
              Lần chạy gần nhất: {new Date(r2Overview.state.last_run_at).toLocaleString('vi-VN')}
              {r2Overview.state.last_status === 'ok' && r2Overview.state.last_total_rows != null && r2Overview.state.last_size_bytes != null
                ? ` · ${r2Overview.state.last_total_rows} bản ghi (${formatBytes(r2Overview.state.last_size_bytes)})`
                : ''}
              {r2Overview.state.last_deleted_count ? ` · đã tự xóa ${r2Overview.state.last_deleted_count} bản cũ quá hạn` : ''}
            </p>
            {r2Overview.state.last_key && (
              <p className="mt-0.5 font-mono text-xs opacity-80">{r2Overview.state.last_key}</p>
            )}
            {r2Overview.state.last_error && (
              <p className="mt-1 text-xs font-medium text-rose-700">{r2Overview.state.last_error}</p>
            )}
          </div>
        )}

        {r2Overview?.list_error && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Không đọc được danh sách tệp trên R2: {r2Overview.list_error}
          </p>
        )}

        {r2Overview && r2Overview.files.length > 0 && (
          <div className="space-y-2 border-t border-slate-100 pt-4">
            <h3 className="text-sm font-bold text-slate-800">
              Các bản sao lưu hiện có trên R2 ({r2Overview.files.length} bản)
            </h3>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {r2Overview.files.map((item) => (
                <div key={item.key} className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs sm:text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-mono font-semibold text-slate-800">{item.key}</p>
                    <p className="text-xs text-slate-500">
                      {formatBytes(item.size)}
                      {item.last_modified ? ` · ${new Date(item.last_modified).toLocaleString('vi-VN')}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void downloadFromR2(item.key)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" /> Tải về
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <h2 className="text-lg font-semibold flex items-center gap-2"><Download className="w-5 h-5 text-blue-600" /> Xuất bản sao lưu</h2>
        <p className="text-sm text-slate-600">Hệ thống tạo tệp, đọc lại và kiểm tra checksum cùng toàn bộ liên kết dữ liệu trước khi tải xuống.</p>
        <button type="button" disabled={busy !== null} onClick={downloadBackup}
          className="rounded-lg bg-blue-600 px-4 py-2.5 text-white font-semibold hover:bg-blue-700 disabled:opacity-50">
          {busy === 'export' ? 'Đang tạo tệp...' : 'Tải bản sao lưu'}
        </button>
        {lastExport && (
          <p className="text-sm font-medium text-green-700">Đã kiểm tra thành công: {lastExport.total_rows} bản ghi trong {lastExport.included_tables.length} bảng.</p>
        )}
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
        <h2 className="text-lg font-semibold flex items-center gap-2"><Upload className="w-5 h-5 text-blue-600" /> Nhập và khôi phục</h2>
        <p className="text-sm text-slate-600">Chọn tệp từ máy cũ, kiểm tra nội dung rồi xác nhận khôi phục trên máy này. Dữ liệu hiện có ở máy này sẽ được thay thế hoàn toàn.</p>
        <label className="block space-y-2 text-sm font-medium text-slate-700">
          <span>Tệp sao lưu (.json, tối đa 50 MB)</span>
          <input type="file" disabled={busy !== null} accept=".json,application/json" className="block w-full rounded-lg border border-slate-300 p-2"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setPreview(null);
              setConfirmation('');
            }} />
        </label>
        {file && <div className="text-sm text-slate-600 flex items-center gap-2"><FileJson className="w-4 h-4" /> {file.name}</div>}
        <button type="button" disabled={!file || busy !== null} onClick={previewBackup}
          className="rounded-lg border border-blue-600 px-4 py-2.5 text-blue-700 font-semibold hover:bg-blue-50 disabled:opacity-50">
          {busy === 'preview' ? 'Đang kiểm tra...' : 'Xem trước bản sao lưu'}
        </button>

        {preview && (
          <div className="border-t border-slate-200 pt-5 space-y-4">
            {preview.initialized_missing_tables?.length ? (
              <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-amber-900">
                <h3 className="font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 shrink-0" /> Tệp thiếu {preview.initialized_missing_tables.length} bảng
                </h3>
                <p className="mt-2 text-sm">
                  Khi khôi phục, dữ liệu hiện có trong các bảng này sẽ bị xóa và các bảng sẽ để trống.
                </p>
                <p className="mt-1 text-sm font-medium">
                  {preview.initialized_missing_tables.map(name => tableLabels[name] ?? name).join(' · ')}
                </p>
              </div>
            ) : (
              <h3 className="font-semibold text-slate-900 flex items-center gap-2"><CheckCircle2 className="w-5 h-5 text-green-600" /> Bản sao lưu hợp lệ</h3>
            )}
            <p className="text-sm text-slate-600">Tạo lúc {new Date(preview.created_at).toLocaleString('vi-VN')} · Phiên bản {preview.version} · {preview.included_tables.length} bảng · {preview.total_rows} bản ghi</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
              {Object.entries(preview.counts).map(([name, count]) => (
                <div key={name} className="rounded-lg bg-slate-50 px-3 py-2 border border-slate-200">
                  <span className="text-slate-600">{tableLabels[name] ?? name}</span>
                  <span className="block text-lg font-bold text-slate-900">{count}</span>
                </div>
              ))}
            </div>
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-3">
              <p className="text-sm font-semibold text-red-800">Hãy tải bản sao lưu của máy này trước khi thay thế nếu bạn cần giữ dữ liệu cũ.</p>
              <label className="block text-sm text-slate-700 space-y-1">
                <span>Nhập <strong>KHOI PHUC</strong> để xác nhận thay thế toàn bộ dữ liệu:</span>
                <input type="text" value={confirmation} onChange={(event) => setConfirmation(event.target.value)}
                  autoComplete="off" className="block w-full rounded-lg border border-slate-300 px-3 py-2" />
              </label>
              <button type="button" onClick={restoreBackup}
                disabled={busy !== null || confirmation.trim().toUpperCase() !== 'KHOI PHUC'}
                className="rounded-lg bg-red-600 px-4 py-2.5 text-white font-semibold hover:bg-red-700 disabled:opacity-50">
                {busy === 'restore' ? 'Đang khôi phục...' : 'Khôi phục và thay thế dữ liệu'}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
