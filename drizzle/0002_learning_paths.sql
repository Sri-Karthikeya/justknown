ALTER TABLE tests
  ADD COLUMN IF NOT EXISTS chapter_id integer;

CREATE TABLE IF NOT EXISTS learning_paths (
  id serial PRIMARY KEY,
  chapter_id integer NOT NULL,
  topic_id integer,
  position integer NOT NULL DEFAULT 1,
  title varchar(200) NOT NULL,
  summary text,
  est_minutes integer NOT NULL DEFAULT 0,
  body_md text NOT NULL DEFAULT '',
  key_points jsonb NOT NULL DEFAULT '[]'::jsonb,
  video_id varchar(11),
  video_title varchar(200),
  video_channel varchar(120),
  video_minutes integer,
  video_language varchar(20),
  video_start_seconds integer,
  status varchar(12) NOT NULL DEFAULT 'draft',
  is_free_preview boolean NOT NULL DEFAULT false,
  min_quiz_percent integer NOT NULL DEFAULT 0,
  version integer NOT NULL DEFAULT 1,
  created_at timestamp DEFAULT now(),
  updated_at timestamp DEFAULT now()
);

CREATE TABLE IF NOT EXISTS learning_path_questions (
  id serial PRIMARY KEY,
  path_id integer NOT NULL,
  position integer NOT NULL,
  question_text text NOT NULL,
  option_a text NOT NULL,
  option_b text NOT NULL,
  option_c text NOT NULL,
  option_d text NOT NULL,
  correct_option varchar(1) NOT NULL,
  solution text,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS learning_path_progress (
  uid varchar(100) NOT NULL,
  path_id integer NOT NULL,
  chapter_id integer NOT NULL,
  quiz_attempts integer NOT NULL DEFAULT 0,
  best_score integer,
  best_total integer,
  completed_at timestamp,
  completed_version integer,
  started_at timestamp DEFAULT now(),
  last_activity_at timestamp DEFAULT now(),
  PRIMARY KEY (uid, path_id)
);

CREATE TABLE IF NOT EXISTS learning_quiz_attempts (
  id varchar(36) PRIMARY KEY,
  uid varchar(100) NOT NULL,
  path_id integer NOT NULL,
  path_version integer NOT NULL,
  question_ids jsonb NOT NULL,
  started_at timestamp NOT NULL DEFAULT now(),
  expires_at timestamp NOT NULL,
  submitted_at timestamp,
  score integer,
  total integer,
  answers jsonb
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'tests_chapter_id_syllabus_chapters_id_fk'
      AND conrelid = 'tests'::regclass
  ) THEN
    ALTER TABLE tests
      ADD CONSTRAINT tests_chapter_id_syllabus_chapters_id_fk
      FOREIGN KEY (chapter_id) REFERENCES syllabus_chapters(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'learning_paths_chapter_id_syllabus_chapters_id_fk'
      AND conrelid = 'learning_paths'::regclass
  ) THEN
    ALTER TABLE learning_paths
      ADD CONSTRAINT learning_paths_chapter_id_syllabus_chapters_id_fk
      FOREIGN KEY (chapter_id) REFERENCES syllabus_chapters(id) ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'learning_paths_topic_id_syllabus_topics_id_fk'
      AND conrelid = 'learning_paths'::regclass
  ) THEN
    ALTER TABLE learning_paths
      ADD CONSTRAINT learning_paths_topic_id_syllabus_topics_id_fk
      FOREIGN KEY (topic_id) REFERENCES syllabus_topics(id) ON DELETE RESTRICT;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'learning_path_questions_path_id_learning_paths_id_fk'
      AND conrelid = 'learning_path_questions'::regclass
  ) THEN
    ALTER TABLE learning_path_questions
      ADD CONSTRAINT learning_path_questions_path_id_learning_paths_id_fk
      FOREIGN KEY (path_id) REFERENCES learning_paths(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'learning_path_progress_path_id_learning_paths_id_fk'
      AND conrelid = 'learning_path_progress'::regclass
  ) THEN
    ALTER TABLE learning_path_progress
      ADD CONSTRAINT learning_path_progress_path_id_learning_paths_id_fk
      FOREIGN KEY (path_id) REFERENCES learning_paths(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'learning_quiz_attempts_path_id_learning_paths_id_fk'
      AND conrelid = 'learning_quiz_attempts'::regclass
  ) THEN
    ALTER TABLE learning_quiz_attempts
      ADD CONSTRAINT learning_quiz_attempts_path_id_learning_paths_id_fk
      FOREIGN KEY (path_id) REFERENCES learning_paths(id) ON DELETE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'lp_status_chk'
      AND conrelid = 'learning_paths'::regclass
  ) THEN
    ALTER TABLE learning_paths
      ADD CONSTRAINT lp_status_chk CHECK (status IN ('draft', 'published'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'lp_quiz_pct_chk'
      AND conrelid = 'learning_paths'::regclass
  ) THEN
    ALTER TABLE learning_paths
      ADD CONSTRAINT lp_quiz_pct_chk CHECK (min_quiz_percent BETWEEN 0 AND 100);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'lp_video_id_chk'
      AND conrelid = 'learning_paths'::regclass
  ) THEN
    ALTER TABLE learning_paths
      ADD CONSTRAINT lp_video_id_chk CHECK (video_id IS NULL OR video_id ~ '^[A-Za-z0-9_-]{11}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'lpq_correct_chk'
      AND conrelid = 'learning_path_questions'::regclass
  ) THEN
    ALTER TABLE learning_path_questions
      ADD CONSTRAINT lpq_correct_chk CHECK (correct_option IN ('A', 'B', 'C', 'D'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_tests_chapter ON tests (chapter_id);
CREATE INDEX IF NOT EXISTS idx_lp_chapter ON learning_paths (chapter_id, position);
CREATE UNIQUE INDEX IF NOT EXISTS lp_chapter_single_uidx
  ON learning_paths (chapter_id) WHERE topic_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS lp_chapter_topic_uidx
  ON learning_paths (chapter_id, topic_id) WHERE topic_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS lpq_path_position_uidx
  ON learning_path_questions (path_id, position);
CREATE INDEX IF NOT EXISTS idx_lpp_uid_chapter
  ON learning_path_progress (uid, chapter_id);
CREATE INDEX IF NOT EXISTS idx_lqa_uid_path
  ON learning_quiz_attempts (uid, path_id);

INSERT INTO test_plan_access (test_id, plan_type)
SELECT test_id, 'plus'
FROM test_plan_access
WHERE plan_type = 'basic'
ON CONFLICT (test_id, plan_type) DO NOTHING;
