import Link from "next/link";
import { redirect } from "next/navigation";
import { startGoogleSignIn } from "./actions";
import { currentUser } from "@/lib/auth";
import { configProblems } from "@/lib/env";
import { BrandLock, BrandMark } from "@/components/Brand";
import { ThemeToggle } from "@/components/ThemeToggle";

const AUTH_ERRORS: Record<string, string> = {
  OAuthSignin: "Couldn't start Google sign-in. Please try again.",
  OAuthCallback: "Google sign-in didn't finish. Please try again.",
  OAuthAccountNotLinked: "That email is already linked to a different sign-in method.",
  AccessDenied: "Sign-in was canceled.",
  Configuration:
    "Sign-in isn't set up correctly on this site. The site owner needs to check the Google credentials.",
  Verification: "That sign-in link has expired. Please try again.",
};

const STEPS = [
  {
    title: "Set up",
    body: "Enter the job you're preparing for (optional), pick 3 or 5 questions, and test your microphone.",
  },
  {
    title: "Answer out loud",
    body: "The interviewer reads each question aloud. Answer at your own pace and click Done answering when you're finished. Most questions get one or two follow-ups.",
  },
  {
    title: "Review your feedback",
    body: "Get a score out of 10, see what you did well, and pick up a few things to try next time.",
  },
];

/** One color per step, so the three steps read as a sequence at a glance. */
const STEP_TONES = [
  { border: "border-t-accent", pill: "bg-accent-soft text-accent-ink" },
  { border: "border-t-teal", pill: "bg-teal-soft text-teal" },
  { border: "border-t-violet", pill: "bg-violet-soft text-violet" },
];

const REPORT_PARTS = [
  {
    border: "border-l-accent",
    name: "Score out of 10",
    body: "The first thing you see, with a one-line summary of how it went.",
  },
  {
    border: "border-l-ok",
    name: "What you did well",
    body: "The strongest parts of your answers, so you know what to keep doing.",
  },
  {
    border: "border-l-teal",
    name: "Next steps",
    body: "A few specific things to try next time to raise your score.",
  },
  {
    border: "border-l-violet",
    name: "Try saying it this way",
    body: "One sentence you actually said, next to a stronger way to say it.",
  },
];

const MEASURES = [
  {
    name: "Filler words",
    body: "Counts words like um, uh, and like. Aim for 5 or fewer per minute.",
  },
  {
    name: "Answer length",
    body: "Time from your first word until you click Done answering. Aim for 30 seconds to 2 minutes.",
  },
  {
    name: "Rambling",
    body: "Whether you repeat yourself or never get to the point. The report quotes where it happened.",
  },
  {
    name: "Time to start",
    body: "How long you waited before you started answering. Aim for under 10 seconds.",
  },
];

