import { analyze, type Analysis } from "./analyzer";
import { PROMPT_VERSION } from "./ai";
import { rowsOf, withDb } from "./db";
import { env } from "./env";
import { getRating, listTurns } from "./interviews";
import {
  turnLabel,
  type AnswerFeedbackRow,
  type Interview,
  type ReportPayload,
  type ReportRow,
  type RetryOf,
  type Turn,
} from "./types";

type ReportDbRow = {
  id: string;
  interview_id: string;
  status: string;
  prompt_version: string | null;
  model: string | null;
  fixes: { text: string; answerLabel: string | null }[] | null;
  score?: number | null;
  summary?: string | null;
  strengths?: { text: string; answerLabel: string | null }[] | null;
  rephrase?: ReportRow["rephrase"];
  comparison?: ReportRow["comparison"];
  practice_plan?: ReportRow["practicePlan"] | null;
  error: string | null;
  attempts: number;
  ready_at: string | null;
};

function toReport(r: ReportDbRow): ReportRow {
  return {
    id: r.id,
    interviewId: r.interview_id,
    status: r.status as ReportRow["status"],
    promptVersion: r.prompt_version,
    model: r.model,
    fixes: r.fixes ?? [],
    score: r.score ?? null,
    summary: r.summary ?? null,
    strengths: r.strengths ?? [],
    rephrase: r.rephrase ?? null,
    comparison: r.comparison ?? null,
    practicePlan: r.practice_plan ?? [],
    error: r.error,
    attempts: r.attempts,
    readyAt: r.ready_at ? new Date(r.ready_at).toISOString() : null,
  };
}

export async function getReportRow(interviewId: string): Promise<ReportRow | null> {
  const rows = await rowsOf<ReportDbRow[]>((s) => s`SELECT * FROM reports WHERE interview_id = ${interviewId}`);
  return rows[0] ? toReport(rows[0]) : null;
}

/** Creates the pending report row the Report screen polls against. */
export async function openReport(interviewId: string): Promise<ReportRow> {
  const rows = await rowsOf<ReportDbRow[]>((s) => s`INSERT INTO reports (interview_id, status, prompt_version, model)
        VALUES (${interviewId}, 'pending', ${PROMPT_VERSION}, ${env.chatModel})
        ON CONFLICT (interview_id) DO UPDATE SET status = 'pending', error = NULL
        RETURNING *`);
  return toReport(rows[0]);
}

type FeedbackDbRow = {
  turn_id: string
  note: string
  quote: string | null
  filler_count: number | null
  filler_per_min: string | number | null
  filler_flagged: boolean
  filler_examples: { phrase: string
  context: string }[] | null
  answer_length_ms: number | null
  length_flagged: boolean
  rambling: boolean
  rambling_quote: string | null
  time_to_start_ms: number | null
  start_flagged: boolean;
  tips?: string[] | null;
  star?: AnswerFeedbackRow["star"];
};

export async function getAnswerFeedback(reportId: string): Promise<AnswerFeedbackRow[]> {
  const rows = await rowsOf<FeedbackDbRow[]>((s) => s`SELECT af.*, t.idx FROM answer_feedback af
        JOIN turns t ON t.id = af.turn_id
        WHERE af.report_id = ${reportId}
        ORDER BY t.idx ASC`);
  return rows.map(toFeedback);
}

/** The original answer a retry is compared against, with its feedback if it has any. */
async function getRetryOf(turnId: string): Promise<RetryOf | null> {
  const owner = await rowsOf<{ interview_id: string }[]>(
    (s) => s`SELECT interview_id FROM turns WHERE id = ${turnId}`,
  );
  const interviewId = owner[0]?.interview_id;
  if (!interviewId) return null;
  const turn = (await listTurns(interviewId)).find((t) => t.id === turnId);
  if (!turn) return null;
  const feedback = await rowsOf<FeedbackDbRow[]>(
    (s) => s`SELECT * FROM answer_feedback WHERE turn_id = ${turnId} LIMIT 1`,
  );
  return {
    interviewId,
    turnId,
    question: turn.questionText,
    transcript: (turn.answerTranscript ?? turn.liveTranscript ?? "").trim(),
    answerLengthMs: turn.answerLengthMs,
    timeToStartMs: turn.timeToStartMs,
    feedback: feedback[0] ? toFeedback(feedback[0]) : null,
  };
}

