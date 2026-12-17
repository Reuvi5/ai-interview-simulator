import { rowsOf, withDb } from "./db";
import { env } from "./env";
import { appDay } from "./time";
import { isStaff, type Role } from "./roles";
import {
  LENGTHS,
  type Interview,
  type InterviewStatus,
  type LengthKey,
  type Turn,
  type Viewer,
} from "./types";

type InterviewRow = {
  id: string;
  owner_id: string;
  owner_email?: string;
  owner_name?: string | null;
  target_role: string | null;
  length_key: string;
  planned_questions: number;
  status: string;
  failure_reason: string | null;
  started_at: string;
  ended_at: string | null;
  deleted_by_user: boolean;
  retry_of_turn_id?: string | null;
};

function toInterview(r: InterviewRow): Interview {
  return {
    id: r.id,
    ownerId: r.owner_id,
    ownerEmail: r.owner_email,
    ownerName: r.owner_name ?? undefined,
    targetRole: r.target_role,
    lengthKey: r.length_key as LengthKey,
    plannedQuestions: r.planned_questions,
    status: r.status as InterviewStatus,
    failureReason: r.failure_reason,
    startedAt: new Date(r.started_at).toISOString(),
    endedAt: r.ended_at ? new Date(r.ended_at).toISOString() : null,
    deletedByUser: r.deleted_by_user,
    retryOfTurnId: r.retry_of_turn_id ?? null,
  };
}

type TurnRow = {
  id: string;
  interview_id: string;
  idx: number;
  kind: string;
  main_number: number;
  followup_number: number;
  question_text: string;
  asked_at: string;
  answered_at: string | null;
  live_transcript: string | null;
  answer_transcript: string | null;
  transcript_source: string | null;
  transcription_status: string;
  audio_key: string | null;
  audio_mime: string | null;
  time_to_start_ms: number | null;
  answer_length_ms: number | null;
  ended_by_timeout: boolean;
};

function toTurn(r: TurnRow): Turn {
  return {
    id: r.id,
    interviewId: r.interview_id,
    idx: r.idx,
    kind: r.kind as "main" | "followup",
    mainNumber: r.main_number,
    followupNumber: r.followup_number,
    questionText: r.question_text,
    askedAt: new Date(r.asked_at).toISOString(),
    answeredAt: r.answered_at ? new Date(r.answered_at).toISOString() : null,
    liveTranscript: r.live_transcript,
    answerTranscript: r.answer_transcript,
    transcriptSource: r.transcript_source,
    transcriptionStatus: r.transcription_status as Turn["transcriptionStatus"],
    audioKey: r.audio_key,
    audioMime: r.audio_mime,
    timeToStartMs: r.time_to_start_ms,
    answerLengthMs: r.answer_length_ms,
    endedByTimeout: r.ended_by_timeout,
  };
}

// ---------------------------------------------------------------------------
// Daily cap (A3)
// ---------------------------------------------------------------------------

export type CapState = { used: number; cap: number; remaining: number; exempt: boolean };

export async function capState(accountId: string, role: Role): Promise<CapState> {
  if (isStaff(role)) {
    return { used: 0, cap: env.dailyCap, remaining: env.dailyCap, exempt: true };
  }
  const rows = await rowsOf<{ n: number }[]>((s) => s`SELECT count(*)::int AS n FROM interviews
        WHERE owner_id = ${accountId} AND started_day = ${appDay()}::date AND status <> 'failed'
          AND retry_of_turn_id IS NULL`);
  const used = rows[0]?.n ?? 0;
  return {
    used,
    cap: env.dailyCap,
    remaining: Math.max(0, env.dailyCap - used),
    exempt: false,
  };
}

/** Retries left today. Retries don't use up the full-interview limit. */
export async function retryCapState(accountId: string, role: Role): Promise<CapState> {
  if (isStaff(role)) {
    return { used: 0, cap: env.dailyRetryCap, remaining: env.dailyRetryCap, exempt: true };
  }
  const rows = await rowsOf<{ n: number }[]>((s) => s`SELECT count(*)::int AS n FROM interviews
        WHERE owner_id = ${accountId} AND started_day = ${appDay()}::date AND status <> 'failed'
          AND retry_of_turn_id IS NOT NULL`);
  const used = rows[0]?.n ?? 0;
  return {
    used,
    cap: env.dailyRetryCap,
    remaining: Math.max(0, env.dailyRetryCap - used),
    exempt: false,
  };
}

