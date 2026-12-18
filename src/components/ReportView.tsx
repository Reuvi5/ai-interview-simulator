"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { MeasureTile } from "./MeasureTile";
import type {
  AnswerFeedbackRow,
  Comparison,
  ReportPayload,
  ReportTurn,
  RetryOf,
  Star,
  StarLevel,
} from "@/lib/types";

const POLL_MS = 2500;
const GIVE_UP_MS = 150_000;

export type ReportMeta = {
  interviewId: string;
  targetRole: string | null;
  lengthLabel: string;
  startedAt: string;
  status: string;
  statusLabel: string;
  failureReason: string | null;
  isOwner: boolean;
  ownerEmail?: string;
  /** A retry of one earlier question, compared against the first attempt. */
  isRetry?: boolean;
};

export function ReportView({ initial, meta }: { initial: ReportPayload; meta: ReportMeta }) {
  const [data, setData] = useState(initial);
  const [working, setWorking] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [failedToReach, setFailedToReach] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);

  const status = data.report?.status ?? "none";
  const running = meta.status === "in_progress";

  const generate = useCallback(async () => {
    setWorking(true);
    setAsked(true);
    setFailedToReach(false);
    setRefused(null);
    setSeconds(0);
    try {
      const res = await fetch(`/api/interviews/${meta.interviewId}/report`, {
        method: "POST",
      });
      const body = await res.json();
      if (res.ok) setData(body as ReportPayload);
      else setRefused((body as { error?: string }).error ?? "Couldn't load the report.");
    } catch {
      setFailedToReach(true);
    } finally {
      setWorking(false);
    }
  }, [meta.interviewId]);

  // F1: produce the report as soon as the screen opens, and keep the viewer
  // informed while it happens.
  useEffect(() => {
    if (asked || status === "ready" || running) return;
    // A failed interview is not silently turned into a report. The screen
    // explains the failure and offers to review whatever was captured.
    if (meta.status === "failed" && !data.report) return;
    void generate();
  }, [asked, data.report, generate, meta.status, running, status]);

  useEffect(() => {
    if (status === "ready" || !working) return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [status, working]);

  // Polling is the safety net if the generating request itself is interrupted.
  useEffect(() => {
    if (status === "ready" || working || !asked) return;
    let stop = false;
    const began = Date.now();
    const loop = async () => {
      while (!stop && Date.now() - began < GIVE_UP_MS) {
        await new Promise((r) => setTimeout(r, POLL_MS));
        if (stop) return;
        try {
          const res = await fetch(`/api/interviews/${meta.interviewId}/report`);
          if (res.ok) {
            const next = (await res.json()) as ReportPayload;
            setData(next);
            if (next.report?.status === "ready") return;
          }
        } catch {
          /* keep trying until the deadline */
        }
      }
    };
    void loop();
    return () => {
      stop = true;
    };
  }, [asked, meta.interviewId, status, working]);

  const feedbackByTurn = new Map(data.answers.map((a) => [a.turnId, a]));
  const reviewed = data.turns.filter((t) => feedbackByTurn.has(t.id));
  const fixes = data.report?.fixes ?? [];
  const strengths = data.report?.strengths ?? [];
  const score = data.report?.score ?? null;
  const rephrase = data.report?.rephrase ?? null;
  const practicePlan = data.report?.practicePlan ?? [];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="h1">{meta.isRetry ? "Your retry" : "Your report"}</h1>
        {meta.isRetry && data.retryOf && (
          <p className="mt-2 text-[1.0625rem] leading-relaxed text-ink">
            &ldquo;{data.retryOf.question}&rdquo;
          </p>
        )}
        <p className="mt-1.5 text-ink-soft">
          {meta.targetRole ?? "No role given"}.{" "}
          {meta.isRetry ? "One-question retry" : `${meta.lengthLabel} interview`}.{" "}
          {formatDate(meta.startedAt)}.
          {meta.isRetry && data.retryOf && (
            <>
              {" "}
              <Link
                href={`/report/${data.retryOf.interviewId}`}
                className="text-accent underline-offset-4 hover:underline"
              >
                See the original report
              </Link>
            </>
          )}
          {meta.status !== "completed" && (
            <span className="ml-1.5 pill bg-raised text-ink-soft align-middle">
              {meta.statusLabel}
            </span>
          )}
        </p>
        {!meta.isOwner && meta.ownerEmail && (
          <p className="mt-2 text-[0.875rem] text-ink-faint">
            Viewing {meta.ownerEmail}&rsquo;s interview.
          </p>
        )}
      </header>

      {meta.status === "failed" && (
        <div role="alert" className="card border-flag/40 p-5">
          <h2 className="h2 text-flag">This interview didn&rsquo;t finish</h2>
          <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-ink-soft">
            {meta.failureReason ?? "Something went wrong partway through."} Any answers you already
            gave are saved below. This interview doesn&rsquo;t count toward your daily limit.
          </p>
          {status !== "ready" && reviewed.length === 0 && data.turns.some((t) => t.answered) && (
            <button
              type="button"
              className="btn btn-primary mt-4"
              onClick={generate}
              disabled={working}
            >
              {working ? "Working…" : "Get feedback on saved answers"}
            </button>
          )}
        </div>
      )}

      {running && (
        <div className="card p-5">
          <h2 className="h2">This interview isn&rsquo;t finished</h2>
          <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-ink-soft">
            Pick up where you left off, or end it to get a report on the answers you&rsquo;ve given
            so far.
          </p>
          {meta.isOwner && (
            <Link href={`/interview/${meta.interviewId}`} className="btn btn-primary mt-4">
              Resume interview
            </Link>
          )}
        </div>
      )}

      {refused && !running && (
        <p role="alert" className="card border-flag/40 p-4 text-[0.9375rem] text-flag">
          {refused}
        </p>
      )}

      {status === "pending" && asked && (
        <div className="card p-5">
          <div className="flex items-center gap-3">
            <span className="size-4 animate-spin rounded-full border-2 border-line-strong border-t-accent" />
            <div>
              <p className="font-semibold">Generating your report</p>
              <p className="text-[0.875rem] text-ink-soft">
                This usually takes less than a minute
                {seconds > 3 ? ` · ${seconds}s` : ""}.
              </p>
            </div>
          </div>
          <div className="mt-5 space-y-3" aria-hidden>
            <div className="skeleton h-4 w-2/3" />
            <div className="skeleton h-4 w-1/2" />
            <div className="skeleton h-24 w-full" />
          </div>
          {failedToReach && (
            <p role="alert" className="mt-4 text-[0.875rem] text-flag">
              Can&rsquo;t reach the server. Still trying…
            </p>
          )}
        </div>
      )}

      {status === "failed" && (
        <div role="alert" className="card border-flag/40 p-5">
          <h2 className="h2 text-flag">Couldn&rsquo;t generate the report</h2>
          <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-ink-soft">
            {data.report?.error ??
              "Something went wrong. Your recordings and transcripts are still saved."}
          </p>
          <button
            type="button"
            className="btn btn-primary mt-4"
            onClick={generate}
            disabled={working}
          >
            {working ? "Trying again…" : "Retry"}
          </button>
        </div>
      )}

      {status === "ready" && reviewed.length === 0 && (
        <div className="card p-5">
          <h2 className="h2">No answers to review</h2>
          <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-ink-soft">
            This interview ended before any answers were recorded.
          </p>
          <Link href="/new" className="btn btn-primary mt-4">
            Start a new interview
          </Link>
        </div>
      )}

      {status === "ready" && reviewed.length > 0 && score !== null && (
        <ScoreCard score={score} summary={data.report?.summary ?? null} />
      )}

      {status === "ready" && meta.isRetry && data.retryOf && reviewed[0] && (
        <ComparisonCard
          before={data.retryOf}
          after={feedbackByTurn.get(reviewed[0].id)!}
          comparison={data.report?.comparison ?? null}
        />
      )}

      {status === "ready" && strengths.length > 0 && (
        <Collapsible
          id="strengths"
          tone="ok"
          title="What you did well"
          hint={strengths.length === 1 ? "1 strength" : `${strengths.length} strengths`}
        >
          <ul className="space-y-3.5">
            {strengths.map((item, i) => (
              <li key={`${i}-${item.text}`} className="flex gap-3.5">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ok-soft text-ok">
                  <svg viewBox="0 0 20 20" className="size-3.5" aria-hidden>
                    <path
                      d="M4 10.5l4 4 8-9"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                <span className="text-[0.9375rem] leading-relaxed">
                  {item.text}
                  {item.answerLabel && (
                    <span className="ml-1.5 text-[0.8125rem] text-ink-faint">
                      ({item.answerLabel})
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </Collapsible>
      )}

      {status === "ready" && fixes.length > 0 && (
        <Collapsible
          id="fixes"
          tone="teal"
          title="Next steps"
          hint={`${fixes.length === 1 ? "1 thing" : `${fixes.length} things`} to try next time`}
        >
          <ol className="space-y-3.5">
            {fixes.map((fix, i) => (
              <li key={`${i}-${fix.text}`} className="flex gap-3.5">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-[0.8125rem] font-semibold text-accent-ink">
                  {i + 1}
                </span>
                <span className="text-[0.9375rem] leading-relaxed">
                  {fix.text}
                  {fix.answerLabel && (
                    <span className="ml-1.5 text-[0.8125rem] text-ink-faint">
                      ({fix.answerLabel})
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </Collapsible>
      )}

      {status === "ready" && practicePlan.length > 0 && (
        <Collapsible
          id="plan"
          tone="amber"
          title="Your practice plan"
          hint={`${practicePlan.length} quick exercise${practicePlan.length === 1 ? "" : "s"} to do before your next interview`}
        >
          <ol className="space-y-3.5">
            {practicePlan.map((item, i) => (
              <li key={`${i}-${item.text}`} className="flex gap-3.5">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-amber-soft text-[0.8125rem] font-semibold text-amber">
                  {i + 1}
                </span>
                <span className="text-[0.9375rem] leading-relaxed">
                  {item.text}
                  {item.answerLabel && (
                    <span className="ml-1.5 text-[0.8125rem] text-ink-faint">
                      ({item.answerLabel})
                    </span>
                  )}
                </span>
              </li>
            ))}
          </ol>
        </Collapsible>
      )}

      {status === "ready" && rephrase && <RephraseCard rephrase={rephrase} />}

      {status === "ready" &&
        reviewed.map((turn) => (
          <AnswerCard
            key={turn.id}
            turn={turn}
            feedback={feedbackByTurn.get(turn.id)!}
            interviewId={meta.interviewId}
            canRetry={meta.isOwner}
          />
        ))}

      {status === "ready" && reviewed.length > 0 && meta.isOwner && (
        <RatingBox interviewId={meta.interviewId} initial={data.rating} />
      )}

      {status === "ready" && reviewed.length > 0 && (
        <div className="flex flex-wrap gap-3">
          <Link href="/new" className="btn btn-primary">
            Practice again
          </Link>
          <Link href="/history" className="btn btn-secondary">
            Back to History
          </Link>
        </div>
      )}
    </div>
  );
}

function AnswerCard({
  turn,
  feedback,
  interviewId,
  canRetry,
}: {
  turn: ReportTurn;
  feedback: AnswerFeedbackRow;
  interviewId: string;
  canRetry: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);

  return (
    <section className="card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-start gap-3 p-5 text-left hover:bg-raised"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-[0.8125rem] font-semibold tracking-wide text-ink-faint uppercase">
            {turn.label}
          </span>
          <span className="mt-1 block text-[0.9375rem] font-[520]">{turn.question}</span>
        </span>
        <span className="mt-0.5 flex shrink-0 items-center gap-2">
          {(feedback.tips.length > 0 || anyFlag(feedback)) && (
            <span className="pill bg-accent-soft text-accent-ink">
              {feedback.tips.length > 0
                ? `${feedback.tips.length} tip${feedback.tips.length === 1 ? "" : "s"}`
                : "Tip"}
            </span>
          )}
          <Chevron open={open} />
        </span>
      </button>

      {open && (
        <div className="border-t border-line p-5">
          {canRetry && <RetryButton interviewId={interviewId} turnId={turn.id} />}
          <p className="text-[0.9375rem] leading-relaxed">{feedback.note}</p>

          {feedback.quote && (
            <blockquote className="mt-4 border-l-2 border-accent pl-3.5">
              <span className="block text-[0.75rem] font-semibold tracking-wide text-ink-faint uppercase">
                You said
              </span>
              <span className="quote mt-1 block">{feedback.quote}</span>
            </blockquote>
          )}

          {feedback.tips.length > 0 && (
            <div className="mt-5">
              <h3 className="text-[0.75rem] font-semibold tracking-wide text-ink-faint uppercase">
                To work on
              </h3>
              <ul className="mt-2 space-y-2">
                {feedback.tips.map((tip, i) => (
                  <li key={i} className="flex gap-2.5 text-[0.9375rem] leading-relaxed">
                    <span
                      aria-hidden
                      className="mt-[0.55rem] size-1.5 shrink-0 rounded-full bg-accent"
                    />
                    {tip}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {feedback.star && <StarRow star={feedback.star} />}

          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <MeasureTile
              name="Filler words"
              value={String(feedback.fillerCount ?? 0)}
              flagged={feedback.fillerFlagged}
              detail={
                feedback.fillerPerMin === null
                  ? "too short to measure"
                  : `${feedback.fillerPerMin.toFixed(1)} per min`
              }
            />
            <MeasureTile
              name="Answer length"
              value={clock(feedback.answerLengthMs)}
              flagged={feedback.lengthFlagged}
              detail={lengthDetail(feedback.answerLengthMs)}
            />
            <MeasureTile
              name="Rambling"
              value={feedback.rambling ? "Yes" : "No"}
              flagged={feedback.rambling}
              detail={feedback.rambling ? "could be more focused" : null}
            />
            <MeasureTile
              name="Time to start"
              value={
                feedback.timeToStartMs === null
                  ? "--"
                  : `${(feedback.timeToStartMs / 1000).toFixed(feedback.timeToStartMs < 10000 ? 1 : 0)} sec`
              }
              flagged={feedback.startFlagged}
              detail={feedback.startFlagged ? "over 10 sec" : null}
            />
          </div>

          {feedback.rambling && feedback.ramblingQuote && (
            <p className="mt-4 rounded-lg bg-flag-soft px-3.5 py-3 text-[0.875rem] leading-relaxed text-flag">
              Where to tighten up: &ldquo;{feedback.ramblingQuote}&rdquo;
            </p>
          )}

          {feedback.fillerExamples && feedback.fillerExamples.length > 0 && (
            <details className="mt-4">
              <summary className="cursor-pointer text-[0.875rem] text-ink-soft">
                Filler words found ({feedback.fillerExamples.length})
              </summary>
              <ul className="mt-2.5 space-y-1.5 text-[0.875rem] text-ink-soft">
                {feedback.fillerExamples.map((hit, i) => (
                  <li key={i}>
                    <span className="font-semibold">{hit.phrase}</span>
                    <span className="faint"> &mdash; {hit.context}</span>
                  </li>
                ))}
              </ul>
            </details>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-line pt-4">
            {turn.hasAudio ? (
              <audio
                controls
                preload="none"
                src={`/api/audio/${turn.id}`}
                className="h-9 w-full max-w-sm"
              />
            ) : (
              <span className="text-[0.8125rem] text-ink-faint">
                No audio saved for this answer.
              </span>
            )}
            <button
              type="button"
              className="btn btn-ghost px-2.5 py-1.5 text-[0.875rem]"
              onClick={() => setShowTranscript((v) => !v)}
              aria-expanded={showTranscript}
            >
              {showTranscript ? "Hide transcript" : "Show transcript"}
            </button>
          </div>

          {showTranscript && (
            <div className="mt-3 rounded-lg bg-raised p-3.5">
              <p className="text-[0.9375rem] leading-relaxed whitespace-pre-wrap">
                {turn.transcript || "No transcript for this answer."}
              </p>
              {turn.transcriptSource === "live" && (
                <p className="mt-2 text-[0.75rem] text-ink-faint">
                  This is the live transcript, since the recording couldn&rsquo;t be transcribed.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

const STAR_PARTS: { key: keyof Star; name: string }[] = [
  { key: "situation", name: "Situation" },
  { key: "task", name: "Task" },
  { key: "action", name: "Action" },
  { key: "result", name: "Result" },
];

const STAR_LOOK: Record<StarLevel, { label: string; cls: string; icon: string }> = {
  clear: { label: "Clear", cls: "bg-ok-soft text-ok", icon: "M4 10.5l4 4 8-9" },
  brief: { label: "Brief", cls: "bg-amber-soft text-amber", icon: "M5 10h10" },
  missing: { label: "Missing", cls: "bg-flag-soft text-flag", icon: "M6 6l8 8M14 6l-8 8" },
};

/** Which parts of the STAR structure the answer covered. Text, not color alone, carries the level. */
function StarRow({ star }: { star: Star }) {
  return (
    <div className="mt-5">
      <h3 className="text-[0.75rem] font-semibold tracking-wide text-ink-faint uppercase">
        Story structure
      </h3>
      <p className="mt-1 text-[0.8125rem] text-ink-faint">
        Strong answers cover the Situation, your Task, the Action you took, and the Result.
      </p>
      <ul className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {STAR_PARTS.map(({ key, name }) => {
          const look = STAR_LOOK[star[key]];
          return (
            <li
              key={key}
              className="flex items-center gap-2 rounded-lg border border-line px-3 py-2"
            >
              <span className={`grid size-5 shrink-0 place-items-center rounded-full ${look.cls}`}>
                <svg viewBox="0 0 20 20" className="size-3" aria-hidden>
                  <path
                    d={look.icon}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <span className="min-w-0">
                <span className="block text-[0.875rem] font-semibold">{name}</span>
                <span className="block text-[0.75rem] text-ink-soft">{look.label}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function RephraseCard({
  rephrase,
}: {
  rephrase: {
    original: string;
    improved: string;
    why: string;
    answerLabel: string | null;
  };
}) {
  return (
    <Collapsible
      id="rephrase"
      tone="violet"
      title="Try saying it this way"
      hint="One sentence from your interview, said a stronger way"
    >
      <div className="space-y-3">
        <div className="rounded-xl border border-line bg-raised px-4 py-3.5">
          <p className="text-[0.75rem] font-semibold tracking-wide text-ink-faint uppercase">
            You said
            {rephrase.answerLabel && (
              <span className="font-normal normal-case tracking-normal">
                {" "}
                &middot; {rephrase.answerLabel}
              </span>
            )}
          </p>
          <p className="quote mt-1.5 text-ink-soft">&ldquo;{rephrase.original}&rdquo;</p>
        </div>

        <div className="rounded-xl border border-accent/40 bg-accent-soft px-4 py-3.5">
          <p className="text-[0.75rem] font-semibold tracking-wide text-accent-ink uppercase">
            Try instead
          </p>
          <p className="quote mt-1.5 text-ink">&ldquo;{rephrase.improved}&rdquo;</p>
        </div>
      </div>

      {rephrase.why && (
        <p className="mt-3.5 text-[0.9375rem] leading-relaxed text-ink-soft">{rephrase.why}</p>
      )}
    </Collapsible>
  );
}

/** Starts a one-question retry of this answer and goes straight to it. */
function RetryButton({ interviewId, turnId }: { interviewId: string; turnId: string }) {
  const router = useRouter();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setStarting(true);
    setError(null);
    try {
      const res = await fetch(`/api/interviews/${interviewId}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ turnId }),
      });
      const body = (await res.json()) as { interviewId?: string; error?: string };
      if (!res.ok || !body.interviewId) {
        setError(body.error ?? "Couldn't start the retry. Please try again.");
        setStarting(false);
        return;
      }
      router.push(`/interview/${body.interviewId}`);
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
      setStarting(false);
    }
  }

  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent/25 bg-accent-soft px-4 py-3">
      <div className="min-w-0">
        <p className="text-[0.9375rem] font-semibold text-accent-ink">Want another shot?</p>
        <p className="text-[0.8125rem] text-ink-soft">
          Answer just this question again and see how it compares.
        </p>
        {error && (
          <p role="alert" className="mt-1 text-[0.8125rem] text-flag">
            {error}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={start}
        disabled={starting}
        className="btn btn-primary px-3.5 py-2 text-[0.875rem]"
      >
        <svg viewBox="0 0 20 20" className="size-4" aria-hidden>
          <path
            d="M4 10a6 6 0 1 0 1.8-4.3M4 4v3.5h3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        {starting ? "Starting…" : "Try this question again"}
      </button>
    </div>
  );
}

type Trend = "better" | "worse" | "same";

/** How far an answer length sits outside the 30 sec to 2 min range. 0 means inside it. */
function lengthMiss(ms: number | null): number | null {
  if (ms === null) return null;
  if (ms < 30_000) return 30_000 - ms;
  if (ms > 120_000) return ms - 120_000;
  return 0;
}

function trend(before: number | null, after: number | null, tolerance: number): Trend | null {
  if (before === null || after === null) return null;
  if (Math.abs(before - after) <= tolerance) return "same";
  return after < before ? "better" : "worse";
}

const TREND_STYLE: Record<Trend, { text: string; label: string }> = {
  better: { text: "text-ok", label: "Better" },
  worse: { text: "text-flag", label: "Room to improve" },
  same: { text: "text-ink-faint", label: "About the same" },
};

/** On a retry: the new answer next to the first attempt. */
function ComparisonCard({
  before,
  after,
  comparison,
}: {
  before: RetryOf;
  after: AnswerFeedbackRow;
  comparison: Comparison | null;
}) {
  const prev = before.feedback;
  const beforeFiller = prev?.fillerPerMin ?? null;
  const beforeLength = prev?.answerLengthMs ?? before.answerLengthMs;
  const beforeStart = prev?.timeToStartMs ?? before.timeToStartMs;

  const rows: { name: string; before: string; after: string; trend: Trend | null }[] = [
    {
      name: "Filler words",
      before: beforeFiller === null ? "--" : `${beforeFiller.toFixed(1)}/min`,
      after: after.fillerPerMin === null ? "--" : `${after.fillerPerMin.toFixed(1)}/min`,
      trend: trend(beforeFiller, after.fillerPerMin, 0.5),
    },
    {
      name: "Answer length",
      before: clock(beforeLength),
      after: clock(after.answerLengthMs),
      trend: trend(lengthMiss(beforeLength), lengthMiss(after.answerLengthMs), 5_000),
    },
    {
      name: "Time to start",
      before: beforeStart === null ? "--" : `${(beforeStart / 1000).toFixed(1)} sec`,
      after: after.timeToStartMs === null ? "--" : `${(after.timeToStartMs / 1000).toFixed(1)} sec`,
      trend: trend(beforeStart, after.timeToStartMs, 1_000),
    },
    {
      name: "Rambling",
      before: prev ? (prev.rambling ? "Yes" : "No") : "--",
      after: after.rambling ? "Yes" : "No",
      trend: prev ? trend(prev.rambling ? 1 : 0, after.rambling ? 1 : 0, 0) : null,
    },
  ];

  return (
    <section
      className="card overflow-hidden border-l-[3px] border-l-accent"
      aria-labelledby="compare"
    >
      <div className="p-5 sm:p-6">
        <h2 id="compare" className="h2">
          Compared with your first try
        </h2>
        {comparison?.summary && (
          <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-soft">
            {comparison.summary}
          </p>
        )}

        {comparison && comparison.improved.length > 0 && (
          <div className="mt-4">
            <p className="text-[0.75rem] font-semibold tracking-wide text-ink-faint uppercase">
              Better this time
            </p>
            <ul className="mt-2 space-y-2">
              {comparison.improved.map((item, i) => (
                <li key={`${i}-${item}`} className="flex gap-2.5 text-[0.9375rem] leading-relaxed">
                  <svg viewBox="0 0 20 20" className="mt-1 size-4 shrink-0 text-ok" aria-hidden>
                    <path
                      d="M10 15V5M5.5 9.5L10 5l4.5 4.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}

        {comparison?.stillToWorkOn && (
          <p className="mt-4 rounded-lg bg-raised px-3.5 py-3 text-[0.9375rem] leading-relaxed">
            {comparison.stillToWorkOn}
          </p>
        )}
      </div>

      <table className="w-full border-t border-line text-[0.875rem]">
        <thead>
          <tr className="bg-raised text-left text-[0.75rem] font-semibold tracking-wide text-ink-faint uppercase">
            <th scope="col" className="px-5 py-2.5 font-semibold sm:px-6">
              Stat
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-semibold">
              First try
            </th>
            <th scope="col" className="px-3 py-2.5 text-right font-semibold">
              This try
            </th>
            <th
              scope="col"
              className="hidden px-5 py-2.5 text-right font-semibold sm:table-cell sm:px-6"
            >
              Change
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name} className="border-t border-line">
              <th scope="row" className="px-5 py-3 text-left font-medium sm:px-6">
                {row.name}
              </th>
              <td className="px-3 py-3 text-right text-ink-soft tabular-nums">{row.before}</td>
              <td
                className={`px-3 py-3 text-right font-semibold tabular-nums ${
                  row.trend ? TREND_STYLE[row.trend].text : ""
                }`}
              >
                {row.after}
              </td>
              <td
                className={`hidden px-5 py-3 text-right text-[0.8125rem] sm:table-cell sm:px-6 ${
                  row.trend ? TREND_STYLE[row.trend].text : "text-ink-faint"
                }`}
              >
                {row.trend ? TREND_STYLE[row.trend].label : "--"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** A report section that shows only its title until it's clicked open. */
const TONES = {
  ok: { stripe: "border-l-ok", icon: "bg-ok-soft text-ok", path: "M4 10.5l4 4 8-9" },
  teal: { stripe: "border-l-teal", icon: "bg-teal-soft text-teal", path: "M5 15L15 5M8 5h7v7" },
  violet: {
    stripe: "border-l-violet",
    icon: "bg-violet-soft text-violet",
    path: "M4 6h12M4 10h8M4 14h10",
  },
  amber: {
    stripe: "border-l-amber",
    icon: "bg-amber-soft text-amber",
    // A target: practice aimed at one thing.
    path: "M10 3.5a6.5 6.5 0 1 0 0 13a6.5 6.5 0 1 0 0-13M10 7a3 3 0 1 0 0 6a3 3 0 1 0 0-6",
  },
} as const;

function Collapsible({
  id,
  tone,
  title,
  hint,
  children,
}: {
  id: string;
  tone: keyof typeof TONES;
  title: string;
  hint?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section
      className={`card overflow-hidden border-l-[3px] ${TONES[tone].stripe}`}
      aria-labelledby={id}
    >
      <h2 id={id} className="h2">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls={`${id}-body`}
          className="flex w-full items-center gap-3.5 p-5 text-left hover:bg-raised sm:px-6"
        >
          <span
            aria-hidden
            className={`grid size-9 shrink-0 place-items-center rounded-md ${TONES[tone].icon}`}
          >
            <svg viewBox="0 0 20 20" className="size-[18px]">
              <path
                d={TONES[tone].path}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block">{title}</span>
            {hint && (
              <span className="mt-0.5 block text-[0.875rem] font-normal text-ink-soft">{hint}</span>
            )}
          </span>
          <Chevron open={open} />
        </button>
      </h2>
      {open && (
        <div id={`${id}-body`} className="border-t border-line p-5 sm:p-6">
          {children}
        </div>
      )}
    </section>
  );
}

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden
      className={`size-5 shrink-0 text-ink-faint transition-transform ${open ? "rotate-180" : ""}`}
    >
      <path
        d="M5 7.5l5 5 5-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ScoreCard({ score, summary }: { score: number; summary: string | null }) {
  return (
    <section
      className="brand-band rounded-[8px] p-6 shadow-lg shadow-[#0b1a3a]/15 sm:p-7"
      aria-labelledby="score"
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-8">
        <ScoreRing score={score} />
        <div className="min-w-0">
          <h2
            id="score"
            className="text-[0.75rem] font-semibold tracking-[0.08em] text-white/60 uppercase"
          >
            Your score
          </h2>
          <p className="mt-1 text-[1.625rem] leading-tight font-[700] tracking-[-0.02em] text-white">
            {scoreHeadline(score)}
          </p>
          {summary && (
            <p className="mt-2 text-[0.9375rem] leading-relaxed text-white/75">{summary}</p>
          )}
        </div>
      </div>
    </section>
  );
}

function ScoreRing({ score }: { score: number }) {
  const r = 42;
  const circumference = 2 * Math.PI * r;
  return (
    <div className="relative size-28 shrink-0" role="img" aria-label={`${score} out of 10`}>
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="8" className="stroke-white/15" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          className="stroke-[#6ee7b7]"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - score / 10)}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center" aria-hidden>
        <span className="flex items-baseline">
          <span className="text-[2.375rem] leading-none font-[750] text-white tabular-nums">
            {score}
          </span>
          <span className="ml-0.5 text-[0.9375rem] font-medium text-white/55">/10</span>
        </span>
      </span>
    </div>
  );
}

function scoreHeadline(score: number): string {
  if (score >= 9) return "Outstanding work";
  if (score >= 7) return "Great job";
  if (score >= 5) return "Good effort";
  if (score >= 3) return "Nice start";
  return "Every rep counts";
}

function RatingBox({
  interviewId,
  initial,
}: {
  interviewId: string;
  initial: { score: number; comment: string | null } | null;
}) {
  const [score, setScore] = useState(initial?.score ?? 0);
  const [comment, setComment] = useState(initial?.comment ?? "");
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">(
    initial ? "saved" : "idle",
  );
  // The comment last stored on the server, so we know when there are unsaved edits.
  const [savedComment, setSavedComment] = useState(initial?.comment ?? "");
  const [commentState, setCommentState] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const commentDirty = comment.trim() !== savedComment.trim();

  async function post(nextScore: number, nextComment: string): Promise<boolean> {
    try {
      const res = await fetch(`/api/interviews/${interviewId}/rating`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ score: nextScore, comment: nextComment }),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async function saveScore(nextScore: number) {
    setState("saving");
    // Send the stored comment, not a half-typed one, so picking a number never
    // saves a draft the user hasn't confirmed.
    const ok = await post(nextScore, savedComment);
    setState(ok ? "saved" : "error");
  }

  async function saveComment() {
    setCommentState("saving");
    const ok = await post(score, comment);
    if (ok) setSavedComment(comment);
    setCommentState(ok ? "saved" : "error");
  }

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="rate">
      <h2 id="rate" className="h2">
        Help us make Interview Simulator better
      </h2>
      <p className="mt-1 text-[0.9375rem] text-ink-soft">
        How helpful was this report? Your feedback shapes what we improve next, and we
        truly appreciate it.
      </p>
      <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
        <div className="flex gap-2" role="group" aria-label="Rating out of 5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={score === n}
              onClick={() => {
                setScore(n);
                void saveScore(n);
              }}
              className={`size-10 rounded-lg border text-[0.9375rem] font-semibold transition-colors ${
                score === n
                  ? "border-accent bg-accent text-white dark:text-page"
                  : "border-line-strong bg-surface hover:bg-raised"
              }`}
            >
              {n}
            </button>
          ))}
        </div>
        <span className="text-[0.8125rem] text-ink-faint">
          {state === "saving" && "Saving…"}
          {state === "saved" && "Thanks for rating!"}
          {state === "error" && <span className="text-flag">Couldn&rsquo;t save. Try again.</span>}
          {state === "idle" && "1 = not helpful, 5 = very helpful"}
        </span>
      </div>

      {score > 0 && (
        <div className="mt-4">
          <label htmlFor="comment" className="label">
            Tell us more <span className="font-normal text-ink-faint">(optional)</span>
          </label>
          <textarea
            id="comment"
            className="field min-h-20"
            maxLength={1000}
            value={comment}
            placeholder="What did you like? What could be better? Every suggestion helps."
            onChange={(e) => {
              setComment(e.target.value);
              setCommentState("idle");
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && commentDirty) {
                e.preventDefault();
                void saveComment();
              }
            }}
          />
          <div className="mt-2.5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!commentDirty || commentState === "saving"}
              onClick={() => void saveComment()}
            >
              {commentState === "saving" ? "Sending…" : "Send feedback"}
            </button>
            <span className="text-[0.8125rem]" role="status">
              {commentState === "saved" && !commentDirty && (
                <span className="text-ok">
                  Thank you! We really appreciate you helping us improve.
                </span>
              )}
              {commentState === "error" && (
                <span className="text-flag">Couldn&rsquo;t send your feedback. Please try again.</span>
              )}
              {commentState === "idle" && commentDirty && (
                <span className="text-ink-faint">You have unsaved changes.</span>
              )}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}

function anyFlag(f: AnswerFeedbackRow): boolean {
  return f.fillerFlagged || f.lengthFlagged || f.rambling || f.startFlagged;
}

function clock(ms: number | null): string {
  if (ms === null) return "--";
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function lengthDetail(ms: number | null): string | null {
  if (ms === null) return null;
  if (ms < 30_000) return "under 30 sec";
  if (ms > 120_000) return "over 2 min";
  return null;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}
