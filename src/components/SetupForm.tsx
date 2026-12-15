"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { detectCapabilities, type Capabilities } from "@/lib/browser";
import { LENGTHS, type LengthKey } from "@/lib/types";
import { MicCheck } from "./MicCheck";

type Props = {
  capReached: boolean;
  remaining: number;
  cap: number;
  exempt: boolean;
  resetsAt: string;
};

export function SetupForm({ capReached, remaining, cap, exempt, resetsAt }: Props) {
  const router = useRouter();
  const [caps, setCaps] = useState<Capabilities | null>(null);
  const [role, setRole] = useState("");
  const [length, setLength] = useState<LengthKey>("short");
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
        body: JSON.stringify({ targetRole: role, length }),
      });
      const data = (await res.json()) as { interviewId?: string; error?: string };
      if (!res.ok || !data.interviewId) {
        setError(data.error ?? "The interview could not be started. Please try again.");
        setStarting(false);
        return;
      }
      router.push(`/interview/${data.interviewId}`);
    } catch {
      setError(
        "We could not reach the server. Check your connection and try again.",
      );
      setStarting(false);
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="h1">New interview</h1>
        <p className="mt-1.5 text-ink-soft">
          Behavioural interview.{" "}
          {exempt ? (
            <span>No daily limit on this account.</span>
          ) : capReached ? (
            <span className="font-medium text-flag">
              You have used all {cap} interviews for today.
            </span>
          ) : (
            <span>
              {remaining} of {cap} interview{remaining === 1 ? "" : "s"} left today.
            </span>
          )}
        </p>
      </header>

      {capReached && !exempt && (
        <div role="status" className="rounded-xl border border-line bg-flag-soft p-4">
          <p className="font-semibold text-flag">Daily limit reached</p>
          <p className="mt-1 text-[0.9375rem] leading-relaxed text-ink-soft">
            Each account can start {cap} interviews a day. Your limit resets at {resetsAt}. Your
            past interviews are still in History.
          </p>
        </div>
      )}

      {caps && !caps.canRun && (
        <div role="alert" className="rounded-xl border border-line bg-flag-soft p-4">
          <p className="font-semibold text-flag">This browser cannot run the interview</p>
          <ul className="mt-2 space-y-1 text-[0.9375rem] text-ink-soft">
            {caps.blockers.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
          <p className="mt-2.5 text-[0.9375rem] text-ink-soft">
            Open this site in the current version of Chrome, Edge or Safari.
          </p>
        </div>
      )}

      {caps?.canRun && !caps.tested && (
        <div role="status" className="rounded-xl border border-line bg-raised p-4">
          <p className="font-semibold">This browser has not been tested</p>
          <p className="mt-1 text-[0.9375rem] leading-relaxed text-ink-soft">
            The interview is tested on the current Chrome, Edge and Safari. Your browser can record
            audio, so it should work, but the live transcript during the interview may be missing.
            Your answers are still transcribed afterwards for the report.
          </p>
        </div>
      )}

      <div className="card p-5 sm:p-6">
        <div className="space-y-5">
          <div>
            <label htmlFor="role" className="label">
              Target role <span className="font-normal text-ink-faint">(optional)</span>
            </label>
            <input
              id="role"
              className="field"
              placeholder="Software intern"
              value={role}
              maxLength={80}
              autoComplete="off"
              onChange={(e) => setRole(e.target.value)}
              disabled={blocked}
            />
            <p className="mt-1.5 text-[0.8125rem] text-ink-faint">
              The questions are written for this role. Leave it blank for general questions.
            </p>
          </div>

          <fieldset disabled={blocked}>
            <legend className="label">Length</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {(Object.keys(LENGTHS) as LengthKey[]).map((key) => {
                const option = LENGTHS[key];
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
            <p className="mt-2 text-[0.8125rem] text-ink-faint">
              Each question is followed by one or two follow-ups, so expect roughly{" "}
              {LENGTHS[length].questions * 2} to {LENGTHS[length].questions * 3} answers in total.
            </p>
          </fieldset>

          {caps?.canRun && <MicCheck onReady={setMicReady} />}
        </div>

        {error && (
          <p role="alert" className="mt-5 rounded-lg bg-flag-soft px-3.5 py-3 text-[0.9375rem] text-flag">
            {error}
          </p>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
          <button type="button" className="btn btn-primary btn-lg" onClick={start} disabled={!canStart}>
            {starting ? "Writing your questions…" : "Start interview"}
          </button>
          {!micReady && caps?.canRun && !capReached && (
            <span className="text-[0.875rem] text-ink-faint">
              Run the microphone check first.
            </span>
          )}
        </div>
      </div>

      <p className="text-[0.8125rem] text-ink-faint">
        Works in the current Chrome, Edge and Safari, on a laptop, desktop or phone.
      </p>
    </div>
  );
}
