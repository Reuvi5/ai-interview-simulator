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

export type Analysis = {
  answers: AnalyzedAnswer[];
  fixes: Fix[];
  /** Overall score out of 10. */
  score: number;
  /** Two encouraging sentences: what went well, then what would raise the score. */
  summary: string;
  strengths: Fix[];
  /** One sentence the candidate said, and a stronger way to say it. */
  rephrase: Rephrase | null;
  /** Only for a retry: how this answer compares with the earlier attempt. */
  comparison: Comparison | null;
};

export type Comparison = { summary: string; improved: string[]; stillToWorkOn: string };

/** The earlier attempt at the same question, when the candidate is retrying it. */
export type PreviousAttempt = {
  question: string;
  transcript: string;
  answerLengthMs: number | null;
  timeToStartMs: number | null;
};

const COMPARISON_SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string" },
    improved: { type: "array", items: { type: "string" } },
    still_to_work_on: { type: "string" },
  },
  required: ["summary", "improved", "still_to_work_on"],
  additionalProperties: false,
} as const;

/** The report schema, plus a comparison when there's an earlier attempt to compare with. */
function reportSchema(withComparison: boolean): Record<string, unknown> {
  if (!withComparison) return SCHEMA as unknown as Record<string, unknown>;
  return {
    ...SCHEMA,
    properties: { ...SCHEMA.properties, comparison: COMPARISON_SCHEMA },
    required: [...SCHEMA.required, "comparison"],
  };
}

/** Tidies the model's comparison. Returns null if it has nothing to say. */
export function checkComparison(
  raw: { summary?: string; improved?: string[]; still_to_work_on?: string } | undefined,
): Comparison | null {
  if (!raw) return null;
  const summary = raw.summary?.trim() ?? "";
  const improved = (raw.improved ?? [])
    .map((s) => String(s).trim())
    .filter(Boolean)
    .slice(0, 3);
  const stillToWorkOn = raw.still_to_work_on?.trim() ?? "";
  if (!summary && improved.length === 0 && !stillToWorkOn) return null;
  return { summary, improved, stillToWorkOn };
}

export type Rephrase = {
  original: string;
  improved: string;
  why: string;
  answerLabel: string | null;
};

/** Keeps a model's score a whole number from 1 to 10, whatever it returned. */
/** The quote, if it really appears in the transcript; otherwise null. */
export function exactQuote(quote: string, transcript: string): string | null {
  const q = (quote ?? "").trim().replace(/^["“]|["”]$/g, "");
  return q.length >= 4 && normalize(transcript).includes(normalize(q)) ? q : null;
}

/**
 * The rephrase only makes sense next to the candidate's real words, so unlike
 * a note's quote there is no substitute: if the model's "original" is not in
 * the answer it points at, the rephrase is dropped.
 */
export function checkRephrase(
  raw: { answer_number: number; original: string; improved: string; why: string } | undefined,
  turns: { label: string; transcript: string }[],
): Rephrase | null {
  if (!raw) return null;
  const named = turns[Number(raw.answer_number) - 1];
  // Check the answer it names first, then the rest: a wrong answer number
  // should not cost a good rephrase.
  for (const turn of named ? [named, ...turns] : turns) {
    const original = exactQuote(raw.original, turn.transcript);
    if (!original) continue;
    const improved = raw.improved?.trim();
    if (!improved || normalize(improved) === normalize(original)) return null;
    return { original, improved, why: raw.why?.trim() ?? "", answerLabel: turn.label };
  }
  return null;
}

export function clampScore(n: unknown): number {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return 6;
  return Math.min(10, Math.max(1, v));
}

