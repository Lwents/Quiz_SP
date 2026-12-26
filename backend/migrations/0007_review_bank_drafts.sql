-- Server-side auto-saved progress for the unified wrong/pinned Review Bank per student & subject.
CREATE TABLE IF NOT EXISTS review_bank_drafts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject_id uuid NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
    question_limit integer NOT NULL DEFAULT 500,
    question_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
    subset_only boolean NOT NULL DEFAULT false,
    current_index integer NOT NULL DEFAULT 0,
    answers jsonb NOT NULL DEFAULT '{}'::jsonb,
    checked_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
    answered_count integer NOT NULL DEFAULT 0,
    total_count integer NOT NULL DEFAULT 0,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, subject_id)
);

CREATE INDEX IF NOT EXISTS idx_review_bank_drafts_user ON review_bank_drafts (user_id);
