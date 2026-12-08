import { apiClient } from '../../shared/api/client';

export const TTDPT_API = '/tools/ttdpt';

export interface TopicProgress {
  id: string;
  name: string;
  phase: 'waiting' | 'already_passed' | 'unknown' | 'working' | 'passed' | 'limit' | 'stopped' | 'error';
  opened: number;
  submitted: number;
  best: number | null;
  scoreSource: string | null;
  message: string | null;
}

export interface ToolStatus {
  enabled: boolean;
  running: boolean;
  stopping: boolean;
  queuePosition?: number | null;
  canViewResults: boolean;
  passJob: {
    status: 'queued' | 'signing_in' | 'scanning' | 'running' | 'complete' | 'incomplete' | 'stopped' | 'interrupted' | 'error';
    folder?: string;
    topics: TopicProgress[];
    message: string | null;
  } | null;
  logs: string[];
}

export interface ResultEntry {
  name: string;
  path: string;
  type: 'dir' | 'file';
  size: number;
}

export async function getResultBlob(path: string, archive = false, signal?: AbortSignal) {
  const { data } = await apiClient.get<Blob>(`${TTDPT_API}/${archive ? 'archive' : 'file'}`, {
    params: { path }, responseType: 'blob', signal,
  });
  return data;
}
