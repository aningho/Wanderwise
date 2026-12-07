"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { ReactLenis, type LenisRef } from "lenis/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

import { MEDIA } from "@/lib/motion";

gsap.registerPlugin(ScrollTrigger);

/**
 * Lenis driven by the GSAP ticker.
 *
 * Lenis never runs its own RAF. One ticker drives both libraries, ScrollTrigger
 * is updated on every Lenis scroll, and all listeners are removed on unmount.
 * Reduced-motion users get the wrapper but no tick and no smooth wheel, so
 * native scrolling is used.
 */
export function SmoothScroll({ children }: { children: React.ReactNode }) {
  const lenisRef = useRef<LenisRef>(null);
  const pathname = usePathname();
  const firstRoute = useRef(true);
  const popped = useRef(false);

  useEffect(() => {
    const lenis = lenisRef.current?.lenis;
    if (!lenis) return;

    const reduced = window.matchMedia(MEDIA.reduced).matches;

    function update(time: number) {
      lenis?.raf(time * 1000);
    }

    const onScroll = () => ScrollTrigger.update();

    if (!reduced) {
      lenis.on("scroll", onScroll);
      gsap.ticker.add(update);
      gsap.ticker.lagSmoothing(0);
    }

    // Native <dialog> modals lock body scroll. Stop Lenis while one is open so
    // the page behind the modal cannot be scrolled by the wheel.
    const syncDialogState = () => {
      const dialogOpen = Boolean(document.querySelector("dialog[open]"));
      if (dialogOpen) lenis.stop();
      else lenis.start();
    };
    const observer = new MutationObserver(syncDialogState);
    observer.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ["open", "style"],
    });
    syncDialogState();

    // Same-page anchors: Lenis needs to own the scroll, then the URL updates.
    function onAnchorClick(event: MouseEvent) {
      const anchor = (event.target as HTMLElement | null)?.closest<HTMLAnchorElement>(
        'a[href^="#"]',
      );
      if (!anchor) return;
      const hash = anchor.getAttribute("href");
      if (!hash || hash === "#") return;
      const target = document.querySelector(hash);
      if (!target) return;
      event.preventDefault();
      lenis?.scrollTo(target as HTMLElement, { offset: -96, duration: 1 });
      window.history.pushState(null, "", hash);
    }
    document.addEventListener("click", onAnchorClick);

    const onPopState = () => {
      popped.current = true;
    };
    window.addEventListener("popstate", onPopState);

    // Web fonts change line heights; refresh triggers once they are ready.
    document.fonts?.ready.then(() => ScrollTrigger.refresh()).catch(() => {});

    return () => {
      observer.disconnect();
      document.removeEventListener("click", onAnchorClick);
      window.removeEventListener("popstate", onPopState);
      lenis.off("scroll", onScroll);
      gsap.ticker.remove(update);
    };
  }, []);

  useEffect(() => {
    if (firstRoute.current) {
      firstRoute.current = false;
      return;
    }

    // Keep browser back/forward restoration, but start fresh on a normal link.
    if (!popped.current) {
      const lenis = lenisRef.current?.lenis;
      if (lenis) lenis.scrollTo(0, { immediate: true });
      else window.scrollTo(0, 0);
    }
    popped.current = false;

    const timer = window.setTimeout(() => ScrollTrigger.refresh(), 140);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  return (
    <ReactLenis
      root
      ref={lenisRef}
      options={{
        autoRaf: false,
        smoothWheel: true,
        syncTouch: false,
        lerp: 0.09,
        anchors: false,
      }}
    >
      {children}
    </ReactLenis>
  );
}
