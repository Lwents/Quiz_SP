import type { NotebookCell } from '../ai-lab/types';

export const defaults = {
  note: '',
  useNote: true,
  retrieve: true,
  library: false,
  nudge: true,
  style: 'Tự nhiên',
};
export type Preferences = typeof defaults;

export function getPreferences(key: string): Preferences {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(key) || '{}') };
  } catch {
    return defaults;
  }
}

export function cellText(c: NotebookCell, i: number, withOutput: boolean) {
  const output = withOutput
    ? c.outputs
        .map((o) =>
          'text' in o ? o.text : o.type === 'error' ? o.ename + ' ' + o.evalue + '\n' + o.traceback : '',
        )
        .join('\n')
        .slice(-1200)
    : '';
  return (
    '# Ô ' +
    (i + 1) +
    ' · ' +
    c.kind +
    '\n' +
    c.source +
    (output ? '\nKết quả lần chạy trước\n' + output : '')
  );
}