export default async function LandingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const problems = configProblems();
  const user = problems.length === 0 ? await currentUser() : null;
  if (user) redirect(user.noticeAccepted ? "/new" : "/consent");

  const { error } = await searchParams;
  const errorMessage = error
    ? (AUTH_ERRORS[error] ?? "Sign-in didn't finish. Please try again.")
    : null;

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="brand-band">
        <div className="mx-auto max-w-5xl px-5 sm:px-6">
          <header className="flex items-center justify-between py-5">
            <BrandLock onBrand />
            <div className="flex items-center gap-3">
              <Link
                href="/docs"
                className="text-sm text-white/75 underline-offset-4 hover:text-white hover:underline"
              >
                How it works
              </Link>
              <ThemeToggle className="text-white/75 hover:!bg-white/10 hover:!text-white" />
            </div>
          </header>

          <section className="grid items-start gap-10 pt-8 pb-14 sm:pt-12 sm:pb-20 lg:grid-cols-[1.05fr_minmax(20rem,0.95fr)] lg:gap-14">
            <div>
              <p className="pill mb-5 bg-white/10 text-white/85 ring-1 ring-white/15">
                Behavioral interview practice
              </p>
              <h1 className="text-[clamp(2rem,1.3rem+3vw,3.25rem)] leading-[1.05] font-[750] tracking-[-0.035em] text-white">
                Practice answering interview questions out loud.
              </h1>
              <p className="mt-5 max-w-xl text-[1.0625rem] leading-relaxed text-white/75">
                An AI interviewer asks you behavioral questions by voice and follows up on what you
                say. When you&rsquo;re done, you get a score out of 10 and feedback on each answer,
                along with your recording and transcript.
              </p>

              <ul className="mt-7 grid gap-x-8 gap-y-2.5 text-[0.9375rem] text-white/85 sm:grid-cols-2">
                {[
                  "Questions are read out loud",
                  "Follow-ups based on your answers",
                  "Take as long as you need to think",
                  "Past interviews saved in History",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <svg
                      viewBox="0 0 20 20"
                      className="mt-[3px] size-4 shrink-0 text-[#6ee7b7]"
                      aria-hidden
                    >
                      <path
                        d="M4 10.5l4 4 8-9"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="card p-6 text-ink shadow-2xl shadow-black/25 sm:p-7">
              <div className="flex items-center gap-3">
                <BrandMark size={34} />
                <div>
                  <h2 className="h2">Get started</h2>
                  <p className="text-sm text-ink-soft">Sign in to start an interview.</p>
                </div>
              </div>

              {errorMessage && (
                <p
                  role="alert"
                  className="mt-5 rounded-lg border border-line bg-flag-soft px-3.5 py-3 text-sm text-flag"
                >
                  {errorMessage}
                </p>
              )}

              {problems.length > 0 ? (
                <div className="mt-6 rounded-lg border border-line bg-flag-soft p-4">
                  <p className="font-semibold text-flag">This site isn&rsquo;t set up yet</p>
                  <p className="mt-1 text-[0.8125rem] leading-relaxed text-ink-soft">
                    Sign-in is disabled until these environment variables are set:
                  </p>
                  <ul className="mt-2 space-y-1 font-mono text-[0.75rem] text-flag">
                    {problems.map((p) => (
                      <li key={p}>{p}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <form action={startGoogleSignIn} className="mt-6">
                  <button type="submit" className="btn btn-primary btn-lg w-full">
                    <svg viewBox="0 0 18 18" className="size-[18px]" aria-hidden>
                      <path
                        fill="#4285F4"
                        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.71-1.57 2.68-3.88 2.68-6.62z"
                      />
                      <path
                        fill="#34A853"
                        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.81.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M3.97 10.72a5.41 5.41 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z"
                      />
                      <path
                        fill="#EA4335"
                        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"
                      />
                    </svg>
                    Sign in with Google
                  </button>
                </form>
              )}

              {problems.length === 0 && (
                <p className="mt-3.5 text-center text-[0.8125rem] text-ink-faint">
                  Works with any Google account.
                </p>
              )}

              <div className="mt-6 border-t border-line pt-5 text-[0.8125rem] leading-relaxed text-ink-soft">
                <p className="mb-1.5 font-semibold text-ink">Your answers are recorded</p>
                We save the audio and transcript of every answer, and the project team and
                instructor can access them. You&rsquo;ll see the full details before your first
                interview.
              </div>
            </div>
          </section>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 sm:px-6">
        <main className="flex-1">
          <section className="py-14" aria-labelledby="how">
            <h2 id="how" className="h1 mb-8">
              How it works
            </h2>
            <ol className="grid gap-5 sm:grid-cols-3">
              {STEPS.map((step, i) => (
                <li key={step.title} className={`card border-t-[3px] p-5 ${STEP_TONES[i].border}`}>
                  <span className={`pill mb-3 ${STEP_TONES[i].pill}`}>Step {i + 1}</span>
                  <h3 className="h2 mb-1.5">{step.title}</h3>
                  <p className="text-[0.9375rem] leading-relaxed text-ink-soft">{step.body}</p>
                </li>
              ))}
            </ol>
          </section>

          <section className="border-t border-line py-14" aria-labelledby="measures">
            <h2 id="measures" className="h1 mb-2">
              What&rsquo;s in your report
            </h2>
            <p className="mb-8 max-w-2xl text-ink-soft">
              Your score comes first. Every other section starts closed, so the report stays easy to
              scan, and you open the ones you want to read.
            </p>
            <dl className="grid gap-5 sm:grid-cols-2">
              {REPORT_PARTS.map((m, i) => (
                <div key={m.name} className={`card border-l-[3px] p-5 ${m.border}`}>
                  <dt className="h2 mb-1.5 flex items-center gap-2.5">
                    {i === 0 && (
                      <span className="pill bg-accent text-white dark:text-page">7/10</span>
                    )}
                    {m.name}
                  </dt>
                  <dd className="text-[0.9375rem] leading-relaxed text-ink-soft">{m.body}</dd>
                </div>
              ))}
            </dl>

            <h3 className="h2 mt-10 mb-2">Stats for every answer</h3>
            <p className="mb-5 max-w-2xl text-[0.9375rem] text-ink-soft">
              Each answer also gets four stats, along with your recording and transcript. Anything
              outside the usual range is marked as room to improve.
            </p>
            <dl className="grid gap-5 sm:grid-cols-2">
              {MEASURES.map((m) => (
                <div key={m.name} className="card p-5">
                  <dt className="h2 mb-1.5 flex items-center gap-2.5">
                    <span aria-hidden className="size-2 rounded-full bg-teal" />
                    {m.name}
                  </dt>
                  <dd className="text-[0.9375rem] leading-relaxed text-ink-soft">{m.body}</dd>
                </div>
              ))}
            </dl>
          </section>
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line py-7 text-sm text-ink-faint">
          <span>For practice only. Not a substitute for a real interview.</span>
          <span className="flex flex-wrap gap-x-5 gap-y-2">
            <Link href="/docs" className="underline-offset-4 hover:underline">
              How it works
            </Link>
            <Link href="/privacy" className="underline-offset-4 hover:underline">
              Privacy
            </Link>
            <Link href="/terms" className="underline-offset-4 hover:underline">
              Terms
            </Link>
          </span>
        </footer>
      </div>
    </div>
  );
}
