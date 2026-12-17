import { notFound } from "next/navigation";
import { AiCallLog } from "@/components/AiCallLog";
import { AppHeader } from "@/components/AppHeader";
import { ReportView } from "@/components/ReportView";
import { requireUser } from "@/lib/guards";
import { getInterviewFor } from "@/lib/interviews";
import { reportPayload } from "@/lib/reports";
import { isStaff } from "@/lib/roles";
import { listAiCalls } from "@/lib/team";
import { LENGTHS, STATUS_LABEL } from "@/lib/types";

export const metadata = { title: "Feedback report" };
export const dynamic = "force-dynamic";

/**
 * H2: this is also the screen reached from History, so it carries the full
 * transcript and audio playback for every answer alongside the report.
 */
export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();

  const interview = await getInterviewFor(id, {
    accountId: user.accountId,
    email: user.email,
    role: user.role,
  });
  if (!interview) notFound();

  const initial = await reportPayload(id);
  const calls = isStaff(user.role) ? await listAiCalls(id) : null;

  return (
    <>
      <AppHeader user={user} active="history" />
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
        <ReportView
          initial={initial}
          meta={{
            interviewId: interview.id,
            targetRole: interview.targetRole,
            lengthLabel: interview.retryOfTurnId
              ? "Retry"
              : (LENGTHS[interview.lengthKey]?.label ?? interview.lengthKey),
            isRetry: Boolean(interview.retryOfTurnId),
            startedAt: interview.startedAt,
            status: interview.status,
            statusLabel: STATUS_LABEL[interview.status],
            failureReason: interview.failureReason,
            isOwner: interview.ownerId === user.accountId,
            ownerEmail: interview.ownerEmail,
          }}
        />
        {calls && (
          <div className="mt-6">
            <AiCallLog calls={calls} />
          </div>
        )}
      </main>
    </>
  );
}
