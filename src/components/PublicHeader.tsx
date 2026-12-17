import Link from "next/link";
import { BrandLock } from "./Brand";
import { ThemeToggle } from "./ThemeToggle";

/** The navy header band for pages people can read without signing in. */
export function PublicHeader({ signInButton = false }: { signInButton?: boolean }) {
  return (
    <header className="brand-band">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
        <Link href="/">
          <BrandLock onBrand />
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/docs"
            className="px-2 text-sm text-white/75 underline-offset-4 hover:text-white hover:underline"
          >
            How it works
          </Link>
          <ThemeToggle className="text-white/75 hover:!bg-white/10 hover:!text-white" />
          {signInButton && (
            <Link
              href="/"
              className="btn ml-1 bg-white px-3.5 py-2 text-sm text-[#0b1a3a] hover:bg-white/90"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
