import assert from "node:assert/strict";
import test from "node:test";
import {
  countFillers,
  fillerPerMinute,
  fillerVerdict,
  lengthVerdict,
  startVerdict,
} from "../src/lib/metrics";

test("acceptance check 6: five ums are counted as four, five or six", () => {
  const transcript =
    "Um, so last spring, um, my partner wanted to um rewrite the backend, um, two weeks " +
    "before the deadline, um, and I disagreed.";
  const { count } = countFillers(transcript);
  assert.ok(count >= 4 && count <= 6, `expected 4 to 6, got ${count}`);
});

test("repeated letters still count as one filler", () => {
  assert.equal(countFillers("Ummm, uhh, umm").count, 3);
});

test("the mock report's rate is reproduced: 9 fillers in 70 seconds is flagged", () => {
  const rate = fillerPerMinute(9, 70_000);
  assert.ok(rate !== null);
  assert.equal(rate.toFixed(1), "7.7");
  assert.equal(fillerVerdict(9, 70_000).flagged, true);
});

test("the threshold is strictly more than five a minute", () => {
  assert.equal(fillerVerdict(5, 60_000).flagged, false);
  assert.equal(fillerVerdict(6, 60_000).flagged, true);
});

test("'like' as a verb is not a filler, but a quotative 'like' is", () => {
  assert.equal(countFillers("I like working with that team.").count, 0);
  assert.equal(countFillers("I would like to lead it.").count, 0);
  assert.equal(countFillers("It looks like a scheduling problem.").count, 0);
  assert.equal(countFillers("He was like, we should ship it.").count, 1);
  assert.equal(countFillers("And, like, nobody had tested it.").count, 1);
});

test("'kind of' after a determiner is part of the sentence, not a hedge", () => {
  assert.equal(countFillers("What kind of role are you hiring for?").count, 0);
  assert.equal(countFillers("It was kind of messy at that point.").count, 1);
});

test("'you know' introducing content is not a filler", () => {
  assert.equal(countFillers("You know how release weeks go.").count, 0);
  assert.equal(countFillers("You know that already.").count, 0);
  assert.equal(countFillers("So, you know, we shipped it anyway.").count, 1);
  assert.equal(countFillers("It was late, you know, so we cut scope.").count, 1);
});

test("the filler report names the words it counted", () => {
  const { hits } = countFillers("Um, so, basically, we shipped it.");
  assert.deepEqual(
    hits.map((h) => h.phrase),
    ["um", "basically"],
  );
  assert.ok(hits[0].context.length > 0);
});

test("answer length thresholds match the spec's measure table", () => {
  assert.equal(lengthVerdict(29_000).flagged, true);
  assert.equal(lengthVerdict(30_000).flagged, false);
  assert.equal(lengthVerdict(70_000).flagged, false);
  assert.equal(lengthVerdict(120_000).flagged, false);
  assert.equal(lengthVerdict(120_001).flagged, true);
  assert.equal(lengthVerdict(70_000).value, "1:10");
});

test("time to start is flagged only above ten seconds", () => {
  assert.equal(startVerdict(4_000).flagged, false);
  assert.equal(startVerdict(4_000).value, "4.0 sec");
  assert.equal(startVerdict(10_000).flagged, false);
  assert.equal(startVerdict(10_001).flagged, true);
});

test("an answer too short to rate does not produce a rate", () => {
  assert.equal(fillerPerMinute(2, 400), null);
  assert.equal(fillerVerdict(2, 400).flagged, false);
});
