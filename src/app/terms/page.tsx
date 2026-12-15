import { Bullets, LegalPage, Section } from "@/components/LegalPage";

export const metadata = { title: "Terms of service" };

const CONTACT = "rkupchik@student.touro.edu";

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of service"
      updated="15 December 2026"
      intro="Interview Simulator is a student project offered free, as it is, for practice. These terms
      are short because the service is small."
    >
      <Section title="What this is">
        <p>
          A tool for rehearsing behavioural interview questions out loud and getting written
          feedback afterwards. It is practice. It does not replace a real interviewer, it does not
          assess your ability, and nothing it tells you is a prediction of how a real interview will
          go. No feedback it produces should be relied on for any decision that matters.
        </p>
      </Section>

      <Section title="Using it">
        <Bullets
          items={[
            "Sign in with your own Google account. Do not use someone else's.",
            "You are 18 or over.",
            "Record only what you would be willing to say in a real interview. Nothing confidential, nothing about other people, nothing you would mind being kept.",
            "Do not attempt to reach another user's interviews, overload the service, or use it to generate content unrelated to interview practice.",
            "Each account may start a limited number of interviews per day. That limit is there because every interview costs real money to run.",
          ]}
        />
      </Section>

      <Section title="Recording">
        <p>
          Your voice and transcripts are recorded and can be read and heard by the project team and
          the course instructor. You are shown this and asked to accept it before your first
          interview. The{" "}
          <a className="underline underline-offset-4" href="/privacy">
            privacy page
          </a>{" "}
          sets out the detail, including what deleting an interview does and does not do.
        </p>
      </Section>

      <Section title="No warranty">
        <p>
          The service is provided as it is, with no guarantee that it works, stays available, or
          keeps your data. It depends on third-party services that can fail. Reports are generated
          by an AI model and can be wrong: transcripts may mishear you, and counts and judgements
          may be inaccurate. Treat every number as approximate.
        </p>
        <p>
          To the extent the law allows, the author accepts no liability for any loss arising from
          using the service.
        </p>
      </Section>

      <Section title="Ending it">
        <p>
          You can stop using it at any time, and ask for your data to be erased by emailing{" "}
          <a className="underline underline-offset-4" href={`mailto:${CONTACT}`}>
            {CONTACT}
          </a>
          . Access may be withdrawn from anyone misusing the service. The service itself will be
          shut down after the course ends.
        </p>
      </Section>

      <Section title="Questions">
        <p>
          Email{" "}
          <a className="underline underline-offset-4" href={`mailto:${CONTACT}`}>
            {CONTACT}
          </a>
          .
        </p>
      </Section>
    </LegalPage>
  );
}
