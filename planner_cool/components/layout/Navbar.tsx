"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Bookmark, LogOut, Menu, Phone, Plane, Search, Send, UserRound, X } from "lucide-react";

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
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [origin, setOrigin] = useState({ x: 0, y: 0 });

  // Close the menu during render when the route changes. This avoids an extra
  // paint with the old panel still open.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setMobileOpen(false);
    setAccountOpen(false);
  }
  const panelRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const reduced = useReducedMotion();

  const next = encodeURIComponent(pathname || "/");
  const initial = user?.email?.trim().charAt(0).toUpperCase() || "?";

  useEffect(() => {
    let lastY = window.scrollY;
    function onScroll() {
      const y = window.scrollY;
      setScrolled(y > 8);
      if (mobileOpen) setHidden(false);
      else if (y > 140 && y > lastY + 4) setHidden(true);
      else if (y < lastY - 4) setHidden(false);
      lastY = y;
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [mobileOpen]);

  // Full-screen menu: lock the page, move focus inside, trap Tab, close on Esc.
  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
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
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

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

  function openMenu() {
    const rect = menuButtonRef.current?.getBoundingClientRect();
    setOrigin({
      x: rect ? rect.left + rect.width / 2 : window.innerWidth - 40,
      y: rect ? rect.top + rect.height / 2 : 40,
    });
    setHidden(false);
    setMobileOpen((open) => !open);
  }

  async function handleSignOut() {
    setAccountOpen(false);
    setMobileOpen(false);
    await signOut();
    router.push("/");
    router.refresh();
  }

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <header
      className={cn(
        "no-print sticky top-3 z-50 px-3 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:px-5",
        hidden && "-translate-y-[140%]",
      )}
    >
      <nav
        aria-label="Primary"
        className={cn(
          "mx-auto flex max-w-[1240px] items-center justify-between gap-2 rounded-full border-2 border-ink bg-card transition-all duration-300",
          scrolled
            ? "px-2.5 py-1.5 shadow-[6px_6px_0_var(--ink)] sm:px-3"
            : "px-2.5 py-2 shadow-[4px_4px_0_var(--ink)] sm:px-4",
        )}
      >
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 rounded-full py-1 pl-1 pr-2"
          aria-label={`${APP_NAME} home`}
        >
          <span className="grid h-9 w-9 place-items-center rounded-full border-2 border-ink bg-sun text-ink">
            <Send className="h-4 w-4 -rotate-12" strokeWidth={2.2} aria-hidden="true" />
          </span>
          <span className="display whitespace-nowrap text-[19px] leading-none tracking-tight text-ink">
            {APP_NAME}
          </span>
        </Link>

        <div className="hidden items-center gap-0.5 min-[900px]:flex">
          {links.map((link) => {
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative rounded-full px-3 py-2 text-xs font-bold uppercase tracking-[0.06em] transition-colors",
                  active ? "text-ink" : "text-muted hover:text-ink",
                )}
              >
                {active ? (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0.5 inset-y-0 rounded-full border-2 border-ink bg-sun"
                  />
                ) : null}
                <span className="relative z-10 whitespace-nowrap">{link.label}</span>
              </Link>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Link
            href="/explore"
            aria-label="Search travel ideas"
            className="hidden h-9 w-9 place-items-center rounded-full border-2 border-transparent text-muted transition hover:border-ink hover:bg-paper hover:text-ink min-[900px]:grid"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </Link>

          <Link
            href="/planner"
            className="group hidden min-h-[44px] items-center gap-2 rounded-full border-2 border-ink bg-coral px-4 py-2 text-xs font-bold text-ink shadow-[3px_3px_0_var(--ink)] transition hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[5px_5px_0_var(--ink)] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none sm:inline-flex"
          >
            <Plane className="h-3.5 w-3.5 -rotate-12" strokeWidth={2.2} aria-hidden="true" />
            Start planning
          </Link>

          {loading ? (
            <span
              className="h-9 w-9 animate-pulse rounded-full border-2 border-ink/20 bg-accent-soft"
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
                className="grid h-9 w-9 place-items-center rounded-full border-2 border-ink bg-lagoon text-xs font-bold uppercase text-paper"
              >
                {initial}
              </button>
              <AnimatePresence>
                {accountOpen ? (
                  <motion.div
                    id="account-menu"
                    data-lenis-prevent
                    initial={{ opacity: 0, y: -6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    transition={{ duration: reduced ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute right-0 top-12 w-64 origin-top-right rounded-2xl border-2 border-ink bg-card p-2 shadow-[5px_5px_0_var(--ink)]"
                  >
                    <p className="truncate px-2.5 py-2 text-[11px] text-muted">{user.email}</p>
                    <Link
                      href="/trips"
                      onClick={() => setAccountOpen(false)}
                      className="flex min-h-[44px] items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold text-ink transition hover:bg-sun"
                    >
                      <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                      My Trips
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="mt-0.5 flex min-h-[44px] w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-bold text-muted transition hover:bg-paper hover:text-ink"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      Sign out
                    </button>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </div>
          ) : (
            <Link
              href={`/login?next=${next}`}
              className="hidden min-h-[44px] items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-ink bg-card px-3.5 py-2 text-xs font-bold text-ink transition hover:bg-sun min-[900px]:inline-flex"
            >
              <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
              Sign In
            </Link>
          )}

          <button
            ref={menuButtonRef}
            type="button"
            onClick={openMenu}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            className="relative z-[110] grid h-11 w-11 place-items-center rounded-full border-2 border-ink bg-card text-ink transition hover:bg-sun min-[900px]:hidden"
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
            data-lenis-prevent
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label="Site menu"
            initial={{ clipPath: `circle(0px at ${origin.x}px ${origin.y}px)` }}
            animate={{ clipPath: `circle(150vmax at ${origin.x}px ${origin.y}px)` }}
            exit={{ clipPath: `circle(0px at ${origin.x}px ${origin.y}px)` }}
            transition={{ duration: reduced ? 0 : 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-[100] overflow-y-auto bg-coral px-5 pb-8 pt-24 text-ink focus:outline-none min-[900px]:hidden"
          >
            <div className="mx-auto flex min-h-[calc(100svh-8rem)] w-full max-w-md flex-col">
              <nav aria-label="Mobile">
                <ul className="flex flex-col">
                  {links.map((link, index) => {
                    const active = isActive(link.href);
                    return (
                      <motion.li
                        key={link.href}
                        initial={{ opacity: 0, y: 24 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          delay: reduced ? 0 : 0.16 + index * 0.055,
                          duration: reduced ? 0 : 0.4,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="border-b-2 border-ink/20"
                      >
                        <Link
                          href={link.href}
                          onClick={() => setMobileOpen(false)}
                          aria-current={active ? "page" : undefined}
                          className="flex min-h-[56px] items-center justify-between gap-3 py-2 text-ink"
                        >
                          <span className="display text-[clamp(2.2rem,10vw,3.4rem)] leading-none">
                            {link.label}
                          </span>
                          {active ? (
                            <span className="rounded-full border-2 border-ink bg-sun px-2 py-0.5 text-[9px] font-bold uppercase">
                              Here
                            </span>
                          ) : null}
                        </Link>
                      </motion.li>
                    );
                  })}
                </ul>
              </nav>

              <div className="mt-6 flex flex-col gap-2">
                <Link
                  href="/planner"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full border-2 border-ink bg-sun px-5 py-3 font-bold text-ink shadow-[4px_4px_0_var(--ink)]"
                >
                  <Plane className="h-4 w-4 -rotate-12" aria-hidden="true" />
                  Start planning
                </Link>

                {user ? (
                  <>
                    <p className="truncate text-center text-xs text-ink/75">{user.email}</p>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border-2 border-ink bg-card px-5 py-2 text-sm font-bold text-ink"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      Sign out
                    </button>
                  </>
                ) : (
                  <Link
                    href={`/login?next=${next}`}
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full border-2 border-ink bg-card px-5 py-2 text-sm font-bold text-ink"
                  >
                    <UserRound className="h-4 w-4" aria-hidden="true" />
                    Sign In
                  </Link>
                )}
              </div>

              <div className="mt-auto pt-8">
                <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-ink/70">
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  Emergency in India
                </p>
                <p className="mt-1.5 text-sm font-bold">
                  <a href="tel:112" className="underline decoration-2 underline-offset-4">
                    112
                  </a>
                  <span className="mx-2 opacity-50">·</span>
                  Ambulance{" "}
                  <a href="tel:108" className="underline decoration-2 underline-offset-4">
                    108
                  </a>
                </p>
                <p className="mt-3 font-script text-xl text-ink/80">Pack light. Go far.</p>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
