"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bookmark, LogOut, Menu, Search, Send, UserRound, X } from "lucide-react";

import { APP_NAME } from "@/lib/appName";
import { cn } from "@/lib/utils";
import { useAuth } from "@/components/auth/AuthProvider";

const links = [
  { href: "/", label: "Home" },
  { href: "/explore", label: "Explore" },
  { href: "/planner", label: "Planner" },
  { href: "/trips", label: "My Trips" },
  { href: "/safety", label: "Safety" },
  { href: "/about", label: "About" },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  const next = encodeURIComponent(pathname || "/");
  const initial = user?.email?.trim().charAt(0).toUpperCase() || "?";

  async function handleSignOut() {
    setAccountOpen(false);
    setMobileOpen(false);
    await signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <header className="no-print sticky top-0 z-50 px-3 pt-3 sm:px-5">
      <nav className="glass mx-auto flex max-w-7xl items-center justify-between rounded-full px-3 py-2 sm:px-4">
        <Link href="/" className="flex items-center gap-2 rounded-full px-2 py-1.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-black/20">
            <Send className="h-4 w-4 -rotate-12" aria-hidden="true" />
          </span>
          <span className="text-lg font-extrabold tracking-tight text-ink">{APP_NAME}</span>
        </Link>

        <div className="hidden items-center gap-1 lg:flex">
          {links.map((link) => {
            const active =
              link.href === "/"
                ? pathname === "/"
                : pathname === link.href || pathname.startsWith(`${link.href}/`);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-full px-3 py-2 text-sm font-semibold transition",
                  active
                    ? "bg-accent-soft text-ink shadow-sm"
                    : "text-muted hover:bg-white/60 hover:text-ink",
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <Link
            href="/explore"
            aria-label="Search travel ideas"
            className="grid h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-white/70 hover:text-ink"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </Link>

          {loading ? (
            <span className="h-9 w-9 animate-pulse rounded-full bg-accent-soft" aria-hidden="true" />
          ) : user ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountOpen((open) => !open)}
                aria-expanded={accountOpen}
                aria-controls="account-menu"
                aria-label="Open account menu"
                className="grid h-9 w-9 place-items-center rounded-full bg-primary text-sm font-bold uppercase text-primary-foreground shadow-md shadow-black/15 transition hover:bg-primary-hover"
              >
                {initial}
              </button>
              {accountOpen ? (
                <div id="account-menu" className="glass absolute right-0 top-12 w-64 p-2 shadow-2xl">
                  <p className="truncate px-2.5 py-2 text-[11px] text-muted">{user.email}</p>
                  <Link
                    href="/trips"
                    onClick={() => setAccountOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-ink transition hover:bg-accent-soft"
                  >
                    <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                    My Trips
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleSignOut()}
                    className="mt-0.5 flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-semibold text-muted transition hover:bg-accent-soft hover:text-ink"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    Sign out
                  </button>
                </div>
              ) : null}
            </div>
          ) : (
            <Link
              href={`/login?next=${next}`}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground shadow-md shadow-black/15 transition hover:bg-primary-hover"
            >
              <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
              Sign In
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            className="grid h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-white/70 hover:text-ink lg:hidden"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </nav>

      {mobileOpen ? (
        <div id="mobile-nav" className="glass mx-auto mt-2 max-w-7xl p-3 lg:hidden">
          <div className="grid grid-cols-2 gap-1.5">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-semibold text-ink transition hover:bg-white/70"
              >
                {link.label}
              </Link>
            ))}
          </div>
          {user ? (
            <button
              type="button"
              onClick={() => void handleSignOut()}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-xl border border-border px-3 py-2.5 text-sm font-semibold text-muted hover:bg-accent-soft hover:text-ink"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out
            </button>
          ) : (
            <Link
              href={`/login?next=${next}`}
              onClick={() => setMobileOpen(false)}
              className="mt-2 flex items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2.5 text-sm font-semibold text-primary-foreground"
            >
              <UserRound className="h-4 w-4" aria-hidden="true" />
              Sign In
            </Link>
          )}
        </div>
      ) : null}
    </header>
  );
}
