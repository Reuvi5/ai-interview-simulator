import { rowsOf } from "./db";
import { closeStaleInterviews } from "./interviews";
import type { Interview, InterviewStatus, LengthKey } from "./types";

export type TeamRow = Omit<Interview, "ownerEmail" | "ownerName"> & {
  ownerEmail: string;
  ownerName: string | null;
  rating: number | null;
  costUsd: number;
  answers: number;
  reportStatus: string | null;
};

export type TeamSummary = {
  started: number;
  completed: number;
  endedEarly: number;
  failed: number;
  inProgress: number;
  ratedCount: number;
  averageRating: number | null;
  averageCostUsd: number | null;
  totalCostUsd: number;
};

/**
 * T3: interviews started, completed and failed, the average report rating and
 * the average AI cost per interview.
 *
 * "Ended early" and "in progress" are reported too. The spec's own summary
 * leaves them out, which is why the numbers in its mock-up cannot be
 * reconciled: 42 started against 35 completed and 3 failed.
 */
export async function teamSummary(): Promise<TeamSummary> {
  await closeStaleInterviews();
  const rows = await rowsOf<
    {
      started: number;
      completed: number;
      ended_early: number;
      failed: number;
      in_progress: number;
      rated_count: number;
      average_rating: number | null;
      total_cost: number;
    }[]
  >(
    (s) => s`
      SELECT
        count(*)::int                                                      AS started,
        count(*) FILTER (WHERE i.status = 'completed')::int                AS completed,
        count(*) FILTER (WHERE i.status = 'ended_early')::int              AS ended_early,
        count(*) FILTER (WHERE i.status = 'failed')::int                   AS failed,
        count(*) FILTER (WHERE i.status = 'in_progress')::int              AS in_progress,
        (SELECT count(*)::int FROM report_ratings)                         AS rated_count,
        (SELECT avg(score)::float8 FROM report_ratings)                    AS average_rating,
        COALESCE((SELECT sum(cost_usd)::float8 FROM ai_calls), 0)          AS total_cost
      FROM interviews i
    `,
  );
  const r = rows[0];
  const started = r?.started ?? 0;
  return {
    started,
    completed: r?.completed ?? 0,
    endedEarly: r?.ended_early ?? 0,
    failed: r?.failed ?? 0,
    inProgress: r?.in_progress ?? 0,
    ratedCount: r?.rated_count ?? 0,
    averageRating: r?.average_rating ?? null,
    averageCostUsd: started > 0 ? (r?.total_cost ?? 0) / started : null,
    totalCostUsd: r?.total_cost ?? 0,
  };
}

/** T1: every user's interviews, including the ones they deleted. */
export async function listAllInterviews(): Promise<TeamRow[]> {
  await closeStaleInterviews();
  const rows = await rowsOf<
    {
      id: string;
      owner_id: string;
      owner_email: string;
      owner_name: string | null;
      target_role: string | null;
      length_key: string;
      planned_questions: number;
      status: string;
      failure_reason: string | null;
      started_at: string;
      ended_at: string | null;
      deleted_by_user: boolean;
      retry_of_turn_id?: string | null;
      rating: number | null;
      cost_usd: number;
      answers: number;
      report_status: string | null;
    }[]
  >(
    (s) => s`
      SELECT i.*, a.email AS owner_email, a.name AS owner_name,
             rr.score AS rating,
             COALESCE(c.cost, 0)::float8 AS cost_usd,
             COALESCE(t.answers, 0)::int AS answers,
             rep.status AS report_status
      FROM interviews i
      JOIN accounts a ON a.id = i.owner_id
      LEFT JOIN report_ratings rr ON rr.interview_id = i.id
      LEFT JOIN reports rep ON rep.interview_id = i.id
      LEFT JOIN (SELECT interview_id, sum(cost_usd) AS cost FROM ai_calls GROUP BY interview_id) c
             ON c.interview_id = i.id
      LEFT JOIN (SELECT interview_id, count(*) AS answers FROM turns
                 WHERE answered_at IS NOT NULL GROUP BY interview_id) t
             ON t.interview_id = i.id
      ORDER BY i.started_at DESC
      LIMIT 500
    `,
  );

  return rows.map((r) => ({
    id: r.id,
    ownerId: r.owner_id,
    ownerEmail: r.owner_email,
    ownerName: r.owner_name,
    targetRole: r.target_role,
    lengthKey: r.length_key as LengthKey,
    plannedQuestions: r.planned_questions,
    status: r.status as InterviewStatus,
    failureReason: r.failure_reason,
    startedAt: new Date(r.started_at).toISOString(),
    endedAt: r.ended_at ? new Date(r.ended_at).toISOString() : null,
    deletedByUser: r.deleted_by_user,
    retryOfTurnId: r.retry_of_turn_id ?? null,
    rating: r.rating,
    costUsd: r.cost_usd,
    answers: r.answers,
    reportStatus: r.report_status,
  }));
}

