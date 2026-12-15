"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { auth, signIn, signOut } from "@/lib/auth";
import { withDb } from "@/lib/db";
import { deleteForUser } from "@/lib/interviews";
import { currentUser } from "@/lib/auth";

export async function startGoogleSignIn(): Promise<void> {
  await signIn("google", { redirectTo: "/new" });
}

export async function endSession(): Promise<void> {
  await signOut({ redirectTo: "/" });
}

/** A4: records that this account accepted the recording notice. */
export async function acceptNotice(): Promise<void> {
  const session = await auth();
  const email = session?.user?.email?.toLowerCase();
  if (!email) redirect("/");
  await withDb(
    (s) => s`
      UPDATE accounts SET notice_accepted_at = COALESCE(notice_accepted_at, now())
      WHERE email = ${email}
    `,
  );
  redirect("/new");
}

/** H3: removes an interview from this user's History and nothing more. */
export async function deleteInterview(formData: FormData): Promise<void> {
  const user = await currentUser();
  if (!user) redirect("/");
  const id = String(formData.get("id") ?? "");
  if (id) await deleteForUser(id, user.accountId);
  revalidatePath("/history");
  redirect("/history?deleted=1");
}
