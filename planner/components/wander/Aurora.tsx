import { cn } from "@/lib/utils";

/**
 * Fixed, decorative background blobs.
 *
 * Three large blurred circles (violet, sky, lavender) sit behind all content.
 * They drift with a translate-only keyframe, so the browser can animate them
 * on the compositor. `motion-safe:` means reduced-motion users get static
 * colour with no movement, and `aria-hidden` keeps them out of the a11y tree.
 *
 * Rendered once from app/layout.tsx.
 */
export function Aurora({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none fixed inset-0 -z-10 overflow-hidden",
        className,
      )}
    >
      <div
        className="aurora-blob left-[-10%] top-[-8%] h-[38rem] w-[38rem] bg-[var(--aurora-violet)] motion-safe:animate-aurora"
        style={{ animationDelay: "-4s" }}
      />
      <div
        className="aurora-blob right-[-12%] top-[6%] h-[30rem] w-[30rem] bg-[var(--aurora-sky)] motion-safe:animate-aurora"
        style={{ animationDelay: "-12s", animationDuration: "28s" }}
      />
      <div
        className="aurora-blob left-[30%] top-[42%] h-[34rem] w-[34rem] bg-[var(--aurora-lavender)] motion-safe:animate-aurora"
        style={{ animationDelay: "-8s", animationDuration: "26s" }}
      />
    </div>
  );
}
