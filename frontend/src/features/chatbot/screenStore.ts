import { create } from 'zustand';

/** What the quiz player is showing, so the assistant can follow along. Only identifiers, never content. */
export interface QuizScreen {
  attemptId: string;
  questionId: string;
  number: number;
  timed: boolean;
}

export const useScreenStore = create<{ quiz: QuizScreen | null; setQuiz: (quiz: QuizScreen | null) => void }>((set) => ({
  quiz: null,
  setQuiz: (quiz) => set({ quiz }),
}));
