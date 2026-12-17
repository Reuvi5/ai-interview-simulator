
export type LengthKey = "short" | "standard" | "custom";
export type PresetKey = Exclude<LengthKey, "custom">;

/** The ready-made lengths. Custom lets the user pick both numbers. */
export const LENGTHS: Record<
  PresetKey,
  { label: string; questions: number; followUps: number; blurb: string }
> = {
  short: { label: "Short", questions: 3, followUps: 2, blurb: "3 questions with follow-ups" },
  standard: { label: "Standard", questions: 5, followUps: 2, blurb: "5 questions with follow-ups" },
};

export const MIN_QUESTIONS = 1;
export const MAX_QUESTIONS = 8;
/** Follow-ups per main question. The first is always asked when this is at least 1. */
export const MAX_FOLLOWUPS = 3;
export const DEFAULT_FOLLOWUPS = 2;

export function isPreset(key: string): key is PresetKey {
  return key === "short" || key === "standard";
}

/** How an interview's length reads in History and on the report. */
export function lengthLabel(i: {
  lengthKey: LengthKey;
  plannedQuestions: number;
  maxFollowups: number;
  retryOfTurnId: string | null;
}): string {
  if (i.retryOfTurnId) return "Retry";
  if (isPreset(i.lengthKey)) return LENGTHS[i.lengthKey].label;
  const q = `${i.plannedQuestions} question${i.plannedQuestions === 1 ? "" : "s"}`;
  return i.maxFollowups === 0 ? `${q}, no follow-ups` : q;
}

export type InterviewStatus = "in_progress" | "completed" | "ended_early" | "failed";

export const STATUS_LABEL: Record<InterviewStatus, string> = {
  in_progress: "In progress",
  completed: "Completed",
  ended_early: "Ended early",
  failed: "Failed",
};

export type Interview = {
  id: string;
  ownerId: string;
  ownerEmail?: string;
  ownerName?: string;
  targetRole: string | null;
  lengthKey: LengthKey;
  plannedQuestions: number;
  /** Most follow-ups the interviewer may ask after each main question. */
  maxFollowups: number;
  status: InterviewStatus;
  failureReason: string | null;
  startedAt: string;
  endedAt: string | null;
  deletedByUser: boolean;
  /** Set when this is a retry of one earlier answer: that answer's turn id. */
  retryOfTurnId: string | null;
};

export type Turn = {
  id: string;
  interviewId: string;
  idx: number;
  kind: "main" | "followup";
  mainNumber: number;
  followupNumber: number;
  questionText: string;
  askedAt: string;
  answeredAt: string | null;
  liveTranscript: string | null;
  answerTranscript: string | null;
  transcriptSource: string | null;
  transcriptionStatus: "pending" | "done" | "failed" | "empty";
  audioKey: string | null;
  audioMime: string | null;
  timeToStartMs: number | null;
  answerLengthMs: number | null;
  endedByTimeout: boolean;
};

export type ReportRow = {
  id: string;
  interviewId: string;
  status: "pending" | "ready" | "failed";
  promptVersion: string | null;
  model: string | null;
  fixes: { text: string; answerLabel: string | null }[];
  /** Out of 10. Null on reports written before scoring existed. */
  score: number | null;
  summary: string | null;
  strengths: { text: string; answerLabel: string | null }[];
  rephrase: { original: string; improved: string; why: string; answerLabel: string | null } | null;
  /** Only on a retry: how this attempt compares with the first one. */
  comparison: Comparison | null;
  error: string | null;
  attempts: number;
  readyAt: string | null;
};

export type AnswerFeedbackRow = {
  turnId: string;
  note: string;
  quote: string | null;
  fillerCount: number | null;
  fillerPerMin: number | null;
  fillerFlagged: boolean;
  fillerExamples: { phrase: string; context: string }[] | null;
  answerLengthMs: number | null;
  lengthFlagged: boolean;
  rambling: boolean;
  ramblingQuote: string | null;
  timeToStartMs: number | null;
  startFlagged: boolean;
};

export type Viewer = { accountId: string; email: string };

/** The answer label used in the report and in the fixes that point at it. */
export function turnLabel(t: Pick<Turn, "kind" | "mainNumber" | "followupNumber">): string {
  return t.kind === "main"
    ? `Answer ${t.mainNumber}`
    : `Answer ${t.mainNumber}, follow-up ${t.followupNumber}`;
}

export type ReportTurn = {
  id: string;
  label: string;
  kind: "main" | "followup";
  mainNumber: number;
  followupNumber: number;
  question: string;
  transcript: string;
  transcriptSource: string | null;
  transcriptionStatus: string;
  hasAudio: boolean;
  answered: boolean;
};

export type Comparison = { summary: string; improved: string[]; stillToWorkOn: string };

/** The earlier answer a retry is compared against. */
export type RetryOf = {
  interviewId: string;
  turnId: string;
  question: string;
  transcript: string;
  answerLengthMs: number | null;
  timeToStartMs: number | null;
  feedback: AnswerFeedbackRow | null;
};

export type ReportPayload = {
  report: ReportRow | null;
  retryOf: RetryOf | null;
  rating: { score: number; comment: string | null } | null;
  answers: AnswerFeedbackRow[];
  turns: ReportTurn[];
};
