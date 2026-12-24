-- Track total views per lesson for display below lesson videos and in teacher management.
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS view_count integer NOT NULL DEFAULT 0;
