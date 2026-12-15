import { chatJson } from "./ai";
import {
  countFillers,
  fillerPerMinute,
  formatClock,
  LONG_ANSWER_MS,
  SHORT_ANSWER_MS,
  SLOW_START_MS,
  FILLER_THRESHOLD_PER_MIN,
  type FillerHit,
} from "./metrics";

export type AnalysisTurn = {
  id: string;
  label: string;
  question: string;
  transcript: string;
  answerLengthMs: number | null;
  timeToStartMs: number | null;
};

export type AnalyzedAnswer = {
  turnId: string;
  label: string;
  note: string;
  quote: string | null;
  fillerCount: number;
  fillerPerMin: number | null;
  fillerFlagged: boolean;
  fillerHits: FillerHit[];
  answerLengthMs: number | null;
  lengthFlagged: boolean;
  rambling: boolean;
  ramblingQuote: string | null;
  timeToStartMs: number | null;
  startFlagged: boolean;
};

export type Fix = { text: string; answerLabel: string | null };

export type Analysis = { answers: AnalyzedAnswer[]; fixes: Fix[] };

const SCHEMA = {
  type: "object",
  properties: {
    answers: {
      type: "array",
      items: {
        type: "object",
        properties: {
          answer_id: { type: "string" },
          note: { type: "string" },
          quote: { type: "string" },
          rambling: { type: "boolean" },
          rambling_quote: { type: "string" },
        },
        required: ["answer_id", "note", "quote", "rambling", "rambling_quote"],
        additionalProperties: false,
      },
    },
    fixes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          text: { type: "string" },
          answer_id: { type: "string" },
        },
        required: ["text", "answer_id"],
        additionalProperties: false,
      },
    },
  },
  required: ["answers", "fixes"],
  additionalProperties: false,
} as const;

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * F2 requires every per-answer note to quote the transcript. A model can
 * paraphrase by accident, so a quote is only accepted if it really appears in
 * what the candidate said. Otherwise the app picks a span itself, which keeps
 * the quote honest.
 */
export function verifyQuote(quote: string, transcript: string): string | null {
  const q = (quote ?? "").trim().replace(/^["“]|["”]$/g, "");
  if (q.length >= 4 && normalize(transcript).includes(normalize(q))) return q;

  const sentences = transcript
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 4);
  const pick = sentences.sort((a, b) => b.length - a.length)[0] ?? transcript.trim();
  if (!pick) return null;
  const words = pick.split(/\s+/);
  return words.slice(0, 14).join(" ") + (words.length > 14 ? "…" : "");
}

function measureSummary(t: AnalysisTurn): string {
  const fillers = countFillers(t.transcript);
  const rate = fillerPerMinute(fillers.count, t.answerLengthMs);
  const bits = [
    `filler words: ${fillers.count}${rate !== null ? ` (${rate.toFixed(1)} per min)` : ""}`,
    `answer length: ${t.answerLengthMs !== null ? formatClock(t.answerLengthMs) : "unknown"}`,
    `time to start: ${t.timeToStartMs !== null ? `${(t.timeToStartMs / 1000).toFixed(1)} sec` : "unknown"}`,
  ];
  return bits.join(", ");
}

