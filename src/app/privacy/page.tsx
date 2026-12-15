import { Bullets, LegalPage, Section } from "@/components/LegalPage";
import { env } from "@/lib/env";

export const metadata = { title: "Privacy" };
export const dynamic = "force-dynamic";

const CONTACT = "rkupchik@student.touro.edu";

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy"
      updated="15 December 2026"
      intro="Interview Simulator records your voice. This page says exactly what is recorded, who can
      hear it, where it goes, and what deleting does and does not do. It is written plainly because
      the honest version matters more than the thorough-sounding one."
    >
      <Section title="Who runs this">
        <p>
          A student project for a Touro University course. It is not a company and not a commercial
          service. Questions, or a request to have your data removed, go to{" "}
          <a className="underline underline-offset-4" href={`mailto:${CONTACT}`}>
            {CONTACT}
          </a>
          .
        </p>
      </Section>

      <Section title="What is recorded">
        <Bullets
          items={[
            <>
              <strong className="font-semibold text-ink">Your Google account details</strong> — name,
              email address and profile picture. Signing in with Google is the only way in, and
              Google shares nothing else with this app.
            </>,
            <>
              <strong className="font-semibold text-ink">Audio of every answer you speak</strong>,
              kept as a sound file.
            </>,
            <>
              <strong className="font-semibold text-ink">A written transcript</strong> of every
              answer.
            </>,
            <>
              <strong className="font-semibold text-ink">Timings</strong> — how long you took to
              start speaking and how long each answer ran.
            </>,
            <>
              <strong className="font-semibold text-ink">The feedback report</strong>, your 1-to-5
              rating of it and any comment you add.
            </>,
            <>
              <strong className="font-semibold text-ink">A log of every AI call</strong> the app
              makes on your behalf, including what was sent, what came back and what it cost.
            </>,
          ]}
        />
        <p>
          There is no tracking, no advertising, no analytics and no third-party cookies. The only
          cookie is the one that keeps you signed in.
        </p>
      </Section>

      <Section title="Who can see it">
        <p>
          You can see your own interviews. So can the project team and the course instructor, whose
          email addresses are configured on the deployment — they can read your transcripts, listen
          to your recordings and see your reports, which is how the product is evaluated and
          improved. You are asked to accept this before your first interview.
        </p>
        <p>No other user can reach your interviews, transcripts or audio by any link or address.</p>
      </Section>

      <Section title="What deleting does">
        <p>
          <strong className="font-semibold text-ink">
            Deleting an interview removes it from your History and nothing more.
          </strong>{" "}
          The team and the instructor keep their copy, including the audio, marked as deleted by
          you. The button is labelled as removal from your history rather than deletion, because
          that is what it does.
        </p>
        <p>
          If you want something genuinely erased, email {CONTACT} and say which interview. It will
          be removed from the database and from file storage.
        </p>
      </Section>

      <Section title="Where it goes">
        <p>
          Recordings and transcripts are sent to <strong className="font-semibold text-ink">OpenAI</strong>,
          which transcribes your answers, writes the interviewer&rsquo;s questions, produces the
          report and generates the spoken voice. OpenAI states that content submitted through its
          API is not used to train its models. Nothing is sent to any other third party.
        </p>
        <p>
          Data is stored in a Postgres database hosted by <strong className="font-semibold text-ink">Neon</strong>{" "}
          and audio in storage provided by <strong className="font-semibold text-ink">Vercel</strong>,
          both in the United States. Audio is never reachable by a public link: it is served only
          after checking who is asking. All traffic is over HTTPS.
        </p>
      </Section>

      <Section title="How long it is kept">
        <p>
          For the duration of the course and its grading, after which the database and its audio are
          deleted. There is no automatic expiry before then, so please do not record anything you
          would mind being kept.
        </p>
      </Section>

      <Section title="What to practise with">
        <p>
          Use examples you would be willing to say out loud in a real interview. Do not include
          anyone&rsquo;s personal details, confidential work information, health information, or
          anything you would not want a classmate or an instructor to hear.
        </p>
      </Section>

      <Section title="Age">
        <p>This is intended for people aged 18 or over. Please do not use it if you are younger.</p>
      </Section>

      <Section title="Your choices">
        <Bullets
          items={[
            "Do not sign in, and nothing is recorded.",
            "Sign out at any time from the menu at the top of any page.",
            `Email ${CONTACT} to ask what is held about you, or to have it erased.`,
            `Each account may start ${env.dailyCap} interviews a day, which limits how much is recorded.`,
          ]}
        />
      </Section>
    </LegalPage>
  );
}
