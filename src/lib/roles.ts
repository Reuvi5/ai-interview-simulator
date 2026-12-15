import { env } from "./env";

export type Role = "user" | "team" | "instructor";

/**
 * A5/A6: roles come from an environment variable list of email addresses, so
 * the team and instructor roster can change without a code change.
 */
export function roleForEmail(email: string | null | undefined): Role {
  const e = (email ?? "").trim().toLowerCase();
  if (!e) return "user";
  if (env.instructorEmails.includes(e)) return "instructor";
  if (env.teamEmails.includes(e)) return "team";
  return "user";
}

/** Team and Instructor accounts see Team view and skip the daily cap. */
export function isStaff(role: Role): boolean {
  return role === "team" || role === "instructor";
}

export function roleLabel(role: Role): string {
  if (role === "instructor") return "Instructor";
  if (role === "team") return "Team";
  return "User";
}
