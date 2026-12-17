import { fail, isResponse, json, loadInterview, requireOwner } from "@/lib/api";
import { createInterviewShell, listTurns, retryCapState, startFirstTurn } from "@/lib/interviews";
import { resetDescription } from "@/lib/time";

/**
 * Starts a retry: one earlier question asked again on its own, with no
 * follow-ups. Its report compares the new answer with the original one.
 * No AI call is needed to start, since the question is already known.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await loadInterview(id);
  if (isResponse(ctx)) return ctx;
  const notOwner = requireOwner(ctx);
  if (notOwner) return notOwner;

  let body: { turnId?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail("That request could not be read.", 400);
  }

  const turn = (await listTurns(id)).find((t) => t.id === String(body.turnId ?? ""));
  if (!turn) return fail("That question was not found.", 404);
  if (turn.answeredAt === null) return fail("You can only retry a question you answered.", 400);

  const cap = await retryCapState(ctx.user.accountId);
  if (cap.remaining <= 0) {
    return fail(
      `You've used all ${cap.cap} retries for today. They reset at ${resetDescription()}.`,
      429,
      { capReached: true },
    );
  }

  const retry = await createInterviewShell({
    accountId: ctx.user.accountId,
    targetRole: ctx.interview.targetRole,
    lengthKey: ctx.interview.lengthKey,
    questions: 1,
    maxFollowups: 0,
    retryOfTurnId: turn.id,
  });
  await startFirstTurn(retry.id, [turn.questionText]);

  return json({ interviewId: retry.id });
}
