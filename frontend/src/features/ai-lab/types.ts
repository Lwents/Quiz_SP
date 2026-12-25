export type CellKind = 'code' | 'markdown';

export type CellOutput =
  | { type: 'stdout'; text: string }
  | { type: 'stderr'; text: string }
  | { type: 'result'; text: string }
  | { type: 'html'; html: string }
  | { type: 'image'; dataUrl: string }
  | { type: 'error'; ename: string; evalue: string; traceback: string };

export interface NotebookCell {
  id: string;
  kind: CellKind;
  source: string;
  outputs: CellOutput[];
  executionCount: number | null;
  durationMs?: number;
  status?: 'idle' | 'queued' | 'running' | 'ok' | 'error';
}

export interface WorkspaceFile {
  name: string;
  content: string;
  size: number;
  builtIn?: boolean;
}

export interface PythonVariable {
  name: string;
  type: string;
  shape?: string;
  preview: string;
}

export interface AiNotebook {
  id: string;
  title: string;
  templateId?: string;
  description?: string;
  updatedAt: string;
  cells: NotebookCell[];
}

export interface NotebookTemplate {
  id: string;
  weekLabel: string;
  title: string;
  summary: string;
  topicKeywords: string[];
  cells: { kind: CellKind; source: string }[];
}

export type RuntimeState = 'idle' | 'loading' | 'ready' | 'running' | 'error';
