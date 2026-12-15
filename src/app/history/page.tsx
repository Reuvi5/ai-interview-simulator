import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { DeleteInterviewButton } from "@/components/DeleteInterviewButton";
import { StatusPill } from "@/components/StatusPill";
import { requireUser } from "@/lib/guards";
import { closeStaleInterviews, listMyInterviews } from "@/lib/interviews";
import { LENGTHS } from "@/lib/types";

export const metadata = { title: "History" };
export const dynamic = "force-dynamic";

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ deleted?: string }>;
}) {
  const user = await requireUser();
  const { deleted } = await searchParams;
  await closeStaleInterviews(user.accountId);
  const interviews = await listMyInterviews(user.accountId);

  return (
    <>
      <AppHeader user={user} active="history" />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="h1">History</h1>
            <p className="mt-1.5 text-ink-soft">
              Your own interviews, newest first. Open one to replay the audio and re-read the
              report.
            </p>
          </div>
          <Link href="/new" className="btn btn-primary">
            New interview
          </Link>
        </header>

        {deleted && (
          <p
            role="status"
            className="mb-5 rounded-xl border border-line bg-raised px-4 py-3 text-[0.9375rem] text-ink-soft"
          >
            That interview was removed from your History. The team still has its copy.
          </p>
        )}

        {interviews.length === 0 ? (
          <div className="card p-8 text-center">
            <h2 className="h2">Nothing here yet</h2>
            <p className="mx-auto mt-2 max-w-sm text-[0.9375rem] leading-relaxed text-ink-soft">
              Once you finish an interview it shows up here with its transcript, its audio and its
              report.
            </p>
            <Link href="/new" className="btn btn-primary mt-5">
              Start your first interview
            </Link>
          </div>
        ) : (
          <>
            <div className="card overflow-hidden">
              <div className="hidden grid-cols-[6rem_1fr_6rem_8rem_auto] gap-4 border-b border-line bg-raised px-5 py-2.5 text-[0.75rem] font-semibold tracking-wide text-ink-faint uppercase sm:grid">
                <span>Date</span>
                <span>Target role</span>
                <span>Length</span>
                <span>Status</span>
                <span className="text-right">Actions</span>
              </div>
              <ul>
                {interviews.map((interview) => {
                  const date = new Date(interview.startedAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  });
                  const length = LENGTHS[interview.lengthKey]?.label ?? interview.lengthKey;
                  const role = interview.targetRole ?? "No role given";
                  return (
                    <li
                      key={interview.id}
                      className="grid gap-x-4 gap-y-2 border-b border-line px-5 py-4 last:border-b-0 sm:grid-cols-[6rem_1fr_6rem_8rem_auto] sm:items-center"
                    >
                      <span className="text-[0.9375rem] text-ink-soft tabular-nums">{date}</span>
                      <span className="truncate text-[0.9375rem] font-[520]">{role}</span>
                      <span className="text-[0.9375rem] text-ink-soft">{length}</span>
                      <span>
                        <StatusPill status={interview.status} />
                      </span>
                      <span className="flex items-center gap-1 sm:justify-end">
                        {interview.status === "in_progress" ? (
                          <Link
                            href={`/interview/${interview.id}`}
                            className="btn btn-ghost px-2.5 py-1.5 text-[0.875rem] text-accent-ink"
                          >
                            Resume
                          </Link>
                        ) : (
                          <Link
                            href={`/report/${interview.id}`}
                            className="btn btn-ghost px-2.5 py-1.5 text-[0.875rem] text-accent-ink"
                          >
                            Open
                          </Link>
                        )}
                        <DeleteInterviewButton
                          id={interview.id}
                          label={`${role} · ${length} · ${date}`}
                        />
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <p className="mt-3.5 text-[0.8125rem] text-ink-faint">
              Delete removes an interview from this list. The team keeps its copy.
            </p>
          </>
        )}
      </main>
    </>
  );
}
