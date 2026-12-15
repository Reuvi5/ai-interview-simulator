# Acceptance checks

Two parts. **Part A** is the spec's own 14 checks, verbatim. **Part B** is the
requirements the spec states but never writes a check for — roughly half of
them, including the only hard latency number in the document. See
`SPEC-CRITIQUE.md` §6.

Walk these on the live site, signed in with a real Google account. Two browser
profiles (or a second account) make checks A1, A10 and A11 much easier.

Legend: **URL** = your deployed address.

---

## Part A — the spec's 14 checks

### A1 · Signed out, open the Setup and History addresses directly
*Covers A1.* Open `URL/new` and `URL/history` in a private window.
**Passes when:** both land on the sign-in page and no content from either screen
appears. *(Served as a 307 redirect from middleware, before any page renders.)*

### A2 · Sign in with a Google account the site has never seen
*Covers A2, A4.*
**Passes when:** the recording notice appears, and you cannot reach Setup until
you press **I accept**. Try `URL/new` directly before accepting — it sends you
back to the notice.

### A3 · Mid-answer, stay silent for 15 seconds, then keep talking
*Covers I2.* Start an interview, begin an answer, go quiet for 15 seconds, then
finish the sentence.
**Passes when:** the turn does not end, and the transcript holds both parts.
*(The live transcript may visibly pause and resume — recognition is restarted
automatically. The saved transcript comes from the continuous recording, so
check it on the report too.)*

### A4 · Mention a specific name or number in an answer
*Covers I3.* Say something like *"my teammate Dana wanted three extra days"*.
**Passes when:** the follow-up refers to that name or number.

### A5 · Finish a Short interview
*Covers F1–F4.*
**Passes when:** within 60 seconds the report shows, for each answer, a note with
a quote, the four measures — and exactly 3 fixes. *(Follow-up answers get their
own entries, labelled "Answer 2, follow-up 1". See critique §4.1.)*

