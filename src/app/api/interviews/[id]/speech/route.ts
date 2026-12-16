import { assertWithinBudget, retryOnce, speak } from "@/lib/ai";
import { aiFailureMessage, fail, isResponse, loadInterview, requireOwner } from "@/lib/api";
import { listTurns } from "@/lib/interviews";

export const maxDuration = 30;

/** I1: the interviewer speaks each question aloud. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await loadInterview(id);
  if (isResponse(ctx)) return ctx;
  // Only the person being interviewed needs the spoken question, and speaking
  // costs money, so nobody else can trigger it.
  const notOwner = requireOwner(ctx);
  if (notOwner) return notOwner;

  const turnId = new URL(request.url).searchParams.get("turnId") ?? "";
  const turn = (await listTurns(id)).find((t) => t.id === turnId);
  if (!turn) return fail("That question was not found.", 404);

  try {
    await assertWithinBudget();
    const { stream } = await retryOnce(() =>
      speak({
        step: turn.kind === "main" ? "speak_question" : "speak_follow_up",
        interviewId: id,
        turnId: turn.id,
        text: turn.questionText,
      }),
    );
    // Streamed, so the browser starts playing while the rest is still coming.
    return new Response(stream, {
      headers: {
        "Content-Type": "audio/mpeg",
        // Private to this viewer, but cached so replaying a question is free.
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (e) {
    const { message, status } = aiFailureMessage(e);
    return fail(message, status, { fallbackToBrowserVoice: true });
  }
}