// ---------------------------------------------------------------------------
// Create
// ---------------------------------------------------------------------------

/**
 * The interview row is created before the questions are planned, so that the
 * AI calls that plan them can be logged against it and so a planning failure
 * is saved as a failed interview rather than vanishing (and a failed interview
 * does not count toward the daily cap).
 */
export async function createInterviewShell(args: {
  accountId: string;
  targetRole: string | null;
  lengthKey: LengthKey;
  /** For a retry: the answer being retried. A retry is always one question. */
  retryOfTurnId?: string | null;
}): Promise<Interview> {
  const retryOf = args.retryOfTurnId ?? null;
  const planned = retryOf ? 1 : LENGTHS[args.lengthKey].questions;
  const rows = await rowsOf<InterviewRow[]>(
    (s) => s`INSERT INTO interviews (owner_id, target_role, length_key, planned_questions, started_day,
                                     retry_of_turn_id)
             VALUES (${args.accountId}, ${args.targetRole}, ${args.lengthKey}, ${planned},
                     ${appDay()}::date, ${retryOf})
             RETURNING *`,
  );
  return toInterview(rows[0]);
}

/** Stores the planned questions and opens the first turn. */
export async function startFirstTurn(
  interviewId: string,
  questions: string[],
): Promise<Turn> {
  await savePlan(interviewId, questions);
  return appendTurn({
    interviewId,
    idx: 0,
    kind: "main",
    mainNumber: 1,
    followupNumber: 0,
    questionText: questions[0],
  });
}

/** The planned main questions, stored so the interview cannot drift. */
async function savePlan(interviewId: string, questions: string[]): Promise<void> {
  await withDb(
    (s) => s`
      INSERT INTO interview_plans (interview_id, questions)
      VALUES (${interviewId}, ${JSON.stringify(questions)}::jsonb)
      ON CONFLICT (interview_id) DO UPDATE SET questions = EXCLUDED.questions
    `,
  );
}

export async function getPlan(interviewId: string): Promise<string[]> {
  const rows = await rowsOf<{ questions: string[] }[]>(
    (s) => s`SELECT questions FROM interview_plans WHERE interview_id = ${interviewId}`,
  );
  return rows[0]?.questions ?? [];
}

// ---------------------------------------------------------------------------
// Read
// ---------------------------------------------------------------------------

/**
 * P1: a user can only ever reach their own interview. Team and Instructor
 * accounts can reach any interview, including ones a user deleted (T1).
 */
export async function getInterviewFor(
  id: string,
  viewer: Viewer,
): Promise<Interview | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const rows = await rowsOf<InterviewRow[]>((s) => s`SELECT i.*, a.email AS owner_email, a.name AS owner_name
        FROM interviews i JOIN accounts a ON a.id = i.owner_id
        WHERE i.id = ${id}`);
  const row = rows[0];
  if (!row) return null;
  const interview = toInterview(row);

  if (isStaff(viewer.role)) return interview;
  if (interview.ownerId !== viewer.accountId) return null;
  if (interview.deletedByUser) return null;
  return interview;
}

export async function listTurns(interviewId: string): Promise<Turn[]> {
  const rows = await rowsOf<TurnRow[]>((s) => s`SELECT * FROM turns WHERE interview_id = ${interviewId} ORDER BY idx ASC`);
  return rows.map(toTurn);
}

export async function listMyInterviews(accountId: string): Promise<Interview[]> {
  const rows = await rowsOf<InterviewRow[]>((s) => s`SELECT i.*, a.email AS owner_email, a.name AS owner_name
        FROM interviews i JOIN accounts a ON a.id = i.owner_id
        WHERE i.owner_id = ${accountId} AND i.deleted_by_user = false
        ORDER BY i.started_at DESC`);
  return rows.map(toInterview);
}

// ---------------------------------------------------------------------------
// Write
// ---------------------------------------------------------------------------

export async function appendTurn(args: {
  interviewId: string;
  idx: number;
  kind: "main" | "followup";
  mainNumber: number;
  followupNumber: number;
  questionText: string;
}): Promise<Turn> {
  const rows = await rowsOf<TurnRow[]>((s) => s`INSERT INTO turns (interview_id, idx, kind, main_number, followup_number, question_text)
        VALUES (${args.interviewId}, ${args.idx}, ${args.kind}, ${args.mainNumber},
                ${args.followupNumber}, ${args.questionText})
        RETURNING *`);
  return toTurn(rows[0]);
}

