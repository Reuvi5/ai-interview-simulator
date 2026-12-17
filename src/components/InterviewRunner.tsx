"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  createRecognition,
  detectCapabilities,
  pickRecorderMime,
} from "@/lib/browser";
import { MIC_HELP, MicError, openMic, startRecording, type Mic, type Recorder } from "@/lib/audio";
import { LevelMeter } from "./LevelMeter";

const MAX_ANSWER_MS = 180_000;
const WARN_AT_MS = 150_000;
const VOICE_THRESHOLD = 0.07;
const VOICE_SUSTAIN_MS = 150;
const UI_INTERVAL_MS = 70;
/** Pace of the browser's own voice, used only when the AI voice is unavailable. */
const BROWSER_VOICE_RATE = 1.08;
/** The AI voice is played faster than it's made, pitch unchanged, for a quicker pace. */
const QUESTION_PLAYBACK_RATE = 1.15;

export type RunnerTurn = {
  id: string;
  text: string;
  kind: "main" | "followup";
  mainNumber: number;
  followupNumber: number;
};

type Phase = "ready" | "asking" | "answering" | "thinking" | "retry" | "ending" | "problem";

type Payload = {
  turnId: string;
  liveTranscript: string;
  timeToStartMs: number | null;
  answerLengthMs: number | null;
  endedByTimeout: boolean;
};

