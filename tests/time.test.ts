import assert from "node:assert/strict";
import test from "node:test";
import { appDay, nextDayBoundary, resetDescription } from "../src/lib/time";

// The spec says "calendar day" without naming a timezone. These check that the
// app's answer is consistent and not simply UTC, which would roll the daily cap
// over in the middle of a New York evening.

test("the calendar day follows the app timezone, not UTC", () => {
  // 02:00 UTC on 12 Dec is still 21:00 on 11 Dec in New York.
  assert.equal(appDay(new Date("2026-12-12T02:00:00Z")), "2026-12-11");
  assert.equal(appDay(new Date("2026-12-11T19:15:00Z")), "2026-12-11");
});

test("the cap resets at local midnight in winter", () => {
  const boundary = nextDayBoundary(new Date("2026-12-11T19:15:00Z"));
  assert.equal(boundary.toISOString(), "2026-12-12T05:00:00.000Z");
});

test("the cap resets at local midnight across a daylight-saving change", () => {
  const boundary = nextDayBoundary(new Date("2026-07-01T19:00:00Z"));
  assert.equal(boundary.toISOString(), "2026-07-02T04:00:00.000Z");
});

test("the reset is described to the user in words with a timezone", () => {
  const text = resetDescription(new Date("2026-12-11T19:15:00Z"));
  assert.match(text, /^midnight E[SD]T, in 9 hours 45 minutes$/);
});
