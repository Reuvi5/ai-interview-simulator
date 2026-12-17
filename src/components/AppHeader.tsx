import Link from "next/link";
import { endSession } from "@/app/actions";
import type { SessionUser } from "@/lib/auth";
import { isStaff, roleLabel } from "@/lib/roles";
import { BrandLock } from "./Brand";
import { ThemeToggle } from "./ThemeToggle";

type Props = {
  user: SessionUser;
  active?: "new" | "history" | "team" | "docs";
};

export function AppHeader({ user, active }: Props) {
  const items: { key: Props["active"]; href: string; label: string }[] = [
    { key: "new", href: "/new", label: "New interview" },
    { key: "history", href: "/history", label: "History" },
  ];
  if (isStaff(user.role)) items.push({ key: "team", href: "/team", label: "Team view" });
  items.push({ key: "docs", href: "/docs", label: "How it works" });

  const initials = (user.name || user.email)
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

  return (
    <header className="brand-band sticky top-0 z-20">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 sm:px-6">
        <Link href="/new" className="shrink-0" aria-label="Interview Simulator home">
          <BrandLock size={26} onBrand />
        </Link>

        <nav className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto sm:order-none sm:mx-0 sm:w-auto">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active === item.key ? "page" : undefined}
              className={`rounded-lg px-2.5 py-1.5 text-sm whitespace-nowrap transition-colors ${
                active === item.key
                  ? "bg-white/12 font-semibold text-white"
                  : "text-white/70 hover:bg-white/8 hover:text-white"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-2.5">
          {isStaff(user.role) && (
            <span className="pill hidden bg-white/12 text-white sm:inline-flex">
              {roleLabel(user.role)}
            </span>
          )}
          <span
            className="grid size-7 place-items-center rounded-full bg-white/15 text-[0.6875rem] font-semibold text-white"
            title={user.email}
            aria-hidden
          >
            {initials}
          </span>
          <span className="hidden max-w-[11rem] truncate text-sm text-white/75 sm:inline">
            {user.name}
          </span>
          <ThemeToggle className="text-white/75 hover:!bg-white/10 hover:!text-white" />
          <form action={endSession}>
            <button
              type="submit"
              className="btn btn-ghost px-2.5 py-1.5 text-sm text-white/75 hover:!bg-white/10 hover:!text-white"
            >
              Sign out
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}
