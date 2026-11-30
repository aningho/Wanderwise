"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Bookmark, LogOut, Menu, Search, Send, UserRound, X } from "lucide-react";

import { APP_NAME } from "@/lib/appName";
import { cn } from "@/lib/utils";
import { useAuth } from "@/components/auth/AuthProvider";
import { ButtonLink } from "@/components/wander";

const links = [
  { href: "/", label: "Home" },
  { href: "/explore", label: "Explore" },
  { href: "/planner", label: "Planner" },
  { href: "/trips", label: "My Trips" },
  { href: "/safety", label: "Safety" },
  { href: "/about", label: "About" },
];

/**
 * Floating glass navbar.
 *
 * - Sits at top-4 as a pill with a 1152px max width.
 * - Once the page scrolls it gains a stronger shadow and shrinks its padding
 *   only (no height jump, so the layout below does not shift).
 * - The active link is a violet pill animated between links with a shared
 *   `layoutId`, so it slides rather than blinking.
 * - Mobile menu is a glass sheet under the navbar: focus is trapped, Escape
 *   closes it, and it closes on route change.
 */
export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, signOut } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const reduced = useReducedMotion();

  const next = encodeURIComponent(pathname || "/");
  const initial = user?.email?.trim().charAt(0).toUpperCase() || "?";

  // Shrink on scroll. Passive listener + a single boolean keeps this cheap.
  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 8);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Close the mobile sheet and account menu whenever the route changes.
  // Doing this during render (rather than in an effect) avoids an extra
  // paint where the old pathname still shows the panel open.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
    setAccountOpen(false);
  }

  // Escape closes, and focus stays inside the open mobile sheet.
  useEffect(() => {
    if (!mobileOpen) return;
    panelRef.current?.focus();

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileOpen(false);
        menuButtonRef.current?.focus();
        return;
      }

      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  // Clicking outside the account dropdown closes it.
  useEffect(() => {
    if (!accountOpen) return;

    function onPointerDown(event: MouseEvent) {
      if (!accountRef.current?.contains(event.target as Node)) setAccountOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setAccountOpen(false);
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [accountOpen]);

  async function handleSignOut() {
    setAccountOpen(false);
    setMobileOpen(false);
    await signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <header className="no-print sticky top-4 z-50 px-3 sm:px-5">
      <nav
        className={cn(
          "glass mx-auto flex max-w-[1152px] items-center justify-between rounded-full transition-all duration-300 ease-soft",
          scrolled
            ? "border-white/90 px-3 py-1.5 shadow-lift backdrop-blur-2xl sm:px-4"
            : "px-3 py-2 sm:px-4",
        )}
      >
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 rounded-full px-1.5 py-1.5"
          aria-label={`${APP_NAME} home`}
        >
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-primary to-accent-strong text-primary-foreground shadow-lg shadow-primary/25">
            <Send className="h-4 w-4 -rotate-12" aria-hidden="true" />
          </span>
          <span className="whitespace-nowrap text-lg font-extrabold tracking-tight text-ink">
            {APP_NAME}
          </span>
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
                  "relative rounded-full px-3 py-2 text-sm font-semibold transition-colors",
                  active ? "text-primary" : "text-muted hover:text-ink",
                )}
              >
                {active ? (
                  <motion.span
                    layoutId="nav-active-pill"
                    className="absolute inset-0 rounded-full bg-accent-soft shadow-sm"
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 500, damping: 30 }
                    }
                    aria-hidden="true"
                  />
                ) : null}
                <span className="relative z-10">{link.label}</span>
              </Link>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            href="/explore"
            aria-label="Search travel ideas"
            className="hidden h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-white/70 hover:text-ink sm:grid"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </Link>

          {loading ? (
            <span
              className="h-9 w-9 animate-pulse rounded-full bg-accent-soft"
              aria-hidden="true"
            />
          ) : user ? (
            <div className="relative" ref={accountRef}>
              <button
                type="button"
                onClick={() => setAccountOpen((open) => !open)}
                aria-expanded={accountOpen}
                aria-controls="account-menu"
                aria-label="Open account menu"
                className="grid h-9 w-9 place-items-center rounded-full bg-gradient-to-br from-primary to-accent-strong text-sm font-bold uppercase text-primary-foreground shadow-md shadow-primary/25 transition hover:brightness-110"
              >
                {initial}
              </button>
              <AnimatePresence>
                {accountOpen ? (
                  <motion.div
                    id="account-menu"
                    initial={{ opacity: 0, y: -6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    transition={{ duration: reduced ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="glass absolute right-0 top-12 w-64 origin-top-right p-2 shadow-lift"
                  >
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
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          ) : (
            <ButtonLink
              href={`/login?next=${next}`}
              size="sm"
              className="whitespace-nowrap px-3.5"
            >
              <UserRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Sign In
            </ButtonLink>
          )}

          <button
            ref={menuButtonRef}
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

      <AnimatePresence>
        {mobileOpen ? (
          <motion.div
            id="mobile-nav"
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Site menu"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: reduced ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="glass mx-auto mt-2 max-w-[1152px] p-3 shadow-lift focus:outline-none lg:hidden"
          >
            <div className="grid gap-1">
              {links.map((link) => {
                const active =
                  link.href === "/"
                    ? pathname === "/"
                    : pathname === link.href || pathname.startsWith(`${link.href}/`);
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-[44px] items-center rounded-xl px-3 text-sm font-semibold transition",
                      active
                        ? "bg-accent-soft text-primary"
                        : "text-ink hover:bg-white/70",
                    )}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </div>
            {user ? (
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="mt-2 flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold text-muted transition hover:bg-accent-soft hover:text-ink"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign out
              </button>
            ) : (
              <ButtonLink
                href={`/login?next=${next}`}
                onClick={() => setMobileOpen(false)}
                className="mt-2 w-full"
              >
                <UserRound className="h-4 w-4" aria-hidden="true" />
                Sign In
              </ButtonLink>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
