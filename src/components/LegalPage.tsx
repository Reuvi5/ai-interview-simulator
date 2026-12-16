import Link from "next/link";
import { BrandLock } from "./Brand";
import { ThemeToggle } from "./ThemeToggle";

/** Shared shell for the privacy and terms pages, which must be public. */
export function LegalPage({
  title,
  updated,
  intro,
  children,
}: {
  title: string;
  updated: string;
  intro: string;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-2xl px-5 py-6 sm:px-6">
      <header className="mb-9 flex flex-wrap items-center justify-between gap-3">
        <Link href="/">
          <BrandLock />
        </Link>
        <div className="flex items-center gap-3">
          <Link href="/docs" className="text-sm text-ink-soft underline-offset-4 hover:underline">
            How it works
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main>
        <h1 className="h1">{title}</h1>
        <p className="mt-1.5 text-[0.8125rem] text-ink-faint">Last updated {updated}</p>
        <p className="mt-5 text-[1.0625rem] leading-relaxed text-ink-soft">{intro}</p>
        <div className="mt-8 space-y-8">{children}</div>
      </main>

      <footer className="mt-12 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line py-7 text-sm text-ink-faint">
        <Link href="/" className="underline-offset-4 hover:underline">
          Home
        </Link>
        <Link href="/docs" className="underline-offset-4 hover:underline">
          Documentation
        </Link>
        <Link href="/privacy" className="underline-offset-4 hover:underline">
          Privacy
        </Link>
        <Link href="/terms" className="underline-offset-4 hover:underline">
          Terms
        </Link>
      </footer>
    </div>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="h2 mb-2">{title}</h2>
      <div className="space-y-3 text-[0.9375rem] leading-relaxed text-ink-soft">{children}</div>
    </section>
  );
}

export function Bullets({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="space-y-2">
      {items.map((item, i) => (
        <li key={i} className="flex gap-2.5">
          <span aria-hidden className="mt-[0.5rem] size-1.5 shrink-0 rounded-full bg-line-strong" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}
