import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { StatusPill } from "@/components/StatusPill";
import { requireStaff } from "@/lib/guards";
import { formatUsd } from "@/lib/pricing";
import { listAllInterviews, teamSummary } from "@/lib/team";

export const metadata = { title: "Team view" };
export const dynamic = "force-dynamic";

/** T1-T3: how the team evaluates the product after the fact. */
export default async function TeamPage() {
  const user = await requireStaff();
  const [summary, interviews] = await Promise.all([teamSummary(), listAllInterviews()]);

  const tiles = [
    { label: "Started", value: String(summary.started) },
    { label: "Completed", value: String(summary.completed) },
    { label: "Ended early", value: String(summary.endedEarly) },
    { label: "Failed", value: String(summary.failed) },
    {
      label: "Report rating",
      value: summary.averageRating === null ? "--" : `${summary.averageRating.toFixed(1)} of 5`,
      note: `${summary.ratedCount} rated`,
    },
    {
      label: "Average AI cost",
      value: formatUsd(summary.averageCostUsd),
      note: `${formatUsd(summary.totalCostUsd)} total, estimated`,
    },
  ];

  return (
    <>
      <AppHeader user={user} active="team" />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="h1">Team view</h1>
            <p className="mt-1.5 text-ink-soft">
              Every interview from every user, including failed and deleted ones.
            </p>
          </div>
          <a href="/api/team/export" download className="btn btn-secondary">
            Export interviews
          </a>
        </header>

        <section className="mb-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {tiles.map((tile) => (
            <div key={tile.label} className="card px-4 py-3.5">
              <p className="text-[0.75rem] font-semibold tracking-wide text-ink-faint uppercase">
                {tile.label}
              </p>
              <p className="mt-1 text-[1.5rem] leading-none font-[560] tabular-nums">{tile.value}</p>
              {tile.note && <p className="mt-1.5 text-[0.75rem] text-ink-faint">{tile.note}</p>}
            </div>
          ))}
        </section>

        {summary.inProgress > 0 && (
          <p className="mb-5 text-[0.875rem] text-ink-faint">
            {summary.inProgress} interview{summary.inProgress === 1 ? " is" : "s are"} still in
            progress. Interviews left inactive for 45 minutes are marked as ended early.
          </p>
        )}

        <h2 className="h2 mb-3">All interviews</h2>

        {interviews.length === 0 ? (
          <div className="card p-8 text-center">
            <p className="h2">No interviews yet</p>
            <p className="mt-2 text-[0.9375rem] text-ink-soft">
              Interviews will show up here once people start using the app.
            </p>
          </div>
        ) : (
          <div className="card overflow-hidden">
            <div className="hidden grid-cols-[1fr_5rem_10rem_4rem_6rem_5rem_5rem] gap-4 border-b border-line bg-raised px-5 py-2.5 text-[0.75rem] font-semibold tracking-wide text-ink-faint uppercase lg:grid">
              <span>User</span>
              <span>Date</span>
              <span>Status</span>
              <span>Answers</span>
              <span>Rating</span>
              <span>AI cost</span>
              <span className="pr-2.5 text-right">Open</span>
            </div>
            <ul>
              {interviews.map((row) => (
                <li
                  key={row.id}
                  className="grid gap-x-4 gap-y-2 border-b border-line px-5 py-4 last:border-b-0 lg:grid-cols-[1fr_5rem_10rem_4rem_6rem_5rem_5rem] lg:items-center"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[0.9375rem] font-[520]">
                      {row.ownerName ?? row.ownerEmail}
                    </span>
                    <span className="block truncate text-[0.8125rem] text-ink-faint">
                      {row.targetRole ?? "No role given"}
                    </span>
                  </span>
                  <span className="text-[0.9375rem] text-ink-soft tabular-nums">
                    {new Date(row.startedAt).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    })}
                  </span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <StatusPill status={row.status} />
                    {row.deletedByUser && (
                      <span className="pill bg-flag-soft text-flag">Deleted by user</span>
                    )}
                  </span>
                  <span className="text-[0.9375rem] text-ink-soft tabular-nums">{row.answers}</span>
                  <span className="text-[0.9375rem] text-ink-soft tabular-nums">
                    {row.rating === null ? "None" : `${row.rating} of 5`}
                  </span>
                  <span className="text-[0.9375rem] text-ink-soft tabular-nums">
                    {formatUsd(row.costUsd)}
                  </span>
                  <span className="lg:text-right">
                    <Link
                      href={`/report/${row.id}`}
                      className="btn btn-ghost px-2.5 py-1.5 text-[0.875rem] text-accent-ink"
                    >
                      Open
                    </Link>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <p className="mt-3.5 text-[0.8125rem] text-ink-faint">
          Open an interview to see its transcript, audio, report, rating, and AI request log. AI
          costs are estimated from token and audio usage at list prices.
        </p>
      </main>
    </>
  );
}
