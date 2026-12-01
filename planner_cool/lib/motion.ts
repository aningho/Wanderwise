/**
 * Shared motion tokens. Every GSAP timeline should read its timing from here
 * so the whole site moves with one personality.
 */
export const EASE = {
  out: "expo.out",
  inOut: "expo.inOut",
  soft: "power2.out",
  none: "none",
} as const;

export const DURATION = {
  hover: 0.25,
  ui: 0.3,
  reveal: 0.9,
  wipe: 0.55,
  short: 0.45,
} as const;

export const STAGGER = {
  tight: 0.06,
  loose: 0.1,
} as const;

export const MEDIA = {
  reduced: "(prefers-reduced-motion: reduce)",
  desktop: "(min-width: 1024px)",
  desktopTall: "(min-width: 1024px) and (min-height: 760px)",
  mobile: "(max-width: 1023px)",
  finePointer: "(hover: hover) and (pointer: fine)",
  canAnimate: "(prefers-reduced-motion: no-preference)",
} as const;

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia(MEDIA.reduced).matches;
}
