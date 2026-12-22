-- The schema created by the first (Python) version of the server.
-- Every statement is safe to run on a database that already has it, so the
-- existing production database starts from the same migration as a new one.
-- Later changes go into new numbered files; never edit this one.

DO $$ BEGIN
    CREATE TYPE attemptstatus AS ENUM ('IN_PROGRESS', 'SUBMITTED', 'GRADED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE difficultylevel AS ENUM ('EASY', 'MEDIUM', 'HARD');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE questiontype AS ENUM ('SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'FILL_BLANK', 'MULTIPLE_BLANK', 'MATCHING', 'DRAG_DROP', 'ORDERING', 'DROPDOWN', 'SHORT_ANSWER', 'ESSAY', 'NUMERIC', 'IMAGE', 'CODE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE quizstatus AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE suggestionstatus AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE userrole AS ENUM ('STUDENT', 'TEACHER', 'ADMIN');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS admin_settings (
    key varchar(80) NOT NULL,
    value jsonb NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT admin_settings_pkey PRIMARY KEY (key)
);

CREATE TABLE IF NOT EXISTS subjects (
    name varchar(255) NOT NULL,
    code varchar(50) NOT NULL,
    description text,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT subjects_pkey PRIMARY KEY (id),
    CONSTRAINT subjects_code_key UNIQUE (code),
    CONSTRAINT subjects_name_key UNIQUE (name)
);

