"use client";

import { forwardRef } from "react";
import Link from "next/link";
import type { LinkProps } from "next/link";
import { Loader2 } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

import { cn } from "@/lib/utils";

type Variant = "primary" | "secondary" | "ghost";
type Size = "sm" | "md" | "lg";

const base =
  "group relative inline-flex items-center justify-center gap-2 font-semibold transition duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60";

const variants: Record<Variant, string> = {
  // Gradient fill with a soft top highlight and a shine sweep on hover.
  primary:
    "overflow-hidden rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/25 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-primary/30 before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-1/2 before:rounded-t-full before:bg-gradient-to-b before:from-white/25 before:to-transparent before:content-[''] after:pointer-events-none after:absolute after:inset-y-0 after:-left-full after:w-1/2 after:skew-x-[-20deg] after:bg-white/20 after:transition-transform after:duration-700 after:ease-out hover:after:translate-x-[320%]",
  secondary:
    "rounded-full border border-border bg-white/70 text-ink shadow-sm hover:-translate-y-0.5 hover:border-violet-200 hover:bg-white",
  ghost: "rounded-full text-muted hover:bg-white/60 hover:text-ink",
};

const sizes: Record<Size, string> = {
  sm: "px-4 py-2 text-xs",
  md: "px-5 py-2.5 text-sm",
  lg: "px-6 py-3 text-sm",
};

type CommonProps = {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  /** Trailing icon that slides 4px on hover. */
  arrow?: ReactNode;
  className?: string;
  children: ReactNode;
};

function inner(children: ReactNode, arrow: ReactNode, loading: boolean) {
  return (
    <>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      <span className={cn("relative z-10 inline-flex items-center gap-2")}>{children}</span>
      {arrow ? (
        <span className="relative z-10 inline-flex transition-transform duration-150 group-hover:translate-x-1">
          {arrow}
        </span>
      ) : null}
    </>
  );
}

export type ButtonProps = CommonProps &
  ButtonHTMLAttributes<HTMLButtonElement>;

/**
 * Native <button>. Every button prop (type, onClick, disabled, form, ...) is
 * forwarded, and `loading` disables the button and shows a spinner.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", loading, arrow, className, children, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(base, variants[variant], sizes[size], className)}
      {...props}
    >
      {inner(children, arrow, Boolean(loading))}
    </button>
  );
});

export type ButtonLinkProps = CommonProps &
  Omit<LinkProps, "className"> & {
    children: ReactNode;
  };

/**
 * Same visual treatment for internal navigation. Uses next/link so prefetch
 * and client routing behave exactly like the rest of the app.
 */
export function ButtonLink({
  variant = "primary",
  size = "md",
  loading,
  arrow,
  className,
  children,
  ...props
}: ButtonLinkProps) {
  return (
    <Link className={cn(base, variants[variant], sizes[size], className)} {...props}>
      {inner(children, arrow, Boolean(loading))}
    </Link>
  );
}
