import { NextResponse } from "next/server";
import { AiError } from "./ai";
import { currentUser, type SessionUser } from "./auth";
import { getInterviewFor } from "./interviews";
import type { Interview } from "./types";

export function json(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status });
}

export function fail(message: string, status = 400, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

/** Turns an AI failure into words a person can act on. */
export function aiFailureMessage(e: unknown): { message: string; status: number } {
  if (e instanceof AiError) {
    switch (e.kind) {
      case "budget":
        return { message: e.message, status: 503 };
      case "config":
        return {
          message:
            "The AI service is not configured on this deployment, so the interview cannot run. The site owner needs to check the API key.",
          status: 503,
        };
      case "rate_limit":
        return {
          message: "The AI service is busy right now. Please wait a moment and try again.",
          status: 503,
        };
      case "timeout":
        return {
          message: "The AI service did not respond in time. Please try again.",
          status: 504,
        };
      default:
        return {
          message: "The AI service returned an error. Please try again.",
          status: 503,
        };
    }
  }
  return { message: "Something went wrong on our side. Please try again.", status: 500 };
}

export type AuthedInterview = { user: SessionUser; interview: Interview };

/**
 * Loads an interview for a request, enforcing that a user can only ever reach
 * their own (P1). Team and Instructor accounts may read any interview.
 */
export async function loadInterview(
  id: string,
): Promise<AuthedInterview | NextResponse> {
  const user = await currentUser();
  if (!user) return fail("You are not signed in.", 401);
  if (!user.noticeAccepted) return fail("You have not accepted the recording notice.", 403);

  const interview = await getInterviewFor(id, {
    accountId: user.accountId,
    email: user.email,
    role: user.role,
  });
  if (!interview) return fail("That interview was not found.", 404);
  return { user, interview };
}

export function isResponse(x: unknown): x is NextResponse {
  return x instanceof NextResponse;
}

/** Only the owner may change an interview, even for staff accounts. */
export function requireOwner(
  ctx: AuthedInterview,
): NextResponse | null {
  if (ctx.interview.ownerId !== ctx.user.accountId) {
    return fail("Only the person who ran this interview can change it.", 403);
  }
  return null;
}