const SCHEMA = {
  type: "object",
  properties: {
    answers: {
      type: "array",
      items: {
        type: "object",
        properties: {
          answer_number: { type: "integer" },
          note: { type: "string" },
          quote: { type: "string" },
          rambling: { type: "boolean" },
          rambling_quote: { type: "string" },
        },
        required: ["answer_number", "note", "quote", "rambling", "rambling_quote"],
        additionalProperties: false,
      },
    },
    fixes: {
      type: "array",
      items: {
        type: "object",
        properties: {
          text: { type: "string" },
          answer_number: { type: "integer" },
        },
        required: ["text", "answer_number"],
        additionalProperties: false,
      },
    },
    strengths: {
      type: "array",
      items: {
        type: "object",
        properties: {
          text: { type: "string" },
          answer_number: { type: "integer" },
        },
        required: ["text", "answer_number"],
        additionalProperties: false,
      },
    },
    score: { type: "integer" },
    summary: { type: "string" },
    rephrase: {
      type: "object",
      properties: {
        answer_number: { type: "integer" },
        original: { type: "string" },
        improved: { type: "string" },
        why: { type: "string" },
      },
      required: ["answer_number", "original", "improved", "why"],
      additionalProperties: false,
    },
  },
  required: ["answers", "fixes", "strengths", "score", "summary", "rephrase"],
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
  const exact = exactQuote(quote, transcript);
  if (exact) return exact;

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
  /** For a retry: the earlier answer to the same question. */
  previous?: PreviousAttempt | null;
}): Promise<Analysis> {
  const previous = args.previous ?? null;
  const body = args.turns
    .map(
      (t, i) =>
        `### [${i + 1}] ${t.label}\nQuestion: ${t.question}\nMeasured: ${measureSummary(t)}\n` +
        `What the candidate said, verbatim:\n"""${t.transcript}"""`,
    )
    .join("\n\n");

  const fixCount = args.requireThreeFixes ? 3 : Math.min(3, args.turns.length);
  const strengthCount = Math.min(3, Math.max(2, args.turns.length));

  const result = await chatJson<{
    answers: {
      answer_number: number;
      note: string;
      quote: string;
      rambling: boolean;
      rambling_quote: string;
    }[];
    fixes: { text: string; answer_number: number }[];
    strengths: { text: string; answer_number: number }[];
    score: number;
    summary: string;
    rephrase: { answer_number: number; original: string; improved: string; why: string };
    comparison?: { summary: string; improved: string[]; still_to_work_on: string };
  }>({
    step: "report",
    interviewId: args.interviewId,
    system:
      "You are a supportive, encouraging interview coach reviewing a transcript of a " +
      "behavioral practice interview. Your goal is to help the candidate improve while keeping " +
      "them motivated to keep practicing. Be warm and specific. Lead with what they did well, " +
      "and frame every suggestion as an opportunity (\"Next time, try...\") rather than a " +
      "failure. Never be harsh, sarcastic or discouraging. Stay honest: every compliment must " +
      "point to something actually in the transcript, and you never invent facts about the " +
      "candidate. You never comment on accent, voice, tone or delivery, because the transcript " +
      "cannot show those. Speak to the candidate as \"you\". Write in American English, using " +
      "American spelling.",
    user:
      (args.targetRole ? `Target role: ${args.targetRole}\n\n` : "") +
      `Answers to review. Each heading starts with its number in square brackets:\n\n${body}\n\n` +
      `Return exactly one entry for every answer above, in the same order. Set answer_number to ` +
      `the number in square brackets for that answer. Each entry has:\n` +
      `- note: two sentences on how well it answered the question asked. First name something ` +
      `specific the answer did well. Then give one suggestion, starting with "Next time, try". ` +
      `Do not mention filler words, timing or length here, because those are reported ` +
      `separately as numbers.\n` +
      `- quote: a span of 4 to 14 words copied EXACTLY from that answer's verbatim text, chosen ` +
      `because it shows the point your note makes. Copy it character for character.\n` +
      `- rambling: true only if the answer repeats a point it has already made, or never reaches ` +
      `an outcome or result. Otherwise false.\n` +
      `- rambling_quote: if rambling is true, a short span copied exactly from the answer showing ` +
      `where it circles or trails off. If false, an empty string.\n\n` +
      `Then return exactly ${strengthCount} strengths. Each one:\n` +
      `- is a specific thing the candidate did well, in one sentence, citing the evidence, in ` +
      `the style of "You gave a concrete number - in Answer 2 you cut load time by 40%."\n` +
      `- sets answer_number to the bracketed number of the single answer it comes from\n` +
      `- is different from the other strengths. Rank them with the strongest first.\n\n` +
      `Then return exactly ${fixCount} fixes, framed as next steps. Each one:\n` +
      `- is a concrete change the candidate can make next time, not a restatement of a problem\n` +
      `- sets answer_number to the bracketed number of the single answer it comes from\n` +
      `- is one encouraging sentence that starts with an action verb and cites the evidence, in ` +
      `the style of "Try leading with the result - in Answer 2 the outcome came near the end."\n` +
      `- is different from the other fixes. Rank them with the most valuable first.\n\n` +
      `Then give score: one whole number from 1 to 10 for the interview overall. Be ` +
      `encouraging, and when torn between two scores choose the higher one. Use this guide:\n` +
      `- 9-10: polished answers with a clear situation, specific actions and a result\n` +
      `- 7-8: solid answers that address the question with real examples, even if some detail ` +
      `or results are missing\n` +
      `- 5-6: relevant answers that are thin, vague or missing outcomes\n` +
      `- 3-4: answers that mostly don't address the questions\n` +
      `- 1-2: essentially no real answers\n\n` +
      `Finally, summary: two warm sentences spoken to the candidate. The first says what went ` +
      `well overall. The second names the one thing that would most raise the score.\n\n` +
      `Also return rephrase: the single sentence from the whole interview with the most room to ` +
      `sound stronger - for example vague, hedging, rambling or passive - and a better way to ` +
      `say it.\n` +
      `- answer_number: the bracketed number of the answer it comes from\n` +
      `- original: one sentence of 6 to 45 words, copied EXACTLY from that answer's verbatim ` +
      `text, character for character\n` +
      `- improved: the same point said more clearly and confidently, as the candidate could say ` +
      `it out loud in an interview. Use only facts the candidate actually gave. Never add new ` +
      `facts, numbers, names or results. Keep it about the same length or shorter.\n` +
      `- why: one short, encouraging sentence on what makes the new version stronger.` +
      (previous
        ? `\n\nThe candidate is retrying a question they answered before. Their earlier ` +
          `attempt at the same question, verbatim:\n"""${previous.transcript}"""\n` +
          `Earlier attempt measured: answer length ` +
          `${previous.answerLengthMs !== null ? formatClock(previous.answerLengthMs) : "unknown"}, ` +
          `time to start ${previous.timeToStartMs !== null ? `${(previous.timeToStartMs / 1000).toFixed(1)} sec` : "unknown"}.\n\n` +
          `Return comparison, comparing the new answer above with the earlier attempt:\n` +
          `- summary: two warm sentences. The first says how this attempt compares overall. ` +
          `The second says what would make the next attempt even better.\n` +
          `- improved: up to 3 short, specific things that are better this time, each citing ` +
          `what changed. Only list real improvements you can see in the transcripts. If ` +
          `nothing improved, return an empty array.\n` +
          `- still_to_work_on: one encouraging sentence on the most useful thing still to work ` +
          `on, starting with "Next time, try".`
        : ""),
    schemaName: "interview_report",
    schema: reportSchema(Boolean(previous)),
    maxOutputTokens: 3400,
  });

  const returned = result.answers ?? [];
  // Match on the number we gave the model. If it numbered them differently but
  // returned the right count, fall back to position - the order is fixed by the
  // prompt. A per-answer note is too valuable to drop over a labelling quibble.
  const positional = returned.length === args.turns.length;
  const answers: AnalyzedAnswer[] = [];

  args.turns.forEach((turn, index) => {
    const found =
      returned.find((a) => Number(a.answer_number) === index + 1) ??
      (positional ? returned[index] : undefined);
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
  });

  const labelFor = (n: unknown): string | null => {
    const i = Number(n) - 1;
    return Number.isInteger(i) && i >= 0 && i < args.turns.length ? args.turns[i].label : null;
  };

  const fixes: Fix[] = [];
  const pushFix = (text: string, label: string | null) => {
    const t = text.trim();
    if (!t) return;
    if (fixes.some((f) => normalize(f.text) === normalize(t))) return;
    if (fixes.length >= fixCount) return;
    fixes.push({ text: t, answerLabel: label });
  };

  for (const f of result.fixes ?? []) pushFix(f.text, labelFor(f.answer_number));
  for (const f of derivedFixes(answers)) pushFix(f.text, f.answerLabel);

  const strengths: Fix[] = [];
  for (const s of result.strengths ?? []) {
    const t = s.text?.trim();
    if (!t || strengths.length >= strengthCount) continue;
    if (strengths.some((x) => normalize(x.text) === normalize(t))) continue;
    strengths.push({ text: t, answerLabel: labelFor(s.answer_number) });
  }

  return {
    answers,
    fixes,
    strengths,
    score: clampScore(result.score),
    summary: result.summary?.trim() ?? "",
    rephrase: checkRephrase(result.rephrase, args.turns),
    comparison: previous ? checkComparison(result.comparison) : null,
  };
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
      text: `Try trimming filler words - ${worstFiller.label} had ${worstFiller.fillerCount}, about ${worstFiller.fillerPerMin?.toFixed(0)} a minute. A short pause works just as well.`,
      answerLabel: worstFiller.label,
    });
  }

  const tooLong = answers
    .filter((a) => a.answerLengthMs !== null && a.answerLengthMs > LONG_ANSWER_MS)
    .sort((a, b) => (b.answerLengthMs ?? 0) - (a.answerLengthMs ?? 0))[0];
  if (tooLong) {
    out.push({
      text: `Try getting to the result a little sooner - ${tooLong.label} ran ${formatClock(tooLong.answerLengthMs ?? 0)}, and under two minutes tends to land best.`,
      answerLabel: tooLong.label,
    });
  }

  const tooShort = answers
    .filter((a) => a.answerLengthMs !== null && a.answerLengthMs < SHORT_ANSWER_MS)
    .sort((a, b) => (a.answerLengthMs ?? 0) - (b.answerLengthMs ?? 0))[0];
  if (tooShort) {
    out.push({
      text: `Try adding a bit more detail - ${tooShort.label} ran ${formatClock(tooShort.answerLengthMs ?? 0)}, and there's room to walk through what you did and how it turned out.`,
      answerLabel: tooShort.label,
    });
  }

  const rambler = answers.find((a) => a.rambling);
  if (rambler) {
    out.push({
      text: `Try finishing on the outcome - ${rambler.label} had a good start and would be even stronger ending on the result.`,
      answerLabel: rambler.label,
    });
  }

  const slowStart = answers
    .filter((a) => a.startFlagged)
    .sort((a, b) => (b.timeToStartMs ?? 0) - (a.timeToStartMs ?? 0))[0];
  if (slowStart) {
    out.push({
      text: `Try opening with one line of context while you gather your thoughts - ${slowStart.label} took ${((slowStart.timeToStartMs ?? 0) / 1000).toFixed(0)} seconds to begin.`,
      answerLabel: slowStart.label,
    });
  }

  const noQuote = answers.find((a) => !a.quote);
  if (noQuote) {
    out.push({
      text: `Try speaking a little closer to the microphone - ${noQuote.label} came through quietly.`,
      answerLabel: noQuote.label,
    });
  }

  return out;
}
