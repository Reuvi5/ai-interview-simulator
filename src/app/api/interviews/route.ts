import { assertWithinBudget, retryOnce } from "@/lib/ai";
import { aiFailureMessage, fail, json } from "@/lib/api";
import { currentUser } from "@/lib/auth";
import {
  capState,
  createInterviewShell,
  markEnded,
  startFirstTurn,
} from "@/lib/interviews";
import { planQuestions } from "@/lib/interviewer";
import { resetDescription } from "@/lib/time";
import {
  DEFAULT_FOLLOWUPS,
  isPreset,
  LENGTHS,
  MAX_FOLLOWUPS,
  MAX_QUESTIONS,
  MIN_QUESTIONS,
  type LengthKey,
} from "@/lib/types";

export const maxDuration = 45;

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return fail("You are not signed in.", 401);
  if (!user.noticeAccepted) return fail("You have not accepted the recording notice.", 403);

  let body: { targetRole?: unknown; length?: unknown; questions?: unknown; followUps?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail("That request could not be read.", 400);
  }

  const lengthKey = String(body.length ?? "") as LengthKey;
  let questionCount: number;
  let maxFollowups: number;
  if (isPreset(lengthKey)) {
    questionCount = LENGTHS[lengthKey].questions;
    maxFollowups = LENGTHS[lengthKey].followUps;
  } else if (lengthKey === "custom") {
    questionCount = Number(body.questions);
    maxFollowups = body.followUps === undefined ? DEFAULT_FOLLOWUPS : Number(body.followUps);
    if (
      !Number.isInteger(questionCount) ||
      questionCount < MIN_QUESTIONS ||
      questionCount > MAX_QUESTIONS
    ) {
      return fail(`Choose between ${MIN_QUESTIONS} and ${MAX_QUESTIONS} questions.`, 400);
    }
    if (!Number.isInteger(maxFollowups) || maxFollowups < 0 || maxFollowups > MAX_FOLLOWUPS) {
      return fail(`Choose between 0 and ${MAX_FOLLOWUPS} follow-ups per question.`, 400);
    }
  } else {
    return fail("Choose a length for the interview.", 400);
  }

  const rawRole = typeof body.targetRole === "string" ? body.targetRole.trim() : "";
  // Up to 80 typed characters, plus the field and level picked from the dropdowns.
  if (rawRole.length > 160) {
    return fail("Keep the job description under 80 characters.", 400);
  }
  const targetRole = rawRole.length > 0 ? rawRole : null;

  // A3: the daily cap, checked before anything is created or spent.
  const cap = await capState(user.accountId);
  if (cap.remaining <= 0) {
    return fail(
      `You have started ${cap.used} of ${cap.cap} interviews today. The limit resets at ${resetDescription()}.`,
      429,
      { capReached: true, resetsAt: resetDescription() },
    );
  }

  let interviewId: string | null = null;
  try {
    await assertWithinBudget();

    const interview = await createInterviewShell({
      accountId: user.accountId,
      targetRole,
      lengthKey,
      questions: questionCount,
      maxFollowups,
    });
    interviewId = interview.id;

    const questions = await retryOnce(() =>
      planQuestions({
        interviewId: interview.id,
        targetRole,
        count: questionCount,
      }),
    );
    const firstTurn = await startFirstTurn(interview.id, questions);

    return json({
      interviewId: interview.id,
      turn: {
        id: firstTurn.id,
        text: firstTurn.questionText,
        mainNumber: 1,
        followupNumber: 0,
        plannedQuestions: interview.plannedQuestions,
      },
    });
  } catch (e) {
    const { message, status } = aiFailureMessage(e);
    if (interviewId) {
      // The spec's rule: a failure is reported as a failure and saved as one.
      // A failed interview does not count toward the daily cap.
      await markEnded({
        interviewId,
        status: "failed",
        failureReason: `Could not plan the questions. ${message}`,
      });
    }
    return fail(message, status, { interviewId });
  }
}
