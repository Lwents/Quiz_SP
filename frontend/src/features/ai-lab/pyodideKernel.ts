import type { CellOutput, PythonVariable, WorkspaceFile } from './types';

const PYODIDE_INDEX = 'https://cdn.jsdelivr.net/pyodide/v0.27.5/full/';

/**
 * Self-contained classic Web Worker script that boots Pyodide (Python 3.12 WASM),
 * auto-loads scientific packages (numpy, matplotlib, pandas, scikit-learn, scipy),
 * patches matplotlib.pyplot.show() to capture inline PNG figures, syncs /workspace files,
 * evaluates the final AST expression like Jupyter/Colab, and reports live user variables.
 */
const WORKER_SOURCE = `
const PYODIDE_INDEX = ${JSON.stringify(PYODIDE_INDEX)};
let pyodide = null;
let context = null;
let pendingFiles = null;
let bootPromise = null;
let pyodideScriptLoaded = false;
let runQueue = Promise.resolve();

const BOOTSTRAP_PY = \`
import sys, io, os, ast, base64, json, traceback

os.makedirs('/workspace', exist_ok=True)
os.chdir('/workspace')

_LWENT_OUTPUTS = []
_LWENT_NS = {'__name__': '__main__'}
_LWENT_MATPLOTLIB_PATCHED = False

class _StreamCapture:
    def __init__(self, stream_type):
        self._type = stream_type
        self._buf = []
    def write(self, s):
        if s:
            self._buf.append(str(s))
        return len(s)
    def flush(self):
        pass
    def dump(self):
        text = ''.join(self._buf)
        self._buf.clear()
        return text

def _lwent_patch_matplotlib():
    global _LWENT_MATPLOTLIB_PATCHED
    if _LWENT_MATPLOTLIB_PATCHED:
        return
    try:
        import matplotlib
        matplotlib.use('Agg')
        import matplotlib.pyplot as plt
        def _custom_show(*args, **kwargs):
            for num in list(plt.get_fignums()):
                fig = plt.figure(num)
                buf = io.BytesIO()
                fig.savefig(buf, format='png', dpi=130, bbox_inches='tight', facecolor='white')
                buf.seek(0)
                b64 = base64.b64encode(buf.read()).decode('ascii')
                _LWENT_OUTPUTS.append({'type': 'image', 'dataUrl': 'data:image/png;base64,' + b64})
                plt.close(fig)
        plt.show = _custom_show
        _LWENT_MATPLOTLIB_PATCHED = True
    except Exception:
        pass

def _lwent_inspect_vars():
    items = []
    for k, v in _LWENT_NS.items():
        if k.startswith('_'):
            continue
        tname = type(v).__name__
        if tname in ('module', 'function', 'type', 'builtin_function_or_method'):
            continue
        shape = None
        if hasattr(v, 'shape'):
            try:
                shape = str(tuple(v.shape))
            except Exception:
                pass
        elif isinstance(v, (list, tuple, dict, set)):
            shape = f'len={len(v)}'
        try:
            prev = repr(v)
            if len(prev) > 90:
                prev = prev[:87] + '...'
        except Exception:
            prev = f'<{tname}>'
        items.append({'name': k, 'type': tname, 'shape': shape, 'preview': prev})
    items.sort(key=lambda x: x['name'].lower())
    return json.dumps(items[:60])

def _lwent_exec_cell(code):
    _LWENT_OUTPUTS.clear()
    _lwent_patch_matplotlib()
    out_cap = _StreamCapture('stdout')
    err_cap = _StreamCapture('stderr')
    old_out, old_err = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = out_cap, err_cap
    try:
        tree = ast.parse(code, filename='<colab-cell>', mode='exec')
        last_expr = None
        if tree.body and isinstance(tree.body[-1], ast.Expr):
            last_expr = ast.Expression(tree.body.pop().value)
        if tree.body:
            exec(compile(tree, '<colab-cell>', 'exec'), _LWENT_NS)
        val = None
        if last_expr is not None:
            val = eval(compile(last_expr, '<colab-cell>', 'eval'), _LWENT_NS)
        # Auto-flush any open matplotlib figure if user forgot plt.show()
        if 'matplotlib.pyplot' in sys.modules:
            _lwent_patch_matplotlib()
            import matplotlib.pyplot as _plt
            if _plt.get_fignums():
                _plt.show()
        stdout_text = out_cap.dump()
        stderr_text = err_cap.dump()
        final_outputs = []
        if stdout_text:
            final_outputs.append({'type': 'stdout', 'text': stdout_text})
        if stderr_text:
            final_outputs.append({'type': 'stderr', 'text': stderr_text})
        final_outputs.extend(_LWENT_OUTPUTS)
        if val is not None:
            if hasattr(val, '_repr_html_'):
                try:
                    html = val._repr_html_()
                    if isinstance(html, str) and html.strip():
                        final_outputs.append({'type': 'html', 'html': html[:120000]})
                    else:
                        final_outputs.append({'type': 'result', 'text': repr(val)[:20000]})
                except Exception:
                    final_outputs.append({'type': 'result', 'text': repr(val)[:20000]})
            else:
                final_outputs.append({'type': 'result', 'text': repr(val)[:20000]})
        return json.dumps({'ok': True, 'outputs': final_outputs})
    except Exception as exc:
        stdout_text = out_cap.dump()
        stderr_text = err_cap.dump()
        final_outputs = []
        if stdout_text:
            final_outputs.append({'type': 'stdout', 'text': stdout_text})
        if stderr_text:
            final_outputs.append({'type': 'stderr', 'text': stderr_text})
        final_outputs.extend(_LWENT_OUTPUTS)
        tb = traceback.format_exc()
        final_outputs.append({
            'type': 'error',
            'ename': type(exc).__name__,
            'evalue': str(exc),
            'traceback': tb,
        })
        return json.dumps({'ok': False, 'outputs': final_outputs})
    finally:
        sys.stdout, sys.stderr = old_out, old_err
\`;

function ensurePyodide() {
  if (pyodide) return Promise.resolve(pyodide);
  if (bootPromise) return bootPromise;
  bootPromise = (async () => {
    try {
      self.postMessage({ type: 'status', state: 'loading', detail: 'Đang khởi tạo Python 3.12 (Pyodide WASM)...' });
      if (!pyodideScriptLoaded) {
        importScripts(PYODIDE_INDEX + 'pyodide.js');
        pyodideScriptLoaded = true;
      }
      const instance = await loadPyodide({ indexURL: PYODIDE_INDEX });
      context = instance.runPython('dict()');
      instance.runPython(BOOTSTRAP_PY, { globals: context });
      pyodide = instance;
      self.postMessage({ type: 'status', state: 'ready', detail: 'Python 3.12 · Sẵn sàng' });
      return instance;
    } catch (err) {
      bootPromise = null;
      pyodide = null;
      throw err;
    }
  })();
  return bootPromise;
}

function syncFilesToFS(instance, files) {
  if (!instance || !Array.isArray(files)) return;
  try {
    instance.FS.mkdirTree('/workspace');
  } catch (_) {}
  for (const f of files) {
    if (f && typeof f.name === 'string' && typeof f.content === 'string') {
      const safe = f.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      instance.FS.writeFile('/workspace/' + safe, f.content, { encoding: 'utf8' });
    }
  }
}

self.onmessage = (event) => {
  const msg = event.data;
  if (!msg) return;
  if (msg.files) pendingFiles = msg.files;

  if (msg.type === 'init') {
    ensurePyodide()
      .then((instance) => {
        syncFilesToFS(instance, pendingFiles);
        pendingFiles = null;
        self.postMessage({ type: 'inited' });
      })
      .catch((err) => {
        self.postMessage({ type: 'status', state: 'error', detail: String(err?.message || err) });
      });
    return;
  }

  if (msg.type === 'sync_files') {
    if (pyodide) { syncFilesToFS(pyodide, pendingFiles); pendingFiles = null; }
    return;
  }

  if (msg.type === 'run') {
    const { runId, cellId, code } = msg;
    runQueue = runQueue.then(async () => {
      const t0 = performance.now();
      let instance = null;
      try {
        instance = await ensurePyodide();
        syncFilesToFS(instance, pendingFiles);
        pendingFiles = null;
        self.postMessage({ type: 'status', state: 'running', detail: 'Đang kiểm tra thư viện & chạy mã...' });
        try {
          await instance.loadPackagesFromImports(code, {
            messageCallback: (m) => {
              if (typeof m === 'string' && m.trim()) {
                self.postMessage({ type: 'status', state: 'running', detail: m.slice(0, 80) });
              }
            },
          });
        } catch (_) {
          // Unknown third-party import will surface cleanly as Python ModuleNotFoundError
        }
        context.set('_lwent_pending_code', code);
        const rawRes = await instance.runPython('_lwent_exec_cell(_lwent_pending_code)', { globals: context });
        const rawVars = await instance.runPython('_lwent_inspect_vars()', { globals: context });
        const parsed = JSON.parse(rawRes);
        const variables = JSON.parse(rawVars);
        const durationMs = Math.round(performance.now() - t0);
        self.postMessage({
          type: 'run_result',
          runId,
          cellId,
          ok: parsed.ok,
          outputs: parsed.outputs,
          variables,
          durationMs,
        });
        self.postMessage({ type: 'status', state: 'ready', detail: 'Python 3.12 · Sẵn sàng' });
      } catch (err) {
        const durationMs = Math.round(performance.now() - t0);
        self.postMessage({
          type: 'run_result',
          runId,
          cellId,
          ok: false,
          outputs: [{
            type: 'error',
            ename: 'RuntimeError',
            evalue: String(err?.message || err),
            traceback: String(err?.stack || err),
          }],
          variables: [],
          durationMs,
        });
        if (instance) {
          self.postMessage({ type: 'status', state: 'ready', detail: 'Python 3.12 · Sẵn sàng' });
        } else {
          self.postMessage({ type: 'status', state: 'error', detail: 'Lỗi khởi tạo runtime Python' });
        }
      }
    });
  }
};
`;

