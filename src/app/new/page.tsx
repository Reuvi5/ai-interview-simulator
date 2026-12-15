import { AppHeader } from "@/components/AppHeader";
import { SetupForm } from "@/components/SetupForm";
import { requireUser } from "@/lib/guards";
import { capState } from "@/lib/interviews";
import { resetDescription } from "@/lib/time";

export const metadata = { title: "New interview" };
export const dynamic = "force-dynamic";

export default async function NewInterviewPage() {
  const user = await requireUser();
  const cap = await capState(user.accountId, user.role);

  return (
    <>
      <AppHeader user={user} active="new" />
      <main className="mx-auto max-w-2xl px-4 py-8 sm:px-6 sm:py-10">
        <SetupForm
          capReached={!cap.exempt && cap.remaining <= 0}
          remaining={cap.remaining}
          cap={cap.cap}
          exempt={cap.exempt}
          resetsAt={resetDescription()}
        />
      </main>
    </>
  );
}
