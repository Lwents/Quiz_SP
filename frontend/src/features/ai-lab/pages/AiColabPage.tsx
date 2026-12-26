import type { NotebookChange } from '../../chatbot/notebookIntent';
import '../lab.css';
import { ChatWidget } from '../../chatbot/ChatWidget';
import React, { useLayoutEffect, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, Cpu, Type, Code2,
  BookOpen,
  MoreVertical, Square, Menu, X, FilePlus2, ChevronDown, Check,
  Download,
  Eraser,
  FileCode2,
  FileSpreadsheet,
  FolderOpen,
  Play,
  Plus,
  RotateCcw,
  Trash2,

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

const PANELS = [
  {id: 'templates', label: 'Notebook và bài mẫu', Icon: BookOpen},
  {id: 'files', label: 'Tệp dữ liệu', Icon: FolderOpen},
  {id: 'vars', label: 'Biến Python', Icon: Variable},
] as const;

function focusCell(id: string) {
  requestAnimationFrame(() => {
    const card = document.querySelector<HTMLElement>('[data-cell="' + CSS.escape(id) + '"]');
    if (!card) return;
    card.querySelector('.lab-editor')?.dispatchEvent(new Event('lab-focus'));
    card.querySelector<HTMLElement>('.cm-content,textarea')?.focus({preventScroll: true});
    card.scrollIntoView({block:'nearest'});
  });
}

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
  const [sidebar, setSidebar] = useState<SidebarTab>(() => window.innerWidth > 900 ? 'templates' : null);
  const [selectedCellId, setSelectedCellId] = useState<string>('');
  const [runtimeState, setRuntimeState] = useState<RuntimeState>('idle');
  const [runtimeDetail, setRuntimeDetail] = useState<string>('Python 3.12 · Chưa kết nối');
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const runId = useRef(0);
  const [saveError, setSaveError] = useState(false);
  const canvas = useRef<HTMLDivElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const lastSave = useRef<(() => boolean) | null>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    const resize = () => {
      if (!viewport || viewport.scale !== 1) return;
      shell.current?.style.setProperty('--lab-height', viewport.height + 'px');
      shell.current?.style.setProperty('--lab-top', viewport.offsetTop + 'px');
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setSidebar(null); setMore(false); }
    };
    const outside = (e: PointerEvent) => { if (!menu.current?.contains(e.target as Node)) setMore(false); };
    resize();
    viewport?.addEventListener('resize', resize);
    viewport?.addEventListener('scroll', resize);
    document.addEventListener('keydown', escape);
    document.addEventListener('pointerdown', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
      viewport?.removeEventListener('resize', resize);
      viewport?.removeEventListener('scroll', resize);
    };
  }, []);

  const execCounterRef = useRef(0);
  const kernelRef = useRef<PyodideKernel | null>(null);
  const filesRef = useRef(files);
  useLayoutEffect(() => { filesRef.current = files; }, [files]);
  const ipynbInputRef = useRef<HTMLInputElement | null>(null);
  const dataFileInputRef = useRef<HTMLInputElement | null>(null);

  const activeNotebook = useMemo(
    () => notebooks.find((n) => n.id === activeId) ?? notebooks[0],
    [notebooks, activeId],
  );

  // Persist notebooks per-account
  useEffect(() => {
    const save = () => {
      lastSave.current = null;
      return saveNotebooks(userId, notebooks);
    };
    lastSave.current = save;
    const timer = window.setTimeout(() => { if (lastSave.current) setSaveError(!save()); }, 450);
    return () => window.clearTimeout(timer);
  }, [userId, notebooks]);

  useEffect(() => {
    const flush = () => { if (lastSave.current) setSaveError(!lastSave.current()); };
    const hidden = () => { if (document.hidden) flush(); };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', hidden);
      lastSave.current?.();
    };
  }, [userId]);

  // Persist custom data files per-account & sync into Pyodide FS
  useEffect(() => {
    saveCustomWorkspaceFiles(userId, files);
    kernelRef.current?.syncFiles(files);
  }, [userId, files]);

  // Spawn the WASM worker only on first run or explicit connection.
  useEffect(() => {
    const kernel = new PyodideKernel((state, detail) => {
      setRuntimeState(state);
      if (detail) setRuntimeDetail(detail);
    });
    kernelRef.current = kernel;

    return () => {
      runId.current += 1;
      kernel.dispose();
      kernelRef.current = null;
    };
  }, []);

  const updateActiveNotebook = useCallback(
    (updater: (nb: AiNotebook) => AiNotebook) => {
      setNotebooks((prev) =>
        prev.map((nb) =>
          nb.id === (activeNotebook.id)
            ? { ...updater(nb), updatedAt: new Date().toISOString() }
            : nb,
        ),
      );
    },
    [activeNotebook.id],
  );

  const handleCellChange = (cellId: string, source: string) => {
    updateActiveNotebook((nb) => ({
      ...nb,
      cells: nb.cells.map((c) => (c.id === cellId ? { ...c, source } : c)),
    }));
  };

  const handleInsertCell = (kind: CellKind, afterIndex?: number, source = '') => {
    const fresh = makeCell(kind, source);
    updateActiveNotebook((nb) => {
      const idx = afterIndex === undefined ? nb.cells.length : afterIndex + 1;
      const next = [...nb.cells];
      next.splice(idx, 0, fresh);
      return { ...nb, cells: next };
    });
    setSelectedCellId(fresh.id);
    focusCell(fresh.id);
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
    const src = activeNotebook.cells.find(c => c.id === cellId);
    if (!src) return;
    const copy = makeCell(src.kind, src.source);
    setSelectedCellId(copy.id);
    focusCell(copy.id);
    updateActiveNotebook((nb) => {
      const idx = nb.cells.findIndex((c) => c.id === cellId);
      if (idx < 0) return nb;
      const next = [...nb.cells];
      next.splice(idx + 1, 0, copy);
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

  const runSingleCell = async (cellId: string, advance: boolean, ticket: number) => {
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
    if (ticket !== runId.current) return false;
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

    if (advance && result.ok) {
      const nextCell = nb.cells[idx + 1];
      if (nextCell) { setSelectedCellId(nextCell.id); focusCell(nextCell.id); }
      else handleInsertCell('code', idx);
    }
    return result.ok;
  };

  const execute = async (cellId?: string, advance = false) => {
    if (busy || !activeNotebook) return;
    const ticket = ++runId.current;
    setBusy(true);
    try {
      const cells = activeNotebook.cells.filter(c => c.kind === 'code' && (!cellId || c.id === cellId));
      for (const cell of cells) {
        const ok = await runSingleCell(cell.id, advance, ticket);
        if (ticket !== runId.current) return;
        if (!ok) {
          setSelectedCellId(cell.id);
          if (!cellId) requestAnimationFrame(() => canvas.current?.querySelector('[data-selected="true"]')?.scrollIntoView({block:'start'}));
          return;
        }
      }
    } catch {
      if (ticket === runId.current) {
        setRuntimeState('error');
        setRuntimeDetail('Không mở được Python. Thử tải lại trang.');
        toast.error('Không thể khởi động Python trên trình duyệt này.');
      }
    } finally { if (ticket === runId.current) setBusy(false); }
  };

  const handleRestartRuntime = () => {
    execCounterRef.current = 0;
    setVariables([]);
    runId.current++;
    setBusy(false);
    kernelRef.current?.dispose();
    setRuntimeState('idle');
    setRuntimeDetail('Python 3.12 · Chưa kết nối');
    updateActiveNotebook((nb) => ({
      ...nb,
      cells: nb.cells.map((c) => (c.status === 'running' ? { ...c, status: 'idle' } : c)),
    }));
    toast.info('Đã dừng phiên và giải phóng bộ nhớ Python.');
  };

  const openNotebook = (id: string) => {
    setActiveId(id);
    setSelectedCellId('');
    if (window.innerWidth <= 900) setSidebar(null);
    canvas.current?.scrollTo(0, 0);
  };

  const handleOpenTemplate = (templateId: string) => {
    const tpl = AI_NOTEBOOK_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const existing = notebooks.find((n) => n.templateId === tpl.id);
    if (existing) {
      openNotebook(existing.id);
      setSelectedCellId(existing.cells[0]?.id || '');
      return;
    }
    const created = notebookFromTemplate(tpl);
    setNotebooks((prev) => [created, ...prev]);
    openNotebook(created.id);
    setSelectedCellId(created.cells[0]?.id || '');
    toast.success(`Đã mở bài thực hành: ${tpl.title}`);
  };

  const handleCreateBlank = () => {
    const created = createBlankNotebook(notebooks.length + 1);
    setNotebooks((prev) => [created, ...prev]);
    openNotebook(created.id);
    const first = created.cells.find(c => c.kind === "code");
    if (first) { setSelectedCellId(first.id); focusCell(first.id); }
  };

  const handleDeleteNotebook = (id: string) => {
    if (notebooks.length <= 1) {
      toast.warning('Cần giữ ít nhất 1 notebook trong không gian làm việc.');
      return;
    }
    const remaining = notebooks.filter((n) => n.id !== id);
    setNotebooks(remaining);
    if (activeId === id) openNotebook(remaining[0].id);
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
      openNotebook(imported.id);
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

  const currentIndex = activeNotebook.cells.findIndex(c => c.id === selectedCellId);
  const insert = (kind: CellKind) => handleInsertCell(kind, currentIndex < 0 ? undefined : currentIndex);
  const runtimeDotClass =
    runtimeState === 'ready'
      ? 'bg-emerald-500'
      : runtimeState === 'running' || runtimeState === 'loading'
      ? 'bg-amber-400 animate-pulse'
      : runtimeState === 'error'
      ? 'bg-rose-500'
      : 'bg-slate-400';

  const status = { idle: 'Kết nối', loading: 'Đang tải', ready: 'Python 3', running: 'Đang chạy', error: 'Thử lại' }[runtimeState];
  const backHref = subjectId ? '/courses/' + subjectId : '/courses';
  const actions = {
    insertCode: (source: string) => handleInsertCell('code', currentIndex < 0 ? undefined : currentIndex, source),
    cells: activeNotebook.cells,
    writeCode: (notebookId:string, blocks:string[], target?:NotebookCell, replace=false):NotebookChange|undefined=>{
      if (busy || notebookId!==activeNotebook.id || !blocks.length) return;
      const cells=activeNotebook.cells;
      const anchor=target ? cells.findIndex(c=>c.id===target.id) : cells.length-1;
      if(target && (anchor<0 || cells[anchor].source!==target.source || cells[anchor].kind!==target.kind)) return;
      if(replace && (!target || target.kind!=='code'))return;
      const index=replace ? anchor : anchor+1;
      const added=blocks.map(code=>makeCell('code',code));
      if(replace && target)added[0].id=target.id;
      const next=cells.slice();
      next.splice(index,replace?1:0,...added);
      updateActiveNotebook(nb=>({...nb,cells:next}));
      setSelectedCellId(added[0].id);
      requestAnimationFrame(()=>document.querySelector('[data-cell="'+CSS.escape(added[0].id)+'"]')?.scrollIntoView({block:'nearest'}));
      return {before:replace?cells[anchor]:undefined,added,index};
    },
    undoCode:(notebookId:string,change:NotebookChange)=>{
      if(busy || notebookId!==activeNotebook.id)return false;
      const cells=activeNotebook.cells;
      const index=cells.findIndex(c=>c.id===change.added[0].id);
      if(index<0 || !change.added.every((a,i)=>cells[index+i]?.id===a.id && cells[index+i].kind==='code' && cells[index+i].source===a.source))return false;
      const next=cells.slice();
      next.splice(index,change.added.length,...(change.before?[change.before]:[]));
      if(!next.length)next.push(makeCell('code'));
      updateActiveNotebook(nb=>({...nb,cells:next}));
      setSelectedCellId(next[Math.min(index,next.length-1)].id);
      return true;
    },
    replace: (id:string, before:string, after:string)=>{
      if(busy || !activeNotebook.cells.some(c=>c.id===id && c.kind==='code' && c.source===before))return false;
      updateActiveNotebook(nb=>({...nb,cells:nb.cells.map(c=>c.id===id?{...c,source:after,outputs:[],executionCount:null,status:'idle' as const}:c)}));
      setSelectedCellId(id);
      return true;
    },
    activeCell: activeNotebook.cells[currentIndex],
    select: setSelectedCellId, change: handleCellChange, execute, stop: handleRestartRuntime,
    move: handleMoveCell, duplicate: handleDuplicateCell, clear: handleClearCellOutput, remove: handleDeleteCell,
  };
  const latest = useRef(actions);
  useLayoutEffect(() => { latest.current = actions; });
  const callbacks = useMemo(() => (id: string) => ({
    onSelect: () => latest.current.select(id),
    onChange: (text: string) => latest.current.change(id, text),
    onRun: (advance: boolean) => void latest.current.execute(id, advance),
    onStop: () => latest.current.stop(),
    onMove: (delta: -1 | 1) => latest.current.move(id, delta),
    onDuplicate: () => latest.current.duplicate(id),
    onClearOutput: () => latest.current.clear(id),
    onDelete: () => latest.current.remove(id),
  }), []);
  const errorCell = activeNotebook.cells.findIndex(c=>c.status==='error')+1;
  const labChat = useMemo(() => ({
    id: activeNotebook.id,
    number: currentIndex + 1,
    busy,
    errorCell,
    cells:()=>latest.current.cells,
    write:(blocks:string[],target?:NotebookCell,replace?:boolean)=>latest.current.writeCode(activeNotebook.id,blocks,target,replace),
    undo:(change:NotebookChange)=>latest.current.undoCode(activeNotebook.id,change),
    replace:(id:string,before:string,after:string)=>latest.current.replace(id,before,after),
    run:(id:string)=>{void latest.current.execute(id);focusCell(id)},
    read: () => latest.current.activeCell,
    insert: (source: string) => latest.current.insertCode(source),
  }), [activeNotebook.id, currentIndex, busy,errorCell]);
  const toggle = (id: SidebarTab) => {
    setSidebar(old => old === id ? null : id);
    setMore(false);
  };

  return (
    <div ref={shell} className="lab-frame">
    <ChatWidget key={activeNotebook.id} notebook={labChat} />
    <div className="lab">
      <header className="lab-classic z-20 flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 shadow-2xs">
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
              value={activeNotebook.title}
              onChange={e => { const title = e.target.value; updateActiveNotebook(nb => ({ ...nb, title })); }}
              className="w-44 sm:w-72 truncate rounded-md border border-transparent px-1.5 py-0.5 text-sm font-bold text-slate-900 hover:border-slate-200 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
            <div className="flex items-center gap-2 px-1.5 text-[11px] font-medium text-slate-500">
              <span>Lwent AI Colab · Trí tuệ nhân tạo</span>
              <span>·</span>
              <span className="text-emerald-700">{saveError ? "Lỗi lưu" : "Tự động lưu trên máy"}</span>
            </div>
          </div>
        </div>
        {/* Action toolbar */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={busy} onClick={() => insert('code')}
            className="inline-flex h-8.5 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Plus className="size-3.5 text-blue-600" /> Mã
          </button>
          <button
            type="button"
            disabled={busy} onClick={() => insert('markdown')}
            className="inline-flex h-8.5 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Type className="size-3.5 text-amber-600" /> Văn bản
          </button>
          <div className="mx-1 hidden h-5 w-px bg-slate-200 sm:block" />
          <button
            type="button"
            onClick={() => busy ? handleRestartRuntime() : void execute()}
            className="inline-flex h-8.5 cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-bold text-white shadow-2xs transition hover:bg-blue-700 disabled:opacity-50"
          >
            {busy ? <Square className="size-3.5" /> : <Play className="size-3.5 fill-current" />}
            <span>{busy ? 'Dừng' : 'Chạy tất cả'}</span>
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
            disabled={busy} onClick={handleClearAllOutputs}
            title="Xóa toàn bộ kết quả đầu ra"
            className="hidden sm:inline-flex h-8.5 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Eraser className="size-3.5" />
          </button>
          <button
            type="button"
            disabled={busy} onClick={() => ipynbInputRef.current?.click()}
            title="Mở tệp .ipynb từ máy tính"
            className="inline-flex h-8.5 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Upload className="size-3.5" />
            <span className="hidden lg:inline">Mở .ipynb</span>
          </button>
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
      <header className="lab-header">
        <div className="lab-title">
          <Link to={backHref} aria-label="Về khóa học" title="Về khóa học"><ArrowLeft /></Link>
          <button className="lab-nav-mobile" aria-expanded={!!sidebar} aria-label="Notebook và bài mẫu" onClick={() => toggle('templates')}><Menu /></button>
          <span className="lab-badge">CO</span>
          <input aria-label="Tên tệp notebook" value={activeNotebook.title}
            onChange={e => { const title = e.target.value; updateActiveNotebook(nb => ({ ...nb, title })); }} />
          <span className="lab-saved" title="Tự động lưu trên trình duyệt này">{saveError ? 'Lỗi lưu' : <><Check/> Tự động lưu</>}</span>
          <button className="lab-export" onClick={handleDownloadIpynb} title="Tải notebook xuống"><Download/> Tải .ipynb</button>
          <div className="lab-menu" ref={menu}>
            <button aria-label="Tùy chọn notebook" aria-expanded={more} onClick={() => setMore(!more)}><MoreVertical /></button>
            {more && <div className="lab-popover" onClick={() => setMore(false)}>
              <button disabled={busy} onClick={handleCreateBlank}><FilePlus2/> Notebook mới</button>
              <button disabled={busy} onClick={() => ipynbInputRef.current?.click()}><Upload/> Mở tệp .ipynb</button>
              <button onClick={handleDownloadIpynb}><Download/> Tải xuống .ipynb</button>
              <hr/>
              <button disabled={busy} onClick={handleClearAllOutputs}><Eraser/> Xóa mọi kết quả</button>
              <button onClick={handleRestartRuntime}><RotateCcw/> Đặt lại phiên Python</button>
            </div>}
          </div>
          <input ref={ipynbInputRef} type="file" accept=".ipynb,application/json" hidden onChange={handleUploadIpynb}/>
        </div>
        <div className="lab-bar">
          <button onClick={() => insert('code')} disabled={busy}><Plus/> Mã</button>
          <button onClick={() => insert('markdown')} disabled={busy}><Plus/> Văn bản</button>
          <span className="lab-divider"/>
          <button className="lab-run" onClick={() => busy ? handleRestartRuntime() : void execute()}
            disabled={!busy && !activeNotebook.cells.some(c => c.kind === 'code')} title={busy ? 'Dừng và đặt lại Python' : 'Chạy từ ô đầu tiên'}>
            {busy ? <Square/> : <Play/>}{busy ? 'Dừng' : 'Chạy tất cả'}
          </button>
          <button data-state={runtimeState} className="lab-runtime" title={runtimeDetail} aria-label={status + ' · ' + runtimeDetail}
            onClick={() => {
              if (runtimeState === 'idle' || runtimeState === 'error') kernelRef.current?.restart(filesRef.current);
              else if (runtimeState === 'ready') toggle('vars');
              else toast.info(runtimeDetail);
            }}><i/>{status}<ChevronDown/></button>
        </div>
        {(runtimeState === 'loading' || runtimeState === 'error' || busy) &&
          <div role="status" className="lab-progress">{runtimeDetail}</div>}
        {saveError && <p role="alert" className="text-sm text-red-700">Không đủ bộ nhớ lưu. Hãy tải notebook xuống.</p>}
      </header>
      {saveError && <p className="lab-save-error">Không đủ bộ nhớ lưu. Hãy tải notebook xuống.</p>}
      <div className="lab-workspace">
        <nav aria-label="Công cụ notebook" className="lab-rail">
          {PANELS.map(({id, label, Icon}) => <button key={id} title={label} aria-label={label}
            aria-pressed={sidebar===id} onClick={() => toggle(id)}><Icon/></button>)}
        </nav>
        {sidebar && <>
          <button className="lab-backdrop" aria-label="Đóng bảng" onClick={() => setSidebar(null)}/>
          <aside className="lab-panel">
            <div className="lab-tabs">
              {PANELS.map(({id, label, Icon}) => <button key={id} title={label} aria-label={label} aria-pressed={sidebar===id}
                onClick={() => setSidebar(id)}><Icon/>{id === 'templates' ? 'Bài mẫu' : id === 'files' ? 'Tệp' : 'Biến'}</button>)}
              <button aria-label="Đóng" onClick={() => setSidebar(null)}><X/></button>
            </div>
            {sidebar === 'templates' && (
              <div className="flex min-h-0 flex-1 flex-col">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    Notebook
                  </h2>
                  <button
                    type="button"
                    disabled={busy} onClick={handleCreateBlank}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-blue-100 px-2.5 py-1 text-xs font-bold text-blue-900 hover:bg-blue-200"
                  >
                    <Plus className="size-3.5" /> Mới
                  </button>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-5">
                  <div className="space-y-1.5">
                    <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Đã lưu trên máy ({notebooks.length})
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
                            disabled={busy} onClick={() => openNotebook(nb.id)}
                            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                          >
                            <FileCode2 className={`size-4 shrink-0 ${isActive ? 'text-blue-600' : 'text-amber-500'}`} />
                            <span className="truncate">{nb.title}</span>
                          </button>
                          {notebooks.length > 1 && (
                            <button
                              type="button"
                              onClick={() => { if (window.confirm("Xóa notebook này khỏi thiết bị?")) handleDeleteNotebook(nb.id); }}
                              disabled={busy} title="Xóa notebook này"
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
                      Bài thực hành AI-K74
                    </p>
                    {AI_NOTEBOOK_TEMPLATES.map((tpl) => {
                      const activeTpl = activeNotebook?.templateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          disabled={busy} onClick={() => handleOpenTemplate(tpl.id)}
                          className={`w-full cursor-pointer rounded-xl border p-3 text-left transition ${
                            activeTpl
                              ? 'border-blue-300 bg-blue-50/70'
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
        </>}
        <div className="lab-canvas" ref={canvas} role="region" aria-label="Các ô notebook">
          <div className="lab-sheet" key={activeNotebook.id}>
            {activeNotebook.cells.map((cell, idx) => (
              <React.Fragment key={cell.id}>
              <NotebookRow cell={cell} index={idx} total={activeNotebook.cells.length} busy={busy}
                selected={selectedCellId===cell.id} callbacks={callbacks}/>
                {/* Subtle Colab insert-between divider */}
                <div className="group/add flex items-center justify-center gap-2 py-0.5 opacity-0 transition hover:opacity-100 focus-within:opacity-100">
                  <div className="h-px flex-1 bg-slate-200" />
                  <button
                    type="button"
                    disabled={busy} onClick={() => handleInsertCell('code', idx)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-600 shadow-2xs hover:border-blue-300 hover:text-blue-700"
                  >
                    <Code2 className="size-3" /> + Mã
                  </button>
                  <button
                    type="button"
                    disabled={busy} onClick={() => handleInsertCell('markdown', idx)}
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
                disabled={busy} onClick={() => handleInsertCell('code')}
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-blue-300 hover:text-blue-700"
              >
                <Plus className="size-4 text-blue-600" /> Thêm ô Mã Python
              </button>
              <button
                type="button"
                disabled={busy} onClick={() => handleInsertCell('markdown')}
                className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-amber-300 hover:text-amber-700"
              >
                <Type className="size-4 text-amber-600" /> Thêm ô Văn bản
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
    </div>
  );
};

const NotebookRow = React.memo(function NotebookRow({cell, callbacks, ...props}: {
  cell: NotebookCell; selected: boolean; busy: boolean; index: number; total: number;
  callbacks: (id: string) => Pick<React.ComponentProps<typeof CellCard>, `on${string}` & keyof React.ComponentProps<typeof CellCard>>;
}) {
  const handlers = useMemo(() => callbacks(cell.id), [callbacks, cell.id]);
  return <CellCard cell={cell} {...props} {...handlers} />;
});
