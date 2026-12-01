"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";

import { DURATION, EASE, MEDIA, STAGGER } from "@/lib/motion";

gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText);

type SplitKind = "lines" | "words" | "chars";

/**
 * Masked reveal. The starting state is created by GSAP, never by CSS, so the
 * text is fully visible if JavaScript fails. SplitText keeps an accessible
 * name for the original element and hides the visual fragments from AT.
 */
export function SplitReveal({
  as: Tag = "div",
  children,
  className,
  type = "lines",
  delay = 0,
  start = "top 85%",
  once = true,
  id,
}: {
  as?: React.ElementType;
  children: React.ReactNode;
  className?: string;
  type?: SplitKind;
  delay?: number;
  start?: string;
  once?: boolean;
  id?: string;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const Component = Tag as React.ElementType;

  useGSAP(
    () => {
      const element = ref.current;
      if (!element) return;

      const media = gsap.matchMedia();
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const split = SplitText.create(element, {
          type: type === "chars" ? "chars" : type === "words" ? "words" : "lines",
          mask: type === "chars" ? undefined : type,
          linesClass: "split-line",
          wordsClass: "split-word",
          charsClass: "split-char",
          aria: "auto",
        });

        const targets =
          type === "chars" ? split.chars : type === "words" ? split.words : split.lines;

        const tween = gsap.from(targets, {
          yPercent: type === "chars" ? 100 : 110,
          opacity: 0,
          rotate: type === "chars" ? 4 : 1.5,
          duration: DURATION.reveal,
          ease: EASE.out,
          stagger: type === "chars" ? 0.035 : STAGGER.loose,
          delay,
          scrollTrigger: {
            trigger: element,
            start,
            once,
          },
        });

        return () => {
          tween.scrollTrigger?.kill();
          tween.kill();
          split.revert();
        };
      });

      return () => media.revert();
    },
    { scope: ref as React.RefObject<HTMLElement>, dependencies: [type, delay, start, once] },
  );

  return (
    <Component ref={ref} id={id} className={className}>
      {children}
    </Component>
  );
}

export { MEDIA };
