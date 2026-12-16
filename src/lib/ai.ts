import OpenAI from "openai";
import { toFile } from "openai/uploads";
import { rowsOf, withDb } from "./db";
import { env } from "./env";
import { chatCost, sttCost, ttsCost } from "./pricing";
import { appDay } from "./time";

export const PROMPT_VERSION = "v1.4.0";

let client: OpenAI | null = null;

function openai(): OpenAI {
  if (!client) {
    if (!env.openaiKey) throw new AiError("OPENAI_API_KEY is not configured", "config");
    client = new OpenAI({ apiKey: env.openaiKey, maxRetries: 0, timeout: 45_000 });
  }
  return client;
}

export type AiErrorKind = "config" | "timeout" | "rate_limit" | "budget" | "upstream" | "empty";

export class AiError extends Error {
  kind: AiErrorKind;
  constructor(message: string, kind: AiErrorKind = "upstream") {
    super(message);
    this.name = "AiError";
    this.kind = kind;
  }
}

function classify(e: unknown): AiErrorKind {
  const status = (e as { status?: number } | null)?.status;
  const msg = String((e as Error | null)?.message ?? "").toLowerCase();
  if (status === 429) return "rate_limit";
  if (status === 401 || status === 403) return "config";
  if (msg.includes("timeout") || msg.includes("aborted") || (e as { name?: string })?.name === "APIConnectionTimeoutError") {
    return "timeout";
  }
  return "upstream";
}

type LogInput = {
  interviewId?: string | null;
  turnId?: string | null;
  step: string;
  model: string;
  input?: string;
  output?: string;
  responseMs: number;
  costUsd: number;
  inputTokens?: number | null;
  outputTokens?: number | null;
  audioSeconds?: number | null;
  characters?: number | null;
  error?: string | null;
};

/**
 * Every call to an AI service is logged with its step, prompt version, model,
 * input, output, response time, cost and any error (D1, T1).
 */
async function logCall(l: LogInput): Promise<void> {
  try {
    await withDb(
      (s) => s`
        INSERT INTO ai_calls (interview_id, turn_id, step, prompt_version, model, input, output,
                              response_ms, cost_usd, input_tokens, output_tokens, audio_seconds,
                              characters, error)
        VALUES (${l.interviewId ?? null}, ${l.turnId ?? null}, ${l.step}, ${PROMPT_VERSION},
                ${l.model}, ${l.input ?? null}, ${l.output ?? null}, ${Math.round(l.responseMs)},
                ${l.costUsd}, ${l.inputTokens ?? null}, ${l.outputTokens ?? null},
                ${l.audioSeconds ?? null}, ${l.characters ?? null}, ${l.error ?? null})
      `,
    );
  } catch {
    // A logging failure must never break an interview that is otherwise fine.
  }
}

/** Total estimated spend across the whole deployment today, for the budget guard. */
export async function spendTodayUsd(): Promise<number> {
  const day = appDay();
  const rows = await rowsOf<{ total: number }[]>(
    (s) => s`SELECT COALESCE(SUM(cost_usd), 0)::float8 AS total
             FROM ai_calls
             WHERE (created_at AT TIME ZONE ${env.timezone})::date = ${day}::date`,
  );
  return rows[0]?.total ?? 0;
}

let budgetCache: { at: number; spent: number } | null = null;

export async function assertWithinBudget(): Promise<void> {
  if (!env.dailyBudgetUsd || env.dailyBudgetUsd <= 0) return;
  if (!budgetCache || Date.now() - budgetCache.at > 30_000) {
    budgetCache = { at: Date.now(), spent: await spendTodayUsd() };
  }
  const spent = budgetCache.spent;
  if (spent >= env.dailyBudgetUsd) {
    throw new AiError(
      "This demo has reached its daily AI spending limit. Please try again tomorrow.",
      "budget",
    );
  }
}

// ---------------------------------------------------------------------------
// Chat with a strict JSON schema
// ---------------------------------------------------------------------------

