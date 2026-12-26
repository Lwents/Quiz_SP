export type UserRole = 'STUDENT' | 'TEACHER' | 'ADMIN';

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  avatar_url?: string;
}

export type QuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'fill_blank'
  | 'multiple_blank'
  | 'matching'
  | 'drag_drop'
  | 'ordering'
  | 'dropdown'
  | 'short_answer'
  | 'essay'
  | 'numeric'
  | 'image'
  | 'code';

export type DifficultyLevel = 'EASY' | 'MEDIUM' | 'HARD';

export interface Subject {
  id: string;
  name: string;
  code: string;
  description?: string;
  created_at: string;
  /** Course requires a password; the password itself is never sent to the browser. */
  is_locked?: boolean;
  /** Whether the current user may open it (staff, or a student who unlocked it). */
  has_access?: boolean;
}

export interface Topic {
  id: string;
  name: string;
  description?: string;
  subject_id: string;
  order?: number;
  created_at: string;
}

export type QuizStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface BaseQuestion {
  id: string;
  type: QuestionType;
  title?: string;
  content: string;
  points: number;
  difficulty: DifficultyLevel;
  config: Record<string, any>;
  explanation?: string;
  order?: number;
}

export interface Quiz {
  id: string;
  title: string;
  slug: string;
  description?: string;
  subject_id?: string;
  topic_id?: string;
  difficulty: DifficultyLevel;
  duration_minutes: number;
  pass_score: number;
  max_attempts: number;
  shuffle_questions: boolean;
  shuffle_answers: boolean;
  show_answer_after_submit: boolean;
  allow_restart?: boolean;
  status: QuizStatus;
  created_by?: string;
  created_at: string;
  question_count?: number;
  total_points?: number;
  subject?: Subject;
  topic?: Topic;
  questions?: BaseQuestion[];
}

export type AttemptStatus = 'IN_PROGRESS' | 'SUBMITTED' | 'GRADED';

export interface AttemptAnswerItem {
  id: string;
  question_id: string;
  answer: any;
  is_correct?: string | null;
  score?: number;
  max_score?: number;
  feedback?: string | null;
}

export interface AttemptStart {
  id: string;
  quiz_id: string;
  started_at: string;
  status: AttemptStatus;
  duration_minutes: number;
  duration_seconds?: number;
  answers?: AttemptAnswerItem[];
  pinned_question_ids?: string[];
  questions: BaseQuestion[];
}

export type ReviewQuestionMode = 'all' | 'wrong' | 'pinned';

export interface ReviewBankDraftSummary {
  answered_count: number;
  checked_count: number;
  total_count: number;
  current_index: number;
  subset_only: boolean;
  updated_at: string | null;
}

export interface ReviewBankServerDraft {
  limit: number;
  question_ids: string[];
  subset_only: boolean;
  current_index: number;
  answers: Record<string, any>;
  checked_by_id: Record<string, WrongQuestionCheckItem>;
  answered_count: number;
  total_count: number;
  updated_at: string | null;
}

export interface WrongQuestionSubjectSummary {
  subject_id: string;
  subject_name?: string;
  subject_code?: string;
  wrong_question_count: number;
  total_wrong_times: number;
  pinned_question_count?: number;
  total_review_count?: number;
  draft?: ReviewBankDraftSummary | null;
}

export interface WrongQuestionItem extends BaseQuestion {
  wrong_count: number;
  correct_count: number;
  is_pinned?: boolean;
  pin_count?: number;
  last_wrong_at?: string | null;
  last_pinned_at?: string | null;
  source_quiz_title?: string | null;
}

export interface WrongQuestionsForSubject {
  subject_id: string;
  subject_name: string;
  subject_code: string;
  mode?: ReviewQuestionMode;
  total_wrong_questions: number;
  total_pinned_questions?: number;
  total_review_questions?: number;
  questions: WrongQuestionItem[];
  draft?: ReviewBankServerDraft | null;
}

export interface WrongQuestionCheckItem {
  question_id: string;
  user_answer: any;
  is_correct: 'true' | 'false' | 'partial';
  score: number;
  max_score: number;
  question: BaseQuestion;
}

export interface WrongQuestionCheckResponse {
  subject_id: string;
  score: number;
  max_score: number;
  percentage: number;
  correct_count: number;
  incorrect_count: number;
  unanswered_count: number;
  results: WrongQuestionCheckItem[];
}

export interface QuestionReview {
  question: BaseQuestion;
  user_answer: any;
  is_correct: string;
  score: number;
  max_score: number;
}

export interface AttemptResult {
  id: string;
  quiz_id: string;
  quiz_title: string;
  started_at: string;
  submitted_at?: string;
  duration_seconds: number;
  score: number;
  max_score: number;
  percentage: number;
  passed: boolean;
  total_questions: number;
  correct_count: number;
  incorrect_count: number;
  unanswered_count: number;
  questions_review?: QuestionReview[];
}

export interface LessonSimple {
  id: string;
  topic_id: string;
  title: string;
  description?: string;
  duration_minutes: number;
  order: number;
  video_url?: string;
  slide_url?: string;
  quiz_id?: string;
  is_completed?: boolean;
  view_count?: number;
}

export interface LessonNavInfo {
  id: string;
  title: string;
  topic_name?: string;
}

export interface LessonDetail {
  id: string;
  topic_id: string;
  topic_name: string;
  subject_id: string;
  subject_name: string;
  title: string;
  description?: string;
  content: string;
  video_url?: string;
  slide_url?: string;
  duration_minutes: number;
  order: number;
  quiz_id?: string;
  quiz_info?: {
    id: string;
    title: string;
    duration_minutes: number;
    difficulty: DifficultyLevel;
    pass_score: number;
  };
  is_completed: boolean;
  view_count?: number;
  prev_lesson?: LessonNavInfo;
  next_lesson?: LessonNavInfo;
}

export interface CourseTopic {
  id: string;
  subject_id: string;
  name: string;
  description?: string;
  slide_url?: string;
  order: number;
  lessons: LessonSimple[];
  quizzes: {
    id: string;
    title: string;
    difficulty: DifficultyLevel;
    duration_minutes: number;
    pass_score: number;
    topic_id: string;
  }[];
}

export interface CourseCurriculum {
  subject_id: string;
  subject_name: string;
  subject_code: string;
  subject_description?: string;
  total_lessons: number;
  completed_lessons: number;
  progress_percent: number;
  total_quizzes: number;
  topics: CourseTopic[];
}
