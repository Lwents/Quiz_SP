import { useEffect, useState } from 'react';
import { Download, FileText, Folder, FolderOpen, Image as ImageIcon, X } from 'lucide-react';
import { apiClient } from '../../../shared/api/client';
import { TTDPT_API, getResultBlob, type ResultEntry } from '../api';

const isImage = (name: string) => /\.(png|jpe?g|gif|webp)$/i.test(name);

export function ResultBrowser({ path, onPathChange, version }: {
  path: string;
  onPathChange: (path: string) => void;
  version: number;
}) {
  const [listing, setListing] = useState<{ path: string; entries: ResultEntry[]; failed?: boolean } | null>(null);
  const [preview, setPreview] = useState<ResultEntry | null>(null);
  const [imageUrl, setImageUrl] = useState('');
  const [fileError, setFileError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const parts = path ? path.split('/') : [];

  useEffect(() => {
    const controller = new AbortController();
    apiClient.get<{ entries: ResultEntry[] }>(`${TTDPT_API}/files`, { params: { path }, signal: controller.signal })
      .then(({ data }) => setListing({ path, entries: data.entries }))
      .catch(() => {
        if (!controller.signal.aborted) setListing({ path, entries: [], failed: true });
      });
    return () => controller.abort();
  }, [path, version]);

  useEffect(() => {
    if (!preview) return;
    const controller = new AbortController();
    let url = '';
    getResultBlob(preview.path, false, controller.signal).then((blob) => {
      if (controller.signal.aborted) return;
      if (!/^image\/(png|jpeg|gif|webp)$/.test(blob.type)) throw new Error('Invalid image');
      url = URL.createObjectURL(blob);
      setImageUrl(url);
    }).catch(() => {
      if (!controller.signal.aborted) setFileError('Không mở được ảnh.');
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [preview]);

  function openFolder(nextPath: string) {
    setPreview(null);
    setImageUrl('');
    setFileError('');
    onPathChange(nextPath);
  }

  async function download(filePath: string, name: string, archive = false) {
    setFileError('');
    setDownloading(true);
    try {
      const url = URL.createObjectURL(await getResultBlob(filePath, archive));
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    } catch {
      setFileError('Không tải được kết quả. Vui lòng thử lại.');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <section id="ttdpt-results" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6" aria-labelledby="results-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="results-heading" className="flex items-center gap-2 text-lg font-bold"><FolderOpen size={20} className="text-blue-600" /> Kết quả đã lưu</h2>
        {path && <button type="button" disabled={downloading} onClick={() => void download(path, `${parts.at(-1)}.tar.gz`, true)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Download size={16} /> Tải thư mục</button>}
      </div>
      <nav aria-label="Đường dẫn thư mục" className="mt-3 flex flex-wrap items-center gap-2 break-all text-sm text-blue-700">
        <button type="button" onClick={() => openFolder('')} className="font-semibold hover:underline">Kết quả TTDPT</button>
        {parts.map((part, index) => <span key={parts.slice(0, index + 1).join('/')} className="inline-flex items-center gap-2"><span className="text-slate-400">/</span><button type="button" onClick={() => openFolder(parts.slice(0, index + 1).join('/'))} className="text-left hover:underline">{part}</button></span>)}
      </nav>
      {listing?.path !== path ? (
        <p className="mt-4 text-sm text-slate-500" role="status">Đang tải thư mục…</p>
      ) : listing.failed ? (
        <p role="alert" className="mt-4 text-sm text-red-700">Không tải được thư mục kết quả.</p>
      ) : listing.entries.length === 0 ? (
        <p className="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">Chưa có kết quả ở thư mục này.</p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
          {listing.entries.map((entry) => (
            <li key={entry.path} className="flex min-h-12 items-center justify-between gap-2 px-3 py-2.5 text-sm">
              {entry.type === 'dir' ? (
                <button type="button" onClick={() => openFolder(entry.path)} className="flex min-w-0 items-center gap-2 text-left font-semibold text-blue-700 hover:underline"><Folder size={17} className="shrink-0 text-amber-500" /><span className="break-all">{entry.name}</span></button>
              ) : isImage(entry.name) ? (
                <button type="button" onClick={() => { if (preview?.path !== entry.path || fileError) { setPreview({ ...entry }); setImageUrl(''); setFileError(''); } }} className="flex min-w-0 items-center gap-2 text-left font-semibold text-blue-700 hover:underline"><ImageIcon size={17} className="shrink-0" /><span className="break-all">{entry.name}</span></button>
              ) : (
                <span className="flex min-w-0 items-center gap-2 text-slate-700"><FileText size={17} className="shrink-0 text-slate-400" /><span className="break-all">{entry.name}</span></span>
              )}
              {entry.type === 'file' && <button type="button" disabled={downloading} aria-label={`Tải ${entry.name}`} title={`Tải ${entry.name}`} onClick={() => void download(entry.path, entry.name)} className="shrink-0 rounded-md p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-50"><Download size={16} /></button>}
            </li>
          ))}
        </ul>
      )}
      {fileError && <p role="alert" className="mt-3 text-sm text-red-700">{fileError}</p>}
      {preview && (
        <figure className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
          <figcaption className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2 text-sm font-semibold"><span className="min-w-0 break-all">{preview.name}</span><button type="button" aria-label="Đóng ảnh" onClick={() => { setPreview(null); setFileError(''); }} className="rounded-md p-2 hover:bg-slate-100"><X size={17} /></button></figcaption>
          {imageUrl ? <img src={imageUrl} alt={preview.name} className="mx-auto h-auto max-w-full" /> : !fileError && <p className="p-4 text-sm text-slate-500" role="status">Đang tải ảnh…</p>}
        </figure>
      )}
    </section>
  );
}
