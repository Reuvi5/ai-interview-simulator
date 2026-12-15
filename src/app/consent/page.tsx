import Link from "next/link";
import { redirect } from "next/navigation";
import { acceptNotice, endSession } from "../actions";
import { currentUser } from "@/lib/auth";
import { BrandLock } from "@/components/Brand";

export const metadata = { title: "Before you start" };

/** A4: the recording notice, which a first-time user must accept before Setup. */
export default async function ConsentPage() {
  const user = await currentUser();
  if (!user) redirect("/");
  if (user.noticeAccepted) redirect("/new");

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center px-5 py-10 sm:px-6">
      <div className="mb-7">
        <BrandLock />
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
              <strong className="font-semibold">
                Your voice and transcript are recorded and saved.
              </strong>{" "}
              Every answer you speak is stored as an audio file and as text, so you can replay it
              later and so the report can quote you.
            </span>
          </li>
          <li className="flex gap-3">
            <Dot />
            <span>
              <strong className="font-semibold">
                The team and the instructor can read and hear them
              </strong>{" "}
              to improve the product. That includes your audio, your transcript and your report.
            </span>
          </li>
          <li className="flex gap-3">
            <Dot />
            <span>
              <strong className="font-semibold">
                Deleting an interview removes it from your History, but the team keeps its copy.
              </strong>{" "}
              Delete hides an interview from you. It does not erase it.
            </span>
          </li>
        </ul>

        <p className="mt-6 rounded-lg bg-raised px-4 py-3.5 text-[0.875rem] leading-relaxed text-ink-soft">
          Practise with examples you would be willing to say in a real interview. Because delete
          does not erase anything, do not record anything you would want removed later.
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
        You cannot reach the rest of the product until you accept this notice. The{" "}
        <Link href="/privacy" className="underline underline-offset-4">
          privacy page
        </Link>{" "}
        and{" "}
        <Link href="/terms" className="underline underline-offset-4">
          terms
        </Link>{" "}
        set out the detail.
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