export function InterviewRunner({
  interviewId,
  plannedQuestions,
  turn: initialTurn,
  isRetry = false,
}: {
  interviewId: string;
  plannedQuestions: number;
  turn: RunnerTurn;
  /** A retry of one earlier question: a single answer, no follow-ups. */
  isRetry?: boolean;
}) {
  const router = useRouter();

  const [phase, setPhase] = useState<Phase>("ready");
  const [turn, setTurn] = useState<RunnerTurn>(initialTurn);
  const [transcript, setTranscript] = useState("");
  const [showTranscript, setShowTranscript] = useState(true);
  const [level, setLevel] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [warned, setWarned] = useState(false);
  const [thinkingLabel, setThinkingLabel] = useState("The interviewer is thinking…");
  const [retryReason, setRetryReason] = useState<"empty" | "transcription_failed">("empty");
  const [problem, setProblem] = useState<string | null>(null);
  const [micProblem, setMicProblem] = useState<string | null>(null);
  const [needsManualStart, setNeedsManualStart] = useState(false);
  const [liveAvailable, setLiveAvailable] = useState(true);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [canRetrySubmit, setCanRetrySubmit] = useState(false);

  const micRef = useRef<Mic | null>(null);
  const recorderRef = useRef<Recorder | null>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const frameRef = useRef<number | null>(null);

  const liveEnabledRef = useRef(true);
  const answeringRef = useRef(false);
  const finishingRef = useRef(false);
  const finalTextRef = useRef("");
  const transcriptRef = useRef("");
  const questionEndedAtRef = useRef(0);
  const firstVoiceAtRef = useRef<number | null>(null);
  const aboveSinceRef = useRef<number | null>(null);
  const lastUiRef = useRef(0);
  const pendingAudioRef = useRef<Promise<unknown>[]>([]);
  const lastPayloadRef = useRef<Payload | null>(null);
  const restartsRef = useRef(0);
  const finishRef = useRef<(byTimeout: boolean) => Promise<void>>(async () => {});

  // ---------------------------------------------------------------- teardown
  const stopLoop = useCallback(() => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
  }, []);

  const stopRecognition = useCallback(() => {
    const r = recognitionRef.current;
    recognitionRef.current = null;
    if (!r) return;
    r.onresult = null;
    r.onend = null;
    r.onerror = null;
    try {
      r.stop();
    } catch {
      /* already stopped */
    }
  }, []);

  const releaseQuestionAudio = useCallback(() => {
    audioElRef.current?.pause();
    audioElRef.current = null;
  }, []);

  useEffect(
    () => () => {
      stopLoop();
      stopRecognition();
      releaseQuestionAudio();
      recorderRef.current?.cancel();
      micRef.current?.close();
    },
    [releaseQuestionAudio, stopLoop, stopRecognition],
  );

  // Warn before losing an answer in progress.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (answeringRef.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, []);

  useEffect(() => {
    const caps = detectCapabilities();
    liveEnabledRef.current = caps.liveTranscript;
    setLiveAvailable(caps.liveTranscript);
  }, []);

  // ------------------------------------------------------------- answer loop
  const runLoop = useCallback(() => {
    const tick = () => {
      if (!answeringRef.current) return;
      const mic = micRef.current;
      const now = performance.now();

      if (mic) {
        const value = mic.level();
        if (firstVoiceAtRef.current === null) {
          if (value >= VOICE_THRESHOLD) {
            aboveSinceRef.current ??= now;
            if (now - (aboveSinceRef.current ?? 0) >= VOICE_SUSTAIN_MS) {
              firstVoiceAtRef.current = aboveSinceRef.current ?? now;
            }
          } else {
            aboveSinceRef.current = null;
          }
        }
        if (now - lastUiRef.current >= UI_INTERVAL_MS) {
          lastUiRef.current = now;
          setLevel(value);
          const started = firstVoiceAtRef.current;
          const spoken = started === null ? 0 : now - started;
          setElapsed(spoken);
          if (spoken >= WARN_AT_MS) setWarned(true);
        }
      }

      // I6: the turn ends at three minutes.
      const started = firstVoiceAtRef.current ?? questionEndedAtRef.current;
      if (now - started >= MAX_ANSWER_MS) {
        void finishRef.current(true);
        return;
      }
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
  }, []);

  const ensureMic = useCallback(async (): Promise<Mic | null> => {
    if (micRef.current) return micRef.current;
    try {
      const mic = await openMic();
      micRef.current = mic;
      setMicProblem(null);
      return mic;
    } catch (e) {
      const help = e instanceof MicError ? MIC_HELP[e.problem] : MIC_HELP.error;
      setMicProblem(`${help.title}. ${help.steps[0]}`);
      setPhase("problem");
      return null;
    }
  }, []);

  const startRecognitionIfPossible = useCallback(() => {
    if (!liveEnabledRef.current) return;
    const recognition = createRecognition();
    if (!recognition) {
      liveEnabledRef.current = false;
      setLiveAvailable(false);
      return;
    }
    recognitionRef.current = recognition;
    finalTextRef.current = "";
    restartsRef.current = 0;

    recognition.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const text = result[0]?.transcript ?? "";
        if (result.isFinal) {
          finalTextRef.current = `${finalTextRef.current} ${text.trim()}`.trim();
        } else {
          interim += text;
        }
      }
      const combined = `${finalTextRef.current} ${interim}`.trim();
      transcriptRef.current = combined;
      setTranscript(combined);
    };

    recognition.onerror = (event) => {
      if (["not-allowed", "service-not-allowed", "audio-capture", "language-not-supported"].includes(event.error)) {
        liveEnabledRef.current = false;
        setLiveAvailable(false);
      }
    };

    recognition.onend = () => {
      // Chrome stops listening after a silence. An answer may contain long
      // pauses by design, so start it again.
      if (answeringRef.current && liveEnabledRef.current && restartsRef.current < 60) {
        restartsRef.current += 1;
        try {
          recognition.start();
        } catch {
          /* it will be restarted by the next event, or dropped */
        }
      }
    };

    try {
      recognition.start();
    } catch {
      liveEnabledRef.current = false;
      setLiveAvailable(false);
    }
  }, []);

  const startAnswering = useCallback(async () => {
    if (answeringRef.current) return;
    const mic = await ensureMic();
    if (!mic) return;

    setTranscript("");
    transcriptRef.current = "";
    finalTextRef.current = "";
    firstVoiceAtRef.current = null;
    aboveSinceRef.current = null;
    setElapsed(0);
    setWarned(false);
    setNeedsManualStart(false);
    setProblem(null);
    setCanRetrySubmit(false);
    questionEndedAtRef.current = performance.now();
    finishingRef.current = false;

    try {
      recorderRef.current = startRecording(mic.stream, pickRecorderMime());
    } catch {
      setMicProblem("This browser couldn't start recording. Try updating it, or use a different browser.");
      setPhase("problem");
      return;
    }

    answeringRef.current = true;
    setPhase("answering");
    startRecognitionIfPossible();
    runLoop();
  }, [ensureMic, runLoop, startRecognitionIfPossible]);

  // -------------------------------------------------------------- the asking
  const askQuestion = useCallback(
    async (next: RunnerTurn) => {
      setTurn(next);
      setPhase("asking");
      setNeedsManualStart(false);
      releaseQuestionAudio();

      // The spoken question is a nicety, not the product. If the AI voice
      // can't play, fall back to the browser's own voice, and then to reading
      // it on screen.
      const fallBack = () => {
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          try {
            const utterance = new SpeechSynthesisUtterance(next.text);
            utterance.rate = BROWSER_VOICE_RATE;
            utterance.onend = () => void startAnswering();
            utterance.onerror = () => setNeedsManualStart(true);
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(utterance);
            return;
          } catch {
            /* fall through */
          }
        }
        setNeedsManualStart(true);
      };

      // Point the player straight at the streamed audio so it starts playing
      // as soon as the first bytes arrive, instead of waiting for the file.
      const audio = new Audio();
      audio.preload = "auto";
      audio.defaultPlaybackRate = QUESTION_PLAYBACK_RATE;
      audio.playbackRate = QUESTION_PLAYBACK_RATE;
      audio.preservesPitch = true;
      audioElRef.current = audio;

      let started = false;
      let failed = false;
      const fail = () => {
        if (failed || audioElRef.current !== audio) return;
        failed = true;
        audioElRef.current = null;
        if (started) void startAnswering();
        else fallBack();
      };
      audio.onplaying = () => {
        started = true;
      };
      audio.onended = () => {
        if (audioElRef.current === audio) void startAnswering();
      };
      audio.onerror = fail;
      audio.src = `/api/interviews/${interviewId}/speech?turnId=${encodeURIComponent(next.id)}`;
      try {
        await audio.play();
        // Some browsers reset the rate once the source loads.
        audio.playbackRate = QUESTION_PLAYBACK_RATE;
      } catch {
        fail();
      }
    },
    [interviewId, releaseQuestionAudio, startAnswering],
  );

  const replayQuestion = useCallback(() => {
    const audio = audioElRef.current;
    if (audio) {
      audio.currentTime = 0;
      void audio.play();
      return;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      const utterance = new SpeechSynthesisUtterance(turn.text);
      utterance.rate = BROWSER_VOICE_RATE;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    }
  }, [turn.text]);

  // ------------------------------------------------------------- submitting
  const submit = useCallback(
    async (payload: Payload, audioBlob: Blob | null, mime: string) => {
      lastPayloadRef.current = payload;
      setCanRetrySubmit(false);

      let audioPromise: Promise<unknown> = Promise.resolve();
      if (audioBlob && audioBlob.size > 0) {
        const form = new FormData();
        form.append("turnId", payload.turnId);
        form.append("audio", audioBlob, `answer.${mime.includes("mp4") ? "m4a" : "webm"}`);
        audioPromise = fetch(`/api/interviews/${interviewId}/audio`, {
          method: "POST",
          body: form,
        }).catch(() => undefined);
        pendingAudioRef.current.push(audioPromise);
      }

      const haveLive = payload.liveTranscript.trim().length > 0;
      if (!haveLive) {
        setThinkingLabel("Transcribing your answer…");
        await audioPromise;
      } else {
        setThinkingLabel("The interviewer is thinking…");
      }

      let data: {
        action?: string;
        reason?: "empty" | "transcription_failed";
        turn?: RunnerTurn;
        error?: string;
        interviewFailed?: boolean;
      };
      try {
        const res = await fetch(`/api/interviews/${interviewId}/next`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        data = await res.json();
        if (!res.ok) {
          if (data.interviewFailed) {
            router.push(`/report/${interviewId}`);
            return;
          }
          setProblem(data.error ?? "Something went wrong. Please try again.");
          setCanRetrySubmit(true);
          setPhase("thinking");
          return;
        }
      } catch {
        setProblem(
          "Lost connection to the server. Your answers so far are saved. Try again once you're back online.",
        );
        setCanRetrySubmit(true);
        setPhase("thinking");
        return;
      }

      if (data.action === "retry_answer") {
        setRetryReason(data.reason ?? "empty");
        setPhase("retry");
        return;
      }
      if (data.action === "finished") {
        setPhase("ending");
        await Promise.allSettled(pendingAudioRef.current);
        router.push(`/report/${interviewId}`);
        return;
      }
      if (data.action === "question" && data.turn) {
        await askQuestion(data.turn);
        return;
      }
      setProblem("Something went wrong. Please try again.");
      setCanRetrySubmit(true);
    },
    [askQuestion, interviewId, router],
  );

  const retrySubmit = useCallback(() => {
    const payload = lastPayloadRef.current;
    if (!payload) return;
    setProblem(null);
    setPhase("thinking");
    void submit(payload, null, "");
  }, [submit]);

  const finishAnswer = useCallback(
    async (byTimeout: boolean) => {
      if (finishingRef.current || !answeringRef.current) return;
      finishingRef.current = true;
      answeringRef.current = false;
      stopLoop();
      stopRecognition();

      const doneAt = performance.now();
      const recorder = recorderRef.current;
      recorderRef.current = null;
      let blob: Blob | null = null;
      let mime = "audio/webm";
      if (recorder) {
        const result = await recorder.stop();
        blob = result.blob;
        mime = result.mime;
      }

      const firstVoiceAt = firstVoiceAtRef.current;
      const payload: Payload = {
        turnId: turn.id,
        liveTranscript: transcriptRef.current.trim(),
        timeToStartMs: firstVoiceAt === null ? null : Math.round(firstVoiceAt - questionEndedAtRef.current),
        answerLengthMs: firstVoiceAt === null ? null : Math.round(doneAt - firstVoiceAt),
        endedByTimeout: byTimeout,
      };

      setPhase("thinking");
      await submit(payload, blob, mime);
    },
    [stopLoop, stopRecognition, submit, turn.id],
  );

  // Keep the animation loop pointed at the current turn's handler.
  useEffect(() => {
    finishRef.current = finishAnswer;
  }, [finishAnswer]);

  const endInterview = useCallback(async () => {
    setConfirmEnd(false);
    answeringRef.current = false;
    finishingRef.current = true;
    stopLoop();
    stopRecognition();
    releaseQuestionAudio();
    recorderRef.current?.cancel();
    recorderRef.current = null;
    setPhase("ending");

    await Promise.race([
      Promise.allSettled(pendingAudioRef.current),
      new Promise((r) => setTimeout(r, 8000)),
    ]);

    try {
      await fetch(`/api/interviews/${interviewId}/end`, { method: "POST" });
    } catch {
      /* the report page will report whatever state the server is in */
    }
    router.push(`/report/${interviewId}`);
  }, [interviewId, releaseQuestionAudio, router, stopLoop, stopRecognition]);

  // ------------------------------------------------------------------- views
  const remaining = Math.max(0, MAX_ANSWER_MS - elapsed);
  const speaking = phase === "asking" && !needsManualStart;

  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col px-4 pb-8 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3 py-4">
        <div className="flex items-baseline gap-2.5">
          <span className="text-[0.9375rem] font-semibold">
            {isRetry ? "Retrying a question" : `Question ${turn.mainNumber} of ${plannedQuestions}`}
          </span>
          {turn.followupNumber > 0 && (
            <span className="pill bg-raised text-ink-soft">Follow-up {turn.followupNumber}</span>
          )}
        </div>
        <div className={`flex items-center gap-1 ${isRetry ? "hidden" : ""}`} aria-hidden>
          {Array.from({ length: plannedQuestions }, (_, i) => (
            <span
              key={i}
              className={`h-1.5 w-7 rounded-full ${
                i + 1 < turn.mainNumber ? "bg-accent" : i + 1 === turn.mainNumber ? "bg-accent/55" : "bg-line"
              }`}
            />
          ))}
        </div>
      </header>

      <main className="flex-1 space-y-5">
        {/* Who is talking */}
        <div className="card p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="relative grid size-9 shrink-0 place-items-center rounded-full bg-raised">
              {phase === "answering" ? <MicIcon /> : <SpeakerIcon />}
              {phase === "answering" && <span className="listening-ring" />}
            </span>
            <div>
              <p className="text-[0.8125rem] font-semibold tracking-wide text-ink-faint uppercase">
                {phase === "answering" ? "Listening" : "Interviewer"}
              </p>
              <p className="text-[0.9375rem] text-ink-soft">
                {phase === "ready" && "Ready to start."}
                {speaking && "Reading the question…"}
                {phase === "asking" && needsManualStart && "Read the question, then start your answer."}
                {phase === "answering" &&
                  (firstVoiceAtRef.current === null
                    ? "Start whenever you're ready."
                    : `Recording, ${formatClock(elapsed)}`)}
                {phase === "thinking" && !problem && thinkingLabel}
                {phase === "thinking" && problem && "Paused"}
                {phase === "retry" && "That answer didn't come through."}
                {phase === "ending" && "Finishing up…"}
                {phase === "problem" && "Paused."}
              </p>
            </div>
          </div>

          <h1 className="mt-5 text-[1.3125rem] leading-snug font-[560] tracking-[-0.015em] sm:text-[1.4375rem]">
            {turn.text}
          </h1>

          {phase === "answering" && (
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
              <LevelMeter level={level} bars={28} />
              <span className="font-mono text-[0.8125rem] tabular-nums text-ink-faint">
                {formatClock(elapsed)} / 3:00
              </span>
            </div>
          )}
        </div>

        {/* Controls */}
        {phase === "ready" && (
          <div className="card p-5 sm:p-6">
            <h2 className="h2">Ready?</h2>
            <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-ink-soft">
              The interviewer will read the question out loud, then start recording your answer.
              Take as long as you need. Recording only stops when you click{" "}
              <span className="font-medium text-ink">Done answering</span>.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-lg mt-5"
              onClick={() => void askQuestion(turn)}
            >
              Start
            </button>
          </div>
        )}

        {phase === "asking" && needsManualStart && (
          <div className="card p-5">
            <p className="text-[0.9375rem] text-ink-soft">
              Audio isn&rsquo;t available right now, so the question is shown above instead.
            </p>
            <button
              type="button"
              className="btn btn-primary mt-4"
              onClick={() => void startAnswering()}
            >
              Start answering
            </button>
          </div>
        )}

        {phase === "answering" && (
          <>
            {warned && (
              <p
                role="status"
                className="rounded-xl border border-line bg-flag-soft px-4 py-3 text-[0.9375rem] text-flag"
              >
                {formatClock(remaining)} left. Answers stop recording automatically at 3 minutes.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={() => void finishAnswer(false)}
              >
                Done answering
              </button>
              <button type="button" className="btn btn-secondary" onClick={replayQuestion}>
                Repeat the question
              </button>
              <button
                type="button"
                className="btn btn-ghost ml-auto"
                onClick={() => setConfirmEnd(true)}
              >
                End interview
              </button>
            </div>
            <p className="text-[0.8125rem] text-ink-faint">
              Pausing won&rsquo;t stop the recording. Answers can be up to 3 minutes.
            </p>
          </>
        )}

        {phase === "thinking" && (
          <div className="card p-5">
            {problem ? (
              <>
                <p role="alert" className="font-semibold text-flag">
                  {problem}
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  {canRetrySubmit && (
                    <button type="button" className="btn btn-primary" onClick={retrySubmit}>
                      Try again
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setConfirmEnd(true)}
                  >
                    End interview and see report
                  </button>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-3">
                <span className="size-4 animate-spin rounded-full border-2 border-line-strong border-t-accent" />
                <p className="text-[0.9375rem] text-ink-soft">{thinkingLabel}</p>
              </div>
            )}
          </div>
        )}

        {phase === "retry" && (
          <div className="card border-flag/40 p-5">
            <h2 className="h2 text-flag">
              {retryReason === "transcription_failed"
                ? "Couldn't transcribe that answer"
                : "We didn't hear anything"}
            </h2>
            <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-ink-soft">
              {retryReason === "transcription_failed"
                ? "Something went wrong transcribing your recording, so it wasn't saved. Please answer the same question again."
                : "No speech was picked up, so nothing was saved. Make sure you're not muted, move a little closer to your mic, and try again."}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void startAnswering()}
              >
                Answer again
              </button>
              <button type="button" className="btn btn-secondary" onClick={replayQuestion}>
                Repeat the question
              </button>
              <button
                type="button"
                className="btn btn-ghost ml-auto"
                onClick={() => setConfirmEnd(true)}
              >
                End interview
              </button>
            </div>
          </div>
        )}

        {phase === "problem" && micProblem && (
          <div role="alert" className="card border-flag/40 p-5">
            <h2 className="h2 text-flag">Microphone problem</h2>
            <p className="mt-1.5 text-[0.9375rem] text-ink-soft">{micProblem}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void startAnswering()}
              >
                Try again
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => void endInterview()}>
                End interview
              </button>
            </div>
          </div>
        )}

        {phase === "ending" && (
          <div className="card flex items-center gap-3 p-5">
            <span className="size-4 animate-spin rounded-full border-2 border-line-strong border-t-accent" />
            <p className="text-[0.9375rem] text-ink-soft">Saving your interview…</p>
          </div>
        )}

        {/* Live transcript (I5) */}
        {(phase === "answering" || phase === "thinking" || phase === "retry") && (
          <section className="card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[0.8125rem] font-semibold tracking-wide text-ink-faint uppercase">
                Live transcript
              </h2>
              <button
                type="button"
                className="btn btn-ghost px-2 py-1 text-[0.8125rem]"
                onClick={() => setShowTranscript((v) => !v)}
                aria-expanded={showTranscript}
              >
                {showTranscript ? "Hide" : "Show"}
              </button>
            </div>
            {showTranscript && (
              <p className="mt-2.5 text-[0.9375rem] leading-relaxed text-ink-soft">
                {transcript ||
                  (liveAvailable
                    ? "Your words will show up here as you talk."
                    : "Live transcript isn't available in this browser. Your answer is still being recorded and will be transcribed for the report.")}
              </p>
            )}
            <p className="mt-3 text-[0.75rem] text-ink-faint">
              You&rsquo;ll get feedback after the interview.
            </p>
          </section>
        )}

        {(phase === "ready" || phase === "asking") && (
          <div className="flex">
            <button
              type="button"
              className="btn btn-ghost ml-auto"
              onClick={() => setConfirmEnd(true)}
            >
              End interview
            </button>
          </div>
        )}
      </main>

      {confirmEnd && (
        <div
          className="fixed inset-0 z-40 grid place-items-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="end-title"
        >
          <div className="card w-full max-w-md p-6">
            <h2 id="end-title" className="h2">
              End the interview?
            </h2>
            <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-soft">
              You&rsquo;ll get a report on the answers you&rsquo;ve finished so far.
              {phase === "answering" && " The answer you're giving now won't be included."}
            </p>
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmEnd(false)}
              >
                Keep going
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void endInterview()}>
                End interview
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px] text-live" fill="none" aria-hidden>
      <path
        d="M12 4.5a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-5 0V7A2.5 2.5 0 0 1 12 4.5Z"
        fill="currentColor"
      />
      <path
        d="M6.5 11.5a5.5 5.5 0 0 0 11 0M12 17v3"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function SpeakerIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-[18px] text-accent" fill="none" aria-hidden>
      <path
        d="M4 10v4h3l4 3.5v-15L7 6H4Z"
        fill="currentColor"
      />
      <path
        d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
