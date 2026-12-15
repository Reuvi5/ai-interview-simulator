# What is wrong with the AI Interview Simulator v1 spec

A review of *AI Interview Simulator — v1 Spec* (dated Dec 8, 2026), written while
implementing it. Every item below is something that is self-contradictory,
impossible as written, undecidable, or an artifact of the document having been
generated rather than thought through. Quotes are from the spec.

The spec is useful and mostly buildable — this is a list of the places where it
is not, and what this implementation did instead.

---

## 1. The spec contradicts itself

### 1.1 A turn both can and cannot be ended by anything but the user

- **I2:** "A turn ends **only** when the user clicks Done answering. A pause never ends it."
- **I6:** "An answer may run 3 minutes. The user is warned at 2:30, and **the turn ends at 3:00**."

These are in the same section and cannot both hold. I6 is exactly the kind of
automatic cut-off that I2 forbids and that the problem statement is built to
oppose.

**What we did:** implemented I6's cap, because an uncapped turn makes the daily
cost and the 25-minute "Short" interview worse, and told the user the truth on
screen: *"Pausing never ends your turn. An answer can run 3 minutes."* The user
is warned at 2:30 with a live countdown, so the cut-off is never a surprise.

### 1.2 The report both ends and begins with the top 3 fixes

- **F4:** "The report **ends** with the top 3 things to fix."
- The caption above the mock-up: "The report **leads** with the three fixes."
- The mock-up itself puts "Top 3 things to fix" above Answer 1.

Two of the three say "first" and one says "last". A requirement list and the
picture next to it disagree.

**What we did:** followed the mock-up and the caption. The fixes are the first
thing on the screen, which is also the only sensible ordering — they are the
part a user acts on.

### 1.3 Recordings are both private and shared with the team

- **P4:** "Recordings and transcripts go **only** to the AI services that process them. They are **not shared** or used for anything else."
- **A4:** the user must accept that "the team and the instructor can read and hear them".
- **T1:** staff "can list every user's interviews … and open any of them: transcript, audio, report".

P4 is false as written, and it is the one line a privacy-conscious reader would
quote back. It needed to say *"and to the team and instructor accounts named in
the configuration"*.

**What we did:** implemented A4 and T1 — i.e. the sharing that actually exists —
and wrote the notice and the documentation to match reality rather than P4.

### 1.4 "Delivery" is both the problem and out of scope

- **Problem statement:** today's tools "say nothing about **your delivery**" — this is listed as a reason the product should exist.
- **Not required in v1:** "Feedback on vocal tone and **delivery**".

The document names a gap as its justification and then excludes closing that gap
from the release. The headline promise ("find out how you came across") is also
only partly deliverable from a transcript.

**What we did:** kept v1's scope and did not fake delivery feedback. The product
says what it measures and does not claim to judge tone — the analyzer prompt is
explicitly told never to comment on accent, voice or tone, because the
transcript cannot show them.

### 1.5 P1 is absolute but T1 requires breaking it

- **P1:** "A user cannot reach another user's interview, transcript or audio by **any** link or address."
- **T1:** staff open any user's interview, transcript and audio.

P1 needed to be scoped to the User role. As written, passing T1 fails P1.

**What we did:** read P1 as applying to the User role. Authorization is checked
on every read: a User gets their own interviews only, staff get everything.

### 1.6 H2 promises a report that a failed interview does not have

- **H2:** "Opening one shows the full transcript, audio playback for each answer, **and the report**."
- The History mock-up shows a row with status **Failed** and an **Open** link.
- The failure table says a failed interview is saved "with what was captured", and
  a report that cannot be produced leaves the Report screen offering "a Retry button".

So opening a failed interview must show something H2 says is always there and
that by definition is not.

**What we did:** opening a failed interview shows what the failure was, every
answer that was captured, and — if there are answers — an explicit button to
review them. No empty report shell pretending to be a report.

---

## 2. Requirements that cannot be met as written

### 2.1 "Exactly 3 fixes" forces the product to invent criticism

- **Acceptance check 5:** the report shows "… and **exactly 3** fixes".
- **F4:** each fix "is concrete and **points to a specific answer**".
- **I7 / check 7:** an interview can end after a single answer and still gets a report.

