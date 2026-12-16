import Link from "next/link";
import { redirect } from "next/navigation";
import { acceptNotice, endSession } from "../actions";
import { currentUser } from "@/lib/auth";
import { BrandLock } from "@/components/Brand";
import { ThemeToggle } from "@/components/ThemeToggle";

export const metadata = { title: "Before you start" };

/** A4: the recording notice, which a first-time user must accept before Setup. */
export default async function ConsentPage() {
  const user = await currentUser();
  if (!user) redirect("/");
  if (user.noticeAccepted) redirect("/new");

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-5 py-10 sm:px-6">
      <div className="mb-7 flex items-center justify-between">
        <BrandLock />
        <ThemeToggle />
      </div>

      <div className="card p-6 sm:p-8">
        <h1 className="h1 mb-1">Before you start</h1>
        <p className="mb-6 text-ink-soft">
          Signed in as <span className="font-medium text-ink">{user.email}</span>
        </p>

        <ul className="space-y-4 text-[0.9375rem] leading-relaxed">
          <li className="flex gap-3">
            <Dot />
            <span>
              <strong className="font-semibold">Your answers are recorded.</strong> We save the
              audio and a transcript of each answer so you can play it back later and so your
              report can quote you.
            </span>
          </li>
          <li className="flex gap-3">
            <Dot />
            <span>
              <strong className="font-semibold">The project team and instructor can see them.</strong>{" "}
              They can listen to your audio and read your transcripts and reports, which they use to
              improve the app.
            </span>
          </li>
          <li className="flex gap-3">
            <Dot />
            <span>
              <strong className="font-semibold">Deleting only hides an interview from you.</strong>{" "}
              It disappears from your History, but the team still has a copy.
            </span>
          </li>
        </ul>

        <p className="mt-6 rounded-lg bg-raised px-4 py-3.5 text-[0.875rem] leading-relaxed text-ink-soft">
          Since deleted interviews aren&rsquo;t erased, only share stories you&rsquo;d be
          comfortable telling in a real interview.
        </p>

        <div className="mt-7 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <form action={endSession} className="sm:w-auto">
            <button type="submit" className="btn btn-secondary w-full sm:w-auto">
              Sign out
            </button>
          </form>
          <form action={acceptNotice} className="sm:w-auto">
            <button type="submit" className="btn btn-primary w-full sm:w-auto">
              I accept
            </button>
          </form>
        </div>
      </div>

      <p className="mt-5 text-center text-sm text-ink-faint">
        You need to accept this before you can start. See the{" "}
        <Link href="/privacy" className="underline underline-offset-4">
          privacy page
        </Link>{" "}
        and{" "}
        <Link href="/terms" className="underline underline-offset-4">
          terms
        </Link>{" "}
        for details.
      </p>
    </div>
  );
}

function Dot() {
  return (
    <span
      aria-hidden
      className="mt-[0.5rem] size-1.5 shrink-0 rounded-full bg-accent"
    />
  );
}
