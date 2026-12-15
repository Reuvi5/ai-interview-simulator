# AI Interview Simulator

Practise a behavioural interview out loud, then get a written report on how you
came across. Built from the *AI Interview Simulator — v1 Spec* (Dec 8, 2026).

- **[DEPLOY.md](DEPLOY.md)** — how to get this live, step by step.
- **[ACCEPTANCE.md](ACCEPTANCE.md)** — the spec's 14 acceptance checks plus the ones it forgot, as a script you can walk.
- **[SPEC-CRITIQUE.md](SPEC-CRITIQUE.md)** — everything wrong, contradictory or impossible in the spec, and what we did instead.
- **`/docs`** in the running app — the user-facing documentation.

---

## What it does

A signed-in user runs a mock behavioural interview by voice. One interviewer
reads each question aloud, listens to a whole answer however long the pauses
are, and asks one or two follow-ups about something the candidate actually said.
Afterwards the report leads with the three things most worth fixing, then gives
every answer a note with a line quoted back, four measurements, and the
recording to play. Every interview is saved so the user can re-read it and the
team can evaluate the product offline.

## Stack

| Piece | Choice | Why |
|---|---|---|
| Framework | Next.js 15, App Router, TypeScript | Server routes and pages in one deployable unit |
| Hosting | Vercel | Zero-config deploys, 60-second function budget covers report generation |
| Database | Neon Postgres over HTTP | No connection pooling to manage from serverless functions |
| Audio storage | Vercel Blob, or Postgres if no Blob token is set | Works end to end with one less service to configure |
| Auth | Auth.js v5, Google only | The spec allows nothing else; non-sensitive scopes only, so the consent screen needs no Google review |
| Speech to text | OpenAI `whisper-1`, verbose JSON with word timestamps | The only option that returns word timings *and* can be prompted to keep disfluencies |
| Interviewer and analysis | OpenAI `gpt-4o-mini` with strict JSON schemas | Cheap, fast, and the schema makes malformed output impossible |
| Text to speech | OpenAI `gpt-4o-mini-tts`, falling back to `tts-1`, then the browser's own voice | Two fallbacks, so a voice outage degrades instead of ending the interview |
| Styling | Tailwind v4 | Light and dark from one set of tokens |

## How the voice loop stays under five seconds

I4 requires the interviewer to start speaking within five seconds of "Done
answering". Doing it in series — upload, transcribe, generate, synthesise — does
not reliably fit.

```
   user presses Done answering
            │
            ├──► POST /next   { live transcript, timings }   ──► follow-up text  ≈1.5s
            │         (the browser already transcribed while the user spoke)      │
            │                                                                     ▼
            │                                                        GET /speech ──► voice ≈3s
            │
            └──► POST /audio  { recording }  ──► stored ──► verbatim transcript with word timings
                      (runs in parallel; feeds the report, not the reply)
```

The browser's own speech recognition gives an instant, good-enough transcript to
generate the follow-up from. The accurate server-side transcription runs at the
same time and is what the report and all four measures are computed from. Where
live recognition is unavailable — Firefox, some iOS configurations — the server
transcribes first and the screen says so instead of showing a silent wait.

## Layout

```
src/
  app/
    page.tsx                  landing and sign-in (the only page that works signed out)
    consent/                  the recording notice (A4)
    new/                      setup: role, length, microphone check (S1–S4)
    interview/[id]/           the voice interview (I1–I7)
    report/[id]/              the report, and the detail view History opens (F1–F5, H2)
    history/                  the user's own interviews (H1–H3)
    team/                     Team view, staff only (T1–T3)
    docs/                     user documentation
    api/                      every server route
    middleware.ts             refuses signed-out requests before anything renders (A1)
  components/                 UI, including the interview runner and the report
  lib/
    ai.ts                     OpenAI calls, cost accounting, call logging, retry-once
    analyzer.ts               the report: notes, verified quotes, the three fixes
    interviewer.ts            question planning and follow-up decisions
    metrics.ts                the four measures and the filler rules
    interviews.ts  reports.ts  team.ts    data access
    audio.ts  browser.ts      microphone capture and capability detection
db/schema.sql                 the whole schema, every statement idempotent
tests/                        unit tests for the measures, timezone and analyzer
```

## Development

```bash
npm install
cp .env.example .env.local     # then fill it in — see DEPLOY.md
npm run db:migrate             # optional: the app creates its own schema if needed
npm run dev                    # http://localhost:3000
npm test                       # 21 unit tests, no network or database needed
npm run build                  # what Vercel runs
```

Microphone access needs a secure context. `http://localhost` counts as one, so
local development works; any other host must be HTTPS.

## Where the spec's requirements live

| Requirement | Where |
|---|---|
| A1 signed-out lockout | `src/middleware.ts`, `src/lib/guards.ts` |
| A2 any Google account | `src/lib/auth.ts` |
| A3 three interviews a day | `capState` in `src/lib/interviews.ts`, enforced in `POST /api/interviews` |
| A4 recording notice | `src/app/consent/`, `acceptNotice` in `src/app/actions.ts` |
| A5, A6 roles from an email list | `src/lib/roles.ts`, `TEAM_EMAILS` / `INSTRUCTOR_EMAILS` |
| S1–S4 setup and microphone check | `src/components/SetupForm.tsx`, `MicCheck.tsx`, `src/lib/audio.ts` |
| I1–I7 the interview | `src/components/InterviewRunner.tsx`, `src/lib/interviewer.ts`, `api/interviews/[id]/next` |
| F1–F5 the report | `src/lib/analyzer.ts`, `src/lib/reports.ts`, `src/components/ReportView.tsx` |
| The four measures | `src/lib/metrics.ts`, with unit tests in `tests/metrics.test.ts` |
| H1–H3 history and delete | `src/app/history/`, `deleteForUser` in `src/lib/interviews.ts` |
| D1, D2 saved data and offline re-runs | `db/schema.sql`, `exportEverything` in `src/lib/team.ts` |
| T1–T3 Team view | `src/app/team/`, `src/lib/team.ts`, `src/components/AiCallLog.tsx` |
| P1, P2 authorization | `loadInterview` in `src/lib/api.ts`, `api/audio/[turnId]` |
| P3 no secrets client-side | `src/lib/env.ts` is server-only; `.env*` is git-ignored |
| P5 HTTPS | `next.config.ts` headers |
| Failure cases | `src/lib/audio.ts` (MIC_HELP), `aiFailureMessage` in `src/lib/api.ts`, `retryOnce` in `src/lib/ai.ts` |

## A note on `npm audit`

`npm audit` reports five advisories, all transitive: `undici` and
`@fastify/busboy` arrive through `@vercel/blob`, and a pinned `postcss` sits
inside Next's own build. Every one of them needs attacker-controlled input - a
hostile URL, request header or CSS file. This app calls Blob storage with its
own token and its own bytes, and compiles only its own stylesheet, so none of
them is reachable by a visitor or a signed-in user. No non-breaking fix exists
(`npm audit fix` changes nothing; `--force` moves Next across a major version),
so they are left in place deliberately and will clear when the upstream
packages publish patches.

## Cost

Roughly **$0.05 to $0.15 per interview** on the default models: a few cents of
transcription, a few of text generation, a few of speech. The daily cap of three
interviews per account is the spec's control; `DAILY_GLOBAL_BUDGET_USD` (default
$25) is an extra ceiling for the whole deployment, which refuses new work with a
clear message rather than running up an unbounded bill. Team view shows the
estimated spend per interview and in total.