One answer, three concrete, distinct, evidence-backed fixes, all pointing at the
same answer, is not something you can honestly produce. A fixed quota of
criticism guarantees fabrication on short interviews. This is the clearest
AI-written tell in the document: a round number asserted as a requirement with
no thought for the degenerate case.

**What we did:** a completed interview gets exactly 3 fixes (so check 5 passes).
An interview that ended early gets at most 3 — as many as the evidence supports.
Where the model returns fewer than needed, the gap is filled from measurements
that were actually taken (filler rate, length, time to start, rambling), never
from invention. The heading reads "Top 2 things to fix" when there are two.

### 2.2 The 5-second reply budget has no mechanism and no test

**I4:** "The interviewer starts speaking within **5 seconds** of Done answering."

Between those two moments the product must upload the audio, transcribe it,
generate a follow-up that refers to something specific in it, and synthesise
speech. Done in series on a cold serverless function that is not reliably under
5 seconds. The spec requires the outcome and specifies none of the machinery:
no streaming, no required loading state, no stated behaviour when it overruns.
**No acceptance check covers I4 at all** — the one hard latency number in the
document is the one nobody tests.

**What we did:** the browser's own speech recognition produces a transcript
*during* the answer, so at "Done answering" the follow-up can be generated
immediately, in parallel with the audio upload and the accurate server-side
transcription used for the report. The question text appears in about a second
and a half and the voice follows. Where live recognition is unavailable
(Firefox, some iOS configurations) the server transcribes first and the screen
says *"Writing down what you said…"* rather than showing an unexplained wait.

### 2.3 D2 asks for a comparison that nothing in the spec can produce

**D2:** "A saved interview is enough to rerun the analyzer offline with a new
prompt and **compare the new report with the old one**."

But the saved-records table stores the prompt version only on the *AI call log*,
never on the report, so there is no recorded answer to "which prompt produced
this report". And no comparison tool, screen or export format is specified
anywhere — "compare" is a requirement with no surface.

**What we did:** every report stores the prompt version and model that produced
it, and the export includes the full AI call log with each call's prompt,
version, model, timing and cost. That makes an offline re-run and comparison
possible, which is the substance of D2 even though the spec never says where it
happens.

### 2.4 The microphone check cannot prove what the spec says it proves

The caption claims Setup "**proves** the microphone works before the interview
can start". A level meter proves that sound is arriving. It cannot prove the
audio is intelligible, that the right device is selected, or that
speech-to-text will return words — and the spec's own failure table concedes
this by handling "Nothing was transcribed" as a separate case.

**What we did:** kept the check (it catches the common failures: muted, blocked,
wrong device, no device) and worded it honestly — "We can hear you" — rather
than claiming proof.

---

## 3. The measures are not decidable as defined

### 3.1 Filler counting is specified as if transcripts were verbatim

The filler list is "um", "uh", "like" (as filler), "you know", "I mean", "sort
of", "kind of", "basically".

Two problems, and the second is the most serious technical hole in the document:

1. **Four of those eight are only fillers in some positions.** The spec marks
   the ambiguity for exactly one of them — `"like" (as filler)` — and says
   nothing about how to decide. *"What kind of role is it?"* and *"it was kind of
   messy"* both contain "kind of". *"You know how release weeks go"* and *"so,
   you know, we shipped it"* both contain "you know". The spec gives no rule, so
   two correct implementations will produce different numbers from the same
   audio.