function toFeedback(r: FeedbackDbRow): AnswerFeedbackRow {
  return {
    turnId: r.turn_id,
    note: r.note,
    quote: r.quote,
    fillerCount: r.filler_count,
    fillerPerMin: r.filler_per_min === null ? null : Number(r.filler_per_min),
    fillerFlagged: r.filler_flagged,
    fillerExamples: r.filler_examples,
    answerLengthMs: r.answer_length_ms,
    lengthFlagged: r.length_flagged,
    rambling: r.rambling,
    ramblingQuote: r.rambling_quote,
    timeToStartMs: r.time_to_start_ms,
    startFlagged: r.start_flagged,
    tips: r.tips ?? [],
    star: r.star ?? null,
  };
}

/** Answers that actually have something to review. */
export function answeredTurns(turns: Turn[]): Turn[] {
  return turns.filter(
    (t) => t.answeredAt !== null && (t.answerTranscript ?? t.liveTranscript ?? "").trim().length > 0,
  );
}

/**
 * Transcription runs in the background while the interview continues, so the
 * report waits briefly for any answer still being transcribed. If one does not
 * arrive, the live transcript is used and labeled as such rather than holding
 * the whole report up.
 */
async function settleTranscripts(interviewId: string, budgetMs = 12_000): Promise<Turn[]> {
  const deadline = Date.now() + budgetMs;
  let turns = await listTurns(interviewId);

  while (Date.now() < deadline) {
    const pending = turns.filter(
      (t) => t.answeredAt !== null && t.transcriptionStatus === "pending",
    );
    if (pending.length === 0) break;
    await new Promise((r) => setTimeout(r, 1200));
    turns = await listTurns(interviewId);
  }

  for (const t of turns) {
    if (t.answeredAt !== null && t.transcriptionStatus === "pending") {
      const fallback = (t.liveTranscript ?? "").trim();
      await withDb(
        (s) => s`
          UPDATE turns SET
            answer_transcript    = ${fallback},
            transcript_source    = 'live',
            transcription_status = ${fallback ? "done" : "empty"}
          WHERE id = ${t.id}
        `,
      );
    }
  }

  return listTurns(interviewId);
}