export type ChatJsonArgs = {
  step: string;
  interviewId?: string | null;
  turnId?: string | null;
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
  maxOutputTokens?: number;
};

export async function chatJson<T>(args: ChatJsonArgs): Promise<T> {
  const model = env.chatModel;
  const started = Date.now();
  try {
    const res = await openai().chat.completions.create({
      model,
      messages: [
        { role: "system", content: args.system },
        { role: "user", content: args.user },
      ],
      max_completion_tokens: args.maxOutputTokens ?? 1600,
      response_format: {
        type: "json_schema",
        json_schema: { name: args.schemaName, schema: args.schema, strict: true },
      },
    });
    const text = res.choices[0]?.message?.content ?? "";
    const inTok = res.usage?.prompt_tokens ?? 0;
    const outTok = res.usage?.completion_tokens ?? 0;
    await logCall({
      interviewId: args.interviewId,
      turnId: args.turnId,
      step: args.step,
      model,
      input: `${args.system}\n\n---\n\n${args.user}`,
      output: text,
      responseMs: Date.now() - started,
      costUsd: chatCost(model, inTok, outTok),
      inputTokens: inTok,
      outputTokens: outTok,
    });
    if (!text.trim()) throw new AiError("The model returned an empty response", "empty");
    return JSON.parse(text) as T;
  } catch (e) {
    const kind = e instanceof AiError ? e.kind : classify(e);
    await logCall({
      interviewId: args.interviewId,
      turnId: args.turnId,
      step: args.step,
      model,
      input: `${args.system}\n\n---\n\n${args.user}`,
      responseMs: Date.now() - started,
      costUsd: 0,
      error: `${kind}: ${(e as Error).message}`,
    });
    throw e instanceof AiError ? e : new AiError((e as Error).message, kind);
  }
}

// ---------------------------------------------------------------------------
// Speech to text
// ---------------------------------------------------------------------------

export type WordTiming = { word: string; start: number; end: number };
export type Transcription = { text: string; words: WordTiming[]; durationSec: number };

/**
 * Transcribes an answer verbatim. The prompt seeds the model with disfluencies
 * because speech-to-text normally cleans "um" and "uh" out of its output, and
 * the report's filler-word measure depends on them surviving.
 */
export async function transcribeAnswer(args: {
  step: string;
  interviewId: string;
  turnId: string;
  audio: Buffer;
  mime: string;
}): Promise<Transcription> {
  const model = env.sttModel;
  const started = Date.now();
  const ext = args.mime.includes("mp4") || args.mime.includes("m4a") ? "mp4" : args.mime.includes("ogg") ? "ogg" : args.mime.includes("wav") ? "wav" : "webm";
  try {
    const file = await toFile(args.audio, `answer.${ext}`, { type: args.mime });
    const res = (await openai().audio.transcriptions.create({
      file,
      model,
      language: "en",
      response_format: "verbose_json",
      timestamp_granularities: ["word"],
      prompt: "Um, uh, like, you know, I mean, sort of, kind of, basically, so yeah.",
    })) as unknown as {
      text?: string;
      duration?: number;
      words?: { word: string; start: number; end: number }[];
    };
    const durationSec = Number(res.duration ?? 0);
    const out: Transcription = {
      text: (res.text ?? "").trim(),
      words: (res.words ?? []).map((w) => ({ word: w.word, start: w.start, end: w.end })),
      durationSec,
    };
    await logCall({
      interviewId: args.interviewId,
      turnId: args.turnId,
      step: args.step,
      model,
      input: `audio ${args.mime} ${args.audio.length} bytes`,
      output: out.text,
      responseMs: Date.now() - started,
      costUsd: sttCost(model, durationSec),
      audioSeconds: durationSec,
    });
    return out;
  } catch (e) {
    const kind = classify(e);
    await logCall({
      interviewId: args.interviewId,
      turnId: args.turnId,
      step: args.step,
      model,
      input: `audio ${args.mime} ${args.audio.length} bytes`,
      responseMs: Date.now() - started,
      costUsd: 0,
      error: `${kind}: ${(e as Error).message}`,
    });
    throw new AiError((e as Error).message, kind);
  }
}

