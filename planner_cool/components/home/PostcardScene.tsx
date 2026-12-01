"use client";

import { ShieldCheck, Wallet } from "lucide-react";

import { PinnedExpand } from "@/components/motion/PinnedExpand";
import { Parallax } from "@/components/motion/Parallax";
import { Sticker } from "@/components/motion/Sticker";
import { Backpacker } from "@/components/illustrations/Backpacker";
import { Mountains } from "@/components/illustrations/Mountains";
import { Plane } from "@/components/illustrations/Plane";
import { Sea } from "@/components/illustrations/Sea";
import { Signpost } from "@/components/illustrations/Signpost";
import { Sun } from "@/components/illustrations/Sun";

function PostcardArt({ compact = false }: { compact?: boolean }) {
  return (
    <div
      data-cursor="Look"
      className="relative h-full w-full overflow-hidden bg-sky"
    >
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 z-20 flex items-center justify-between border-b-2 border-ink bg-card/95 px-4 py-2"
      >
        <span className="text-[10px] font-bold uppercase tracking-[0.18em]">
          WanderWise postcard · somewhere sunny
        </span>
        <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
          Illustration
        </span>
      </div>

      <div className="absolute right-[2%] top-[14%] z-10 w-[24%] max-w-[260px]" data-depth="3">
        <Sun className="h-auto w-full" />
      </div>
      <div
        className="absolute right-[2%] top-[14%] z-10 w-[24%] max-w-[260px] opacity-0"
        data-depth="3"
        data-sun-end
      >
        <Sun tone="coral" className="h-auto w-full" />
      </div>

      <div aria-hidden="true" className="absolute left-[10%] top-[22%] z-10 w-24" data-depth="5">
        <Plane className="h-auto w-full" />
      </div>

      <div
        aria-hidden="true"
        className="absolute right-[30%] top-[24%] h-6 w-24 rounded-full border-2 border-ink bg-card/95"
        data-depth="4"
      />
      <div
        aria-hidden="true"
        className="absolute right-[18%] top-[18%] h-5 w-14 rounded-full border-2 border-ink bg-card/95"
        data-depth="4"
      />

      <div className="absolute inset-x-[-6%] bottom-[16%] z-10 h-[62%]" data-depth="1">
        <Mountains className="h-full w-full" />
      </div>

      <div className="absolute inset-x-0 bottom-0 z-10 h-[38%]" data-depth="2">
        <Sea className="h-full w-full" />
      </div>

      <div
        className={`absolute bottom-[5%] left-[8%] z-20 ${compact ? "w-[30%]" : "w-[16%] max-w-[220px]"}`}
        data-depth="4"
      >
        <Backpacker className="h-auto w-full" />
      </div>

      <div
        className={`absolute bottom-[6%] right-[4%] z-20 ${compact ? "w-[28%]" : "w-[15%] max-w-[210px]"}`}
        data-depth="3"
      >
        <Signpost className="h-auto w-full" />
      </div>

      <div className="absolute bottom-[12%] left-[4%] z-30 hidden sm:block" data-expand-badge>
        <div className="flex items-center gap-2 rounded-2xl border-2 border-ink bg-card px-3 py-2 shadow-[4px_4px_0_var(--ink)]">
          <span className="grid h-9 w-9 place-items-center rounded-full border-2 border-ink bg-sun">
            <ShieldCheck className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </span>
          <span>
            <span className="block text-[9px] font-bold uppercase tracking-[0.12em] text-muted">
              Safety aware
            </span>
            <span className="block text-xs font-extrabold text-ink">Advisories checked</span>
          </span>
        </div>
      </div>

      <div className="absolute right-[4%] top-[16%] z-30 hidden sm:block" data-expand-badge>
        <div className="flex items-center gap-2 rounded-full border-2 border-ink bg-sun px-3 py-2 shadow-[3px_3px_0_var(--ink)]">
          <Wallet className="h-4 w-4 text-ink" strokeWidth={2} aria-hidden="true" />
          <span className="text-xs font-bold text-ink">Budget-first ideas</span>
        </div>
      </div>

      <div className="absolute bottom-4 right-4 z-30 hidden md:block">
        <Sticker rotate={-5} tone="paper">
          Pack light
        </Sticker>
      </div>
    </div>
  );
}

/**
 * Scene 2: the postcard opens to full bleed while the section is pinned.
 * Mobile gets a still frame with gentle parallax; no pin, no scrub.
 */
export function PostcardScene() {
  return (
    <>
      <div className="hidden lg:block">
        <PinnedExpand label="An illustrated WanderWise travel postcard">
          <PostcardArt />
        </PinnedExpand>
      </div>

      <section
        aria-label="An illustrated WanderWise travel postcard"
        className="section-shell overflow-x-clip py-14 lg:hidden"
      >
        <Parallax strength={10}>
          <div className="relative rotate-[1.5deg] rounded-[28px] border-2 border-ink bg-card p-2 shadow-[6px_6px_0_var(--ink)]">
            <div className="relative aspect-[4/5] overflow-hidden rounded-[20px] border-2 border-ink">
              <PostcardArt compact />
            </div>
          </div>
        </Parallax>

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <div className="flex items-center gap-2 rounded-2xl border-2 border-ink bg-card px-3 py-2 shadow-[3px_3px_0_var(--ink)]">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border-2 border-ink bg-sun">
              <ShieldCheck className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            </span>
            <span>
              <span className="block text-[9px] font-bold uppercase tracking-[0.12em] text-muted">
                Safety aware
              </span>
              <span className="block text-xs font-extrabold text-ink">Advisories checked</span>
            </span>
          </div>
          <div className="flex items-center gap-2 rounded-2xl border-2 border-ink bg-sun px-3 py-2 shadow-[3px_3px_0_var(--ink)]">
            <Wallet className="h-4 w-4 shrink-0 text-ink" strokeWidth={2} aria-hidden="true" />
            <span className="text-xs font-bold text-ink">Budget-first ideas</span>
          </div>
        </div>
      </section>
    </>
  );
}
