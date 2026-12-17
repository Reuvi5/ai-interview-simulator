import { assertWithinBudget, retryOnce } from "@/lib/ai";
import { aiFailureMessage, fail, isResponse, json, loadInterview, requireOwner } from "@/lib/api";
import { withDb } from "@/lib/db";
import {
  appendTurn,
  getPlan,
  listTurns,
  markEnded,
  recordAnswerTiming,
} from "@/lib/interviews";
import { nextMove } from "@/lib/interviewer";
import { openReport } from "@/lib/reports";

export const maxDuration = 45;

/**
 * Closes one answer and produces whatever the interviewer says next.
 *
 * I3: one or two follow-ups per main question, each referring to something the
 * candidate said. I7: the interview ends when the questions run out.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await loadInterview(id);
  if (isResponse(ctx)) return ctx;
  const notOwner = requireOwner(ctx);
  if (notOwner) return notOwner;

  const { interview } = ctx;
  if (interview.status !== "in_progress") {
    return fail("That interview has already finished.", 409, { status: interview.status });
  }

  let body: {
    turnId?: unknown;
    liveTranscript?: unknown;
    timeToStartMs?: unknown;
    answerLengthMs?: unknown;
    endedByTimeout?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return fail("That request could not be read.", 400);
  }

  const turnId = String(body.turnId ?? "");
  const liveTranscript = typeof body.liveTranscript === "string" ? body.liveTranscript.trim() : "";
  const timeToStartMs = numberOrNull(body.timeToStartMs);
  const answerLengthMs = numberOrNull(body.answerLengthMs);
  const endedByTimeout = body.endedByTimeout === true;

  let turns = await listTurns(id);
  const turn = turns.find((t) => t.id === turnId);
  if (!turn) return fail("That answer was not found.", 404);
  if (turn.idx !== turns.length - 1) {
    return fail("That answer has already been submitted.", 409);
  }

  await recordAnswerTiming({ turnId: turn.id, liveTranscript, timeToStartMs, answerLengthMs, endedByTimeout });

  // The audio request may already have produced a better transcript.
  turns = await listTurns(id);
  const current = turns.find((t) => t.id === turn.id)!;
  const transcript = (current.answerTranscript ?? "").trim() || liveTranscript;

  if (!transcript) {
    // Never move on with an empty answer. Reopen the same question.
    await withDb(
      (s) => s`
        UPDATE turns SET answered_at = NULL, live_transcript = NULL,
                         time_to_start_ms = NULL, answer_length_ms = NULL
        WHERE id = ${current.id}
      `,
    );
    return json({
      action: "retry_answer",
      reason: current.transcriptionStatus === "failed" ? "transcription_failed" : "empty",
    });
  }

  // A retry is a single answer with no follow-ups, so it ends here.
  if (interview.retryOfTurnId) {
    await markEnded({ interviewId: id, status: "completed" });
    await openReport(id);
    return json({ action: "finished" });
  }

  const block = turns.filter((t) => t.mainNumber === current.mainNumber);
  const followUpsAsked = block.filter((t) => t.kind === "followup").length;
  const exchanges = block
    .filter((t) => ((t.answerTranscript ?? t.liveTranscript ?? "").trim().length > 0) || t.id === current.id)
    .map((t) => ({
      question: t.questionText,
      answer:
        t.id === current.id
          ? transcript
          : (t.answerTranscript ?? t.liveTranscript ?? "").trim(),
    }));

  try {
    await assertWithinBudget();
    const move = await retryOnce(() =>
      nextMove({
        interviewId: id,
        turnId: current.id,
        targetRole: interview.targetRole,
        mainQuestion: block[0]?.questionText ?? current.questionText,
        exchanges,
        followUpsAsked,
        maxFollowups: interview.maxFollowups,
      }),
    );

    if (move.action === "follow_up") {
      const next = await appendTurn({
        interviewId: id,
        idx: turns.length,
        kind: "followup",
        mainNumber: current.mainNumber,
        followupNumber: followUpsAsked + 1,
        questionText: move.question,
      });
      return json({
        action: "question",
        turn: {
          id: next.id,
          text: next.questionText,
          kind: "followup",
          mainNumber: next.mainNumber,
          followupNumber: next.followupNumber,
        },
      });
    }

    if (current.mainNumber < interview.plannedQuestions) {
      const plan = await getPlan(id);
      const text = plan[current.mainNumber];
      if (!text) throw new Error("The question plan for this interview is missing");
      const next = await appendTurn({
        interviewId: id,
        idx: turns.length,
        kind: "main",
        mainNumber: current.mainNumber + 1,
        followupNumber: 0,
        questionText: text,
      });
      return json({
        action: "question",
        turn: {
          id: next.id,
          text: next.questionText,
          kind: "main",
          mainNumber: next.mainNumber,
          followupNumber: 0,
        },
      });
    }

    await markEnded({ interviewId: id, status: "completed" });
    await openReport(id);
    return json({ action: "finished" });
  } catch (e) {
    const { message, status } = aiFailureMessage(e);
    // Retried once already. Save the interview as failed with what was captured.
    await markEnded({
      interviewId: id,
      status: "failed",
      failureReason: `The interviewer could not continue. ${message}`,
    });
    return fail(message, status, { interviewFailed: true });
  }
}

function numberOrNull(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}