// ---------------------------------------------------------------------------
// Text to speech
// ---------------------------------------------------------------------------

const VOICE_INSTRUCTIONS =
  "Voice: a real person, a friendly hiring manager in their thirties, chatting across the " +
  "table on a video call. Delivery: conversational and quick, like talking to a colleague, " +
  "not presenting. Keep it moving: no dramatic pauses, no announcer voice, no sing-song. " +
  "Tone: easygoing and curious. Questions end with a natural, casual lift.";

/**
 * Speed setting for models that take one (tts-1). The browser already plays
 * every question faster (see QUESTION_PLAYBACK_RATE in InterviewRunner), so
 * this stays at normal speed to avoid doubling up.
 */
const VOICE_SPEED = 1;

/**
 * Speaks a question as a stream of mp3 audio, so playback can begin as soon as
 * the first bytes arrive instead of after the whole file is made. Tries the
 * configured model, then the fallback model. If both fail the caller falls
 * back to the browser's own speech synthesis, so a text-to-speech outage
 * degrades the voice rather than ending the interview.
 */
export async function speak(args: {
  step: string;
  interviewId: string;
  turnId?: string | null;
  text: string;
}): Promise<{ stream: ReadableStream<Uint8Array>; model: string }> {
  const models = [env.ttsModel, env.ttsFallbackModel].filter(
    (m, i, a) => m && a.indexOf(m) === i,
  );
  let lastError: unknown = null;

  for (const model of models) {
    const started = Date.now();
    try {
      const supportsInstructions = model.startsWith("gpt-");
      const res = await openai().audio.speech.create({
        model,
        voice: env.ttsVoice,
        input: args.text,
        response_format: "mp3",
        ...(supportsInstructions ? { instructions: VOICE_INSTRUCTIONS } : { speed: VOICE_SPEED }),
      } as Parameters<OpenAI["audio"]["speech"]["create"]>[0]);
      if (!res.body) throw new Error("Speech response had no body");
      // Depending on the runtime the body is a web stream or a Node stream;
      // both can be read chunk by chunk.
      const source = res.body as unknown as AsyncIterable<Uint8Array>;

      // Pass the audio through untouched, counting bytes, and log the call
      // once the last byte has been sent.
      let bytes = 0;
      let firstByteMs = 0;
      const iterator = source[Symbol.asyncIterator]();
      const stream = new ReadableStream<Uint8Array>({
        async pull(controller) {
          const { done, value } = await iterator.next();
          if (!done) {
            if (bytes === 0) firstByteMs = Date.now() - started;
            bytes += value.length;
            controller.enqueue(value);
            return;
          }
          controller.close();
          await logCall({
            interviewId: args.interviewId,
            turnId: args.turnId,
            step: args.step,
            model,
            input: args.text,
            output: `${bytes} bytes mp3, first audio after ${firstByteMs} ms`,
            responseMs: Date.now() - started,
            costUsd: ttsCost(model, args.text.length),
            characters: args.text.length,
          });
        },
        async cancel() {
          await iterator.return?.();
        },
      });
      return { stream, model };
    } catch (e) {
      lastError = e;
      await logCall({
        interviewId: args.interviewId,
        turnId: args.turnId,
        step: args.step,
        model,
        input: args.text,
        responseMs: Date.now() - started,
        costUsd: 0,
        characters: args.text.length,
        error: `${classify(e)}: ${(e as Error).message}`,
      });
    }
  }
  throw new AiError((lastError as Error)?.message ?? "Speech synthesis failed", classify(lastError));
}

/** Runs an operation, and on failure retries it exactly once. */
export async function retryOnce<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (first) {
    if (first instanceof AiError && (first.kind === "config" || first.kind === "budget")) throw first;
    try {
      return await fn();
    } catch {
      throw first;
    }
  }
}
