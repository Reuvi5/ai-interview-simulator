"use client";

/** A row of bars that rise with the microphone level. */
export function LevelMeter({ level, bars = 24 }: { level: number; bars?: number }) {
  return (
    <div className="flex h-9 items-end gap-[3px]" aria-hidden>
      {Array.from({ length: bars }, (_, i) => {
        const position = (i + 1) / bars;
        const lit = level >= position * 0.92;
        const height = 18 + Math.sin(position * Math.PI) * 82;
        return (
          <span
            key={i}
            style={{ height: `${height}%` }}
            className={`w-[3px] rounded-full transition-colors duration-75 ${
              lit ? "bg-ok" : "bg-line-strong"
            }`}
          />
        );
      })}
    </div>
  );
}
