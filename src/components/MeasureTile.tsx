export function MeasureTile({
  name,
  value,
  flagged,
  detail,
}: {
  name: string;
  value: string;
  flagged: boolean;
  detail?: string | null;
}) {
  return (
    <div
      className={`rounded-xl border px-3.5 py-3 ${
        flagged ? "border-flag/35 bg-flag-soft" : "border-line bg-raised"
      }`}
    >
      <p className="text-[0.75rem] font-semibold tracking-wide text-ink-faint uppercase">{name}</p>
      <p className="mt-1 text-[1.375rem] leading-none font-[560] tabular-nums">{value}</p>
      <p
        className={`mt-1.5 text-[0.75rem] font-medium ${flagged ? "text-flag" : "text-ok"}`}
      >
        {flagged ? `Room to improve${detail ? `: ${detail}` : ""}` : (detail ?? "Good")}
      </p>
    </div>
  );
}
