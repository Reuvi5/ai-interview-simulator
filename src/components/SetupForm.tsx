"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { detectCapabilities, type Capabilities } from "@/lib/browser";
import {
  DEFAULT_FOLLOWUPS,
  LENGTHS,
  MAX_FOLLOWUPS,
  MAX_QUESTIONS,
  MIN_QUESTIONS,
  type LengthKey,
} from "@/lib/types";
import { MicCheck } from "./MicCheck";
import { Select } from "./Select";

/** Broad job fields for the first dropdown. "" means no field was picked. */
const FIELDS = [
  "Software engineering",
  "Data and analytics",
  "Product management",
  "Design (UX/UI)",
  "Marketing",
  "Sales",
  "Finance and accounting",
  "Consulting",
  "Operations",
  "Human resources",
  "Customer support",
  "Healthcare",
  "Education",
  "Engineering (non-software)",
  "Research",
];

/** Position levels for the second dropdown. "" means no level was picked. */
const LEVELS = ["Internship", "Entry level", "Mid level", "Senior", "Manager or team lead"];

/** Combines the two dropdowns and the typed details into one role description. */
const LENGTH_OPTIONS: { key: LengthKey; label: string; blurb: string }[] = [
  { key: "short", label: LENGTHS.short.label, blurb: LENGTHS.short.blurb },
  { key: "standard", label: LENGTHS.standard.label, blurb: LENGTHS.standard.blurb },
  { key: "custom", label: "Custom", blurb: "Choose your own mix" },
];

const QUESTION_OPTIONS = Array.from({ length: MAX_QUESTIONS - MIN_QUESTIONS + 1 }, (_, i) => {
  const n = MIN_QUESTIONS + i;
  return { value: String(n), label: `${n} question${n === 1 ? "" : "s"}` };
});

const FOLLOWUP_OPTIONS = Array.from({ length: MAX_FOLLOWUPS + 1 }, (_, n) => ({
  value: String(n),
  label: n === 0 ? "No follow-ups" : `Up to ${n} follow-up${n === 1 ? "" : "s"}`,
}));

/** What the user can expect, given how many questions and follow-ups they chose. */
function lengthSummary(questions: number, followUps: number): string {
  if (followUps === 0) {
    return `You'll answer ${questions} question${questions === 1 ? "" : "s"}, with no follow-ups.`;
  }
  const min = questions * 2;
  const max = questions * (1 + followUps);
  const each =
    followUps === 1 ? "one follow-up" : `between 1 and ${followUps} follow-ups`;
  const total = min === max ? `${min} answers` : `about ${min} to ${max} answers`;
  return `Each question gets ${each} based on what you say, so expect ${total} in total.`;
}

function describeRole(field: string, level: string, details: string): string {
  return [level, field, details.trim()].filter(Boolean).join(", ");
}

type Props = {
  capReached: boolean;
  remaining: number;
  cap: number;
  resetsAt: string;
};

