import { fail, isResponse, json, loadInterview } from "@/lib/api";
import { getInterviewFor } from "@/lib/interviews";
import {
  claimGeneration,
  generateReport,
  getReportRow,
  openReport,
  reportPayload as payload,
} from "@/lib/reports";

// F1: the report must appear within 60 seconds of the interview ending.
export const maxDuration = 60;

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await loadInterview(id);
  if (isResponse(ctx)) return ctx;
  return json(await payload(id));
}

/** Produces the report, or returns it if it is already there. */
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await loadInterview(id);
  if (isResponse(ctx)) return ctx;
  if (ctx.interview.status === "in_progress") {
    return fail("That interview has not finished yet.", 409);
  }

  const existing = await getReportRow(id);
  if (existing?.status === "ready") return json(await payload(id));

  await openReport(id);
  if (!(await claimGeneration(id))) {
    // Another request is already producing it. The page keeps polling.
    return json(await payload(id));
  }

  const fresh = await getInterviewFor(id, {
    accountId: ctx.user.accountId,
    email: ctx.user.email,
    role: ctx.user.role,
  });
  if (!fresh) return fail("That interview was not found.", 404);

  await generateReport(fresh);
  return json(await payload(id));
}
