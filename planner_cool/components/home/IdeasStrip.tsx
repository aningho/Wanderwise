"use client";

import { useState } from "react";
import { Pause, Play } from "lucide-react";

import { Marquee } from "@/components/motion/Marquee";

const WORDS = [
  "Beaches",
  "Hill stations",
  "Heritage",
  "Street food",
  "Wildlife",
  "Sunrise treks",
  "Weekend escapes",
  "Temples",
  "Backwaters",
] as const;

/**
 * Scene 3: two oversized bands crossing in opposite directions. Scroll
 * velocity speeds them up and flips them; the pause control stops both.
 */
export function CrossingTicker() {
  const [paused, setPaused] = useState(false);

  return (
    <section
      aria-label="Travel interests"
      className="relative my-16 overflow-hidden py-6 sm:my-24 sm:py-10"
    >
      <div className="-rotate-2">
        <div className="border-y-4 border-ink bg-ink py-3 text-paper sm:py-4">
          <Marquee
            items={WORDS}
            paused={paused}
            duration={36}
            label="Travel interests band"
            itemClassName="display text-[clamp(2rem,5.4vw,4.8rem)] leading-none"
          />
        </div>
      </div>

      <div className="mt-3 rotate-2">
        <div className="border-y-4 border-ink bg-sun py-3 text-ink sm:py-4">
          <Marquee
            items={[...WORDS].reverse()}
            paused={paused}
            reverse
            duration={44}
            label="More travel interests band"
            itemClassName="display text-[clamp(2rem,5.4vw,4.8rem)] leading-none"
          />
        </div>
      </div>

      <div className="mt-5 flex justify-center">
        <button
          type="button"
          onClick={() => setPaused((value) => !value)}
          aria-pressed={paused}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-full border-2 border-ink bg-card px-4 py-2 text-xs font-bold text-ink shadow-[3px_3px_0_var(--ink)] transition hover:bg-paper motion-reduce:hidden"
        >
          {paused ? (
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {paused ? "Resume ticker" : "Pause ticker"}
        </button>
      </div>
    </section>
  );
}
