import { create } from 'zustand';

/** What the quiz player is showing, so the assistant can follow along. Only identifiers, never content. */
export interface QuizScreen {
  attemptId: string;
  questionId: string;
  number: number;
  timed: boolean;
}

export interface AskClaudeRequest {
  id: number;
  prompt: string;
  selectedText?: string;
}

interface ScreenState {
  quiz: QuizScreen | null;
  setQuiz: (quiz: QuizScreen | null) => void;
  askRequest: AskClaudeRequest | null;
  askClaude: (prompt: string, selectedText?: string) => void;
  clearAsk: () => void;
}

let askSeq = 1;

export const useScreenStore = create<ScreenState>((set) => ({
  quiz: null,
  setQuiz: (quiz) => set({ quiz }),
  askRequest: null,
  askClaude: (prompt, selectedText) =>
    set({
      askRequest: {
        id: askSeq++,
        prompt,
        selectedText: selectedText?.trim() || undefined,
      },
    }),
  clearAsk: () => set({ askRequest: null }),
}));
