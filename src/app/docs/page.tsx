import Link from "next/link";
import { BrandLock } from "@/components/Brand";
import { currentUser } from "@/lib/auth";
import { env } from "@/lib/env";

export const metadata = { title: "Documentation" };
export const dynamic = "force-dynamic";

const SECTIONS = [
  { id: "what", label: "What this is" },
  { id: "run", label: "Running an interview" },
  { id: "report", label: "Reading the report" },
  { id: "measures", label: "The four measures" },
  { id: "history", label: "History and deleting" },
  { id: "recording", label: "What is recorded" },
  { id: "limits", label: "Limits and browsers" },
  { id: "trouble", label: "If something goes wrong" },
  { id: "staff", label: "Team and instructor accounts" },
];

export default async function DocsPage() {
  const user = await currentUser();

  return (
    <div className="mx-auto max-w-4xl px-5 py-6 sm:px-6">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <Link href={user ? "/new" : "/"}>
          <BrandLock />
        </Link>
        <Link href={user ? "/new" : "/"} className="btn btn-secondary">
          {user ? "New interview" : "Sign in"}
        </Link>
      </header>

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
            <h1 className="h1">Documentation</h1>
            <p className="mt-3 text-[1.0625rem] leading-relaxed text-ink-soft">
              This is a practice tool for behavioural interviews. You answer questions out loud, an
              interviewer follows up on what you actually said, and afterwards you get a written
              report on how you came across. It is practice: it does not replace a real interviewer
              and it does not score you against other people.
            </p>
            <p className="mt-3 text-[0.9375rem] leading-relaxed text-ink-soft">
              It is built for students and new graduates preparing for internship or first-job
              interviews, and for anyone changing roles who wants to rehearse behavioural questions.
              A behavioural question asks about something that actually happened: a disagreement, a
              project, a mistake. There are no technical or role-skill questions.
            </p>
          </section>

          <Section id="run" title="Running an interview">
            <Step n={1} title="Sign in with Google">
              There is no password and no invitation. On your first visit you must read and accept
              the recording notice before you can go any further.
            </Step>
            <Step n={2} title="Set it up">
              Type a target role if you have one, such as &ldquo;Software intern&rdquo;, and the
              questions will be written for it. Leave it blank for general questions. Choose Short
              (3 questions) or Standard (5 questions). Then run the microphone check: the bars have
              to move before Start interview turns on.
            </Step>
            <Step n={3} title="Answer out loud">
              Press to hear the first question. The interviewer reads it aloud and shows it in
              writing, then starts listening. Take as long as you like to think &mdash; pausing
              never ends your turn. Only{" "}
              <strong className="font-semibold text-ink">Done answering</strong> does. You can see
              a live transcript while you talk, and hide it if it distracts you. No scores are shown
              during the interview.
            </Step>
            <Step n={4} title="Expect follow-ups">
              After each main question the interviewer asks one or two follow-ups that refer to
              something specific you said. So a Short interview is 3 main questions but usually 6 to
              9 answers in total. The header shows which main question you are on.
            </Step>
            <Step n={5} title="Finish">
              The interview ends when the questions run out, or whenever you press End interview. If
              you end early you still get a report on the answers you finished.
            </Step>
            <p className="mt-4 rounded-lg bg-raised px-4 py-3 text-[0.875rem] leading-relaxed text-ink-soft">
              An answer can run up to three minutes. You are warned at two and a half minutes, and
              the turn ends by itself at three.
            </p>
          </Section>

          <Section id="report" title="Reading the report">
            <p>
              The report opens with the three things most worth fixing, each one pointing at the
              answer it came from. Below that, every answer gets its own card with:
            </p>
            <ul className="mt-3 space-y-2">
              <Bullet>
                <strong className="font-semibold">A note</strong> on how well that answer actually
                answered the question &mdash; what was there, and what was missing.
              </Bullet>
              <Bullet>
                <strong className="font-semibold">A line quoted back to you</strong>, word for word,
                showing the point the note is making.
              </Bullet>
              <Bullet>
                <strong className="font-semibold">Four measurements</strong>, each marked OK or
                Flagged.
              </Bullet>
              <Bullet>
                <strong className="font-semibold">Your recording and transcript</strong>, so you can
                hear what the report is talking about.
              </Bullet>
            </ul>
            <p className="mt-3">
              Rate the report from 1 to 5 at the bottom, and add a comment if you want. That rating
              is saved with the interview and is how the team knows whether the feedback is any use.
            </p>
          </Section>

          <Section id="measures" title="The four measures">
            <p>
              Each measure is a plain count or a stopwatch, with one threshold that decides whether
              it gets flagged. Nothing here is a grade.
            </p>
            <dl className="mt-4 space-y-4">
              <Measure
                name="Filler words"
                definition='Counts "um", "uh", "like" used as filler, "you know", "I mean", "sort of", "kind of" and "basically".'
                flag="More than 5 a minute."
                note="Four of those words are only filler in some positions, so the report lists exactly which ones it counted and where. If you disagree with a call, you can see it rather than just the number. Speech-to-text also tends to tidy away um and uh, so treat the count as close rather than exact."
              />
              <Measure
                name="Answer length"
                definition="From your first word to the moment you press Done answering. Silence before you start is not counted."
                flag="Under 30 seconds, or over 2 minutes."
              />
              <Measure
                name="Rambling"
                definition="Whether an answer repeats a point it has already made, or never reaches a result."
                flag="Judged from the transcript, and the place is quoted so you can check it."
              />
              <Measure
                name="Time to start"
                definition="From the end of the question to your first word."
                flag="Over 10 seconds."
                note="Thinking before you answer is fine and never cuts you off. This measure exists because a long silence reads as hesitation to an interviewer, not because thinking is wrong."
              />
            </dl>
          </Section>

          <Section id="history" title="History and deleting">
            <p>
              Every interview is saved, newest first, with its date, target role, length and status.
              Open one to replay the audio of each answer, read the full transcript and re-read the
              report. Nothing lives only in your browser, so you can sign out, come back on another
              device and everything is still there.
            </p>
            <p className="mt-3">
              <strong className="font-semibold">Delete needs care.</strong> Deleting an interview
              removes it from your History and nothing more. The team and the instructor keep their
              copy, including the audio, and it stays visible to them marked as deleted by you. The
              confirmation says so before you commit. If you would not want something kept, do not
              record it.
            </p>
          </Section>

          <Section id="recording" title="What is recorded">
            <ul className="space-y-2">
              <Bullet>
                Your voice, as an audio file for each answer, and the text of what you said.
              </Bullet>
              <Bullet>
                How long you took to start each answer and how long each answer ran.
              </Bullet>
              <Bullet>The report, your rating of it, and your comment.</Bullet>
              <Bullet>
                Every call this product makes to an AI service, with its cost and any error, so the
                team can see what it spent and what went wrong.
              </Bullet>
            </ul>
            <p className="mt-3">
              Your recordings and transcripts go to the AI services that transcribe and review them,
              and to the team and the instructor running this project. Audio is never reachable by a
              public link: it is served only after checking who is asking. You cannot reach anyone
              else&rsquo;s interview, transcript or audio by any address.
            </p>
          </Section>

          <Section id="limits" title="Limits and browsers">
            <ul className="space-y-2">
              <Bullet>
                <strong className="font-semibold">
                  {env.dailyCap} interviews per account per day.
                </strong>{" "}
                The counter resets at midnight {env.timezone.replace("_", " ")}. An interview that
                fails does not count against it. Team and instructor accounts have no limit.
              </Bullet>
              <Bullet>
                <strong className="font-semibold">Behavioural interviews only</strong>, in English,
                with one interviewer.
              </Bullet>
              <Bullet>
                <strong className="font-semibold">Tested on current Chrome, Edge and Safari</strong>,
                on laptops, desktops and phones. Other browsers that can record audio, such as
                Firefox, will run the interview but may not show the live transcript while you talk
                &mdash; your answers are still transcribed afterwards for the report. A browser that
                cannot record audio at all is told so on the Setup screen before you start.
              </Bullet>
              <Bullet>
                <strong className="font-semibold">No feedback during the interview</strong>, no
                vocal-tone analysis, no avatar or video, and no second interviewer persona.
              </Bullet>
            </ul>
          </Section>

          <Section id="trouble" title="If something goes wrong">
            <dl className="space-y-3.5">
              <Trouble q="The microphone check will not pass">
                Click the padlock or microphone icon in the address bar and set Microphone to Allow
                for this site, then reload. On a Mac also check System Settings, Privacy &amp;
                Security, Microphone. The interview cannot start without a working microphone, and
                the Setup screen walks you through whichever problem it found.
              </Trouble>
              <Trouble q="It says it did not catch any speech">
                Nothing was moved on and nothing was saved for that answer. Check you are not muted,
                move a little closer to the microphone, and give that answer again. The question is
                unchanged and you can have it read out again.
              </Trouble>
              <Trouble q="The interviewer is not speaking">
                If the spoken voice fails, the app falls back to your browser&rsquo;s own voice, and
                then to simply showing the question in writing with a button to start answering. The
                interview still runs either way.
              </Trouble>
              <Trouble q="An AI service failed">
                Every AI step is retried once automatically. If it fails again you are told in plain
                words, and the interview is saved as failed with everything that was captured. A
                failed interview does not count against your daily limit.
              </Trouble>
              <Trouble q="The report did not appear">
                The report screen keeps you posted while it is written, and usually takes under a
                minute. If it cannot be produced, your interview, transcript and audio are all still
                saved and the screen offers a Retry button.
              </Trouble>
              <Trouble q="I closed the tab mid-interview">
                Every answer you had already finished is saved. Reopen the interview from History to
                carry on where you left off. An interview left untouched for 45 minutes is recorded
                as ended early.
              </Trouble>
            </dl>
          </Section>

          <Section id="staff" title="Team and instructor accounts">
            <p>
              Team and instructor accounts get a Team view: every user&rsquo;s interviews, including
              failed ones and ones a user deleted, with how many were started, completed, ended early
              and failed, the average report rating and the estimated average AI cost per interview.
              Opening any interview shows its transcript, audio, report, rating and the full log of
              AI calls behind it, each with its step, prompt version, model, response time and cost.
            </p>
            <p className="mt-3">
              One button exports every interview, without audio, as a JSON file. The export includes
              the prompt version and model of each call, which is what makes it possible to re-run
              the analysis offline with a new prompt and compare the new report against the old one.
            </p>
            <p className="mt-3">
              Who counts as team or instructor is a list of email addresses in the
              deployment&rsquo;s configuration. Changing it does not need a code change.
            </p>
          </Section>

          <footer className="border-t border-line pt-6 pb-10 text-[0.875rem] text-ink-faint">
            <p>
              Practice tool. It does not replace a real interviewer.{" "}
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
          <span className="font-semibold text-ink">Flagged when: </span>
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
