"use client";

import { useEffect, useState } from "react";

import { MEDIA } from "@/lib/motion";

const LETTERS = "WANDERWISE".split("");

/**
 * First-visit-only intro. Rendered after hydration so it can never hide the
 * server-rendered page from search engines. CSS-only animation keeps it off the
 * main thread; it runs for about 1.1s, is skipped by any click or key, and is
 * absent for reduced-motion users.
 */
export function IntroLoader() {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (window.matchMedia(MEDIA.reduced).matches) return;
    try {
      if (window.sessionStorage.getItem("wanderwise:intro-seen")) return;
      window.sessionStorage.setItem("wanderwise:intro-seen", "1");
    } catch {
      // Private browsing: still show it once in this page load.
    }
    const frame = window.requestAnimationFrame(() => setActive(true));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => setActive(false), 1120);

    function skip() {
      setActive(false);
    }

    window.addEventListener("keydown", skip);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", skip);
    };
  }, [active]);

  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      onClick={() => setActive(false)}
      className="intro-overlay no-print fixed inset-0 z-[200] grid cursor-pointer place-items-center overflow-hidden bg-coral"
    >
      <div className="relative flex flex-col items-center px-4 text-ink">
        <div className="flex overflow-hidden">
          {LETTERS.map((letter, index) => (
            <span key={`${letter}-${index}`} className="inline-block overflow-hidden">
              <span
                className="intro-letter display inline-block text-[clamp(2.2rem,9vw,7rem)] leading-[0.9]"
                style={{ animationDelay: `${index * 22}ms` }}
              >
                {letter}
              </span>
            </span>
          ))}
        </div>

        <div className="relative mt-4 h-20 w-[min(22rem,80vw)]">
          <svg viewBox="0 0 200 60" className="h-full w-full">
            <path
              className="intro-route"
              d="M8 48 C 52 4, 118 6, 188 26"
              fill="none"
              stroke="#17211F"
              strokeWidth="2.5"
              strokeDasharray="3 6"
              strokeLinecap="round"
            />
          </svg>
          <span className="intro-plane absolute left-0 top-2 block w-10">
            <svg viewBox="0 0 60 40" className="h-auto w-full" fill="none">
              <path
                d="M4 26 52 8 38 34l-4 8-5-10Z"
                fill="#17211F"
                stroke="#17211F"
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </div>

        <p className="mt-2 font-script text-2xl text-ink/80">Pack light. Go far.</p>
      </div>
    </div>
  );
}
