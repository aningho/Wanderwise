"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Menu,
  Moon,
  Search,
  Send,
  Sun,
  UserRound,
  X,
} from "lucide-react";

import { APP_NAME } from "@/lib/appName";
import { cn } from "@/lib/utils";

const links = [
  { href: "/", label: "Home" },
  { href: "/explore", label: "Explore" },
  { href: "/#planner", label: "Planner" },
  { href: "/trips", label: "My Trips" },
  { href: "/safety", label: "Safety" },
  { href: "/about", label: "About" },
];

export function Navbar() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);

  function toggleTheme() {
    const next = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", next);
    try {
      window.localStorage.setItem("tripwise:theme", next ? "dark" : "light");
    } catch {
      // Theme still works for this page if storage is unavailable.
    }
  }

  return (
    <header className="no-print sticky top-0 z-50 px-3 pt-3 sm:px-5">
      <nav className="glass mx-auto flex max-w-7xl items-center justify-between rounded-full px-3 py-2 sm:px-4">
        <Link
          href="/"
          onClick={() => setSignInOpen(false)}
          className="flex items-center gap-2 rounded-full px-2 py-1.5"
        >
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-accent text-white shadow-lg shadow-accent/30">
            <Send className="h-4 w-4 -rotate-12" aria-hidden="true" />
          </span>
          <span className="text-lg font-extrabold tracking-tight text-ink">{APP_NAME}</span>
        </Link>

        <div className="hidden items-center gap-1 lg:flex">
          {links.map((link) => {
            const active =
              link.href === "/"
                ? pathname === "/"
                : link.href !== "/#planner" && pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setSignInOpen(false)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-full px-3 py-2 text-sm font-semibold transition",
                  active
                    ? "bg-accent-soft text-accent shadow-sm"
                    : "text-muted hover:bg-white/50 hover:text-ink dark:hover:bg-white/10",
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
            onClick={() => setSignInOpen(false)}
            className="grid h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-white/60 hover:text-ink dark:hover:bg-white/10"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </Link>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle light and dark mode"
            className="grid h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-white/60 hover:text-ink dark:hover:bg-white/10"
          >
            <Sun className="hidden h-4 w-4 dark:block" aria-hidden="true" />
            <Moon className="h-4 w-4 dark:hidden" aria-hidden="true" />
          </button>

          <div className="relative hidden sm:block">
            <button
              type="button"
              onClick={() => setSignInOpen((open) => !open)}
              aria-expanded={signInOpen}
              aria-controls="sign-in-note"
              className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-accent/25 transition hover:bg-accent-strong"
            >
              <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
              Sign In
            </button>
            {signInOpen ? (
              <div
                id="sign-in-note"
                role="status"
                className="glass absolute right-0 top-12 w-64 p-3 text-xs leading-relaxed text-muted"
              >
                Sign-in is a UI placeholder in v1. Your saved trips live in this browser —
                no account needed.
              </div>
            ) : null}
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((open) => !open)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            className="grid h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-white/60 hover:text-ink lg:hidden dark:hover:bg-white/10"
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
                className="rounded-xl px-3 py-2.5 text-sm font-semibold text-ink transition hover:bg-white/60 dark:hover:bg-white/10"
              >
                {link.label}
              </Link>
            ))}
          </div>
          <p className="mt-2 border-t border-white/50 px-3 pt-2 text-xs text-muted dark:border-white/10">
            Sign-in is a placeholder in v1. Everything is stored locally.
          </p>
        </div>
      ) : null}
    </header>
  );
}