CREATE TABLE IF NOT EXISTS topics (
    subject_id uuid NOT NULL,
    name varchar(255) NOT NULL,
    description text,
    slide_url varchar(500),
    "order" integer NOT NULL,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT topics_pkey PRIMARY KEY (id),
    CONSTRAINT topics_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS users (
    email varchar(255) NOT NULL,
    hashed_password varchar(255) NOT NULL,
    full_name varchar(255) NOT NULL,
    role userrole NOT NULL,
    is_active boolean NOT NULL,
    avatar_url text,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT users_pkey PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS announcements (
    title varchar(160) NOT NULL,
    message varchar(4000) NOT NULL,
    audience varchar(16) NOT NULL,
    author_id uuid,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT announcements_pkey PRIMARY KEY (id),
    CONSTRAINT announcements_author_id_fkey FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
    user_id uuid,
    action varchar(48) NOT NULL,
    email varchar(255),
    occurred_at timestamptz NOT NULL,
    id uuid NOT NULL,
    CONSTRAINT audit_logs_pkey PRIMARY KEY (id),
    CONSTRAINT audit_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS classrooms (
    name varchar(160) NOT NULL,
    description text,
    subject_id uuid NOT NULL,
    teacher_id uuid,
    join_code varchar(16) NOT NULL,
    is_archived boolean NOT NULL,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT classrooms_pkey PRIMARY KEY (id),
    CONSTRAINT classrooms_join_code_key UNIQUE (join_code),
    CONSTRAINT classrooms_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
    CONSTRAINT classrooms_teacher_id_fkey FOREIGN KEY (teacher_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS email_verifications (
    user_id uuid NOT NULL,
    token_hash varchar(64) NOT NULL,
    expires_at timestamptz NOT NULL,
    sent_at timestamptz NOT NULL,
    verified_at timestamptz,
    CONSTRAINT email_verifications_pkey PRIMARY KEY (user_id),
    CONSTRAINT email_verifications_token_hash_key UNIQUE (token_hash),
    CONSTRAINT email_verifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS exam_events (
    user_id uuid NOT NULL,
    subject_name varchar(200) NOT NULL,
    subject_id uuid,
    exam_date date NOT NULL,
    start_time varchar(5),
    room varchar(100),
    exam_form varchar(100),
    note text,
    studied boolean NOT NULL,
    studied_at timestamptz,
    email_reminder boolean NOT NULL,
    remind_days jsonb NOT NULL,
    reminders_sent jsonb NOT NULL,
    source varchar(10) NOT NULL,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT exam_events_pkey PRIMARY KEY (id),
    CONSTRAINT exam_events_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
    CONSTRAINT exam_events_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS login_sessions (
    user_id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    last_seen_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL,
    revoked boolean NOT NULL,
    id uuid NOT NULL,
    CONSTRAINT login_sessions_pkey PRIMARY KEY (id),
    CONSTRAINT login_sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS popup_dismissals (
    announcement_id uuid NOT NULL,
    user_id uuid NOT NULL,
    dismissed_at timestamptz NOT NULL,
    id uuid NOT NULL,
    CONSTRAINT popup_dismissals_pkey PRIMARY KEY (id),
    CONSTRAINT popup_dismissals_announcement_id_user_id_key UNIQUE (announcement_id, user_id),
    CONSTRAINT popup_dismissals_announcement_id_fkey FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE,
    CONSTRAINT popup_dismissals_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS questions (
    type questiontype NOT NULL,
    title varchar(255),
    content text NOT NULL,
    points double precision NOT NULL,
    difficulty difficultylevel NOT NULL,
    config jsonb NOT NULL,
    explanation text,
    created_by uuid,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT questions_pkey PRIMARY KEY (id),
    CONSTRAINT questions_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS quizzes (
    title varchar(255) NOT NULL,
    slug varchar(255) NOT NULL,
    description text,
    subject_id uuid,
    topic_id uuid,
    difficulty difficultylevel NOT NULL,
    duration_minutes integer NOT NULL,
    pass_score double precision NOT NULL,
    max_attempts integer NOT NULL,
    shuffle_questions boolean NOT NULL,
    shuffle_answers boolean NOT NULL,
    show_answer_after_submit boolean NOT NULL,
    status quizstatus NOT NULL,
    created_by uuid,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT quizzes_pkey PRIMARY KEY (id),
    CONSTRAINT quizzes_created_by_fkey FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT quizzes_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE SET NULL,
    CONSTRAINT quizzes_topic_id_fkey FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS subject_access (
    subject_id uuid NOT NULL,
    password_hash varchar(255) NOT NULL,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT subject_access_pkey PRIMARY KEY (id),
    CONSTRAINT subject_access_subject_id_key UNIQUE (subject_id),
    CONSTRAINT subject_access_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS subject_teachers (
    subject_id uuid NOT NULL,
    user_id uuid NOT NULL,
    assigned_by uuid,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT subject_teachers_pkey PRIMARY KEY (id),
    CONSTRAINT uq_subject_teacher UNIQUE (subject_id, user_id),
    CONSTRAINT subject_teachers_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT subject_teachers_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
    CONSTRAINT subject_teachers_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS subject_unlocks (
    user_id uuid NOT NULL,
    subject_id uuid NOT NULL,
    password_fp varchar(64) NOT NULL,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT subject_unlocks_pkey PRIMARY KEY (id),
    CONSTRAINT uq_subject_unlock_user_subject UNIQUE (user_id, subject_id),
    CONSTRAINT subject_unlocks_subject_id_fkey FOREIGN KEY (subject_id) REFERENCES subjects(id) ON DELETE CASCADE,
    CONSTRAINT subject_unlocks_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS user_presence (
    id uuid NOT NULL,
    user_id uuid NOT NULL,
    last_seen_at timestamptz NOT NULL,
    CONSTRAINT user_presence_pkey PRIMARY KEY (id),
    CONSTRAINT user_presence_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS announcement_popups (
    announcement_id uuid NOT NULL,
    image_url varchar(500),
    link_url varchar(300),
    link_label varchar(60),
    CONSTRAINT announcement_popups_pkey PRIMARY KEY (announcement_id),
    CONSTRAINT announcement_popups_announcement_id_fkey FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS announcement_reads (
    announcement_id uuid NOT NULL,
    user_id uuid NOT NULL,
    read_at timestamptz NOT NULL,
    id uuid NOT NULL,
    CONSTRAINT announcement_reads_pkey PRIMARY KEY (id),
    CONSTRAINT announcement_reads_announcement_id_user_id_key UNIQUE (announcement_id, user_id),
    CONSTRAINT announcement_reads_announcement_id_fkey FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE,
    CONSTRAINT announcement_reads_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS answer_suggestions (
    question_id uuid NOT NULL,
    user_id uuid NOT NULL,
    answer jsonb NOT NULL,
    note text,
    status suggestionstatus NOT NULL,
    reviewed_by uuid,
    reviewed_at timestamptz,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT answer_suggestions_pkey PRIMARY KEY (id),
    CONSTRAINT uq_answer_suggestion_question_user UNIQUE (question_id, user_id),
    CONSTRAINT answer_suggestions_question_id_fkey FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
    CONSTRAINT answer_suggestions_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT answer_suggestions_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS answer_verifications (
    suggestion_id uuid NOT NULL,
    user_id uuid NOT NULL,
    answer jsonb NOT NULL,
    source jsonb NOT NULL,
    status varchar(20) NOT NULL,
    scanned integer NOT NULL,
    message text,
    finished_at timestamptz,
    notice_read_at timestamptz,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT answer_verifications_pkey PRIMARY KEY (id),
    CONSTRAINT answer_verifications_suggestion_id_fkey FOREIGN KEY (suggestion_id) REFERENCES answer_suggestions(id) ON DELETE CASCADE,
    CONSTRAINT answer_verifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS attempts (
    user_id uuid NOT NULL,
    quiz_id uuid NOT NULL,
    started_at timestamptz NOT NULL,
    submitted_at timestamptz,
    status attemptstatus NOT NULL,
    score double precision NOT NULL,
    max_score double precision NOT NULL,
    duration_seconds integer NOT NULL,
    extra_minutes integer DEFAULT 0 NOT NULL,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT attempts_pkey PRIMARY KEY (id),
    CONSTRAINT attempts_quiz_id_fkey FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
    CONSTRAINT attempts_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS classroom_assignments (
    classroom_id uuid NOT NULL,
    quiz_id uuid NOT NULL,
    due_at timestamptz,
    assigned_by uuid,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT classroom_assignments_pkey PRIMARY KEY (id),
    CONSTRAINT uq_classroom_assignment UNIQUE (classroom_id, quiz_id),
    CONSTRAINT classroom_assignments_assigned_by_fkey FOREIGN KEY (assigned_by) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT classroom_assignments_classroom_id_fkey FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE,
    CONSTRAINT classroom_assignments_quiz_id_fkey FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS classroom_members (
    classroom_id uuid NOT NULL,
    user_id uuid NOT NULL,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT classroom_members_pkey PRIMARY KEY (id),
    CONSTRAINT uq_classroom_member UNIQUE (classroom_id, user_id),
    CONSTRAINT classroom_members_classroom_id_fkey FOREIGN KEY (classroom_id) REFERENCES classrooms(id) ON DELETE CASCADE,
    CONSTRAINT classroom_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS lessons (
    topic_id uuid NOT NULL,
    title varchar(255) NOT NULL,
    description text,
    content text NOT NULL,
    video_url varchar(500),
    slide_url varchar(500),
    duration_minutes integer NOT NULL,
    "order" integer NOT NULL,
    quiz_id uuid,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT lessons_pkey PRIMARY KEY (id),
    CONSTRAINT lessons_quiz_id_fkey FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE SET NULL,
    CONSTRAINT lessons_topic_id_fkey FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS quiz_answer_access (
    quiz_id uuid NOT NULL,
    user_id uuid NOT NULL,
    granted_by uuid,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT quiz_answer_access_pkey PRIMARY KEY (id),
    CONSTRAINT uq_quiz_answer_access_quiz_user UNIQUE (quiz_id, user_id),
    CONSTRAINT quiz_answer_access_granted_by_fkey FOREIGN KEY (granted_by) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT quiz_answer_access_quiz_id_fkey FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE,
    CONSTRAINT quiz_answer_access_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS quiz_questions (
    quiz_id uuid NOT NULL,
    question_id uuid NOT NULL,
    "order" integer NOT NULL,
    points_override double precision,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT quiz_questions_pkey PRIMARY KEY (id),
    CONSTRAINT quiz_questions_question_id_fkey FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE,
    CONSTRAINT quiz_questions_quiz_id_fkey FOREIGN KEY (quiz_id) REFERENCES quizzes(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS user_lesson_progress (
    user_id uuid NOT NULL,
    lesson_id uuid NOT NULL,
    completed boolean NOT NULL,
    completed_at timestamptz,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT user_lesson_progress_pkey PRIMARY KEY (id),
    CONSTRAINT uq_user_lesson_progress UNIQUE (user_id, lesson_id),
    CONSTRAINT user_lesson_progress_lesson_id_fkey FOREIGN KEY (lesson_id) REFERENCES lessons(id) ON DELETE CASCADE,
    CONSTRAINT user_lesson_progress_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS attempt_answers (
    attempt_id uuid NOT NULL,
    question_id uuid NOT NULL,
    answer jsonb,
    is_correct varchar(50),
    score double precision NOT NULL,
    max_score double precision NOT NULL,
    feedback varchar(500),
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT attempt_answers_pkey PRIMARY KEY (id),
    CONSTRAINT attempt_answers_attempt_id_fkey FOREIGN KEY (attempt_id) REFERENCES attempts(id) ON DELETE CASCADE,
    CONSTRAINT attempt_answers_question_id_fkey FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS attempt_pins (
    attempt_id uuid NOT NULL,
    question_id uuid NOT NULL,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT attempt_pins_pkey PRIMARY KEY (id),
    CONSTRAINT uq_attempt_pins_attempt_question UNIQUE (attempt_id, question_id),
    CONSTRAINT attempt_pins_attempt_id_fkey FOREIGN KEY (attempt_id) REFERENCES attempts(id) ON DELETE CASCADE,
    CONSTRAINT attempt_pins_question_id_fkey FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
);

-- Added after the first installations were created.
ALTER TABLE attempts ADD COLUMN IF NOT EXISTS extra_minutes integer NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS ix_answer_suggestions_question_id ON answer_suggestions (question_id);
CREATE INDEX IF NOT EXISTS ix_answer_suggestions_status ON answer_suggestions (status);
CREATE INDEX IF NOT EXISTS ix_answer_suggestions_user_id ON answer_suggestions (user_id);
CREATE INDEX IF NOT EXISTS ix_answer_verifications_status ON answer_verifications (status);
CREATE INDEX IF NOT EXISTS ix_answer_verifications_suggestion_id ON answer_verifications (suggestion_id);
CREATE INDEX IF NOT EXISTS ix_answer_verifications_user_id ON answer_verifications (user_id);
CREATE INDEX IF NOT EXISTS ix_attempt_answers_attempt_id ON attempt_answers (attempt_id);
CREATE INDEX IF NOT EXISTS ix_attempt_answers_question_id ON attempt_answers (question_id);
CREATE INDEX IF NOT EXISTS ix_attempt_pins_attempt_id ON attempt_pins (attempt_id);
CREATE INDEX IF NOT EXISTS ix_audit_logs_action ON audit_logs (action);
CREATE INDEX IF NOT EXISTS ix_audit_logs_action_occurred_at ON audit_logs (action, occurred_at);
CREATE INDEX IF NOT EXISTS ix_audit_logs_occurred_at ON audit_logs (occurred_at);
CREATE INDEX IF NOT EXISTS ix_audit_logs_user_id ON audit_logs (user_id);
CREATE INDEX IF NOT EXISTS ix_audit_logs_user_occurred_at ON audit_logs (user_id, occurred_at);
CREATE INDEX IF NOT EXISTS ix_classroom_assignments_quiz_id ON classroom_assignments (quiz_id);
CREATE INDEX IF NOT EXISTS ix_classroom_members_user_id ON classroom_members (user_id);
CREATE INDEX IF NOT EXISTS ix_classrooms_subject_id ON classrooms (subject_id);
CREATE INDEX IF NOT EXISTS ix_classrooms_teacher_id ON classrooms (teacher_id);
CREATE INDEX IF NOT EXISTS ix_exam_events_exam_date ON exam_events (exam_date);
CREATE INDEX IF NOT EXISTS ix_exam_events_user_id ON exam_events (user_id);
CREATE INDEX IF NOT EXISTS ix_login_sessions_last_seen_at ON login_sessions (last_seen_at);
CREATE INDEX IF NOT EXISTS ix_login_sessions_user_id ON login_sessions (user_id);
CREATE INDEX IF NOT EXISTS ix_popup_dismissals_announcement_id ON popup_dismissals (announcement_id);
CREATE INDEX IF NOT EXISTS ix_popup_dismissals_user_id ON popup_dismissals (user_id);
CREATE INDEX IF NOT EXISTS ix_questions_type ON questions (type);
CREATE INDEX IF NOT EXISTS ix_quiz_answer_access_quiz_id ON quiz_answer_access (quiz_id);
CREATE INDEX IF NOT EXISTS ix_quiz_answer_access_user_id ON quiz_answer_access (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS ix_quizzes_slug ON quizzes (slug);
CREATE INDEX IF NOT EXISTS ix_subject_teachers_user_id ON subject_teachers (user_id);
CREATE INDEX IF NOT EXISTS ix_user_presence_last_seen_at ON user_presence (last_seen_at);
CREATE INDEX IF NOT EXISTS ix_user_presence_user_id ON user_presence (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS ix_users_email ON users (email);
