import type { NotebookChange } from './notebookIntent';
import { useState } from 'react';
import { diffLines } from 'diff';
import type { NotebookCell } from '../ai-lab/types';

export type NotebookTools = {
  id: string;
  number: number;
  busy: boolean;
  errorCell: number;
  read: () => NotebookCell | undefined;
  cells: () => NotebookCell[];
  insert: (code: string) => void;
  replace: (id: string, before: string, after: string) => boolean;
  run: (id: string) => void;
  write: (blocks: string[], target?: NotebookCell, replace?: boolean) => NotebookChange | undefined;
  undo: (change: NotebookChange) => boolean;
};

type Patch = { id: string; before: string; index: number; applied: boolean };
export function CodeAction({
  code,
  label,
  tools,
  close,
}: {
  code: string;
  label: string;
  tools: NotebookTools;
  close: () => void;
}) {
  const [patch, setPatch] = useState<Patch>();
  const [error, setError] = useState('');
  function preview() {
    const cell = tools.read();
    if (!cell || cell.kind !== 'code') {
      setError('Hãy chọn một ô Python trước.');
      return;
    }
    if (cell.source === code) {
      setError('Ô này đã có cùng nội dung.');
      return;
    }
    setError('');
    setPatch({ id: cell.id, before: cell.source, index: tools.number, applied: false });
  }
  function apply(p: Patch) {
    if (!tools.replace(p.id, p.applied ? code : p.before, p.applied ? p.before : code)) {
      setError('Ô đã thay đổi. Hãy xem lại trước khi sửa.');
      setPatch(undefined);
      return;
    }
    setError('');
    setPatch(p.applied ? undefined : { ...p, applied: true });
  }
  return (
    <div className="agent-code">
      <div className="agent-buttons">
        <button
          disabled={tools.busy}
          onClick={() => {
            tools.insert(code);
            close();
          }}
        >
          Chèn mã{label} vào ô mới
        </button>
        {!patch && (
          <button disabled={tools.busy} onClick={preview}>
            So sánh với ô {tools.number || 'đã chọn'}
          </button>
        )}
      </div>
      {patch && (
        <div>
          <strong>
            {patch.applied ? 'Đã sửa' : 'Thay đổi dự kiến tại'} ô {patch.index}
          </strong>
          {!patch.applied && (
            <pre>
              {diffLines(patch.before, code, { timeout: 80 })?.map((part, i) => (
                <span key={i} className={part.added ? 'add' : part.removed ? 'remove' : ''}>
                  {part.value}
                </span>
              )) ?? code}
            </pre>
          )}
          <div className="agent-buttons">
            <button disabled={tools.busy} onClick={() => apply(patch)}>
              {patch.applied ? 'Hoàn tác' : 'Áp dụng'}
            </button>
            {patch.applied ? (
              <button
                disabled={tools.busy}
                onClick={() => {
                  if (!tools.cells().some((c) => c.id === patch.id && c.source === code)) {
                    setError('Mã vừa thay đổi, hãy chạy từ ô hiện tại.');
                    return;
                  }
                  tools.run(patch.id);
                  close();
                }}
              >
                Chạy ô vừa sửa
              </button>
            ) : (
              <button onClick={() => setPatch(undefined)}>Hủy</button>
            )}
          </div>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export function AppliedCode({
  change,
  tools,
  close,
}: {
  change: NotebookChange;
  tools: NotebookTools;
  close: () => void;
}) {
  const [error, setError] = useState('');
  const [undone, setUndone] = useState(false);
  const first = change.added[0];
  return (
    <div className="agent-code">
      <strong role="status">
        {undone
          ? 'Đã hoàn tác'
          : change.before
            ? 'Đã sửa ô ' +
              (change.index + 1) +
              (change.added.length > 1 ? ' và thêm ' + (change.added.length - 1) + ' ô' : '')
            : 'Đã chèn ' + change.added.length + ' ô từ vị trí ' + (change.index + 1)}
      </strong>
      {!undone && (
        <div className="agent-buttons">
          <button
            disabled={tools.busy}
            onClick={() => {
              if (!tools.undo(change)) {
                setError('Ô đã được chỉnh sửa hoặc di chuyển. Mình giữ nguyên mã hiện tại.');
                return;
              }
              setUndone(true);
              setError('');
            }}
          >
            Hoàn tác
          </button>
          {change.added.length === 1 && (
            <button
              disabled={tools.busy}
              onClick={() => {
                if (
                  !tools
                    .cells()
                    .some((c) => c.id === first.id && c.source === first.source && c.kind === 'code')
                ) {
                  setError('Ô đã thay đổi. Hãy chạy trực tiếp trong notebook.');
                  return;
                }
                tools.run(first.id);
                close();
              }}
            >
              Chạy ô
            </button>
          )}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
