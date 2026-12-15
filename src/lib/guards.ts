import { redirect } from "next/navigation";
import { currentUser, type SessionUser } from "./auth";
import { isStaff } from "./roles";

/**
 * A1: nothing beyond the landing page works signed out.
 * A4: a first-time user must accept the recording notice before going further.
 */
export async function requireUser(): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) redirect("/");
  if (!user.noticeAccepted) redirect("/consent");
  return user;
}

/** A5: Team view is for Team and Instructor accounts only. */
export async function requireStaff(): Promise<SessionUser> {
  const user = await requireUser();
  if (!isStaff(user.role)) redirect("/history");
  return user;
}
