export default function Loading() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading</span>
      <div className="skeleton h-8 w-56" />
      <div className="skeleton mt-3 h-4 w-80" />
      <div className="skeleton mt-7 h-40 w-full" />
      <div className="skeleton mt-4 h-28 w-full" />
    </div>
  );
}
