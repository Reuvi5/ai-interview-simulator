/**
 * The four measures from the spec's measure table.
 *
 * Filler counting deserves a note. The spec defines a filler as any of
 * "um", "uh", "like" (as filler), "you know", "I mean", "sort of", "kind of"
 * and "basically". Four of those are ordinary English words that are only
 * fillers in some positions, and the spec says how to decide for exactly one
 * of them. This module therefore applies an explicit, documented rule set and
 * the report tells the user which words it counted, so a wrong call is visible
 * rather than hidden inside a number.
 */

export const FILLER_THRESHOLD_PER_MIN = 5;
export const SHORT_ANSWER_MS = 30_000;
export const LONG_ANSWER_MS = 120_000;
export const SLOW_START_MS = 10_000;

export type FillerHit = { phrase: string; context: string };
export type FillerResult = { count: number; hits: FillerHit[] };

const CANDIDATES = /\b(you know|i mean|sort of|kind of|basically|um+|uh+|like)\b/gi;

/** Words that make a following "kind of" / "sort of" part of a noun phrase. */
const DETERMINERS = new Set([
  "a", "an", "the", "this", "that", "these", "those", "what", "which", "some",
  "any", "every", "no", "each", "another", "other", "same", "one",
]);

/** Words after which "like" is a verb or a comparison, not a filler. */
const LIKE_CONTENT_BEFORE = new Set([
  "i", "we", "they", "you", "he", "she", "it", "who", "people", "students",
  "would", "d", "do", "does", "did", "don't", "doesn't", "didn't", "really",
  "looks", "look", "looked", "sounds", "sound", "sounded", "feels", "feel",
  "felt", "seems", "seem", "seemed", "smells", "tastes", "acts", "acted",
  "something", "anything", "nothing", "everything", "stuff", "things",
  "someone", "anyone", "much", "more", "most", "exactly", "just",
]);

/** "like" right after these is a quotative or approximator, so a filler. */
const LIKE_FILLER_BEFORE = new Set(["was", "were", "is", "am", "are", "'s", "s", "been", "being"]);

/** Words after which "you know" introduces real content. */
const YOU_KNOW_CONTENT_AFTER = new Set([
  "that", "how", "what", "who", "why", "when", "where", "which", "the", "this",
  "my", "your", "his", "her", "their", "our", "if", "about", "it", "them", "me",
  "nothing", "anything", "something", "a", "an",
]);

function cleanWord(w: string): string {
  return w.toLowerCase().replace(/^[^a-z']+|[^a-z']+$/g, "");
}

function wordBefore(text: string, index: number): string {
  const slice = text.slice(Math.max(0, index - 60), index);
  const words = slice.split(/[\s]+/).filter(Boolean);
  return cleanWord(words[words.length - 1] ?? "");
}

/** The first word following a match that starts at `index` and is `length` long. */
function wordAfter(text: string, index: number, length: number): string {
  const slice = text.slice(index + length, index + length + 60);
  const words = slice.split(/\s+/).filter(Boolean);
  return cleanWord(words[0] ?? "");
}

/** True when the match sits at the start of a clause, where a hedge belongs. */
function atClauseBoundary(text: string, index: number): boolean {
  const before = text.slice(0, index).replace(/\s+$/, "");
  if (before.length === 0) return true;
  const last = before[before.length - 1];
  if (last && ".,!?;:-—–\"'(".includes(last)) return true;
  const prev = wordBefore(text, index);
  return ["and", "but", "so", "because", "or", "then", "well", "okay", "yeah"].includes(prev);
}

function contextAround(text: string, index: number, length: number): string {
  const start = Math.max(0, index - 28);
  const end = Math.min(text.length, index + length + 28);
  return `${start > 0 ? "…" : ""}${text.slice(start, end).trim()}${end < text.length ? "…" : ""}`;
}

export function countFillers(transcript: string): FillerResult {
  const text = (transcript ?? "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"');
  const hits: FillerHit[] = [];

  for (const match of text.matchAll(CANDIDATES)) {
    const raw = match[0];
    const lower = raw.toLowerCase();
    const index = match.index ?? 0;
    let isFiller = false;
    let label = lower;

    if (/^um+$/.test(lower)) {
      isFiller = true;
      label = "um";
    } else if (/^uh+$/.test(lower)) {
      isFiller = true;
      label = "uh";
    } else if (lower === "basically") {
      isFiller = true;
    } else if (lower === "sort of" || lower === "kind of") {
      isFiller = !DETERMINERS.has(wordBefore(text, index));
    } else if (lower === "you know") {
      isFiller = !YOU_KNOW_CONTENT_AFTER.has(wordAfter(text, index, raw.length));
    } else if (lower === "i mean") {
      isFiller = wordAfter(text, index, raw.length) !== "business";
    } else if (lower === "like") {
      const prev = wordBefore(text, index);
      if (LIKE_FILLER_BEFORE.has(prev)) isFiller = true;
      else if (LIKE_CONTENT_BEFORE.has(prev)) isFiller = false;
      else isFiller = atClauseBoundary(text, index) || prev === "";
    }

    if (isFiller) {
      hits.push({ phrase: label, context: contextAround(text, index, raw.length) });
    }
  }

  return { count: hits.length, hits };
}

export function fillerPerMinute(count: number, answerLengthMs: number | null): number | null {
  if (!answerLengthMs || answerLengthMs < 1000) return null;
  return (count / (answerLengthMs / 60000));
}

export type MeasureVerdict = { value: string; flagged: boolean; detail?: string };

export function fillerVerdict(count: number, answerLengthMs: number | null): MeasureVerdict {
  const rate = fillerPerMinute(count, answerLengthMs);
  if (rate === null) {
    return { value: String(count), flagged: false, detail: "answer too short to rate" };
  }
  const flagged = rate > FILLER_THRESHOLD_PER_MIN;
  return {
    value: String(count),
    flagged,
    detail: `${rate.toFixed(1)} per min`,
  };
}

export function lengthVerdict(answerLengthMs: number | null): MeasureVerdict {
  if (answerLengthMs === null) return { value: "--", flagged: false };
  const flagged = answerLengthMs < SHORT_ANSWER_MS || answerLengthMs > LONG_ANSWER_MS;
  const detail =
    answerLengthMs < SHORT_ANSWER_MS
      ? "under 30 sec"
      : answerLengthMs > LONG_ANSWER_MS
        ? "over 2 min"
        : undefined;
  return { value: formatClock(answerLengthMs), flagged, detail };
}

export function startVerdict(timeToStartMs: number | null): MeasureVerdict {
  if (timeToStartMs === null) return { value: "--", flagged: false };
  const flagged = timeToStartMs > SLOW_START_MS;
  return {
    value: `${(timeToStartMs / 1000).toFixed(timeToStartMs < 10000 ? 1 : 0)} sec`,
    flagged,
    detail: flagged ? "over 10 sec" : undefined,
  };
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}
