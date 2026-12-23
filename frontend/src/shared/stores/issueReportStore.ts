import { create } from 'zustand';

export type IssueCategory = 'wrong_answer' | 'display' | 'broken_action' | 'other';

export interface IssueReportContext {
  category?: IssueCategory;
  contextLabel?: string;
  questionId?: string;
  lessonId?: string;
  quizId?: string;
}

interface IssueReportState {
  open: boolean;
  context: IssueReportContext | null;
  openReport: (context?: IssueReportContext) => void;
  closeReport: () => void;
}

export const useIssueReportStore = create<IssueReportState>((set) => ({
  open: false,
  context: null,
  openReport: (context) => set({ open: true, context: context ?? null }),
  closeReport: () => set({ open: false, context: null }),
}));
