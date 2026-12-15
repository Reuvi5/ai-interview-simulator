import Link from "next/link";
import { redirect } from "next/navigation";
import { startGoogleSignIn } from "./actions";
import { currentUser } from "@/lib/auth";
import { configProblems } from "@/lib/env";
import { BrandLock, BrandMark } from "@/components/Brand";

const AUTH_ERRORS: Record<string, string> = {
  OAuthSignin: "Google sign-in could not be started. Please try again.",
  OAuthCallback: "Google did not complete the sign-in. Please try again.",
  OAuthAccountNotLinked: "That email is already signed in through a different method.",
  AccessDenied: "Sign-in was cancelled, so nothing was shared.",
  Configuration:
    "Sign-in is not configured correctly on this deployment. The site owner needs to check the Google credentials.",
  Verification: "That sign-in link has expired. Please try again.",
};

const STEPS = [
  {
    title: "Set it up",
    body: "Name the role you are practising for if you have one, choose 3 or 5 questions, and check that your microphone is picked up.",
  },
  {
    title: "Talk it through",
    body: "The interviewer asks a question out loud. You answer in your own time, pausing as long as you like, then press Done answering. It follows up on what you actually said.",
  },
  {
    title: "Read the report",
    body: "You get the three things worth fixing first, then a note on each answer with a line quoted back to you and four measurements.",
  },
];

const MEASURES = [
  { name: "Filler words", body: "How often um, uh, like and similar crutches appear. Flagged above 5 a minute." },
  { name: "Answer length", body: "From your first word to Done answering. Flagged under 30 seconds or over 2 minutes." },
  { name: "Rambling", body: "Whether an answer repeats itself or never reaches a result, with the place quoted." },
  { name: "Time to start", body: "How long you took to begin after the question ended. Flagged over 10 seconds." },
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
  const errorMessage = error ? (AUTH_ERRORS[error] ?? "Sign-in did not complete. Please try again.") : null;

  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col px-5 sm:px-6">
      <header className="flex items-center justify-between py-5">
        <BrandLock />
        <Link href="/docs" className="text-sm text-ink-soft underline-offset-4 hover:underline">
          How it works
        </Link>
      </header>

      <main className="flex-1">
        <section className="grid items-start gap-10 py-8 sm:py-14 lg:grid-cols-[1.05fr_minmax(20rem,0.95fr)] lg:gap-14">
          <div>
            <p className="pill mb-5 bg-raised text-ink-soft">Behavioural interview practice</p>
            <h1 className="text-[clamp(2rem,1.3rem+3vw,3rem)] leading-[1.06] font-[650] tracking-[-0.03em]">
              Practise the interview out loud, then find out how you came across.
            </h1>
            <p className="mt-5 max-w-xl text-[1.0625rem] leading-relaxed text-ink-soft">
              A voice interview with one interviewer that listens to a whole answer, waits while
              you think, and asks a real follow-up about something you said. Afterwards you get a
              written report: what each answer was missing, four measurements, and the three
              things worth fixing first.
            </p>

            <ul className="mt-7 grid gap-x-8 gap-y-2.5 text-[0.9375rem] text-ink-soft sm:grid-cols-2">
              {[
                "Pausing never ends your turn",
                "Follow-ups quote what you said",
                "No scores while you are talking",
                "Every interview is saved to re-read",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <svg viewBox="0 0 20 20" className="mt-[3px] size-4 shrink-0 text-ok" aria-hidden>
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

          <div className="card p-6 shadow-sm sm:p-7">
            <div className="flex items-center gap-3">
              <BrandMark size={34} />
              <div>
                <h2 className="h2">Before you start</h2>
                <p className="text-sm text-ink-soft">Sign in to run an interview.</p>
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
                <p className="font-semibold text-flag">This deployment is not finished</p>
                <p className="mt-1 text-[0.8125rem] leading-relaxed text-ink-soft">
                  Sign-in is switched off until these are set in the hosting
                  project&rsquo;s environment variables:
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
                No password. No invitation needed.
              </p>
            )}

            <div className="mt-6 border-t border-line pt-5 text-[0.8125rem] leading-relaxed text-ink-soft">
              <p className="mb-1.5 font-semibold text-ink">Before you sign in, know this</p>
              Your voice and transcript are recorded and saved, and the team and the instructor
              running this project can read and hear them. You will be shown the full notice and
              asked to accept it on your first visit.
            </div>
          </div>
        </section>

        <section className="border-t border-line py-12" aria-labelledby="how">
          <h2 id="how" className="h1 mb-8">
            How it works
          </h2>
          <ol className="grid gap-5 sm:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="card p-5">
                <span className="pill mb-3 bg-accent-soft text-accent-ink">Step {i + 1}</span>
                <h3 className="h2 mb-1.5">{step.title}</h3>
                <p className="text-[0.9375rem] leading-relaxed text-ink-soft">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="border-t border-line py-12" aria-labelledby="measures">
          <h2 id="measures" className="h1 mb-2">
            What the report measures
          </h2>
          <p className="mb-8 max-w-2xl text-ink-soft">
            Four measurements per answer, each with the threshold that gets it flagged. Nothing is
            scored while you are still talking.
          </p>
          <dl className="grid gap-5 sm:grid-cols-2">
            {MEASURES.map((m) => (
              <div key={m.name} className="card p-5">
                <dt className="h2 mb-1.5">{m.name}</dt>
                <dd className="text-[0.9375rem] leading-relaxed text-ink-soft">{m.body}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-line py-7 text-sm text-ink-faint">
        <span>Practice tool. It does not replace a real interviewer.</span>
        <span className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/docs" className="underline-offset-4 hover:underline">
            Documentation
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
  );
}
