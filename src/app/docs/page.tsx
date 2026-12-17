import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";
import { PublicHeader } from "@/components/PublicHeader";
import { currentUser } from "@/lib/auth";
import { env } from "@/lib/env";

export const metadata = { title: "How it works" };
export const dynamic = "force-dynamic";

const SECTIONS = [
  { id: "what", label: "Overview" },
  { id: "run", label: "Running an interview" },
  { id: "report", label: "Reading the report" },
  { id: "measures", label: "The four stats" },
  { id: "history", label: "History and deleting" },
  { id: "recording", label: "What gets saved" },
  { id: "limits", label: "Limits" },
  { id: "trouble", label: "Troubleshooting" },
  { id: "staff", label: "Team and instructor accounts" },
];

export default async function DocsPage() {
  const user = await currentUser();

  return (
    <>
      {user ? <AppHeader user={user} active="docs" /> : <PublicHeader signInButton />}
      <div className="mx-auto max-w-4xl px-5 py-6 sm:px-6">
        <div className="h-6" />

        <div className="lg:grid lg:grid-cols-[13rem_1fr] lg:gap-10">
          <nav className="mb-8 lg:sticky lg:top-6 lg:mb-0 lg:self-start" aria-label="On this page">
            <p className="mb-2.5 text-[0.75rem] font-semibold tracking-wide text-ink-faint uppercase">
              On this page
            </p>
            <ul className="space-y-1">
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    className="block rounded-md px-2 py-1 text-[0.875rem] text-ink-soft hover:bg-raised hover:text-ink"
                  >
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          <main className="space-y-10">
            <section id="what">
              <h1 className="h1">How it works</h1>
              <p className="mt-3 text-[1.0625rem] leading-relaxed text-ink-soft">
                Interview Simulator lets you practice behavioral interviews out loud. An AI
                interviewer asks you questions, follows up on your answers, and gives you a report
                at the end with feedback on each answer.
              </p>
              <p className="mt-3 text-[0.9375rem] leading-relaxed text-ink-soft">
                It&rsquo;s mainly for students and recent grads getting ready for internship or
                entry-level interviews, but anyone can use it. Behavioral questions ask about things
                you&rsquo;ve actually done, like working on a team, handling a disagreement, or
                fixing a mistake. There are no technical questions.
              </p>
            </section>

            <Section id="run" title="Running an interview">
              <Step n={1} title="Sign in">
                Sign in with your Google account. The first time, you&rsquo;ll be asked to accept a
                notice about how your recordings are used.
              </Step>
              <Step n={2} title="Set up">
                Optionally pick a field and a position level, and type a job title or details, like
                &ldquo;Frontend intern at a startup.&rdquo; The questions will be tailored to what
                you choose. Pick Short (3 questions) or
                Standard (5 questions), then test your microphone. You can start once it picks up
                your voice.
              </Step>
              <Step n={3} title="Answer out loud">
                The interviewer reads each question aloud and shows it on screen, then starts
                recording. Take as long as you need. Pausing won&rsquo;t cut you off. Click{" "}
                <strong className="font-semibold text-ink">Done answering</strong> when you&rsquo;re
                finished. A live transcript shows what you&rsquo;re saying, and you can hide it if
                it&rsquo;s distracting.
              </Step>
              <Step n={4} title="Answer follow-ups">
                After each question, the interviewer usually asks one or two follow-ups about
                something you mentioned. That means a Short interview is 3 questions but usually 6
                to 9 answers in total.
              </Step>
              <Step n={5} title="Finish">
                The interview ends after the last question, or you can click End interview at any
                time. If you end early, you still get a report on the answers you finished.
              </Step>
              <p className="mt-4 rounded-lg bg-raised px-4 py-3 text-[0.875rem] leading-relaxed text-ink-soft">
                Each answer can be up to 3 minutes long. You&rsquo;ll see a warning at 2:30, and
                recording stops automatically at 3:00.
              </p>
            </Section>

            <Section id="report" title="Reading the report">
              <p>
                Your report opens with your{" "}
                <strong className="font-semibold">score out of 10</strong> and a one-line summary of
                how it went. Below that, every other section shows only its title, so you can see
                everything at a glance. Click a section to open it.
              </p>
              <ul className="mt-3 space-y-2">
                <Bullet>
                  <strong className="font-semibold">What you did well</strong>: the strongest parts
                  of your answers.
                </Bullet>
                <Bullet>
                  <strong className="font-semibold">Next steps</strong>: a few specific things to
                  try next time to raise your score.
                </Bullet>
                <Bullet>
                  <strong className="font-semibold">Try saying it this way</strong>: one sentence
                  you actually said, next to a stronger way to say it and why it works better.
                </Bullet>
              </ul>
              <p className="mt-3">
                Each answer also gets its own section, titled with the question, with:
              </p>
              <ul className="mt-3 space-y-2">
                <Bullet>
                  <strong className="font-semibold">Feedback</strong> on what the answer did well
                  and one thing to try next time.
                </Bullet>
                <Bullet>
                  <strong className="font-semibold">A quote</strong> from your answer that the
                  feedback refers to.
                </Bullet>
                <Bullet>
                  <strong className="font-semibold">Four stats</strong>, each marked Good or Room to
                  improve.
                </Bullet>
                <Bullet>
                  <strong className="font-semibold">Your recording and transcript</strong>, so you
                  can listen back.
                </Bullet>
              </ul>
              <p className="mt-3">
                <strong className="font-semibold">Retry a question.</strong> Open any answer and
                click <strong className="font-semibold">Try this question again</strong> to answer
                just that question once more, with no follow-ups. The retry gets its own report
                with a side-by-side comparison: what got better, what to work on next, and how
                your stats changed since the first try.
              </p>
              <p className="mt-3">
                At the bottom, you can rate the report from 1 to 5 and leave a comment. This helps
                the team improve the feedback.
              </p>
            </Section>

            <Section id="measures" title="The four stats">
              <p>
                Each stat is a simple count or time, marked as room to improve if it falls outside a
                set range.
              </p>
              <dl className="mt-4 space-y-4">
                <Measure
                  name="Filler words"
                  definition='Counts "um," "uh," "like" (when used as filler), "you know," "I mean," "sort of," "kind of," and "basically."'
                  flag="More than 5 per minute."
                  note="Some of these words are only filler depending on how they're used, so the report shows exactly which ones were counted. Speech-to-text sometimes leaves out um and uh, so the count may be a little low."
                />
                <Measure
                  name="Answer length"
                  definition="Time from your first word until you click Done answering. Silence before you start doesn't count."
                  flag="Under 30 seconds or over 2 minutes."
                />
                <Measure
                  name="Rambling"
                  definition="Whether the answer repeats itself or never gets to a result."
                  flag="Based on the transcript. The report quotes the part that rambles."
                />
                <Measure
                  name="Time to start"
                  definition="Time from the end of the question to your first word."
                  flag="Over 10 seconds."
                  note="It's fine to take a moment to think, and you'll never be cut off. This is flagged because a long silence can come across as hesitation in a real interview."
                />
              </dl>
            </Section>

            <Section id="history" title="History and deleting">
              <p>
                All your interviews are saved in History with the date, role, length, and status.
                Open one to see the report, listen to your answers, and read the transcript.
                Everything is saved to your account, so you can sign in from any device.
              </p>
              <p className="mt-3">
                <strong className="font-semibold">Deleting doesn&rsquo;t erase anything.</strong> It
                removes the interview from your History, but the team and instructor can still see
                it, including the audio, marked as deleted. If you don&rsquo;t want something saved,
                don&rsquo;t say it during an interview.
              </p>
            </Section>

            <Section id="recording" title="What gets saved">
              <ul className="space-y-2">
                <Bullet>Audio and a transcript of each answer.</Bullet>
                <Bullet>
                  How long you took to start each answer and how long each answer was.
                </Bullet>
                <Bullet>Your report, plus your rating and comment if you left one.</Bullet>
                <Bullet>
                  A log of every request the app makes to the AI service, with its cost and any
                  errors.
                </Bullet>
              </ul>
              <p className="mt-3">
                Your recordings and transcripts are sent to the AI service for transcription and
                feedback, and the project team and instructor can access them. Audio files
                aren&rsquo;t publicly accessible, and no one else using the app can see your
                interviews.
              </p>
            </Section>

            <Section id="limits" title="Limits">
              <ul className="space-y-2">
                <Bullet>
                  <strong className="font-semibold">{env.dailyCap} interviews per day.</strong> The
                  limit resets at midnight {env.timezone.replace("_", " ")}. Interviews that fail
                  don&rsquo;t count. Team and instructor accounts have no limit.
                </Bullet>
                <Bullet>
                  <strong className="font-semibold">{env.dailyRetryCap} retries per day.</strong>{" "}
                  Retrying a single question doesn&rsquo;t count toward your interview limit.
                </Bullet>
                <Bullet>
                  <strong className="font-semibold">Behavioral questions only</strong>, in English.
                </Bullet>
                <Bullet>
                  <strong className="font-semibold">Feedback only comes at the end.</strong> The app
                  doesn&rsquo;t analyze your tone of voice and doesn&rsquo;t use video.
                </Bullet>
              </ul>
            </Section>

            <Section id="trouble" title="Troubleshooting">
              <dl className="space-y-3.5">
                <Trouble q="The microphone test won't pass">
                  Click the lock or microphone icon in your browser&rsquo;s address bar, allow
                  microphone access for this site, and reload the page. On a Mac, also check System
                  Settings &gt; Privacy &amp; Security &gt; Microphone. The setup page will tell you
                  what&rsquo;s wrong and how to fix it.
                </Trouble>
                <Trouble q={`It says "We didn't hear anything"`}>
                  Nothing was saved for that answer. Make sure you&rsquo;re not muted, move closer
                  to your mic, and answer again. You can replay the question if you need to.
                </Trouble>
                <Trouble q="I can't hear the interviewer">
                  If the interviewer&rsquo;s voice doesn&rsquo;t load, the app uses your
                  browser&rsquo;s built-in voice instead. If that doesn&rsquo;t work either, the
                  question is shown on screen with a button to start answering.
                </Trouble>
                <Trouble q="I got an error during the interview">
                  The app retries automatically once. If it still fails, you&rsquo;ll see an error
                  message and the interview is saved with everything up to that point. Failed
                  interviews don&rsquo;t count toward your daily limit.
                </Trouble>
                <Trouble q="My report didn't load">
                  Reports usually take less than a minute. If one fails, your recordings and
                  transcripts are still saved, and you can click Retry.
                </Trouble>
                <Trouble q="I closed the tab during an interview">
                  Your finished answers are saved. Open the interview from History to pick up where
                  you left off. Interviews left inactive for 45 minutes are marked as ended early.
                </Trouble>
              </dl>
            </Section>

            <Section id="staff" title="Team and instructor accounts">
              <p>
                Team and instructor accounts have a Team view that shows every user&rsquo;s
                interviews, including failed and deleted ones. It shows totals for started,
                completed, ended early, and failed interviews, plus the average report rating and
                average AI cost per interview. Opening an interview shows its transcript, audio,
                report, rating, and a log of every AI request, with the step, prompt version, model,
                response time, and cost.
              </p>
              <p className="mt-3">
                The Export button downloads all interviews (without audio) as a JSON file. Since it
                includes the prompt version and model for each request, you can re-run the analysis
                with a new prompt and compare the results.
              </p>
              <p className="mt-3">
                Team and instructor accounts are set by a list of email addresses in the
                site&rsquo;s configuration, so they can be changed without touching the code.
              </p>
            </Section>

            <footer className="border-t border-line pt-6 pb-10 text-[0.875rem] text-ink-faint">
              <p>
                For practice only. Not a substitute for a real interview.{" "}
                <Link href={user ? "/new" : "/"} className="underline underline-offset-4">
                  {user ? "Start an interview" : "Sign in to start"}
                </Link>{" "}
                &middot;{" "}
                <Link href="/privacy" className="underline underline-offset-4">
                  Privacy
                </Link>{" "}
                &middot;{" "}
                <Link href="/terms" className="underline underline-offset-4">
                  Terms
                </Link>
              </p>
            </footer>
          </main>
        </div>
      </div>
    </>
  );
}

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-6">
      <h2 className="h1 mb-3 text-[1.5rem]">{title}</h2>
      <div className="space-y-1 text-[0.9375rem] leading-relaxed text-ink-soft">{children}</div>
    </section>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="mt-4 flex gap-3.5 first:mt-0">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-[0.8125rem] font-semibold text-accent-ink">
        {n}
      </span>
      <div>
        <p className="font-semibold text-ink">{title}</p>
        <p className="mt-0.5">{children}</p>
      </div>
    </div>
  );
}

function Bullet({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5">
      <span aria-hidden className="mt-[0.5rem] size-1.5 shrink-0 rounded-full bg-line-strong" />
      <span>{children}</span>
    </li>
  );
}

function Measure({
  name,
  definition,
  flag,
  note,
}: {
  name: string;
  definition: string;
  flag: string;
  note?: string;
}) {
  return (
    <div className="card p-4">
      <dt className="h2">{name}</dt>
      <dd className="mt-1.5 space-y-1.5">
        <p>{definition}</p>
        <p>
          <span className="font-semibold text-ink">Room to improve when: </span>
          {flag}
        </p>
        {note && <p className="text-[0.875rem] text-ink-faint">{note}</p>}
      </dd>
    </div>
  );
}

function Trouble({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-semibold text-ink">{q}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}