### A6 · Say "um" five times in one answer
*Covers F3.* Count them as you go.
**Passes when:** the filler count for that answer is 4, 5 or 6. *(Expand "Which
words were counted as filler" to see each one and its context.)*

### A7 · End the interview after one answer
*Covers I7.* Finish one answer, then **End interview** and confirm.
**Passes when:** a report appears for that one answer. *(It shows up to 3 fixes
rather than exactly 3 — see critique §2.1.)*

### A8 · Sign out, sign back in, open the interview from History
*Covers H1, H2, D1.*
**Passes when:** the transcript, the audio playback for each answer and the
report are all there and unchanged. Press play on an answer and listen.

### A9 · Start a fourth interview on the same day
*Covers A3.* Run three interviews (a single answer then End interview is enough
for each), then return to Setup.
**Passes when:** Start is disabled and the screen names the reset time, e.g.
*"resets at midnight EST, in 6 hours 20 minutes"*.
**Note:** do this with an account that is **not** in `TEAM_EMAILS` or
`INSTRUCTOR_EMAILS` — staff accounts are exempt by A5.

### A10 · As a second user, open the first user's interview address
*Covers P1.* Copy a report URL, open it as a different signed-in user.
**Passes when:** no content is shown. *(You get the Not found page: a User cannot
learn whether someone else's interview exists.)*
Also try `URL/api/audio/<a turn id from the other account>` — it returns 404.

### A11 · Sign in with a Team account and open Team view
*Covers T1, T2.*
**Passes when:** both users' interviews are listed, opening one shows its AI call
logs, and **Export interviews** downloads a file. *(Open the JSON: it carries
every call's prompt, prompt version, model, timing and cost, and no audio.)*

### A12 · Block the microphone and try to start an interview
*Covers the failure cases.* In site settings, set Microphone to Block, reload
Setup, run the check.
**Passes when:** instructions for enabling it appear, and the interview does not
start — Start stays disabled.

### A13 · Delete an interview
*Covers H3, T1.* Delete one from History, then look in Team view.
**Passes when:** it is gone from that user's History and still appears in Team
view, marked **Deleted by user**. *(The confirmation says plainly that it is not
erased.)*

### A14 · Search the page source and the repository for keys
*Covers P3.*
**Passes when:** none are found.
```bash
git grep -nE "sk-[A-Za-z0-9_-]{20,}|GOCSPX-" || echo "no keys in the repository"
curl -s URL | grep -cE "sk-[A-Za-z0-9]{20,}|GOCSPX-"      # expect 0
```
*(This check tests for a string, not for security — see critique §6.1. The real
property is that every route that spends money requires a session and checks
ownership, which B9 and A10 exercise.)*

---

## Part B — the checks the spec left out

### B1 · The interviewer speaks (I1)
**Passes when:** each question is read aloud *and* shown as text.

### B2 · The five-second reply budget (I4)
Time from pressing **Done answering** to the interviewer's voice starting.
**Passes when:** under five seconds. The question text should appear in about a
second and a half. *(On Firefox or some iOS setups there is no live transcript,
so the server transcribes first and the screen says "Writing down what you
said…" — expect 3 to 5 seconds there.)*

### B3 · The interview screen's contents (I5)
**Passes when:** you can see who is talking, the current question, and a live
transcript with a working **Hide** button — and **no score of any kind** appears
while the interview is running.

### B4 · The three-minute cap and the 2:30 warning (I6)
Talk, or leave the recording open, past 2:30.
**Passes when:** a warning appears at 2:30 with a countdown, and the turn ends by
itself at 3:00 and submits the answer.

### B5 · Questions fit the target role (S2)
Run one interview with target role *Software intern* and one with *Nurse*.
**Passes when:** the questions are recognisably about different kinds of work.

### B6 · Standard really asks five questions (S3)
**Passes when:** the header counts up to *Question 5 of 5*.

### B7 · The rating is saved (F5)
Rate a report, add a comment, reload the page.
**Passes when:** the rating and comment are still there, and the score shows in
Team view.

### B8 · An empty answer is never moved past (failure case)
Mute your microphone, or stay silent for the whole turn, then press **Done
answering**.
**Passes when:** you are asked to give that answer again, the question has not
changed, and nothing was saved for it.

### B9 · An AI failure is reported as a failure (failure case)
Hardest to test deliberately. Easiest safe method: in Vercel, temporarily set
`OPENAI_API_KEY` to an invalid value, redeploy, and try to start an interview.
**Passes when:** you get a plain-English message, no report is shown, and the
interview appears in History as **Failed**. Then confirm the failed one did not
count against your daily limit. **Put the real key back and redeploy.**

### B10 · The report can be retried (failure case)
With a broken key as in B9, finish an interview that has answers and open its
report.
**Passes when:** the screen says the report could not be produced, the interview
and transcript are still saved, and a **Retry** button is offered — which works
once the key is restored.

### B11 · A closed tab does not lose answers (failure case)
Mid-interview, close the tab. Reopen from History.
**Passes when:** every finished answer is still there. *(This implementation
resumes the interview instead of discarding it; an interview left untouched for
45 minutes is recorded as ended early. See critique §10, row 13.)*

### B12 · An unsupported browser is called out on Setup (failure case)
Open Setup in Firefox.
**Passes when:** a notice says the browser has not been tested and that the live
transcript may be missing — and the interview still runs. In a browser that
genuinely cannot record audio, Start is blocked with the reason named.
*(Deliberate deviation — see critique §8.)*

### B13 · Roles come from configuration, not code (A5, A6)
Add an email to `TEAM_EMAILS`, redeploy, sign in as that account.
**Passes when:** Team view appears, with no code change.

### B14 · Audio is not publicly reachable (P2)
Copy an audio URL (`URL/api/audio/<turn id>`) and open it signed out.
**Passes when:** 401, not audio. Check the Network tab too: no storage URL for
the audio file is ever sent to the browser.

### B15 · Everything is over HTTPS (P5)
**Passes when:** the deployed site is https only, and
`curl -sI URL | grep -i strict-transport` shows the HSTS header.

### B16 · The summary figures reconcile (T3)
In Team view, add up Completed + Ended early + Failed + In progress.
**Passes when:** the total equals Started. *(The spec's own summary omits "ended
early", which is why its mock-up's numbers cannot be reconciled — critique
§4.4.)*

### B17 · An offline re-run is possible (D2)
Export from Team view and open the JSON.
**Passes when:** for any interview you can find every answer's verbatim
transcript and timings, the report that was produced, and the prompt version and
model of every call that produced it.

### B18 · It works on a phone
Open the site on a phone, run a Short interview, read the report.
**Passes when:** nothing overflows, the buttons are reachable with a thumb, and
the recording works. *(The spec says desktop only; the class rubric requires
phones. See critique §8.2.)*

### B19 · The unit tests pass
```bash
npm test
```
**Passes when:** 21 tests pass. They cover the four measures at their exact
thresholds, the filler disambiguation rules, acceptance check A6's tolerance,
the timezone boundary including a daylight-saving change, and the guarantee that
a quote in the report really appears in what the candidate said.

---

## Result

| | Checks | Passed | Date |
|---|---|---|---|
| Part A — the spec's own | 14 | | |
| Part B — the spec's gaps | 19 | | |