2. **Speech-to-text removes disfluencies by default.** Whisper and most
   production ASR tidy "um" and "uh" out of their output. The spec defines a
   measure whose entire input is normally deleted before it arrives, and never
   says which transcript to count from — even though it describes *two* different
   transcripts (I5's live transcript on screen, and the Turn record's "answer
   transcript"), which in practice contain different numbers of fillers.

**What we did:** transcription is prompted to keep disfluencies, and the count
is taken from that verbatim transcript, never from the live one. The
disambiguation rules are written down in `src/lib/metrics.ts`, covered by unit
tests, and — most importantly — **the report shows the user every word it
counted and the phrase around it**, so a wrong call is visible instead of
hidden inside a number. The documentation says the count is close rather than
exact.

### 3.2 Acceptance check 6 quietly admits the measure is unreliable

**Check 6:** "Say 'um' five times in one answer → The filler count for that
answer is **4, 5 or 6**."

Counting is exact arithmetic. If you say "um" five times, a correct counter
returns five. A ±1 tolerance is not a test of counting — it is an admission that
the pipeline loses or adds one, written into the spec as though it were a
requirement. Elsewhere (F3, the mock-up's "Filler words 9") the same number is
presented to the user as a fact.

**What we did:** the check passes, and the implementation is deterministic for
"um" and "uh", which are unconditionally fillers. A test asserts the 4–6 range
and a second asserts the exact behaviour.

### 3.3 Answer length is defined so that the longest allowed answer is always wrong

- **Measure table:** answer length is flagged "over **2 minutes**".
- **I6:** an answer "may run **3 minutes**", with a warning at 2:30.

The product therefore invites up to three minutes while guaranteeing that
anything past two is marked a problem. The last minute of every answer exists
only to earn a flag. Either the cap should be 2:00 or the flag should be at
3:00; the spec never reconciles them, and the warning at 2:30 is positioned as
if 2:30 were the meaningful boundary, which under the measure table it is not.

**What we did:** implemented both numbers exactly as written, because they are
each testable, and said so plainly in the documentation. This is the deviation
we would most like to discuss with the authors.

### 3.4 "Time to start" penalises the one behaviour the product is built to allow

The problem statement's first complaint is that existing tools "cut you off when
you pause **to think**". I2 promises "A pause never ends it". And then the
measure table flags "time to start" over **10 seconds** — i.e. the product
invites you to think and then marks you down for thinking for more than ten
seconds, at the single moment when thinking is most legitimate.

**What we did:** kept the measure and the threshold, and wrote the documentation
to explain *why* it exists — a long silence reads as hesitation to a real
interviewer — rather than letting it read as a punishment for using the feature.

### 3.5 Silence for the whole answer is undefined

Answer length is "time from the user's **first word**" and time to start is
"time … to the user's first word". If there is no first word, both are
undefined, and the spec never says what the report shows. "Nothing was
transcribed" covers the transcript but not the two measures derived from timing.

**What we did:** both measures read `--` with no flag, and the answer is sent
back to be re-answered rather than scored.

### 3.6 Both timing measures are client-reported, and the spec treats them as facts

"First word" and the Done click can only be observed in the browser. The Turn
record stores `time to start` and `answer length` without noting that they are
values the client supplied, which matters for a product whose Team view treats
them as evaluation data.

**What we did:** timings are measured in the browser from the audio signal, and
the stored audio and verbatim transcript are kept alongside them so any
measurement can be re-derived offline.

---

## 4. Counting and structure errors

### 4.1 "3 questions" is not 3 answers, and the mock-ups say it is

- **S3:** Short is "3 questions", Standard is "5 questions".
- **I3:** "After each answer the interviewer asks **1 or 2 follow-ups**."
- **Interview mock-up:** "Question 2 of 3".
- **Report mock-up:** exactly three answers — Answer 1, Answer 2, Answer 3 — for a Short interview.
- **F2/F3:** "**For each answer**" there is a note, a quote and the four measures.

If every main question produces one or two follow-ups, a Short interview
produces six to nine answers, not three. So either the Report mock-up is wrong,
or follow-ups are not answered — which contradicts I3. The spec never says
whether a follow-up counts as a "question" in the counter, gets its own
per-answer entry, or is measured at all.

A second consequence nobody costed: at up to three minutes per answer, a
"**Short**" interview can run past 25 minutes. The length labels describe the
number of prompts, not the length of anything.

**What we did:** follow-ups are answers. Each gets a note, a quote and the four
measures, labelled "Answer 2, follow-up 1" and grouped under its main question.
The counter shows "Question 2 of 3" for main questions with a separate
"Follow-up 1" marker, so the number in the header still means what it says.
Setup tells the user to expect roughly 6–9 answers for a Short interview.

### 4.2 I3 recurses forever if read literally

"After **each answer** the interviewer asks 1 or 2 follow-ups" — a follow-up is
answered, so that answer gets follow-ups, which are answered, and so on. The
intended reading is obviously "after each *main* answer".

**What we did:** one or two follow-ups per main question, enforced in code
rather than left to the model: the first follow-up is mandatory, a third is
impossible, and only the second is a judgement call.

### 4.3 "There are six screens" undercounts the spec's own screens

Sign-in, Setup, Interview, Report, History, Team view is six. But the spec also
requires:

- a **landing page** — A1 says "nothing beyond the landing page works signed out", and no landing page is specified, mocked or counted anywhere;
- the **recording notice**, a distinct state with its own two buttons;
- a **staff interview detail view** showing "transcript, audio, report, rating and AI call logs" — a different screen from the user's own Report, because of the AI call logs.

**What we did:** built nine screens: landing, notice, Setup, Interview, Report,
History, Team view, documentation, and the staff view of a report (the report
screen with the AI call log appended, so there is one detail view rather than
two that can drift apart).

### 4.4 The Team view summary cannot account for its own interviews

**T3** asks for "interviews started, completed and failed". "Ended early" is a
first-class status everywhere else in the spec — the History mock-up shows one —
but the summary omits it, so the figures can never add up. The mock-up shows it:
42 started, 35 completed, 3 failed, and four interviews with nowhere to go. (The
spec does disclaim its sample numbers, so the mock-up is not the error — the
missing status in T3 is.)

**What we did:** the summary reports started, completed, ended early, failed and
in progress, so the first four always reconcile against the first.

---

## 5. Cost, abuse and the daily cap

### 5.1 Cost is unbounded by design

Three requirements combine badly:

- **A2:** "**Any** Google account may sign in. Classmates and peer reviewers need no invitation."
- **A3:** the only spend control is "at most 3 interviews **per calendar day**", and it is **per account**.
- **Failure table:** "A failed interview does **not** count toward the daily cap."

Google accounts are free and unlimited, so a per-account cap is not a cap on
anything. And since failures are free, a caller who can make calls fail has an
unmetered path to spending the owner's money — the mock-up itself shows a failed
interview costing $0.12.

**What we did:** kept A3 exactly, and added a deployment-wide daily spending
ceiling (`DAILY_GLOBAL_BUDGET_USD`, default $25) that refuses new work with a
clear message instead of running up an unbounded bill. Spoken questions are
owner-only and browser-cached so they cannot be used as a cost pump. This is an
operational guard, not a product feature: nobody sees it unless it trips.

### 5.2 "Calendar day" has no timezone, and the UI must name the reset time

**A3** says "per calendar day" and **check 9** requires that Start "shows the
reset time". A reset time cannot be stated without a timezone, and the spec
never gives one. Server UTC would roll the cap over at 7pm in New York.

**What we did:** the timezone is explicit configuration (`APP_TIMEZONE`,
default `America/New_York`), the day is computed in it, and the user is told
"midnight EST, in 6 hours 20 minutes". Unit tests cover the boundary and a
daylight-saving transition.

### 5.3 AI cost is presented as if it were measured

The Team view shows "Average AI cost **$0.38**" and per-interview costs to the
cent. Model APIs bill for tokens and audio seconds; a dollar figure is always a
*computed estimate* against a price list that changes. The spec never says so,
never says which models, and never says who pays.

**What we did:** costs are computed from recorded token and audio usage against
a price table in `src/lib/pricing.ts`, and every cost in the interface is
labelled "estimated".

---

## 6. The acceptance checks are not a definition of done

**"v1 is done when every check below passes on the live site."** It is not.
The 14 checks leave these numbered requirements with no test at all:

| Untested | What it requires |
|---|---|
| I1 | the interviewer speaks each question aloud |
| I4 | **the 5-second reply budget** — the only hard latency number in the spec |
| I5 | who is talking, the current question, a hideable transcript, no scores shown |
| I6 | the 3-minute cap and the 2:30 warning |
| S2 | questions actually fit the target role |
| S3 | Standard really asks 5 questions |
| F5 | the 1–5 rating is saved |
| D2 | an offline re-run is possible |
| T3 | the summary figures |
| A5, A6 | the three roles, and a roster changeable without a code change |
| P2, P4, P5 | audio not publicly reachable, data handling, HTTPS |
| Failure table | unsupported browser, nothing transcribed, AI error with one retry, connection lost, report retry — **five of the seven failure cases** |

A build that passes all 14 checks can ship with no retry logic, no browser
message, no handling of an empty answer, a report that never retries, and a
one-interviewer voice that never speaks. Asserting completeness over a list that
covers roughly half the requirements is the document's most consequential flaw.

### 6.1 Check 14 tests the wrong thing

**Check 14:** "Search the page source and the repository for keys → None found."

This tests for the *absence of a string*. It passes on a product with an
unauthenticated endpoint that proxies the model with the key server-side — the
key is nowhere in the source and anyone on the internet can spend it. The real
requirement is that no unauthenticated path reaches a paid service.

**What we did:** no secret is in the client bundle or the repository (`.env*` is
git-ignored and `.env.example` ships with empty values), *and* every route that
spends money requires a session and checks ownership. `/api/health` reports
which configuration is missing without revealing any value.

### 6.2 Check 3 is a good check the spec cannot pass by accident

**Check 3:** stay silent for 15 seconds mid-answer, keep talking, "the
transcript holds both parts".

Browser speech recognition stops listening after a silence, so a naive live
transcript loses everything after the pause — precisely the behaviour the
product exists to fix. The spec asserts the outcome without noting the hazard.

**What we did:** recognition is restarted automatically whenever it ends while
the turn is still open, and the authoritative transcript comes from the
continuous recording rather than from the live stream, so a pause of any length
cannot lose words.

---

## 7. Privacy, consent and law

These are design choices rather than internal contradictions, but they are the
ones a reviewer should push back on hardest.

### 7.1 A control named "Delete" that does not delete

**H3:** "The user can delete an interview after confirming. It disappears from
that user's History, but **nothing is erased**."

A button labelled Delete that hides data and keeps it is a dark pattern, however
clearly the notice is worded. The honest labels are *Hide*, *Archive* or *Remove
from my history*. In several jurisdictions a voice recording is personal (in
some, biometric) data and a deletion request has to be honoured; "nothing is
erased" is not a position a product can simply assert.

**What we did:** implemented the behaviour as specified, because it is what the
team's evaluation depends on, and made the naming honest everywhere the user
meets it: the confirmation is headed "Remove this interview from your History?",
the button says "Remove from my History", and both the notice and the
documentation state plainly that it is not erased.

### 7.2 The consent has no withdrawal, no retention period, and no user export

The notice is accepted once, at first sign-in, and the spec provides no way to
withdraw it, no retention period, no deletion policy, and no way for a user to
get their own data out — while **T2** gives the *team* a one-button export of
everyone's. The asymmetry is conspicuous in a product whose users are students
recording themselves for a classmate's project.

### 7.3 No terms, no privacy page, no age gate

The spec makes legal-sounding claims inside an in-app notice (P4's "not shared
or used for anything else") with no terms of service, no privacy policy page, no
age gate and no abuse handling, while **A2** invites any Google account on the
internet to record their voice.

---

## 8. Browser and device rules that do not follow from anything

### 8.1 Firefox is excluded without a reason

Supported is "current Chrome, Edge and Safari"; the failure table requires
telling anyone else their browser is unsupported. Firefox records audio
perfectly well. The only thing it lacks is the Web Speech API — which affects
the *live* transcript, a convenience, not the interview. Refusing a capable
browser costs users for nothing.

### 8.2 "On a laptop or desktop" excludes phones for no stated reason

Nothing in the spec requires a large screen or a desktop capability. Mobile
Safari and Chrome have supported audio recording for years, and a student
practising interview answers is a plausible phone user. The class rubric also
requires the site to be "usable on a phone as well as a laptop", so the spec and
the rubric are in direct conflict.

**What we did — the two deliberate deviations:**

1. **Capability-based gating.** The Start button is blocked only when the
   browser genuinely cannot capture or record audio, with the specific reason
   named. A browser outside the tested three that *can* record gets an advisory
   saying the live transcript may be missing and the interview will still work.
   This satisfies the intent of the failure case (tell the user on Setup, before
   starting) without locking out a working browser.
2. **Phones are supported.** The whole interface is responsive and the interview
   runs on a phone. Where the spec and the class rubric conflict, we followed the
   rubric.

---

## 9. Authoring and template artifacts

- **The byline is unfilled.** The header reads "Dec 8, 2026 · **Someone**" — a template slot that was never filled in, immediately above a line crediting the MVP authors by name.
- **The mock-ups are transcribed prose, not layout.** The screens arrive as flattened text ("Listening to you You are speaking, 1:12 so far"), so what is a heading, a caption, a button or a live value has to be inferred. The spec says "these mock-ups show layout only", but no layout survives the format.
- **Sample data pretends to a precision it has not got.** "$0.38", "4.1 of 5", "7.7 per min", "42 / 35 / 3" read as measurements. The spec does disclaim them, but they are the kind of plausible-looking generated figures that get quoted back as targets.
- **One number does check out.** The mock-up's "Filler words 9 — Flagged: 7.7 per min" against "Answer 1 had 9 in 70 seconds" is arithmetically correct (9 ÷ 70 × 60 = 7.71) and above the 5-per-minute threshold. There is a unit test asserting this implementation reproduces it.
- **F5 has no skip path but the data model needs one.** "The user rates the report from 1 to 5 and may add a comment" offers no way to decline, yet the Team view shows "Rating **None**", so declining must be possible, and how a missing rating affects the average is never defined.

---

## 10. Every deviation we made, in one place

| # | Spec says | We did | Why |
|---|---|---|---|
| 1 | F4: fixes at the end | Fixes first | The caption and the mock-up both say first, and it is the part users act on |
| 2 | Check 5: exactly 3 fixes | Exactly 3 when completed, at most 3 when ended early | Three concrete fixes from one answer cannot be honest |
| 3 | Unsupported browser → say so | Hard block only when audio capture is genuinely impossible; advisory otherwise | Firefox can run this; refusing it costs users nothing but the live transcript |
| 4 | "on a laptop or desktop" | Phones fully supported | The class rubric requires it, and nothing technical forbids it |
| 5 | Six screens | Nine | A1's landing page, the notice, and the staff view all exist and were uncounted |
| 6 | T3: started, completed, failed | Added ended early and in progress | Otherwise the figures cannot account for every interview |
| 7 | Report mock: 3 answers for a Short interview | Every answer, follow-ups included, grouped under its main question | F2/F3 say "for each answer", and I3 creates more answers than the mock shows |
| 8 | A3: "calendar day" | An explicit configured timezone, shown to the user | A reset time cannot be stated without one |
| 9 | Cost shown as a figure | Same figures, labelled "estimated" | It is computed from usage against a price list, not metered |
| 10 | Cap of 3/day as the only spend control | Added a deployment-wide daily budget ceiling | A per-account cap does not bound cost when anyone can sign up |
| 11 | H3: "Delete" | Same behaviour, honest labels throughout | A button called Delete should not quietly keep the data |
| 12 | P2: audio not publicly reachable | Served only through an authorizing route; object-store URLs never leave the server | Most object stores, Vercel Blob included, only offer public-read URLs, which the spec does not acknowledge |
| 13 | Connection lost → shows as ended early | Reopening resumes where you left off; untouched interviews are closed as ended early after 45 minutes | Nothing server-side can see a tab close, and resuming is better for the user than losing the interview |

---

## 11. What the spec gets right

Worth saying, because most of it is good:

- **The failure-case table is the best part of the document.** "A failure is always reported as a failure. The product never shows a report, a saved interview or a finished step that did not actually happen" is a better engineering principle than most specs contain, and it drove real decisions here — the empty-answer path, the failed-interview report, the honest `--` on unmeasurable values.
- **Thresholds are numeric and testable.** 5 per minute, 30 seconds, 2 minutes, 10 seconds. Arguable, but checkable, which is rarer than it should be.
- **"No scores during the interview"** (I5) is a genuinely good product decision, and it is the right answer to the problem statement.
- **I2's "a pause never ends it"** is the product's single best idea and the reason it is worth building.
- **D1's "Nothing lives only in the browser"** is the right default and makes History, Team view and offline evaluation all possible.
- **A6** — a roster of staff emails changeable without a code change — is the kind of operational detail specs usually forget.
