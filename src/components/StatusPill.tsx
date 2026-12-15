import { STATUS_LABEL, type InterviewStatus } from "@/lib/types";

const TONE: Record<InterviewStatus, string> = {
  completed: "bg-ok-soft text-ok",
  ended_early: "bg-raised text-ink-soft",
  failed: "bg-flag-soft text-flag",
  in_progress: "bg-accent-soft text-accent-ink",
};

export function StatusPill({ status }: { status: InterviewStatus }) {
  return <span className={`pill ${TONE[status]}`}>{STATUS_LABEL[status]}</span>;
}
