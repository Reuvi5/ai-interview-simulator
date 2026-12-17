import { notFound, redirect } from "next/navigation";
import { InterviewRunner } from "@/components/InterviewRunner";
import { requireUser } from "@/lib/guards";
import { getInterviewFor, listTurns } from "@/lib/interviews";

export const metadata = { title: "Interview" };
export const dynamic = "force-dynamic";

export default async function InterviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();

  const interview = await getInterviewFor(id, {
    accountId: user.accountId,
    email: user.email,
    role: user.role,
  });
  if (!interview) notFound();

  // Staff may read an interview but never drive someone else's.
  if (interview.ownerId !== user.accountId) redirect(`/report/${id}`);
  if (interview.status !== "in_progress") redirect(`/report/${id}`);

  const turns = await listTurns(id);
  const current = turns[turns.length - 1];
  if (!current) redirect(`/report/${id}`);

  return (
    <InterviewRunner
      interviewId={interview.id}
      plannedQuestions={interview.plannedQuestions}
      isRetry={Boolean(interview.retryOfTurnId)}
      turn={{
        id: current.id,
        text: current.questionText,
        kind: current.kind,
        mainNumber: current.mainNumber,
        followupNumber: current.followupNumber,
      }}
    />
  );
}
