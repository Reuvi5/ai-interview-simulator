import Link from "next/link";

export const metadata = { title: "Not found" };

export default function NotFound() {
  return (
    <div className="mx-auto grid min-h-dvh max-w-lg place-items-center px-5">
      <div className="card p-6 sm:p-8">
        <h1 className="h1">Not found</h1>
        <p className="mt-2.5 text-[0.9375rem] leading-relaxed text-ink-soft">
          This page does not exist, or it belongs to someone else. You can only open your own
          interviews.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Link href="/new" className="btn btn-primary">
            New interview
          </Link>
          <Link href="/history" className="btn btn-secondary">
            History
          </Link>
        </div>
      </div>
    </div>
  );
}
