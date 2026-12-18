import assert from "node:assert/strict";
import test from "node:test";
import { answerId, checkComparison, checkRephrase, checkStar, cleanList, clampScore, derivedFixes, verifyQuote, type AnalyzedAnswer } from "../src/lib/analyzer";

const TRANSCRIPT =
  "Last spring my project partner wanted to rewrite our whole backend two weeks before the " +
  "deadline. I pulled the test timings and showed him it would cost us four days.";

test("a quote that really appears in the answer is kept as written", () => {
  assert.equal(
    verifyQuote("rewrite our whole backend", TRANSCRIPT),
    "rewrite our whole backend",
  );
});

test("punctuation and case differences do not reject a real quote", () => {
  assert.equal(verifyQuote('"Rewrite our whole backend!"', TRANSCRIPT), "Rewrite our whole backend!");
});

// F2 requires a quote on every answer, so a paraphrase must never be presented
// as the candidate's own words.
test("a paraphrase is replaced with a span the candidate actually said", () => {
  const quote = verifyQuote("he wanted to redo the entire back end", TRANSCRIPT);
  assert.ok(quote);
  assert.ok(TRANSCRIPT.includes(quote.replace(/…$/, "")));
});

test("an empty transcript yields no quote rather than an invented one", () => {
  assert.equal(verifyQuote("anything at all", ""), null);
});

function answer(overrides: Partial<AnalyzedAnswer>): AnalyzedAnswer {
  return {
    turnId: "t",
    label: "Answer 1",
    note: "",
    quote: "something",
    fillerCount: 0,
    fillerPerMin: 0,
    fillerFlagged: false,
    fillerHits: [],
    answerLengthMs: 60_000,
    lengthFlagged: false,
    rambling: false,
    ramblingQuote: null,
    timeToStartMs: 3_000,
    startFlagged: false,
    tips: [],
    star: null,
    ...overrides,
  };
}

test("fallback fixes come only from measurements that were taken", () => {
  const fixes = derivedFixes([
    answer({ label: "Answer 1", fillerCount: 9, fillerPerMin: 7.7, fillerFlagged: true }),
    answer({ label: "Answer 2", answerLengthMs: 150_000, lengthFlagged: true }),
    answer({ label: "Answer 3", timeToStartMs: 14_000, startFlagged: true }),
  ]);
  assert.ok(fixes.length >= 3);
  assert.ok(fixes.some((f) => f.text.includes("9") && f.answerLabel === "Answer 1"));
  assert.ok(fixes.some((f) => f.text.includes("2:30") && f.answerLabel === "Answer 2"));
  assert.ok(fixes.some((f) => f.text.includes("14 seconds") && f.answerLabel === "Answer 3"));
});

test("a clean set of answers invents no fixes", () => {
  assert.deepEqual(derivedFixes([answer({}), answer({ label: "Answer 2" })]), []);
});

test("the overall score is always a whole number from 1 to 10", () => {
  assert.equal(clampScore(7), 7);
  assert.equal(clampScore(7.6), 8);
  assert.equal(clampScore(0), 1);
  assert.equal(clampScore(14), 10);
  assert.equal(clampScore("9"), 9);
  assert.equal(clampScore(undefined), 6);
});

const TURNS = [
  { label: "Answer 1", transcript: TRANSCRIPT },
  { label: "Answer 2", transcript: "I guess I kind of helped out with the launch a bit." },
];

test("a rephrase keeps the candidate's real sentence and the answer it came from", () => {
  const r = checkRephrase(
    {
      answer_number: 2,
      original: "I guess I kind of helped out with the launch a bit.",
      improved: "I helped run the launch.",
      why: "It sounds more confident.",
    },
    TURNS,
  );
  assert.equal(r?.answerLabel, "Answer 2");
  assert.equal(r?.improved, "I helped run the launch.");
});

test("a rephrase with the wrong answer number still finds the right answer", () => {
  const r = checkRephrase(
    { answer_number: 1, original: "I kind of helped out with the launch", improved: "I helped run the launch.", why: "" },
    TURNS,
  );
  assert.equal(r?.answerLabel, "Answer 2");
});

// The rephrase is shown next to "You said", so it must never misquote.
test("a rephrase whose original was never said is dropped", () => {
  assert.equal(
    checkRephrase({ answer_number: 2, original: "I led the whole launch myself", improved: "x y z", why: "" }, TURNS),
    null,
  );
});

test("checkComparison tidies the comparison and drops an empty one", () => {
  assert.equal(checkComparison(undefined), null);
  assert.equal(checkComparison({ summary: " ", improved: [], still_to_work_on: "" }), null);
  const c = checkComparison({
    summary: " Clearer this time. ",
    improved: ["a", " ", "b", "c", "d"],
    still_to_work_on: "Next time, try ending on the result.",
  });
  assert.deepEqual(c, {
    summary: "Clearer this time.",
    improved: ["a", "b", "c"],
    stillToWorkOn: "Next time, try ending on the result.",
  });
});

test("STAR ratings are kept only when all four parts use a known level", () => {
  assert.deepEqual(
    checkStar({ situation: "clear", task: "brief", action: "clear", result: "missing" }),
    { situation: "clear", task: "brief", action: "clear", result: "missing" },
  );
  assert.equal(checkStar({ situation: "clear", task: "great", action: "clear", result: "clear" }), null);
  assert.equal(checkStar({ situation: "clear" }), null);
  assert.equal(checkStar(undefined), null);
});

test("tip lists drop blanks and repeats and respect the cap", () => {
  assert.deepEqual(cleanList(["  Lead with the result. ", "", "lead with the result", "Name your role.", "Extra"], 2), [
    "Lead with the result.",
    "Name your role.",
  ]);
  assert.deepEqual(cleanList(undefined, 3), []);
});

test("answer IDs are letters, and stay unique past Z", () => {
  assert.equal(answerId(0), "A");
  assert.equal(answerId(25), "Z");
  assert.equal(answerId(26), "AA");
  assert.equal(answerId(31), "AF");
  const ids = Array.from({ length: 32 }, (_, i) => answerId(i));
  assert.equal(new Set(ids).size, 32);
});
