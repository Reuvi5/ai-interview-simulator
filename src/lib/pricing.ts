/**
 * Cost estimates used for the Team view's "average AI cost per interview".
 *
 * These are published list prices at the time of writing, in US dollars.
 * The spec presents AI cost as if it were an exact figure, but it can only
 * ever be an estimate computed from token and audio usage, so every cost in
 * this product is labelled as estimated.
 */

export type ChatPrice = { inputPerMTok: number; outputPerMTok: number };

const CHAT: Record<string, ChatPrice> = {
  "gpt-4o-mini": { inputPerMTok: 0.15, outputPerMTok: 0.6 },
  "gpt-4o": { inputPerMTok: 2.5, outputPerMTok: 10 },
  "gpt-4.1-mini": { inputPerMTok: 0.4, outputPerMTok: 1.6 },
  "gpt-4.1-nano": { inputPerMTok: 0.1, outputPerMTok: 0.4 },
  "gpt-4.1": { inputPerMTok: 2, outputPerMTok: 8 },
};

const DEFAULT_CHAT: ChatPrice = { inputPerMTok: 0.15, outputPerMTok: 0.6 };

/** Dollars per minute of audio transcribed. */
const STT_PER_MINUTE: Record<string, number> = {
  "whisper-1": 0.006,
  "gpt-4o-transcribe": 0.006,
  "gpt-4o-mini-transcribe": 0.003,
};

/** Dollars per million characters of text spoken. */
const TTS_PER_MCHAR: Record<string, number> = {
  "tts-1": 15,
  "tts-1-hd": 30,
  "gpt-4o-mini-tts": 12,
};

export function chatCost(model: string, inputTokens: number, outputTokens: number): number {
  const p = CHAT[model] ?? DEFAULT_CHAT;
  return (inputTokens / 1_000_000) * p.inputPerMTok + (outputTokens / 1_000_000) * p.outputPerMTok;
}

export function sttCost(model: string, audioSeconds: number): number {
  const perMinute = STT_PER_MINUTE[model] ?? 0.006;
  return (audioSeconds / 60) * perMinute;
}

export function ttsCost(model: string, characters: number): number {
  const perMChar = TTS_PER_MCHAR[model] ?? 15;
  return (characters / 1_000_000) * perMChar;
}

export function formatUsd(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "--";
  if (n === 0) return "$0.00";
  if (n < 0.01) return `$${n.toFixed(4)}`;
  return `$${n.toFixed(2)}`;
}
