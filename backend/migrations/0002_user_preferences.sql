-- What each person chose for their own pages. The Python server creates the same table.
CREATE TABLE IF NOT EXISTS user_preferences (
    user_id uuid NOT NULL,
    banner varchar(32) NOT NULL,
    id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT user_preferences_pkey PRIMARY KEY (id),
    CONSTRAINT uq_user_preferences_user UNIQUE (user_id),
    CONSTRAINT user_preferences_user_id_fkey FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
