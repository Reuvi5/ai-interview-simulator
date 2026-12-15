export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <span
      aria-hidden
      style={{ width: size, height: size }}
      className="inline-flex shrink-0 items-center justify-center rounded-[8px] bg-accent"
    >
      <svg viewBox="0 0 24 24" width={size * 0.64} height={size * 0.64} fill="none">
        <g stroke="currentColor" className="text-white dark:text-page" strokeWidth="2.1" strokeLinecap="round">
          <path d="M6 9v6" />
          <path d="M10 5.5v13" />
          <path d="M14 8v8" />
          <path d="M18 10.5v3" />
        </g>
      </svg>
    </span>
  );
}

export function BrandLock({ size = 28 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <BrandMark size={size} />
      <span className="text-[0.9375rem] font-semibold tracking-[-0.015em]">
        Interview Simulator
      </span>
    </span>
  );
}
