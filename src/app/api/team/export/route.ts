import { fail } from "@/lib/api";
import { currentUser } from "@/lib/auth";
import { isStaff } from "@/lib/roles";
import { exportEverything } from "@/lib/team";

export const maxDuration = 60;

/** T2: one button exports all interviews, without audio, as a file. */
export async function GET() {
  const user = await currentUser();
  if (!user) return fail("You are not signed in.", 401);
  if (!isStaff(user.role)) return fail("Team view is for team and instructor accounts.", 403);

  const data = await exportEverything();
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");

  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="interviews-${stamp}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