export async function generateReport(interview: Interview): Promise<ReportRow> {
  const report = await openReport(interview.id);
  await withDb((s) => s`UPDATE reports SET attempts = attempts + 1 WHERE id = ${report.id}`);

  try {
    const turns = await settleTranscripts(interview.id);
    const usable = answeredTurns(turns);

    if (usable.length === 0) {
      await withDb(
        (s) => s`
          UPDATE reports SET status = 'ready', fixes = '[]'::jsonb, error = NULL,
                             score = NULL, summary = NULL, strengths = '[]'::jsonb, rephrase = NULL,
                             comparison = NULL,
                             ready_at = now(), prompt_version = ${PROMPT_VERSION},
                             model = ${env.chatModel}
          WHERE id = ${report.id}
        `,
      );
      return (await getReportRow(interview.id))!;
    }

    const previous = interview.retryOfTurnId ? await getRetryOf(interview.retryOfTurnId) : null;

    const analysis: Analysis = await analyze({
      interviewId: interview.id,
      targetRole: interview.targetRole,
      turns: usable.map((t) => ({
        id: t.id,
        label: turnLabel(t),
        isFollowUp: t.kind === "followup",
        question: t.questionText,
        transcript: (t.answerTranscript ?? t.liveTranscript ?? "").trim(),
        answerLengthMs: t.answerLengthMs,
        timeToStartMs: t.timeToStartMs,
      })),
      // A retry is one answer, so it gets a focused report rather than three fixes.
      // Short custom interviews may have fewer than three answers to draw fixes from.
      requireThreeFixes:
        interview.status === "completed" && !interview.retryOfTurnId && usable.length >= 3,
      previous:
        previous && previous.transcript
          ? {
              question: previous.question,
              transcript: previous.transcript,
              answerLengthMs: previous.answerLengthMs,
              timeToStartMs: previous.timeToStartMs,
            }
          : null,
    });

    await withDb((s) => s`DELETE FROM answer_feedback WHERE report_id = ${report.id}`);

    for (const a of analysis.answers) {
      await withDb(
        (s) => s`
          INSERT INTO answer_feedback (report_id, turn_id, note, quote, filler_count,
            filler_per_min, filler_flagged, filler_examples, answer_length_ms, length_flagged,
            rambling, rambling_quote, time_to_start_ms, start_flagged, tips, star)
          VALUES (${report.id}, ${a.turnId}, ${a.note}, ${a.quote}, ${a.fillerCount},
            ${a.fillerPerMin}, ${a.fillerFlagged}, ${JSON.stringify(a.fillerHits.slice(0, 12))}::jsonb,
            ${a.answerLengthMs}, ${a.lengthFlagged}, ${a.rambling}, ${a.ramblingQuote},
            ${a.timeToStartMs}, ${a.startFlagged}, ${JSON.stringify(a.tips)}::jsonb,
            ${a.star ? JSON.stringify(a.star) : null}::jsonb)
        `,
      );
    }

    await withDb(
      (s) => s`
        UPDATE reports SET status = 'ready', error = NULL, ready_at = now(),
                           fixes = ${JSON.stringify(analysis.fixes)}::jsonb,
                           score = ${analysis.score}, summary = ${analysis.summary || null},
                           strengths = ${JSON.stringify(analysis.strengths)}::jsonb,
                           rephrase = ${analysis.rephrase ? JSON.stringify(analysis.rephrase) : null}::jsonb,
                           comparison = ${analysis.comparison ? JSON.stringify(analysis.comparison) : null}::jsonb,
                           practice_plan = ${JSON.stringify(analysis.practicePlan)}::jsonb,
                           prompt_version = ${PROMPT_VERSION}, model = ${env.chatModel}
        WHERE id = ${report.id}
      `,
    );

    return (await getReportRow(interview.id))!;
  } catch (e) {
    const message = (e as Error).message || "The report could not be produced";
    await withDb(
      (s) => s`UPDATE reports SET status = 'failed', error = ${message} WHERE id = ${report.id}`,
    );
    return (await getReportRow(interview.id))!;
  }
}

/**
 * Takes the right to generate this report, so a page that is open twice does
 * not pay for the same report twice. A claim older than 90 seconds is treated
 * as abandoned.
 */
export async function claimGeneration(interviewId: string): Promise<boolean> {
  const rows = await rowsOf<{ id: string }[]>(
    (s) => s`
      UPDATE reports SET generating_at = now()
      WHERE interview_id = ${interviewId}
        AND status <> 'ready'
        AND (generating_at IS NULL OR generating_at < now() - interval '90 seconds')
      RETURNING id
    `,
  );
  return rows.length > 0;
}

export async function reportPayload(id: string): Promise<ReportPayload> {
  const [report, turns, rating] = await Promise.all([
    getReportRow(id),
    listTurns(id),
    getRating(id),
  ]);
  const answers = report ? await getAnswerFeedback(report.id) : [];
  const retryRow = await rowsOf<{ retry_of_turn_id: string | null }[]>(
    (s) => s`SELECT retry_of_turn_id FROM interviews WHERE id = ${id}`,
  );
  const retryOfTurnId = retryRow[0]?.retry_of_turn_id ?? null;
  const retryOf = retryOfTurnId ? await getRetryOf(retryOfTurnId) : null;

  return {
    report,
    retryOf,
    rating,
    answers,
    turns: turns.map((t) => ({
      id: t.id,
      label: turnLabel(t),
      kind: t.kind,
      mainNumber: t.mainNumber,
      followupNumber: t.followupNumber,
      question: t.questionText,
      transcript: (t.answerTranscript ?? t.liveTranscript ?? "").trim(),
      transcriptSource: t.transcriptSource,
      transcriptionStatus: t.transcriptionStatus,
      hasAudio: Boolean(t.audioKey),
      answered: t.answeredAt !== null,
    })),
  };
}
