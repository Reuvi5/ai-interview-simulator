"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { MeasureTile } from "./MeasureTile";
import type { AnswerFeedbackRow, ReportPayload, ReportTurn } from "@/lib/types";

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

  return (
    <div className="space-y-6">
      <header>
        <h1 className="h1">Your report</h1>
        <p className="mt-1.5 text-ink-soft">
          {meta.targetRole ?? "No role given"}. {meta.lengthLabel} interview.{" "}
          {formatDate(meta.startedAt)}.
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

      {status === "ready" && rephrase && <RephraseCard rephrase={rephrase} />}

      {status === "ready" &&
        reviewed.map((turn) => (
          <AnswerCard key={turn.id} turn={turn} feedback={feedbackByTurn.get(turn.id)!} />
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

function AnswerCard({ turn, feedback }: { turn: ReportTurn; feedback: AnswerFeedbackRow }) {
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
          {anyFlag(feedback) && <span className="pill bg-accent-soft text-accent-ink">Tip</span>}
          <Chevron open={open} />
        </span>
      </button>

      {open && (
        <div className="border-t border-line p-5">
          <p className="text-[0.9375rem] leading-relaxed">{feedback.note}</p>

          {feedback.quote && (
            <blockquote className="mt-4 border-l-2 border-accent pl-3.5">
              <span className="block text-[0.75rem] font-semibold tracking-wide text-ink-faint uppercase">
                You said
              </span>
              <span className="quote mt-1 block">{feedback.quote}</span>
            </blockquote>
          )}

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

/** A report section that shows only its title until it's clicked open. */
const TONES = {
  ok: { stripe: "border-l-ok", icon: "bg-ok-soft text-ok", path: "M4 10.5l4 4 8-9" },
  teal: { stripe: "border-l-teal", icon: "bg-teal-soft text-teal", path: "M5 15L15 5M8 5h7v7" },
  violet: {
    stripe: "border-l-violet",
    icon: "bg-violet-soft text-violet",
    path: "M4 6h12M4 10h8M4 14h10",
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

  async function save(nextScore: number, nextComment: string) {
    setState("saving");
    try {
      const res = await fetch(`/api/interviews/${interviewId}/rating`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ score: nextScore, comment: nextComment }),
      });
      setState(res.ok ? "saved" : "error");
    } catch {
      setState("error");
    }
  }

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="rate">
      <h2 id="rate" className="h2">
        Was this report helpful?
      </h2>
      <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
        <div className="flex gap-2" role="group" aria-label="Rating out of 5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={score === n}
              onClick={() => {
                setScore(n);
                void save(n, comment);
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
          {state === "saved" && "Saved"}
          {state === "error" && <span className="text-flag">Couldn&rsquo;t save. Try again.</span>}
          {state === "idle" && "1 = not helpful, 5 = very helpful"}
        </span>
      </div>

      {score > 0 && (
        <div className="mt-4">
          <label htmlFor="comment" className="label">
            Comments <span className="font-normal text-ink-faint">(optional)</span>
          </label>
          <textarea
            id="comment"
            className="field min-h-20"
            maxLength={1000}
            value={comment}
            placeholder="What was helpful? What wasn't?"
            onChange={(e) => setComment(e.target.value)}
            onBlur={() => void save(score, comment)}
          />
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