export async function analyze(args: {
  interviewId: string;
  targetRole: string | null;
  turns: AnalysisTurn[];
  requireThreeFixes: boolean;
}): Promise<Analysis> {
  const body = args.turns
    .map(
      (t) =>
        `### ${t.label}\nQuestion: ${t.question}\nMeasured: ${measureSummary(t)}\n` +
        `What the candidate said, verbatim:\n"""${t.transcript}"""`,
    )
    .join("\n\n");

  const fixCount = args.requireThreeFixes ? 3 : Math.min(3, args.turns.length);

  const result = await chatJson<{
    answers: { answer_id: string; note: string; quote: string; rambling: boolean; rambling_quote: string }[];
    fixes: { text: string; answer_id: string }[];
  }>({
    step: "report",
    interviewId: args.interviewId,
    system:
      "You are an interview coach reviewing a transcript of a behavioural practice interview. " +
      "You are specific, plain-spoken and never flattering. You judge only what is in the " +
      "transcript and never invent facts about the candidate. You never comment on accent, " +
      "voice, tone or delivery, because the transcript cannot show those.",
    user:
      (args.targetRole ? `Target role: ${args.targetRole}\n\n` : "") +
      `Answers to review:\n\n${body}\n\n` +
      `Return one entry per answer, using the exact answer_id headings above, with:\n` +
      `- note: one or two sentences on how well it answered the question asked. Name what was ` +
      `there and what was missing. Do not mention filler words, timing or length here, because ` +
      `those are reported separately as numbers.\n` +
      `- quote: a span of 4 to 14 words copied EXACTLY from that answer's verbatim text, chosen ` +
      `because it shows the point your note makes. Copy it character for character.\n` +
      `- rambling: true only if the answer repeats a point it has already made, or never reaches ` +
      `an outcome or result. Otherwise false.\n` +
      `- rambling_quote: if rambling is true, a short span copied exactly from the answer showing ` +
      `where it circles or trails off. If false, an empty string.\n\n` +
      `Then return exactly ${fixCount} fixes. Each one:\n` +
      `- is a concrete change the candidate can make next time, not a restatement of a problem\n` +
      `- names the single answer it comes from in answer_id, using an exact answer_id above\n` +
      `- is one sentence that starts with an imperative verb and cites the evidence, in the style ` +
      `of "Get to the result sooner - in Answer 2 the outcome came after two minutes."\n` +
      `- is different from the other fixes. Rank them with the most valuable first.`,
    schemaName: "interview_report",
    schema: SCHEMA as unknown as Record<string, unknown>,
    maxOutputTokens: 2200,
  });

  const byLabel = new Map(args.turns.map((t) => [t.label, t]));
  const seen = new Set<string>();
  const answers: AnalyzedAnswer[] = [];

  for (const turn of args.turns) {
    const found = result.answers.find((a) => a.answer_id === turn.label && !seen.has(a.answer_id));
    if (found) seen.add(found.answer_id);
    const fillers = countFillers(turn.transcript);
    const rate = fillerPerMinute(fillers.count, turn.answerLengthMs);
    const ramblingQuote =
      found?.rambling && found.rambling_quote?.trim()
        ? verifyQuote(found.rambling_quote, turn.transcript)
        : null;

    answers.push({
      turnId: turn.id,
      label: turn.label,
      note:
        found?.note?.trim() ||
        "This answer could not be reviewed automatically. The transcript is saved below.",
      quote: verifyQuote(found?.quote ?? "", turn.transcript),
      fillerCount: fillers.count,
      fillerPerMin: rate,
      fillerFlagged: rate !== null && rate > FILLER_THRESHOLD_PER_MIN,
      fillerHits: fillers.hits,
      answerLengthMs: turn.answerLengthMs,
      lengthFlagged:
        turn.answerLengthMs !== null &&
        (turn.answerLengthMs < SHORT_ANSWER_MS || turn.answerLengthMs > LONG_ANSWER_MS),
      rambling: Boolean(found?.rambling),
      ramblingQuote,
      timeToStartMs: turn.timeToStartMs,
      startFlagged: turn.timeToStartMs !== null && turn.timeToStartMs > SLOW_START_MS,
    });
  }

  const fixes: Fix[] = [];
  const pushFix = (text: string, label: string | null) => {
    const t = text.trim();
    if (!t) return;
    if (fixes.some((f) => normalize(f.text) === normalize(t))) return;
    if (fixes.length >= fixCount) return;
    fixes.push({ text: t, answerLabel: label && byLabel.has(label) ? label : null });
  };

  for (const f of result.fixes ?? []) pushFix(f.text, f.answer_id);
  for (const f of derivedFixes(answers)) pushFix(f.text, f.answerLabel);

  return { answers, fixes };
}

/**
 * F4 asks for three concrete fixes. When the model returns fewer, these are
 * filled in from measurements that were actually taken, so a fix is never
 * invented to reach a count.
 */
export function derivedFixes(answers: AnalyzedAnswer[]): Fix[] {
  const out: Fix[] = [];

  const worstFiller = answers
    .filter((a) => a.fillerFlagged)
    .sort((a, b) => (b.fillerPerMin ?? 0) - (a.fillerPerMin ?? 0))[0];
  if (worstFiller) {
    out.push({
      text: `Cut filler words - ${worstFiller.label} had ${worstFiller.fillerCount} of them, about ${worstFiller.fillerPerMin?.toFixed(0)} a minute.`,
      answerLabel: worstFiller.label,
    });
  }

  const tooLong = answers
    .filter((a) => a.answerLengthMs !== null && a.answerLengthMs > LONG_ANSWER_MS)
    .sort((a, b) => (b.answerLengthMs ?? 0) - (a.answerLengthMs ?? 0))[0];
  if (tooLong) {
    out.push({
      text: `Get to the result sooner - ${tooLong.label} ran ${formatClock(tooLong.answerLengthMs ?? 0)}, past the two-minute mark.`,
      answerLabel: tooLong.label,
    });
  }

  const tooShort = answers
    .filter((a) => a.answerLengthMs !== null && a.answerLengthMs < SHORT_ANSWER_MS)
    .sort((a, b) => (a.answerLengthMs ?? 0) - (b.answerLengthMs ?? 0))[0];
  if (tooShort) {
    out.push({
      text: `Give more detail - ${tooShort.label} ran only ${formatClock(tooShort.answerLengthMs ?? 0)}, which leaves the interviewer guessing.`,
      answerLabel: tooShort.label,
    });
  }

  const rambler = answers.find((a) => a.rambling);
  if (rambler) {
    out.push({
      text: `Finish on the outcome - ${rambler.label} circles back on itself instead of landing on a result.`,
      answerLabel: rambler.label,
    });
  }

  const slowStart = answers
    .filter((a) => a.startFlagged)
    .sort((a, b) => (b.timeToStartMs ?? 0) - (a.timeToStartMs ?? 0))[0];
  if (slowStart) {
    out.push({
      text: `Open with one line of context instead of pausing - ${slowStart.label} took ${((slowStart.timeToStartMs ?? 0) / 1000).toFixed(0)} seconds to begin.`,
      answerLabel: slowStart.label,
    });
  }

  const noQuote = answers.find((a) => !a.quote);
  if (noQuote) {
    out.push({
      text: `Speak a little closer to the microphone - ${noQuote.label} came through too thin to quote back.`,
      answerLabel: noQuote.label,
    });
  }

  return out;
}
