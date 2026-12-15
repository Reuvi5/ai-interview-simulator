import { fail, isResponse, json, loadInterview, requireOwner } from "@/lib/api";
import { listTurns, markEnded } from "@/lib/interviews";
import { answeredTurns, getReportRow, openReport } from "@/lib/reports";

/** I7: the user may end the interview at any point and still get a report. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await loadInterview(id);
  if (isResponse(ctx)) return ctx;
  const notOwner = requireOwner(ctx);
  if (notOwner) return notOwner;

  const turns = await listTurns(id);
  const answers = answeredTurns(turns).length;

  if (ctx.interview.status === "in_progress") {
    await markEnded({ interviewId: id, status: "ended_early" });
  }
  const existing = await getReportRow(id);
  if (ctx.interview.status !== "failed" && existing?.status !== "ready") {
    await openReport(id);
  }

  return json({ ok: true, answers });
}
