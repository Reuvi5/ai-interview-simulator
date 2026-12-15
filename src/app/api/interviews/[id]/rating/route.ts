import { fail, isResponse, json, loadInterview, requireOwner } from "@/lib/api";
import { saveRating } from "@/lib/interviews";

/** F5: the user rates the report from 1 to 5 and may add a comment. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await loadInterview(id);
  if (isResponse(ctx)) return ctx;
  const notOwner = requireOwner(ctx);
  if (notOwner) return notOwner;

  let body: { score?: unknown; comment?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail("That request could not be read.", 400);
  }

  const score = Number(body.score);
  if (!Number.isInteger(score) || score < 1 || score > 5) {
    return fail("Choose a rating from 1 to 5.", 400);
  }
  const raw = typeof body.comment === "string" ? body.comment.trim() : "";
  if (raw.length > 1000) return fail("Keep the comment under 1000 characters.", 400);

  await saveRating({ interviewId: id, score, comment: raw || null });
  return json({ ok: true });
}