export type AiCall = {
  id: string;
  step: string;
  promptVersion: string | null;
  model: string;
  input: string | null;
  output: string | null;
  responseMs: number | null;
  costUsd: number;
  error: string | null;
  createdAt: string;
};

export async function listAiCalls(interviewId: string): Promise<AiCall[]> {
  const rows = await rowsOf<
    {
      id: string;
      step: string;
      prompt_version: string | null;
      model: string;
      input: string | null;
      output: string | null;
      response_ms: number | null;
      cost_usd: number;
      error: string | null;
      created_at: string;
    }[]
  >(
    (s) => s`
      SELECT id, step, prompt_version, model, input, output, response_ms,
             cost_usd::float8 AS cost_usd, error, created_at
      FROM ai_calls WHERE interview_id = ${interviewId} ORDER BY created_at ASC
    `,
  );
  return rows.map((r) => ({
    id: r.id,
    step: r.step,
    promptVersion: r.prompt_version,
    model: r.model,
    input: r.input,
    output: r.output,
    responseMs: r.response_ms,
    costUsd: r.cost_usd,
    error: r.error,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

/**
 * T2/D2: everything needed to re-run the analyzer offline with a new prompt
 * and compare the result with the report that was produced at the time.
 * Audio is excluded, as the spec requires.
 */
export async function exportEverything(): Promise<unknown> {
  const [interviews, turns, reports, feedback, ratings, calls] = await Promise.all([
    rowsOf<Record<string, unknown>[]>(
      (s) => s`SELECT i.*, a.email AS owner_email, a.name AS owner_name
               FROM interviews i JOIN accounts a ON a.id = i.owner_id
               ORDER BY i.started_at`,
    ),
    rowsOf<Record<string, unknown>[]>(
      (s) => s`SELECT id, interview_id, idx, kind, main_number, followup_number, question_text,
                      asked_at, answered_at, live_transcript, answer_transcript, transcript_source,
                      transcription_status, time_to_start_ms, answer_length_ms, ended_by_timeout,
                      word_timings, audio_mime, audio_bytes
               FROM turns ORDER BY interview_id, idx`,
    ),
    rowsOf<Record<string, unknown>[]>((s) => s`SELECT * FROM reports ORDER BY created_at`),
    rowsOf<Record<string, unknown>[]>((s) => s`SELECT * FROM answer_feedback`),
    rowsOf<Record<string, unknown>[]>((s) => s`SELECT * FROM report_ratings`),
    rowsOf<Record<string, unknown>[]>((s) => s`SELECT * FROM ai_calls ORDER BY created_at`),
  ]);

  return {
    exportedAt: new Date().toISOString(),
    note: "Audio is not included, as required by T2. Every prompt, model and prompt version used is in aiCalls, so the analyzer can be re-run offline and compared with the stored report.",
    counts: {
      interviews: interviews.length,
      turns: turns.length,
      reports: reports.length,
      answerFeedback: feedback.length,
      reportRatings: ratings.length,
      aiCalls: calls.length,
    },
    interviews,
    turns,
    reports,
    answerFeedback: feedback,
    reportRatings: ratings,
    aiCalls: calls,
  };
}
