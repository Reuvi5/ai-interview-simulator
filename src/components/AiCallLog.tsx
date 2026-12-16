import { formatUsd } from "@/lib/pricing";
import type { AiCall } from "@/lib/team";

const STEP_LABEL: Record<string, string> = {
  question_plan: "Planned the questions",
  follow_up_1: "First follow-up",
  follow_up_2: "Second follow-up",
  transcription: "Transcribed an answer",
  speak_question: "Spoke a question",
  speak_follow_up: "Spoke a follow-up",
  report: "Wrote the report",
};

/** T1: staff can see every AI call behind an interview. */
export function AiCallLog({ calls }: { calls: AiCall[] }) {
  const total = calls.reduce((sum, c) => sum + c.costUsd, 0);
  const errors = calls.filter((c) => c.error).length;

  return (
    <section className="card p-5 sm:p-6" aria-labelledby="ai-log">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="ai-log" className="h2">
          AI request log
        </h2>
        <p className="text-[0.875rem] text-ink-soft">
          {calls.length} call{calls.length === 1 ? "" : "s"} &middot; {formatUsd(total)} estimated
          {errors > 0 && <span className="text-flag"> &middot; {errors} with errors</span>}
        </p>
      </div>

      {calls.length === 0 ? (
        <p className="mt-3 text-[0.9375rem] text-ink-soft">No AI requests recorded.</p>
      ) : (
        <ul className="mt-4 space-y-2">
          {calls.map((call) => (
            <li key={call.id} className="rounded-lg border border-line">
              <details>
                <summary className="flex cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 px-3.5 py-2.5 text-[0.875rem]">
                  <span className="font-[520]">{STEP_LABEL[call.step] ?? call.step}</span>
                  <span className="font-mono text-[0.75rem] text-ink-faint">{call.model}</span>
                  {call.promptVersion && (
                    <span className="pill bg-raised text-ink-faint">{call.promptVersion}</span>
                  )}
                  <span className="ml-auto flex items-center gap-3 tabular-nums text-ink-soft">
                    <span>{call.responseMs === null ? "--" : `${(call.responseMs / 1000).toFixed(2)}s`}</span>
                    <span>{formatUsd(call.costUsd)}</span>
                  </span>
                  {call.error && <span className="pill bg-flag-soft text-flag">error</span>}
                </summary>
                <div className="space-y-3 border-t border-line px-3.5 py-3">
                  {call.error && (
                    <p className="rounded bg-flag-soft px-2.5 py-2 font-mono text-[0.75rem] text-flag">
                      {call.error}
                    </p>
                  )}
                  <Block title="Input" body={call.input} />
                  <Block title="Output" body={call.output} />
                  <p className="text-[0.75rem] text-ink-faint">
                    {new Date(call.createdAt).toLocaleString()}
                  </p>
                </div>
              </details>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Block({ title, body }: { title: string; body: string | null }) {
  if (!body) return null;
  return (
    <div>
      <p className="text-[0.6875rem] font-semibold tracking-wide text-ink-faint uppercase">
        {title}
      </p>
      <pre className="mt-1 max-h-64 overflow-auto rounded bg-raised p-2.5 font-mono text-[0.75rem] leading-relaxed whitespace-pre-wrap">
        {body}
      </pre>
    </div>
  );
}
