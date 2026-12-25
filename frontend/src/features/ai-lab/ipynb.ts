import type { AiNotebook, CellOutput, NotebookCell } from './types';

function makeId(): string {
  return `cell_${Math.random().toString(36).slice(2, 10)}`;
}

/** Export an AiNotebook into standard Jupyter / Google Colab nbformat 4 (.ipynb). */
export function exportToIpynb(notebook: AiNotebook): string {
  const cells = notebook.cells.map((cell) => {
    const lines = cell.source.split('\n').map((line, i, arr) => (i < arr.length - 1 ? `${line}\n` : line));
    if (cell.kind === 'markdown') {
      return {
        cell_type: 'markdown',
        metadata: {},
        source: lines,
      };
    }

    const outputs = cell.outputs.map((out) => {
      if (out.type === 'stdout' || out.type === 'stderr') {
        return {
          output_type: 'stream',
          name: out.type,
          text: out.text.split('\n').map((l, i, arr) => (i < arr.length - 1 ? `${l}\n` : l)),
        };
      }
      if (out.type === 'image') {
        const b64 = out.dataUrl.replace(/^data:image\/png;base64,/, '');
        return {
          output_type: 'display_data',
          data: { 'image/png': b64, 'text/plain': ['<Figure>'] },
          metadata: {},
        };
      }
      if (out.type === 'html') {
        return {
          output_type: 'execute_result',
          execution_count: cell.executionCount ?? 1,
          data: { 'text/html': [out.html] },
          metadata: {},
        };
      }
      if (out.type === 'result') {
        return {
          output_type: 'execute_result',
          execution_count: cell.executionCount ?? 1,
          data: { 'text/plain': [out.text] },
          metadata: {},
        };
      }
      return {
        output_type: 'error',
        ename: out.ename,
        evalue: out.evalue,
        traceback: out.traceback.split('\n'),
      };
    });

    return {
      cell_type: 'code',
      execution_count: cell.executionCount,
      metadata: {},
      outputs,
      source: lines,
    };
  });

  const doc = {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {
      colab: { name: notebook.title.endsWith('.ipynb') ? notebook.title : `${notebook.title}.ipynb` },
      kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' },
      language_info: { name: 'python', version: '3.12' },
    },
    cells,
  };
  return JSON.stringify(doc, null, 2);
}

/** Import a standard Jupyter / Google Colab .ipynb JSON string into an AiNotebook. */
export function importFromIpynb(rawJson: string, fallbackTitle = 'Notebook_nhap.ipynb'): AiNotebook {
  const parsed = JSON.parse(rawJson);
  if (!parsed || !Array.isArray(parsed.cells)) {
    throw new Error('Tệp .ipynb không đúng định dạng Jupyter/Colab.');
  }

  const title = String(parsed.metadata?.colab?.name || fallbackTitle).trim() || fallbackTitle;
  const cells: NotebookCell[] = parsed.cells
    .filter((c: any) => c && (c.cell_type === 'code' || c.cell_type === 'markdown'))
    .map((c: any): NotebookCell => {
      const source = Array.isArray(c.source) ? c.source.join('') : String(c.source ?? '');
      const outputs: CellOutput[] = [];
      if (c.cell_type === 'code' && Array.isArray(c.outputs)) {
        for (const out of c.outputs) {
          if (out.output_type === 'stream') {
            const text = Array.isArray(out.text) ? out.text.join('') : String(out.text ?? '');
            outputs.push({ type: out.name === 'stderr' ? 'stderr' : 'stdout', text });
          } else if (out.output_type === 'display_data' || out.output_type === 'execute_result') {
            const png = out.data?.['image/png'];
            if (png) {
              const b64 = Array.isArray(png) ? png.join('') : String(png);
              outputs.push({ type: 'image', dataUrl: `data:image/png;base64,${b64.trim()}` });
            } else if (out.data?.['text/html']) {
              const html = Array.isArray(out.data['text/html']) ? out.data['text/html'].join('') : String(out.data['text/html']);
              outputs.push({ type: 'html', html });
            } else if (out.data?.['text/plain']) {
              const text = Array.isArray(out.data['text/plain']) ? out.data['text/plain'].join('') : String(out.data['text/plain']);
              outputs.push({ type: 'result', text });
            }
          } else if (out.output_type === 'error') {
            const tb = Array.isArray(out.traceback) ? out.traceback.join('\n') : String(out.traceback ?? '');
            outputs.push({
              type: 'error',
              ename: String(out.ename || 'Error'),
              evalue: String(out.evalue || ''),
              traceback: tb,
            });
          }
        }
      }
      return {
        id: makeId(),
        kind: c.cell_type === 'markdown' ? 'markdown' : 'code',
        source,
        outputs,
        executionCount: typeof c.execution_count === 'number' ? c.execution_count : null,
        status: 'idle',
      };
    });

  if (cells.length === 0) {
    cells.push({ id: makeId(), kind: 'code', source: 'print("Xin chào Lwent AI Colab!")', outputs: [], executionCount: null, status: 'idle' });
  }

  return {
    id: `nb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title,
    updatedAt: new Date().toISOString(),
    cells,
  };
}
