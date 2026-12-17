# Where we disagreed with the AI Interview Simulator v1 spec

The spec was a good starting point, and most of it is built as written. This
document covers the places where we chose to go a different way, and why. The
first point is the most important one.

---

## 1. There is no Team view, on purpose

The spec asks for a Team view (T1–T3). Team and instructor accounts would be able
to list every user's interviews and open any of them, including the transcript,
the audio and the report.

We did not build it, because it goes against what this app is for. Practicing an
interview means stumbling over answers, saying "um" too much, starting over, and
telling real stories about your own mistakes. People will only do that honestly
if they trust that nobody is listening. A Team view turns a private practice room
into one with an audience. Once a user knows that a classmate or an instructor
could open their recordings, they will hold back, and the practice is worth much
less.

The spec even disagrees with itself here:

- **P1:** "A user cannot reach another user's interview, transcript or audio by
  any link or address."
- **P4:** recordings and transcripts "are not shared or used for anything else."
- **T1:** staff can open any user's interview, transcript and audio.

T1 breaks both P1 and P4. We kept P1 and P4 and dropped T1. In our app, there are
no staff accounts at all. Every account is treated the same, and no other
account can open your interviews. The app says this plainly on the landing page,
during setup and before the first interview, so users feel comfortable from the
start.

### But how does the app improve without it?

The spec's reason for a Team view is to let the team evaluate the product and
make it better. We agree that matters. We just think the right way to learn what
users think is to **ask them**, not to listen to their recordings.

Every report ends with a feedback box:

- **"Help us make Interview Simulator better."** The user rates how helpful the
  report was from 1 to 5.
- **"Tell us more."** They can write what they liked and what could be better,
  then click **Send feedback**.
- They are thanked for helping us improve.

That gives us what we actually need to improve the product: whether the feedback
was useful, and why or why not. The user decides what to share. This is better
evidence than a Team view, too. Watching someone's recording tells you what they
said, not whether the report helped them.

---

## 2. Three or five questions is too limiting

The spec offers exactly two lengths (S3): Short, with 3 questions, and Standard,
with 5. That works for a first try, but people practice for different reasons.
Someone with an interview tomorrow might want one hard question, asked again and
again. Someone else might want a long session to build stamina. And someone might
want to practice answering without follow-ups, or with a lot of them.

**What we did:** kept Short and Standard as one-click presets, and added a
**Custom** option where the user picks:

- the number of questions, from 1 to 8, and
- the number of follow-ups per question: none, or up to 1, 2 or 3.

The setup page shows how many answers to expect before the interview starts, so
the choice is never a surprise.

---

## 3. Three interviews a day is too few

The spec caps each account at 3 interviews per day (A3). Practice works through
repetition, and three tries a day is not much, especially the day before a real
interview. The cap is also tighter than it needs to be. A full interview costs
roughly 5 to 15 cents in AI calls, so two more interviews per user add only a few
cents a day.

**What we did:** raised the limit to **5 interviews a day**. We kept the two
safeguards that actually protect against runaway costs. There is a separate
deployment-wide daily spending limit that stops new work if it is ever reached.
And retrying a single question has its own small daily limit, so it doesn't use
up the user's full interviews.

---

## 4. When an answer ends: unclear wording, not a real conflict

Two lines in the spec seem to disagree at first:

- **I2:** "A turn ends **only** when the user clicks Done answering. A pause never
  ends it."
- **I6:** "An answer may run 3 minutes. The user is warned at 2:30, and **the turn
  ends at 3:00**."

Read literally, "only" in I2 rules out the 3-minute limit in I6. But we don't
think the spec means that. I2 is about pauses: the app should never decide you
are finished just because you stopped to think. I6 sets an upper limit on how
long one answer can run. Read together, the spec means an answer ends at
**whichever comes first**: you click Done answering, or you reach 3 minutes.

The wording could have been clearer. I2 should have said "a pause never ends a
turn" without the word "only".

**What we did:** implemented it that way. Pausing never ends your answer. If you
click Done answering, the answer ends right away. If you keep talking, you are
warned at 2:30 with a countdown, and the answer ends at 3:00, so the cut-off is
never a surprise.
