-- Learner and teacher bug/issue reports submitted from anywhere in the web app.
CREATE TABLE IF NOT EXISTS issue_reports (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    category varchar(32) NOT NULL,
    message text NOT NULL,
    page_path varchar(300) NOT NULL DEFAULT '',
    context_label varchar(255),
    question_id uuid,
    lesson_id uuid,
    quiz_id uuid,
    device_info varchar(200),
    status varchar(24) NOT NULL DEFAULT 'OPEN',
    admin_note text,
    resolved_at timestamptz,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT issue_reports_pkey PRIMARY KEY (id),
    CONSTRAINT issue_reports_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS ix_issue_reports_status_created ON issue_reports (status, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_issue_reports_user_id ON issue_reports (user_id);
