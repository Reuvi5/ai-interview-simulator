"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MIC_HELP, MicError, openMic, type Mic, type MicProblem } from "@/lib/audio";
import { LevelMeter } from "./LevelMeter";

type Status = "idle" | "opening" | "listening" | "heard" | "problem";

const HEARD_THRESHOLD = 0.08;
const HEARD_SUSTAIN_MS = 180;

/**
 * S4: proves to the user that their voice is being picked up before the
 * interview can start. A level meter is the honest version of that claim: it
 * shows sound arriving, which is as much as a check can know.
 */
export function MicCheck({ onReady }: { onReady: (ready: boolean) => void }) {
  const [status, setStatus] = useState<Status>("idle");
  const [problem, setProblem] = useState<MicProblem>("error");
  const [level, setLevel] = useState(0);
  const [device, setDevice] = useState("");

  const micRef = useRef<Mic | null>(null);
  const frameRef = useRef<number | null>(null);
  const aboveSinceRef = useRef<number | null>(null);
  const heardRef = useRef(false);

  const teardown = useCallback(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
    micRef.current?.close();
    micRef.current = null;
  }, []);

  useEffect(() => teardown, [teardown]);

  const start = useCallback(async () => {
    setStatus("opening");
    heardRef.current = false;
    aboveSinceRef.current = null;
    try {
      const mic = await openMic();
      micRef.current = mic;
      setDevice(mic.deviceLabel);
      setStatus("listening");

      const tick = () => {
        const current = micRef.current;
        if (!current) return;
        const value = current.level();
        setLevel(value);

        if (!heardRef.current) {
          if (value >= HEARD_THRESHOLD) {
            aboveSinceRef.current ??= performance.now();
            if (performance.now() - (aboveSinceRef.current ?? 0) >= HEARD_SUSTAIN_MS) {
              heardRef.current = true;
              setStatus("heard");
              onReady(true);
            }
          } else {
            aboveSinceRef.current = null;
          }
        }
        frameRef.current = requestAnimationFrame(tick);
      };
      frameRef.current = requestAnimationFrame(tick);
    } catch (e) {
      teardown();
      setProblem(e instanceof MicError ? e.problem : "error");
      setStatus("problem");
      onReady(false);
    }
  }, [onReady, teardown]);

  if (status === "problem") {
    const help = MIC_HELP[problem];
    return (
      <div role="alert" className="rounded-xl border border-line bg-flag-soft p-4">
        <p className="font-semibold text-flag">{help.title}</p>
        <ol className="mt-2.5 space-y-1.5 text-[0.875rem] leading-relaxed text-ink-soft">
          {help.steps.map((step, i) => (
            <li key={step} className="flex gap-2">
              <span className="faint tabular-nums">{i + 1}.</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[0.875rem] font-medium text-flag">
          The interview cannot start without a working microphone.
        </p>
        <button type="button" onClick={start} className="btn btn-secondary mt-3.5">
          Check again
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-line bg-raised p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[0.9375rem] font-semibold">
            {status === "heard" ? (
              <span className="inline-flex items-center gap-2 text-ok">
                <CheckIcon /> We can hear you
              </span>
            ) : (
              "Microphone check"
            )}
          </p>
          <p className="mt-0.5 text-[0.8125rem] text-ink-soft">
            {status === "idle" && "Required before the interview can start."}
            {status === "opening" && "Waiting for permission…"}
            {status === "listening" && "Say a few words to test it."}
            {status === "heard" && `Microphone: ${device}`}
          </p>
        </div>

        {status === "idle" && (
          <button type="button" onClick={start} className="btn btn-secondary">
            Check microphone
          </button>
        )}
        {status === "opening" && (
          <span className="text-[0.8125rem] text-ink-faint">Allow access in your browser</span>
        )}
      </div>

      {(status === "listening" || status === "heard") && (
        <div className="mt-3.5">
          <LevelMeter level={level} />
        </div>
      )}
    </div>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 20 20" className="size-4" aria-hidden>
      <path
        d="M4 10.5l4 4 8-9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
