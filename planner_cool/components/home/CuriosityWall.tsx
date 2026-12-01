"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import gsap from "gsap";

import { MEDIA } from "@/lib/motion";
import { Compass } from "@/components/illustrations/Compass";
import { Plane } from "@/components/illustrations/Plane";
import { Sea } from "@/components/illustrations/Sea";
import { Stamp } from "@/components/illustrations/Stamp";
import { Train } from "@/components/illustrations/Train";

const ROWS = [
  { title: "Old libraries", fill: "bg-sun", illustration: Compass },
  { title: "Scuba diving", fill: "bg-sky", illustration: Sea },
  { title: "Street food", fill: "bg-[#ffd3bf]", illustration: Stamp },
  { title: "Railway history", fill: "bg-[#ffe7a8]", illustration: Train },
  { title: "Birdwatching", fill: "bg-[#dcebcf]", illustration: Plane },
] as const;

/**
 * Scene 7: oversized curiosity links. Hovering floods the row and brings an
 * illustration that follows the pointer. The link is always plain /explore.
 */
export function CuriosityWall() {
  const section = useRef<HTMLElement>(null);
  const floater = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const move = useRef<{ x: (value: number) => void; y: (value: number) => void } | null>(null);

  useEffect(() => {
    if (!window.matchMedia(MEDIA.finePointer).matches) return;
    if (window.matchMedia(MEDIA.reduced).matches) return;
    const element = floater.current;
    if (!element) return;

    move.current = {
      x: gsap.quickTo(element, "x", { duration: 0.45, ease: "power3" }),
      y: gsap.quickTo(element, "y", { duration: 0.45, ease: "power3" }),
    };
    return () => {
      move.current = null;
      gsap.killTweensOf(element);
    };
  }, []);

  function onMove(event: React.PointerEvent<HTMLElement>) {
    if (active === null || !move.current || !section.current) return;
    const rect = section.current.getBoundingClientRect();
    move.current.x(event.clientX - rect.left - 64);
    move.current.y(event.clientY - rect.top - 64);
  }

  function onEnter(index: number) {
    setActive(index);
    if (floater.current && window.matchMedia(MEDIA.finePointer).matches) {
      gsap.to(floater.current, { opacity: 1, scale: 1, duration: 0.25, overwrite: true });
    }
  }

  function onLeave() {
    setActive(null);
    if (floater.current) {
      gsap.to(floater.current, { opacity: 0, scale: 0.85, duration: 0.2, overwrite: true });
    }
  }

  const ActiveIllustration = active !== null ? ROWS[active].illustration : null;

  return (
    <section
      ref={section}
      aria-labelledby="curiosity-heading"
      className="section-shell relative overflow-x-clip py-20 sm:py-28"
      onPointerMove={onMove}
      onPointerLeave={onLeave}
    >
      <div className="max-w-3xl">
        <p className="eyebrow">Explore by interest</p>
        <h2 id="curiosity-heading" className="display display-h1 mt-3 text-ink">
          Follow a curiosity
        </h2>
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
          Search for something specific — old libraries, scuba, street food, railway history — and
          we&apos;ll suggest three places worth considering. No destination required.
        </p>
      </div>

      <ul className="mt-10 border-t-2 border-ink">
        {ROWS.map((row, index) => (
          <li key={row.title}>
            <Link
              href="/explore"
              data-cursor="Explore"
              onPointerEnter={() => onEnter(index)}
              className="group relative flex min-h-[84px] items-center justify-between gap-4 overflow-hidden border-b-2 border-ink py-3 text-ink focus-visible:outline-offset-[-3px] sm:py-5"
            >
              <span
                aria-hidden="true"
                className={`absolute inset-0 origin-left scale-x-0 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-x-100 group-focus-visible:scale-x-100 ${row.fill}`}
              />
              <span className="relative z-10 flex min-w-0 items-baseline gap-3 sm:gap-6">
                <span className="text-[10px] font-bold tabular-nums text-muted">
                  0{index + 1}
                </span>
                <span className="display text-[clamp(2rem,6.5vw,5.5rem)] leading-[0.95]">
                  {row.title}
                </span>
              </span>
              <span className="relative z-10 flex shrink-0 items-center gap-2 text-xs font-bold uppercase tracking-[0.1em] text-muted transition group-hover:text-ink">
                <span className="hidden sm:inline">Explore</span>
                <span className="grid h-9 w-9 place-items-center rounded-full border-2 border-ink bg-card text-ink">
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div
        ref={floater}
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 z-20 hidden w-32 opacity-0 lg:block"
      >
        {ActiveIllustration ? <ActiveIllustration className="h-auto w-full" /> : null}
      </div>

      <p className="mt-6 text-xs text-muted">
        Each row opens the Explore search page. No destination is required.
      </p>
    </section>
  );
}
