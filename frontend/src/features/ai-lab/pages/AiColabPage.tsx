import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  BookOpen,
  Code2,
  Cpu,
  Download,
  Eraser,
  FileCode2,
  FileSpreadsheet,
  FolderOpen,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Type,
  Upload,
  Variable,
} from 'lucide-react';
import { useAuthStore } from '../../../shared/stores/authStore';
import { toast } from '../../../shared/stores/toastStore';
import { CellCard } from '../components/CellCard';
import { exportToIpynb, importFromIpynb } from '../ipynb';
import { PyodideKernel } from '../pyodideKernel';
import {
  loadSavedNotebooks,
  loadWorkspaceFiles,
  saveCustomWorkspaceFiles,
  saveNotebooks,
} from '../storage';
import {
  AI_NOTEBOOK_TEMPLATES,
  createBlankNotebook,
  matchTemplateForTopic,
  notebookFromTemplate,
} from '../templates';
import type {
  AiNotebook,
  CellKind,
  NotebookCell,
  PythonVariable,
  RuntimeState,
  WorkspaceFile,
} from '../types';

type SidebarTab = 'templates' | 'files' | 'vars' | null;

function makeCell(kind: CellKind, source = ''): NotebookCell {
  return {
    id: `c_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    kind,
    source,
    outputs: [],
    executionCount: null,
    status: 'idle',
  };
}

export const AiColabPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const subjectId = searchParams.get('subject') || '';
  const requestedTemplate = searchParams.get('template') || '';
  const requestedTopic = searchParams.get('topic') || '';
  const userId = useAuthStore((s) => s.user?.id);

  const [notebooks, setNotebooks] = useState<AiNotebook[]>(() => {
    const saved = loadSavedNotebooks(userId);
    if (requestedTemplate) {
      const tpl = AI_NOTEBOOK_TEMPLATES.find((t) => t.id === requestedTemplate);
      if (tpl) {
        const existing = saved.find((n) => n.templateId === tpl.id);
        if (existing) return saved;
        return [notebookFromTemplate(tpl), ...saved];
      }
    }
    if (requestedTopic) {
      const tpl = matchTemplateForTopic(requestedTopic);
      const existing = saved.find((n) => n.templateId === tpl.id);
      if (existing) return saved;
      return [notebookFromTemplate(tpl), ...saved];
    }
    if (saved.length > 0) return saved;
    return [notebookFromTemplate(AI_NOTEBOOK_TEMPLATES[0])];
  });

  const [activeId, setActiveId] = useState<string>(() => {
    if (requestedTemplate) {
      const found = notebooks.find((n) => n.templateId === requestedTemplate);
      if (found) return found.id;
    }
    if (requestedTopic) {
      const tpl = matchTemplateForTopic(requestedTopic);
      const found = notebooks.find((n) => n.templateId === tpl.id);
      if (found) return found.id;
    }
    return notebooks[0]?.id || '';
  });

  const [files, setFiles] = useState<WorkspaceFile[]>(() => loadWorkspaceFiles(userId));
  const [variables, setVariables] = useState<PythonVariable[]>([]);
  const [sidebar, setSidebar] = useState<SidebarTab>('templates');
  const [selectedCellId, setSelectedCellId] = useState<string>('');
  const [runtimeState, setRuntimeState] = useState<RuntimeState>('idle');
  const [runtimeDetail, setRuntimeDetail] = useState<string>('Python 3.12 · Chưa kết nối');
  const [runningAll, setRunningAll] = useState(false);

  const execCounterRef = useRef(0);
  const kernelRef = useRef<PyodideKernel | null>(null);
  const filesRef = useRef(files);
  filesRef.current = files;
  const ipynbInputRef = useRef<HTMLInputElement | null>(null);
  const dataFileInputRef = useRef<HTMLInputElement | null>(null);

  const activeNotebook = useMemo(
    () => notebooks.find((n) => n.id === activeId) ?? notebooks[0],
    [notebooks, activeId],
  );

  // Persist notebooks per-account
  useEffect(() => {
    saveNotebooks(userId, notebooks);
  }, [userId, notebooks]);

  // Persist custom data files per-account & sync into Pyodide FS
  useEffect(() => {
    saveCustomWorkspaceFiles(userId, files);
    kernelRef.current?.syncFiles(files);
  }, [userId, files]);

  // Boot Pyodide Web Worker once on mount
  useEffect(() => {
    const kernel = new PyodideKernel((state, detail) => {
      setRuntimeState(state);
      if (detail) setRuntimeDetail(detail);
    });
    kernelRef.current = kernel;
    kernel.init(filesRef.current);
    return () => {
      kernel.dispose();
      kernelRef.current = null;
    };
  }, []);

  const updateActiveNotebook = useCallback(
    (updater: (nb: AiNotebook) => AiNotebook) => {
      setNotebooks((prev) =>
        prev.map((nb) =>
          nb.id === (activeNotebook?.id ?? activeId)
            ? { ...updater(nb), updatedAt: new Date().toISOString() }
            : nb,
        ),
      );
    },
    [activeNotebook?.id, activeId],
  );

  const handleCellChange = (cellId: string, source: string) => {
    updateActiveNotebook((nb) => ({
      ...nb,
      cells: nb.cells.map((c) => (c.id === cellId ? { ...c, source } : c)),
    }));
  };

  const handleInsertCell = (kind: CellKind, afterIndex?: number) => {
    const fresh = makeCell(kind);
    updateActiveNotebook((nb) => {
      const idx = afterIndex === undefined ? nb.cells.length : afterIndex + 1;
      const next = [...nb.cells];
      next.splice(idx, 0, fresh);
      return { ...nb, cells: next };
    });
    setSelectedCellId(fresh.id);
  };

  const handleMoveCell = (cellId: string, delta: -1 | 1) => {
    updateActiveNotebook((nb) => {
      const idx = nb.cells.findIndex((c) => c.id === cellId);
      const target = idx + delta;
      if (idx < 0 || target < 0 || target >= nb.cells.length) return nb;
      const next = [...nb.cells];
      [next[idx], next[target]] = [next[target], next[idx]];
      return { ...nb, cells: next };
    });
  };

  const handleDuplicateCell = (cellId: string) => {
    updateActiveNotebook((nb) => {
      const idx = nb.cells.findIndex((c) => c.id === cellId);
      if (idx < 0) return nb;
      const copy = makeCell(nb.cells[idx].kind, nb.cells[idx].source);
      const next = [...nb.cells];
      next.splice(idx + 1, 0, copy);
      setSelectedCellId(copy.id);
      return { ...nb, cells: next };
    });
  };

  const handleDeleteCell = (cellId: string) => {
    updateActiveNotebook((nb) => {
      if (nb.cells.length <= 1) return nb;
      return { ...nb, cells: nb.cells.filter((c) => c.id !== cellId) };
    });
  };

  const handleClearCellOutput = (cellId: string) => {
    updateActiveNotebook((nb) => ({
      ...nb,
      cells: nb.cells.map((c) => (c.id === cellId ? { ...c, outputs: [], executionCount: null, status: 'idle', durationMs: undefined } : c)),
    }));
  };

  const handleClearAllOutputs = () => {
    updateActiveNotebook((nb) => ({
      ...nb,
      cells: nb.cells.map((c) => ({ ...c, outputs: [], executionCount: null, status: 'idle', durationMs: undefined })),
    }));
  };

  const runSingleCell = async (cellId: string, advance: boolean) => {
    const nb = activeNotebook;
    const kernel = kernelRef.current;
    if (!nb || !kernel) return;
    const idx = nb.cells.findIndex((c) => c.id === cellId);
    const cell = nb.cells[idx];
    if (!cell || cell.kind !== 'code') return;

    updateActiveNotebook((cur) => ({
      ...cur,
      cells: cur.cells.map((c) => (c.id === cellId ? { ...c, status: 'running' } : c)),
    }));

    const result = await kernel.runCell(cellId, cell.source, filesRef.current);
    execCounterRef.current += 1;
    const count = execCounterRef.current;

    updateActiveNotebook((cur) => ({
      ...cur,
      cells: cur.cells.map((c) =>
        c.id === cellId
          ? {
              ...c,
              outputs: result.outputs,
              executionCount: count,
              durationMs: result.durationMs,
              status: result.ok ? 'ok' : 'error',
            }
          : c,
      ),
    }));
    setVariables(result.variables);

    if (advance) {
      const nextCell = nb.cells[idx + 1];
      if (nextCell) setSelectedCellId(nextCell.id);
      else handleInsertCell('code', idx);
    }
  };

  const handleRunAll = async () => {
    if (!activeNotebook || runningAll) return;
    setRunningAll(true);
    try {
      const codeCells = activeNotebook.cells.filter((c) => c.kind === 'code');
      for (const cell of codeCells) {
        await runSingleCell(cell.id, false);
      }
      toast.success(`Đã chạy xong ${codeCells.length} ô mã Python.`);
    } finally {
      setRunningAll(false);
    }
  };

  const handleRestartRuntime = () => {
    execCounterRef.current = 0;
    setVariables([]);
    setRunningAll(false);
    kernelRef.current?.restart(filesRef.current);
    updateActiveNotebook((nb) => ({
      ...nb,
      cells: nb.cells.map((c) => (c.status === 'running' ? { ...c, status: 'idle' } : c)),
    }));
    toast.info('Đang khởi động lại phiên Python 3.12...');
  };

  const handleOpenTemplate = (templateId: string) => {
    const tpl = AI_NOTEBOOK_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const existing = notebooks.find((n) => n.templateId === tpl.id);
    if (existing) {
      setActiveId(existing.id);
      setSelectedCellId(existing.cells[0]?.id || '');
      return;
    }
    const created = notebookFromTemplate(tpl);
    setNotebooks((prev) => [created, ...prev]);
    setActiveId(created.id);
    setSelectedCellId(created.cells[0]?.id || '');
    toast.success(`Đã mở bài thực hành: ${tpl.title}`);
  };

  const handleCreateBlank = () => {
    const created = createBlankNotebook(notebooks.length + 1);
    setNotebooks((prev) => [created, ...prev]);
    setActiveId(created.id);
    setSelectedCellId(created.cells[1]?.id || created.cells[0]?.id || '');
  };

  const handleDeleteNotebook = (id: string) => {
    if (notebooks.length <= 1) {
      toast.warning('Cần giữ ít nhất 1 notebook trong không gian làm việc.');
      return;
    }
    const remaining = notebooks.filter((n) => n.id !== id);
    setNotebooks(remaining);
    if (activeId === id) setActiveId(remaining[0].id);
  };

  const handleDownloadIpynb = () => {
    if (!activeNotebook) return;
    const json = exportToIpynb(activeNotebook);
    const blob = new Blob([json], { type: 'application/x-ipynb+json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeNotebook.title.endsWith('.ipynb') ? activeNotebook.title : `${activeNotebook.title}.ipynb`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('Đã xuất tệp .ipynb (mở trực tiếp được trên Google Colab / Jupyter).');
  };

  const handleUploadIpynb = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const imported = importFromIpynb(text, file.name);
      setNotebooks((prev) => [imported, ...prev]);
      setActiveId(imported.id);
      setSelectedCellId(imported.cells[0]?.id || '');
      toast.success(`Đã nhập notebook "${imported.title}" (${imported.cells.length} ô).`);
    } catch (err: any) {
      toast.error(err?.message || 'Không đọc được tệp .ipynb.');
    }
  };

  const handleUploadDataFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Tệp dữ liệu trong trình duyệt tối đa 2 MB.');
      return;
    }
    const content = await file.text();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    setFiles((prev) => [
      ...prev.filter((f) => f.name !== safeName),
      { name: safeName, content, size: content.length, builtIn: false },
    ]);
    toast.success(`Đã tải lên "${safeName}" vào thư mục /workspace (đọc bằng open('${safeName}')).`);
  };

  const runtimeDotClass =
    runtimeState === 'ready'
      ? 'bg-emerald-500'
      : runtimeState === 'running' || runtimeState === 'loading'
      ? 'bg-amber-400 animate-pulse'
      : runtimeState === 'error'
      ? 'bg-rose-500'
      : 'bg-slate-400';

  const backHref = subjectId ? `/courses/${subjectId}` : '/courses';

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#f8f9fa] text-slate-900">
      {/* Google Colab-inspired Top Bar */}
      <header className="z-20 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 shadow-2xs">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            to={backHref}
            title="Quay lại khóa học Trí tuệ nhân tạo"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
          >
            <ArrowLeft className="size-4.5" />
          </Link>

          {/* Iconic Colab amber badge */}
          <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 font-extrabold text-sm tracking-tight text-white shadow-xs">
            CO
          </div>

          <div className="min-w-0">
            <input
              type="text"
              aria-label="Tên tệp notebook"
              value={activeNotebook?.title || ''}
              onChange={(e) =>
                updateActiveNotebook((nb) => ({ ...nb, title: e.target.value }))
              }
              className="w-44 sm:w-72 truncate rounded-md border border-transparent px-1.5 py-0.5 text-sm font-bold text-slate-900 hover:border-slate-200 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            <div className="flex items-center gap-2 px-1.5 text-[11px] font-medium text-slate-500">
              <span>Lwent AI Colab · Trí tuệ nhân tạo</span>
              <span>·</span>
              <span className="text-emerald-700">Tự động lưu theo tài khoản</span>
            </div>
          </div>
        </div>

        {/* Action toolbar */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleInsertCell('code')}
            className="inline-flex h-8.5 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="size-3.5 text-blue-600" /> Mã
          </button>
          <button
            type="button"
            onClick={() => handleInsertCell('markdown')}
            className="inline-flex h-8.5 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Type className="size-3.5 text-amber-600" /> Văn bản
          </button>

          <div className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" />

          <button
            type="button"
            disabled={runningAll}
            onClick={() => void handleRunAll()}
            className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-bold text-white shadow-2xs transition hover:bg-blue-700 disabled:opacity-50"
          >
            <Play className="size-3.5 fill-current" />
            <span>{runningAll ? 'Đang chạy...' : 'Chạy tất cả'}</span>
          </button>

          <button
            type="button"
            onClick={handleRestartRuntime}
            title="Khởi động lại phiên Python & giải phóng RAM"
            className="inline-flex h-8.5 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RotateCcw className="size-3.5" />
            <span className="hidden md:inline">Khởi động lại</span>
          </button>

          <button
            type="button"
            onClick={handleClearAllOutputs}
            title="Xóa toàn bộ kết quả đầu ra"
            className="hidden sm:inline-flex h-8.5 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Eraser className="size-3.5" />
          </button>

          <button
            type="button"
            onClick={() => ipynbInputRef.current?.click()}
            title="Mở tệp .ipynb từ máy tính"
            className="inline-flex h-8.5 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Upload className="size-3.5" />
            <span className="hidden lg:inline">Mở .ipynb</span>
          </button>
          <input
            ref={ipynbInputRef}
            type="file"
            accept=".ipynb,application/json"
            onChange={(e) => void handleUploadIpynb(e)}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleDownloadIpynb}
            title="Tải xuống định dạng chuẩn Google Colab (.ipynb)"
            className="inline-flex h-8.5 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="size-3.5" />
            <span className="hidden lg:inline">Tải .ipynb</span>
          </button>

          {/* Runtime status chip */}
          <div
            title={runtimeDetail}
            className="ml-1 inline-flex h-8.5 items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700"
          >
            <span className={`size-2 rounded-full ${runtimeDotClass}`} />
            <Cpu className="size-3.5 text-slate-500" />
            <span className="max-w-[170px] truncate">{runtimeDetail}</span>
          </div>
        </div>
      </header>

      {/* Main Colab Split Workspace */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Vertical Icon Rail (48px) */}
        <aside className="flex w-12 shrink-0 flex-col items-center gap-2 border-r border-slate-200 bg-white py-3">
          <button
            type="button"
            onClick={() => setSidebar((s) => (s === 'templates' ? null : 'templates'))}
            title="Bài mẫu AI-K74 & Notebook của bạn"
            className={`flex size-9 cursor-pointer items-center justify-center rounded-xl transition ${
              sidebar === 'templates' ? 'bg-amber-100 text-amber-800' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <BookOpen className="size-4.5" />
          </button>
          <button
            type="button"
            onClick={() => setSidebar((s) => (s === 'files' ? null : 'files'))}
            title="Tệp dữ liệu (/workspace)"
            className={`flex size-9 cursor-pointer items-center justify-center rounded-xl transition ${
              sidebar === 'files' ? 'bg-amber-100 text-amber-800' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <FolderOpen className="size-4.5" />
          </button>
          <button
            type="button"
            onClick={() => setSidebar((s) => (s === 'vars' ? null : 'vars'))}
            title="Biến Python đang lưu trong RAM"
            className={`flex size-9 cursor-pointer items-center justify-center rounded-xl transition ${
              sidebar === 'vars' ? 'bg-amber-100 text-amber-800' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Variable className="size-4.5" />
          </button>
        </aside>

        {/* Collapsible Left Drawer */}
        {sidebar && (
          <aside className="flex w-72 shrink-0 flex-col border-r border-slate-200 bg-white overflow-hidden">
            {sidebar === 'templates' && (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Notebook &amp; Bài mẫu AI
                  </h2>
                  <button
                    type="button"
                    onClick={handleCreateBlank}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-900 hover:bg-amber-200"
                  >
                    <Plus className="size-3.5" /> Mới
                  </button>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-5">
                  <div className="space-y-1.5">
                    <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Đang mở ({notebooks.length})
                    </p>
                    {notebooks.map((nb) => {
                      const isActive = nb.id === activeNotebook?.id;
                      return (
                        <div
                          key={nb.id}
                          className={`group flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs transition ${
                            isActive
                              ? 'bg-blue-50 font-bold text-blue-900 ring-1 ring-blue-200'
                              : 'text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setActiveId(nb.id)}
                            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                          >
                            <FileCode2 className={`size-4 shrink-0 ${isActive ? 'text-blue-600' : 'text-amber-500'}`} />
                            <span className="truncate">{nb.title}</span>
                          </button>
                          {notebooks.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteNotebook(nb.id)}
                              title="Xóa notebook này"
                              className="rounded p-1 text-slate-400 opacity-0 hover:bg-rose-100 hover:text-rose-600 group-hover:opacity-100 cursor-pointer"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="space-y-2">
                    <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Bài thực hành theo giáo trình AI-K74
                    </p>
                    {AI_NOTEBOOK_TEMPLATES.map((tpl) => {
                      const activeTpl = activeNotebook?.templateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => handleOpenTemplate(tpl.id)}
                          className={`w-full cursor-pointer rounded-xl border p-3 text-left transition ${
                            activeTpl
                              ? 'border-amber-300 bg-amber-50/70'
                              : 'border-slate-200/80 bg-white hover:border-blue-300 hover:bg-slate-50/70'
                          }`}
                        >
                          <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                            {tpl.weekLabel}
                          </span>
                          <p className="mt-1 text-xs font-extrabold text-slate-900 leading-snug">{tpl.title}</p>
                          <p className="mt-1 line-clamp-2 text-[11px] text-slate-500">{tpl.summary}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {sidebar === 'files' && (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Tệp (/workspace)
                  </h2>
                  <button
                    type="button"
                    onClick={() => dataFileInputRef.current?.click()}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-700 hover:bg-blue-100"
                  >
                    <Upload className="size-3.5" /> Tải lên
                  </button>
                  <input
                    ref={dataFileInputRef}
                    type="file"
                    accept=".csv,.txt,.json,.tsv,.py"
                    onChange={(e) => void handleUploadDataFile(e)}
                    className="hidden"
                  />
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-2">
                  <p className="rounded-lg bg-slate-50 p-2.5 text-[11px] text-slate-600">
                    Đọc trực tiếp trong Python bằng <code className="font-mono font-bold text-slate-800">open('ten_tep.csv')</code> hoặc <code className="font-mono font-bold text-slate-800">pd.read_csv(...)</code>.
                  </p>
                  {files.map((f) => (
                    <div key={f.name} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 px-3 py-2 text-xs">
                      <div className="flex min-w-0 items-center gap-2">
                        <FileSpreadsheet className="size-4 shrink-0 text-emerald-600" />
                        <div className="min-w-0">
                          <p className="truncate font-mono font-semibold text-slate-800">{f.name}</p>
                          <p className="text-[10px] text-slate-400">
                            {f.size < 1024 ? `${f.size} B` : `${(f.size / 1024).toFixed(1)} KB`}
                            {f.builtIn ? ' · Dữ liệu mẫu' : ' · Đã tải lên'}
                          </p>
                        </div>
                      </div>
                      {!f.builtIn && (
                        <button
                          type="button"
                          onClick={() => setFiles((prev) => prev.filter((x) => x.name !== f.name))}
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          title="Xóa tệp"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {sidebar === 'vars' && (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="border-b border-slate-100 px-4 py-3">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Biến trong bộ nhớ ({variables.length})
                  </h2>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-2">
                  {variables.length === 0 ? (
                    <p className="p-2 text-xs text-slate-500">
                      Chưa có biến nào. Hãy chạy một ô mã Python để xem danh sách biến, kiểu dữ liệu và kích thước mảng (shape).
                    </p>
                  ) : (
                    variables.map((v) => (
                      <div key={v.name} className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-blue-800">{v.name}</span>
                          <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 border border-slate-200">
                            {v.type}{v.shape ? ` ${v.shape}` : ''}
                          </span>
                        </div>
                        <p className="mt-1 truncate font-mono text-[11px] text-slate-600" title={v.preview}>
                          {v.preview}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </aside>
        )}

        {/* Main Scrollable Notebook Canvas */}
        <main className="min-w-0 flex-1 overflow-y-auto px-3 py-5 sm:px-8">
          <div className="mx-auto max-w-4xl space-y-3 pb-24">
            {activeNotebook?.cells.map((cell, idx) => (
              <React.Fragment key={cell.id}>
                <CellCard
                  cell={cell}
                  index={idx}
                  total={activeNotebook.cells.length}
                  selected={selectedCellId === cell.id}
                  onSelect={() => setSelectedCellId(cell.id)}
                  onChange={(src) => handleCellChange(cell.id, src)}
                  onRun={(adv) => void runSingleCell(cell.id, adv)}
                  onStop={handleRestartRuntime}
                  onMove={(delta) => handleMoveCell(cell.id, delta)}
                  onDuplicate={() => handleDuplicateCell(cell.id)}
                  onClearOutput={() => handleClearCellOutput(cell.id)}
                  onDelete={() => handleDeleteCell(cell.id)}
                />

                {/* Subtle Colab insert-between divider */}
                <div className="group/add flex items-center justify-center gap-2 py-0.5 opacity-0 transition hover:opacity-100 focus-within:opacity-100">
                  <div className="h-px flex-1 bg-slate-200" />
                  <button
                    type="button"
                    onClick={() => handleInsertCell('code', idx)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 shadow-2xs hover:border-blue-300 hover:text-blue-700"
                  >
                    <Code2 className="size-3" /> + Mã
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInsertCell('markdown', idx)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 shadow-2xs hover:border-amber-300 hover:text-amber-700"
                  >
                    <Type className="size-3" /> + Văn bản
                  </button>
                  <div className="h-px flex-1 bg-slate-200" />
                </div>
              </React.Fragment>
            ))}

            {/* Bottom persistent add-cell controls */}
            <div className="flex items-center justify-center gap-3 pt-4">
              <button
                type="button"
                onClick={() => handleInsertCell('code')}
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-blue-300 hover:text-blue-700"
              >
                <Plus className="size-4 text-blue-600" /> Thêm ô Mã Python
              </button>
              <button
                type="button"
                onClick={() => handleInsertCell('markdown')}
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-amber-300 hover:text-amber-700"
              >
                <Type className="size-4 text-amber-600" /> Thêm ô Văn bản
              </button>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};