export async function recordAnswerTiming(args: {
  turnId: string;
  liveTranscript: string;
  timeToStartMs: number | null;
  answerLengthMs: number | null;
  endedByTimeout: boolean;
}): Promise<void> {
  await withDb(
    (s) => s`
      UPDATE turns SET
        live_transcript   = ${args.liveTranscript},
        time_to_start_ms  = ${args.timeToStartMs},
        answer_length_ms  = ${args.answerLengthMs},
        ended_by_timeout  = ${args.endedByTimeout},
        answered_at       = COALESCE(answered_at, now())
      WHERE id = ${args.turnId}
    `,
  );
}

export async function recordTranscription(args: {
  turnId: string;
  transcript: string;
  source: string;
  status: Turn["transcriptionStatus"];
  audioKey: string | null;
  audioMime: string | null;
  audioBytes: number | null;
  wordTimings: unknown;
}): Promise<void> {
  await withDb(
    (s) => s`
      UPDATE turns SET
        answer_transcript    = ${args.transcript},
        transcript_source    = ${args.source},
        transcription_status = ${args.status},
        audio_key            = COALESCE(${args.audioKey}, audio_key),
        audio_mime           = COALESCE(${args.audioMime}, audio_mime),
        audio_bytes          = COALESCE(${args.audioBytes}, audio_bytes),
        word_timings         = ${JSON.stringify(args.wordTimings ?? null)}::jsonb
      WHERE id = ${args.turnId}
    `,
  );
}

export async function markEnded(args: {
  interviewId: string;
  status: InterviewStatus;
  failureReason?: string | null;
}): Promise<void> {
  await withDb(
    (s) => s`
      UPDATE interviews SET
        status         = ${args.status},
        failure_reason = ${args.failureReason ?? null},
        ended_at       = COALESCE(ended_at, now())
      WHERE id = ${args.interviewId}
    `,
  );
}

/**
 * H3: delete takes the interview out of the user's History and nothing else.
 * The team and the instructor still see it, marked as deleted by the user.
 */
export async function deleteForUser(interviewId: string, accountId: string): Promise<boolean> {
  const rows = await rowsOf<{ id: string }[]>(
    (s) => s`UPDATE interviews SET deleted_by_user = true, deleted_at = now()
             WHERE id = ${interviewId} AND owner_id = ${accountId} AND deleted_by_user = false
             RETURNING id`,
  );
  return rows.length > 0;
}

export async function saveRating(args: {
  interviewId: string;
  score: number;
  comment: string | null;
}): Promise<void> {
  await withDb(
    (s) => s`
      INSERT INTO report_ratings (interview_id, score, comment)
      VALUES (${args.interviewId}, ${args.score}, ${args.comment})
      ON CONFLICT (interview_id) DO UPDATE
        SET score = EXCLUDED.score, comment = EXCLUDED.comment, updated_at = now()
    `,
  );
}

export async function getRating(
  interviewId: string,
): Promise<{ score: number; comment: string | null } | null> {
  const rows = await rowsOf<{ score: number; comment: string | null }[]>(
    (s) => s`SELECT score, comment FROM report_ratings WHERE interview_id = ${interviewId}`,
  );
  return rows[0] ?? null;
}

export async function getTurnWithOwner(turnId: string): Promise<{
  turn: Turn;
  interviewId: string;
} | null> {
  if (!/^[0-9a-f-]{36}$/i.test(turnId)) return null;
  const rows = await rowsOf<TurnRow[]>((s) => s`SELECT * FROM turns WHERE id = ${turnId}`);
  const row = rows[0];
  if (!row) return null;
  return { turn: toTurn(row), interviewId: row.interview_id };
}

/**
 * The spec's rule for a closed tab is that the interview shows up as ended
 * early. Nothing server-side sees a tab close, so an interview left open and
 * untouched for long enough is closed here, when a list is next read.
 */
export async function closeStaleInterviews(accountId?: string): Promise<void> {
  if (accountId) {
    await withDb(
      (s) => s`
        UPDATE interviews SET status = 'ended_early', ended_at = now()
        WHERE owner_id = ${accountId} AND status = 'in_progress'
          AND started_at < now() - interval '45 minutes'
      `,
    );
    return;
  }
  await withDb(
    (s) => s`
      UPDATE interviews SET status = 'ended_early', ended_at = now()
      WHERE status = 'in_progress' AND started_at < now() - interval '45 minutes'
    `,
  );
}
