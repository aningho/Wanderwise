"use client";

import { useReducedMotion } from "motion/react";
import { Palmtree } from "lucide-react";

const IDEAS = [
  "Beaches",
  "Hill stations",
  "Heritage",
  "Street food",
  "Wildlife",
  "Sunrise treks",
  "Weekend escapes",
  "Temples",
  "Backwaters",
];

/**
 * Slow marquee of interest labels.
 *
 * Interest names only: no prices and no promises. The track holds the list
 * twice and translates by -50%, so the loop is seamless. It pauses on hover
 * and becomes a static, wrapped row when the user prefers reduced motion.
 * Decorative in the sense that it only repeats interest labels, but the text
 * is still readable, so it is not hidden from assistive tech.
 */
export function IdeasStrip() {
  const reduced = useReducedMotion();

  if (reduced) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 pb-16 sm:px-6">
        <ul className="flex flex-wrap justify-center gap-2">
          {IDEAS.map((idea) => (
            <li key={idea} className="chip">
              {idea}
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="pb-16">
      <div
        className="group relative mx-auto max-w-[1200px] overflow-hidden px-4 sm:px-6 [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]"
        role="group"
        aria-label="Travel interests"
      >
        <div className="flex w-max animate-marquee gap-2 group-hover:[animation-play-state:paused]">
          {[0, 1].map((copy) => (
            <ul key={copy} className="flex shrink-0 gap-2" aria-hidden={copy === 1}>
              {IDEAS.map((idea) => (
                <li key={`${copy}-${idea}`} className="chip whitespace-nowrap">
                  <Palmtree className="h-3.5 w-3.5 text-primary/70" strokeWidth={1.75} aria-hidden="true" />
                  {idea}
                </li>
              ))}
            </ul>
          ))}
        </div>
      </div>
    </div>
  );
}
