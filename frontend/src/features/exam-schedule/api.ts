import { tabRequest } from '../../shared/api/tabRequest';
import { apiClient } from '../../shared/api/client';

export type Urgency = 'done' | 'past' | 'today' | 'urgent' | 'soon' | 'later';

export interface ExamEvent {
  id: string;
  subject_name: string;
  subject_id: string | null;
  exam_date: string; // YYYY-MM-DD
  start_time: string | null;
  room: string | null;
  exam_form: string | null;
  note: string | null;
  studied: boolean;
  email_reminder: boolean;
  remind_days: number[];
  reminders_sent: number[];
  source: 'manual' | 'ai';
  days_left: number;
  urgency: Urgency;
  question_total: number;
  per_day: number;
}

export interface ExamOverview {
  today: string;
  events: ExamEvent[];
  summary: { total: number; upcoming: number; studied: number; next: ExamEvent | null };
  email_available: boolean;
  ai_available: boolean;
  account_email: string;
}

export interface ExamDraft {
  subject_name: string;
  subject_id: string | null;
  exam_date: string;
  start_time: string | null;
  room: string | null;
  exam_form: string | null;
}

export interface SubjectOption { id: string; name: string }

export const DEFAULT_REMIND_DAYS = [7, 3, 1];
export const REMIND_CHOICES = [14, 7, 3, 2, 1, 0];
/** Offset meaning "every day" during the last 14 days before the exam. */
export const DAILY = -1;

export const errorMessage = (err: any, fallback = 'Có lỗi xảy ra. Vui lòng thử lại.'): string => {
  const detail = err?.response?.data?.detail;
  if (typeof detail === 'string') return detail;
  if (detail?.error?.message) return detail.error.message;
  if (Array.isArray(detail) && detail[0]?.msg) return String(detail[0].msg).replace(/^Value error, /, '');
  return fallback;
};

export const examApi = {
  overview: async (): Promise<ExamOverview> => (await apiClient.get('/exam-events')).data,
  subjects: async (): Promise<SubjectOption[]> =>
    ((await apiClient.get('/subjects')).data as any[]).map((s) => ({ id: s.id, name: s.name })),
  extract: async (body: { image?: string; text?: string }): Promise<ExamDraft[]> =>
    (await apiClient.post('/exam-events/extract', body, { timeout: 120000 })).data.exams,
  createMany: async (events: Array<ExamDraft & { email_reminder: boolean; remind_days: number[]; source: string }>): Promise<{ created: number; updated: number }> =>
    (await apiClient.post('/exam-events/bulk', { events })).data,
  update: async (id: string, patch: Partial<ExamEvent>): Promise<ExamEvent> =>
    (await apiClient.patch(`/exam-events/${id}`, patch)).data,
  remove: async (id: string) => { await apiClient.delete(`/exam-events/${id}`); },
  testEmail: async (id: string): Promise<string> => (await apiClient.post(`/exam-events/${id}/test-email`)).data.message,
};

const WEEKDAYS = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];

export function parseDay(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function formatDay(iso: string): string {
  const date = parseDay(iso);
  return `${WEEKDAYS[date.getDay()]}, ${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
}

export function whenLabel(days: number): string {
  if (days < 0) return 'Đã qua';
  if (days === 0) return 'Hôm nay';
  if (days === 1) return 'Ngày mai';
  return `Còn ${days} ngày`;
}

export const scheduleRequest = tabRequest(examApi.overview, 'exam-schedule');
export const subjectsRequest = tabRequest(examApi.subjects, 'exam-subjects');
