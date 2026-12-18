-- AI Interview Simulator schema
-- Every statement is idempotent so this file can be re-run safely.
-- Statements are split on blank-line-separated boundaries by scripts/migrate.mjs,
-- so do not use semicolons inside comments or string literals.

CREATE TABLE IF NOT EXISTS accounts (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub         text UNIQUE,
  email              text UNIQUE NOT NULL,
  name               text,
  picture            text,
  role               text NOT NULL DEFAULT 'user',
  first_signin_at    timestamptz NOT NULL DEFAULT now(),
  last_signin_at     timestamptz NOT NULL DEFAULT now(),
  notice_accepted_at timestamptz
);

CREATE TABLE IF NOT EXISTS interviews (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id         uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  interview_type   text NOT NULL DEFAULT 'behavioral',
  target_role      text,
  length_key       text NOT NULL,
  planned_questions int NOT NULL,
  status           text NOT NULL DEFAULT 'in_progress',
  failure_reason   text,
  started_at       timestamptz NOT NULL DEFAULT now(),
  ended_at         timestamptz,
  started_day      date NOT NULL,
  deleted_by_user  boolean NOT NULL DEFAULT false,
  deleted_at       timestamptz
);

CREATE INDEX IF NOT EXISTS interviews_owner_started_idx ON interviews (owner_id, started_at DESC);

CREATE INDEX IF NOT EXISTS interviews_started_day_idx ON interviews (owner_id, started_day);

CREATE TABLE IF NOT EXISTS turns (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  interview_id         uuid NOT NULL REFERENCES interviews(id) ON DELETE CASCADE,
  idx                  int NOT NULL,
  kind                 text NOT NULL,
  main_number          int NOT NULL,
  followup_number      int NOT NULL DEFAULT 0,
  question_text        text NOT NULL,
  asked_at             timestamptz NOT NULL DEFAULT now(),
  answered_at          timestamptz,
  live_transcript      text,
  answer_transcript    text,
  transcript_source    text,
  transcription_status text NOT NULL DEFAULT 'pending',
  audio_key            text,
  audio_mime           text,
  audio_bytes          int,
  time_to_start_ms     int,
  answer_length_ms     int,
  word_timings         jsonb,
  ended_by_timeout     boolean NOT NULL DEFAULT false
);

CREATE UNIQUE INDEX IF NOT EXISTS turns_interview_idx ON turns (interview_id, idx);

CREATE TABLE IF NOT EXISTS reports (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  interview_id   uuid NOT NULL UNIQUE REFERENCES interviews(id) ON DELETE CASCADE,
  status         text NOT NULL DEFAULT 'pending',
  prompt_version text,
  model          text,
  fixes          jsonb NOT NULL DEFAULT '[]'::jsonb,
  error          text,
  attempts       int NOT NULL DEFAULT 0,
  created_at     timestamptz NOT NULL DEFAULT now(),
  ready_at       timestamptz
);

CREATE TABLE IF NOT EXISTS answer_feedback (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id         uuid NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  turn_id           uuid NOT NULL REFERENCES turns(id) ON DELETE CASCADE,
  note              text NOT NULL,
  quote             text,
  filler_count      int,
  filler_per_min    numeric(6,2),
  filler_flagged    boolean NOT NULL DEFAULT false,
  filler_examples   jsonb,
  answer_length_ms  int,
  length_flagged    boolean NOT NULL DEFAULT false,
  rambling          boolean NOT NULL DEFAULT false,
  rambling_quote    text,
  time_to_start_ms  int,
  start_flagged     boolean NOT NULL DEFAULT false
);

CREATE UNIQUE INDEX IF NOT EXISTS answer_feedback_turn_idx ON answer_feedback (report_id, turn_id);

CREATE TABLE IF NOT EXISTS report_ratings (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  interview_id uuid NOT NULL UNIQUE REFERENCES interviews(id) ON DELETE CASCADE,
  score        int NOT NULL,
  comment      text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ai_calls (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  interview_id   uuid REFERENCES interviews(id) ON DELETE CASCADE,
  turn_id        uuid REFERENCES turns(id) ON DELETE SET NULL,
  step           text NOT NULL,
  prompt_version text,
  model          text NOT NULL,
  input          text,
  output         text,
  response_ms    int,
  cost_usd       numeric(10,6) NOT NULL DEFAULT 0,
  input_tokens   int,
  output_tokens  int,
  audio_seconds  numeric(10,2),
  characters     int,
  error          text,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ai_calls_interview_idx ON ai_calls (interview_id, created_at);

CREATE INDEX IF NOT EXISTS ai_calls_created_idx ON ai_calls (created_at);

CREATE TABLE IF NOT EXISTS audio_blobs (
  key        text PRIMARY KEY,
  mime       text NOT NULL,
  bytes      bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS interview_plans (
  interview_id uuid PRIMARY KEY REFERENCES interviews(id) ON DELETE CASCADE,
  questions    jsonb NOT NULL
);

ALTER TABLE reports ADD COLUMN IF NOT EXISTS generating_at timestamptz;

-- Overall score out of 10, an encouraging summary and what went well.
-- Reports written before these existed leave them empty.
ALTER TABLE reports ADD COLUMN IF NOT EXISTS score int;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS summary text;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS strengths jsonb NOT NULL DEFAULT '[]'::jsonb;
-- One sentence the candidate said, and a stronger way to say it.
ALTER TABLE reports ADD COLUMN IF NOT EXISTS rephrase jsonb;

-- A retry re-asks one earlier question as its own one-question interview.
-- It points at the answer it retries, and its report compares the two.
ALTER TABLE interviews ADD COLUMN IF NOT EXISTS retry_of_turn_id uuid REFERENCES turns(id) ON DELETE SET NULL;

ALTER TABLE reports ADD COLUMN IF NOT EXISTS comparison jsonb;

ALTER TABLE interviews ADD COLUMN IF NOT EXISTS max_followups int NOT NULL DEFAULT 2;

-- Richer feedback: specific tips and STAR coverage per answer, and a practice plan.
ALTER TABLE answer_feedback ADD COLUMN IF NOT EXISTS tips jsonb;
ALTER TABLE answer_feedback ADD COLUMN IF NOT EXISTS star jsonb;
ALTER TABLE reports ADD COLUMN IF NOT EXISTS practice_plan jsonb NOT NULL DEFAULT '[]'::jsonb;