export function SetupForm({ capReached, remaining, cap, resetsAt }: Props) {
  const router = useRouter();
  const [caps, setCaps] = useState<Capabilities | null>(null);
  const [field, setField] = useState("");
  const [level, setLevel] = useState("");
  const [role, setRole] = useState("");
  const [length, setLength] = useState<LengthKey>("short");
  const [customQuestions, setCustomQuestions] = useState("4");
  const [customFollowUps, setCustomFollowUps] = useState(String(DEFAULT_FOLLOWUPS));
  const questions = length === "custom" ? Number(customQuestions) : LENGTHS[length].questions;
  const followUps = length === "custom" ? Number(customFollowUps) : LENGTHS[length].followUps;
  const [micReady, setMicReady] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => setCaps(detectCapabilities()), []);

  const blocked = capReached || Boolean(caps && !caps.canRun);
  const canStart = Boolean(caps?.canRun) && micReady && !blocked && !starting;

  async function start() {
    setStarting(true);
    setError(null);
    try {
      const res = await fetch("/api/interviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetRole: describeRole(field, level, role),
          length,
          ...(length === "custom" ? { questions, followUps } : {}),
        }),
      });
      const data = (await res.json()) as {
        interviewId?: string;
        error?: string;
      };
      if (!res.ok || !data.interviewId) {
        setError(data.error ?? "Couldn't start the interview. Please try again.");
        setStarting(false);
        return;
      }
      router.push(`/interview/${data.interviewId}`);
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
      setStarting(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="h1">New interview</h1>
        <p className="mt-1.5 text-ink-soft">
          Behavioral interview.{" "}
          {capReached ? (
            <span className="font-medium text-flag">
              You&rsquo;ve used all {cap} of today&rsquo;s interviews.
            </span>
          ) : (
            <span>
              {remaining} of {cap} interview{remaining === 1 ? "" : "s"} left today.
            </span>
          )}
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-[0.8125rem] text-ink-faint">
          <svg viewBox="0 0 20 20" className="size-3.5 text-ok" aria-hidden>
            <rect x="4" y="9" width="12" height="8.5" rx="1.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
            <path d="M7 9V6.5a3 3 0 0 1 6 0V9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          Private to you. No one else using the app can see your interviews.
        </p>
      </header>

      {capReached && (
        <div role="status" className="rounded-xl border border-line bg-flag-soft p-4">
          <p className="font-semibold text-flag">Daily limit reached</p>
          <p className="mt-1 text-[0.9375rem] leading-relaxed text-ink-soft">
            You can start {cap} interviews a day. Your limit resets at {resetsAt}. You can still
            look at past interviews in History.
          </p>
        </div>
      )}

      {caps && !caps.canRun && (
        <div role="alert" className="rounded-xl border border-line bg-flag-soft p-4">
          <p className="font-semibold text-flag">This browser can&rsquo;t run the interview</p>
          <ul className="mt-2 space-y-1 text-[0.9375rem] text-ink-soft">
            {caps.blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
          <p className="mt-2.5 text-[0.9375rem] text-ink-soft">
            Try updating your browser, or open this page in a different one.
          </p>
        </div>
      )}

      {caps?.canRun && !caps.tested && (
        <div role="status" className="rounded-xl border border-line bg-raised p-4">
          <p className="font-semibold">This browser hasn&rsquo;t been tested</p>
          <p className="mt-1 text-[0.9375rem] leading-relaxed text-ink-soft">
            Your browser can record audio, so the interview should work, but the live transcript
            might not show up. Your answers will still be transcribed for the report.
          </p>
        </div>
      )}

      <div className="card p-5 sm:p-6">
        <div className="space-y-5">
          <fieldset disabled={blocked}>
            <legend className="label">
              Job you&rsquo;re preparing for{" "}
              <span className="font-normal text-ink-faint">(optional)</span>
            </legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <Select
                label="Field"
                placeholder="Select a field"
                value={field}
                onChange={setField}
                options={[
                  { value: "", label: "No preference" },
                  ...FIELDS.map((f) => ({ value: f, label: f })),
                ]}
              />
              <Select
                label="Position level"
                placeholder="Select a level"
                value={level}
                onChange={setLevel}
                options={[
                  { value: "", label: "No preference" },
                  ...LEVELS.map((l) => ({ value: l, label: l })),
                ]}
              />
            </div>
            <label htmlFor="role" className="sr-only">
              Job title or details
            </label>
            <input
              id="role"
              className="field mt-3"
              placeholder="Job title or details, like Frontend intern at a startup"
              value={role}
              maxLength={80}
              autoComplete="off"
              onChange={(e) => setRole(e.target.value)}
            />
            <p className="mt-1.5 text-[0.8125rem] text-ink-faint">
              Questions will be tailored to what you pick. Leave it all blank for general questions.
            </p>
          </fieldset>

          <fieldset disabled={blocked}>
            <legend className="label">Length</legend>
            <div className="grid gap-3 sm:grid-cols-3">
              {LENGTH_OPTIONS.map((option) => {
                const key = option.key;
                const selected = length === key;
                return (
                  <label
                    key={key}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors ${
                      selected
                        ? "border-accent bg-accent-soft"
                        : "border-line-strong bg-surface hover:bg-raised"
                    }`}
                  >
                    <input
                      type="radio"
                      name="length"
                      value={key}
                      checked={selected}
                      onChange={() => setLength(key)}
                      className="mt-0.5 accent-accent"
                    />
                    <span>
                      <span className="block font-semibold">{option.label}</span>
                      <span className="block text-[0.875rem] text-ink-soft">{option.blurb}</span>
                    </span>
                  </label>
                );
              })}
            </div>
            {length === "custom" && (
              <div className="mt-3 grid gap-3 rounded-xl border border-line bg-raised p-3.5 sm:grid-cols-2">
                <Select
                  label="Questions"
                  value={customQuestions}
                  onChange={setCustomQuestions}
                  options={QUESTION_OPTIONS}
                />
                <Select
                  label="Follow-ups per question"
                  value={customFollowUps}
                  onChange={setCustomFollowUps}
                  options={FOLLOWUP_OPTIONS}
                />
              </div>
            )}
            <p className="mt-2 text-[0.8125rem] text-ink-faint">
              {lengthSummary(questions, followUps)}
            </p>
          </fieldset>

          {caps?.canRun && <MicCheck onReady={setMicReady} />}
        </div>

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-lg bg-flag-soft px-3.5 py-3 text-[0.9375rem] text-flag"
          >
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            className="btn btn-primary btn-lg"
            onClick={start}
            disabled={!canStart}
          >
            {starting ? "Preparing your questions…" : "Start interview"}
          </button>
          {!micReady && caps?.canRun && !capReached && (
            <span className="text-[0.875rem] text-ink-faint">Test your microphone first.</span>
          )}
        </div>
      </div>
    </div>
  );
}
