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
  "group relative inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border-2 border-ink font-bold text-ink transition duration-[250ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:translate-x-[3px] active:translate-y-[3px] active:shadow-none disabled:pointer-events-none disabled:border-muted/40 disabled:bg-[#e8dfd1] disabled:text-muted disabled:shadow-none";

const variants: Record<Variant, string> = {
  primary:
    "bg-coral shadow-[4px_4px_0_var(--ink)] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-[var(--coral-light)] hover:shadow-[6px_6px_0_var(--ink)]",
  secondary:
    "bg-card shadow-[4px_4px_0_var(--ink)] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:bg-paper hover:shadow-[6px_6px_0_var(--ink)]",
  ghost:
    "border-transparent bg-transparent text-ink hover:border-ink hover:bg-card hover:shadow-[3px_3px_0_var(--ink)]",
};

const sizes: Record<Size, string> = {
  sm: "px-4 py-2 text-xs",
  md: "px-5 py-2.5 text-sm",
  lg: "px-6 py-3 text-sm sm:text-base",
};

type CommonProps = {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  arrow?: ReactNode;
  className?: string;
  children: ReactNode;
};

/**
 * Rolls a plain text label upwards on hover. The second copy is aria-hidden so
 * screen readers still hear the label exactly once.
 */
function Label({ children }: { children: ReactNode }) {
  if (typeof children !== "string") {
    return <span className="relative z-10 inline-flex items-center gap-2">{children}</span>;
  }

  return (
    <span className="relative z-10 block h-[1.15em] overflow-hidden leading-[1.15]">
      <span className="block transition-transform duration-[250ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-full">
        {children}
      </span>
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 block translate-y-full transition-transform duration-[250ms] ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0"
      >
        {children}
      </span>
    </span>
  );
}

function inner(children: ReactNode, arrow: ReactNode, loading: boolean) {
  return (
    <>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      <Label>{children}</Label>
      {arrow ? (
        <span className="relative z-10 inline-flex transition-transform duration-[250ms] group-hover:translate-x-1">
          {arrow}
        </span>
      ) : null}
    </>
  );
}

export type ButtonProps = CommonProps & ButtonHTMLAttributes<HTMLButtonElement>;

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
