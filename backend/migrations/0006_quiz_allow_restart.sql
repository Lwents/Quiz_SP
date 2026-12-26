-- Allow teachers to control whether students may discard an in-progress attempt and start over.
-- Timed or attempt-limited quizzes default to FALSE so learners cannot reset the exam clock or bypass max_attempts.
ALTER TABLE quizzes ADD COLUMN IF NOT EXISTS allow_restart boolean NOT NULL DEFAULT true;
UPDATE quizzes SET allow_restart = false WHERE duration_minutes > 0 OR max_attempts > 0;
