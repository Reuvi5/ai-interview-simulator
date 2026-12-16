"use client";

import { useState } from "react";
import { deleteInterview } from "@/app/actions";

/** H3: delete only after confirming, and the confirmation says what it does. */
export function DeleteInterviewButton({ id, label }: { id: string; label: string }) {
  const [asking, setAsking] = useState(false);

  return (
    <>
      <button
        type="button"
        className="btn btn-ghost size-8 p-0 text-ink-faint hover:bg-flag-soft hover:text-flag"
        onClick={() => setAsking(true)}
        aria-label={`Delete interview: ${label}`}
        title="Delete"
      >
        <svg viewBox="0 0 24 24" className="size-[17px]" fill="none" aria-hidden>
          <path
            d="M4.5 7h15M10 11v6M14 11v6M6 7l1 12a1.5 1.5 0 0 0 1.5 1.4h7a1.5 1.5 0 0 0 1.5-1.4L18 7M9 7V4.8c0-.4.3-.8.8-.8h4.4c.5 0 .8.4.8.8V7"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {asking && (
        <div
          className="fixed inset-0 z-40 grid place-items-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby={`del-${id}`}
        >
          <div className="card w-full max-w-md p-6">
            <h2 id={`del-${id}`} className="h2">
              Delete this interview?
            </h2>
            <p className="mt-2 text-[0.9375rem] leading-relaxed text-ink-soft">
              {label}
            </p>
            <p className="mt-3 rounded-lg bg-flag-soft px-3.5 py-3 text-[0.875rem] leading-relaxed text-flag">
              It&rsquo;ll be removed from your History, but it won&rsquo;t be erased. The team and
              instructor will still be able to see it, including the audio, marked as deleted.
            </p>
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button type="button" className="btn btn-secondary" onClick={() => setAsking(false)}>
                Keep it
              </button>
              <form action={deleteInterview}>
                <input type="hidden" name="id" value={id} />
                <button type="submit" className="btn btn-danger w-full sm:w-auto">
                  Delete
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
