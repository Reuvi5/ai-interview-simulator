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
        className="btn btn-ghost px-2.5 py-1.5 text-[0.875rem] text-flag"
        onClick={() => setAsking(true)}
      >
        Delete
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
