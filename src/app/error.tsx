"use client";

import Link from "next/link";
import { useEffect } from "react";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto grid min-h-dvh max-w-lg place-items-center px-5">
      <div className="card p-6 sm:p-8">
        <h1 className="h1">Something broke on this page</h1>
        <p className="mt-2.5 text-[0.9375rem] leading-relaxed text-ink-soft">
          Nothing you have already recorded is lost. Your interviews, transcripts and reports are
          saved as they happen, so you can pick up from History.
        </p>
        {error.digest && (
          <p className="mt-3 font-mono text-[0.75rem] text-ink-faint">Reference: {error.digest}</p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" className="btn btn-primary" onClick={reset}>
            Try this page again
          </button>
          <Link href="/history" className="btn btn-secondary">
            Go to History
          </Link>
        </div>
      </div>
    </div>
  );
}