export interface PyodideRunResult {
  ok: boolean;
  outputs: CellOutput[];
  variables: PythonVariable[];
  durationMs: number;
}

export class PyodideKernel {
  private worker: Worker | null = null;
  private workerUrl: string | null = null;
  private pending = new Map<string, (res: PyodideRunResult) => void>();
  private onStatus: (state: 'idle' | 'loading' | 'ready' | 'running' | 'error', detail: string) => void;

  constructor(onStatus: (state: 'idle' | 'loading' | 'ready' | 'running' | 'error', detail: string) => void) {
    this.onStatus = onStatus;
  }

  private spawn(): Worker {
    if (this.worker) return this.worker;
    const blob = new Blob([WORKER_SOURCE], { type: 'application/javascript' });
    this.workerUrl = URL.createObjectURL(blob);
    const worker = new Worker(this.workerUrl);
    worker.onmessage = (event: MessageEvent) => {
      const msg = event.data;
      if (!msg) return;
      if (msg.type === 'status') {
        this.onStatus(msg.state, msg.detail || '');
      } else if (msg.type === 'run_result') {
        const resolve = this.pending.get(msg.runId);
        if (resolve) {
          this.pending.delete(msg.runId);
          resolve({
            ok: Boolean(msg.ok),
            outputs: Array.isArray(msg.outputs) ? msg.outputs : [],
            variables: Array.isArray(msg.variables) ? msg.variables : [],
            durationMs: Number(msg.durationMs || 0),
          });
        }
      }
    };
    worker.onerror = (err) => {
      this.onStatus('error', err.message || 'Lỗi Web Worker Python');
      for (const [, resolve] of this.pending) {
        resolve({
          ok: false,
          outputs: [{ type: 'error', ename: 'WorkerError', evalue: err.message || 'Runtime bị dừng đột ngột', traceback: '' }],
          variables: [],
          durationMs: 0,
        });
      }
      this.pending.clear();
      this.dispose();
    };
    this.worker = worker;
    return worker;
  }

  init(files: WorkspaceFile[]): void {
    const w = this.spawn();
    w.postMessage({ type: 'init', files });
  }

  syncFiles(files: WorkspaceFile[]): void {
    if (!this.worker) return;
    this.worker.postMessage({ type: 'sync_files', files });
  }

  runCell(cellId: string, code: string, files: WorkspaceFile[]): Promise<PyodideRunResult> {
    const initialFiles = this.worker ? undefined : files;
    const w = this.spawn();
    const runId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    return new Promise((resolve) => {
      this.pending.set(runId, resolve);
      w.postMessage({ type: 'run', runId, cellId, code, files: initialFiles });
    });
  }

  restart(files: WorkspaceFile[]): void {
    this.dispose();
    this.onStatus('loading', 'Đang khởi động lại Python 3.12...');
    this.init(files);
  }

  dispose(): void {
    for (const [, resolve] of this.pending) {
      resolve({
        ok: false,
        outputs: [{ type: 'stderr', text: 'Đã dừng thực thi (Runtime được khởi động lại).' }],
        variables: [],
        durationMs: 0,
      });
    }
    this.pending.clear();
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    if (this.workerUrl) {
      URL.revokeObjectURL(this.workerUrl);
      this.workerUrl = null;
    }
  }
}
