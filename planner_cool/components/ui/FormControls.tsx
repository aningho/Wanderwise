"use client";

import { useId, useState } from "react";
import type { CSSProperties, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { motion, useReducedMotion } from "motion/react";
import { AlertTriangle, ChevronDown, Minus, Plus, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";
import { Chip, IconTile } from "@/components/wander";

/*
 * Shared planner inputs.
 *
 * These are presentation-only upgrades: every component keeps the same props,
 * the same handlers and the same aria attributes it had before, so the
 * planner's state, validation and payloads are untouched. Only classes and
 * small decorative wrappers change.
 */

type BaseFieldProps = {
  label: string;
  hint?: string;
  icon?: LucideIcon;
  id?: string;
  className?: string;
};

export function TextInput({
  label,
  hint,
  icon: Icon,
  id,
  className,
  value,
  onValueChange,
  clearable,
  prefix,
  ...props
}: BaseFieldProps & {
  value: string | number | undefined;
  onValueChange: (value: string) => void;
  clearable?: boolean;
  prefix?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "className">) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;

  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={inputId} className="field-label">
        {Icon ? <Icon className="h-3.5 w-3.5 text-ember/80" aria-hidden="true" /> : null}
        {label}
      </label>
      <div className="relative">
        {prefix ? (
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted">
            {prefix}
          </span>
        ) : null}
        {Icon ? (
          <Icon
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted/70"
            aria-hidden="true"
          />
        ) : null}
        <input
          id={inputId}
          value={value ?? ""}
          onChange={(event) => onValueChange(event.target.value)}
          aria-describedby={hint ? hintId : undefined}
          className={cn(
            "glass-input h-11",
            (prefix || Icon) && "pl-9",
            clearable && value ? "pr-9" : undefined,
          )}
          {...props}
        />
        {clearable && value ? (
          <button
            type="button"
            onClick={() => onValueChange("")}
            aria-label={`Clear ${label}`}
            className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full text-muted transition hover:bg-accent-soft hover:text-ink"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}
      </div>
      {hint ? (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TextArea({
  label,
  hint,
  icon: Icon,
  id,
  className,
  value,
  onValueChange,
  maxLength,
  grow,
  counterPosition = "top",
  ...props
}: BaseFieldProps & {
  value: string | undefined;
  onValueChange: (value: string) => void;
  maxLength?: number;
  grow?: boolean;
  counterPosition?: "top" | "bottom";
} & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "onChange" | "className" | "maxLength">) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;
  const length = (value ?? "").length;
  const showTopCounter = Boolean(maxLength) && counterPosition === "top";

  return (
    <div className={cn("min-w-0", grow && "flex flex-1 flex-col", className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="field-label">
          {Icon ? <Icon className="h-3.5 w-3.5 text-ember/80" aria-hidden="true" /> : null}
          {label}
        </label>
        {showTopCounter ? (
          <span className="mb-1.5 text-[10px] tabular-nums text-muted">
            {length}/{maxLength}
          </span>
        ) : null}
      </div>
      <textarea
        id={inputId}
        value={value ?? ""}
        onChange={(event) => onValueChange(event.target.value)}
        maxLength={maxLength}
        aria-describedby={hint ? hintId : undefined}
        className={cn("glass-input min-h-[82px] resize-y", grow && "flex-1")}
        {...props}
      />
      {maxLength && counterPosition === "bottom" ? (
        <span className="mt-1 block text-right text-[10px] tabular-nums text-muted">
          {length}/{maxLength}
        </span>
      ) : null}
      {hint ? (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function SelectInput({
  label,
  hint,
  icon: Icon,
  id,
  className,
  value,
  onValueChange,
  options,
  placeholder,
}: BaseFieldProps & {
  value: string | undefined;
  onValueChange: (value: string) => void;
  options: readonly string[];
  placeholder?: string;
}) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const hintId = `${inputId}-hint`;

  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={inputId} className="field-label">
        {Icon ? <Icon className="h-3.5 w-3.5 text-ember/80" aria-hidden="true" /> : null}
        {label}
      </label>
      <div className="relative">
        <select
          id={inputId}
          value={value ?? ""}
          onChange={(event) => onValueChange(event.target.value)}
          aria-describedby={hint ? hintId : undefined}
          className="glass-input h-11 appearance-none pr-9"
        >
          {placeholder ? <option value="">{placeholder}</option> : null}
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
      </div>
      {hint ? (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function NumberStepper({
  label,
  value,
  onChange,
  min = 1,
  max = 30,
  hint,
  className,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  hint?: string;
  className?: string;
}) {
  const id = useId();
  const hintId = `${id}-hint`;

  function update(next: number) {
    if (Number.isNaN(next)) return;
    onChange(Math.min(max, Math.max(min, next)));
  }

  return (
    <div className={cn("min-w-0", className)}>
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {/*
        One pill holds both buttons and the field, so the number never gets
        squeezed on narrow grid columns. The input stays a real number input
        (typing, arrow keys and validation all keep working).
      */}
      <div className="flex h-11 items-center rounded-[14px] border-2 border-ink bg-card shadow-[2px_2px_0_var(--ink)] transition focus-within:outline focus-within:outline-[3px] focus-within:outline-ember focus-within:outline-offset-2">
        <button
          type="button"
          onClick={() => update(value - 1)}
          disabled={value <= min}
          aria-label={`Decrease ${label.toLowerCase()}`}
          className="grid h-full w-9 shrink-0 place-items-center rounded-l-xl text-ink transition hover:bg-sun active:scale-95 disabled:opacity-40"
        >
          <Minus className="h-4 w-4" aria-hidden="true" />
        </button>
        <input
          id={id}
          type="number"
          min={min}
          max={max}
          value={value}
          onChange={(event) => update(Number(event.target.value))}
          aria-describedby={hint ? hintId : undefined}
          className="no-spinner min-w-0 flex-1 border-0 bg-transparent px-1 text-center text-sm font-semibold tabular-nums text-ink outline-none"
        />
        <button
          type="button"
          onClick={() => update(value + 1)}
          disabled={value >= max}
          aria-label={`Increase ${label.toLowerCase()}`}
          className="grid h-full w-9 shrink-0 place-items-center rounded-r-xl text-ink transition hover:bg-sun active:scale-95 disabled:opacity-40"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {hint ? (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export type ChipOption = {
  value: string;
  label?: string;
  icon?: LucideIcon;
};

export function ChipGroup({
  label,
  hint,
  options,
  selected,
  onToggle,
  max,
  className,
}: {
  label?: string;
  hint?: string;
  options: readonly ChipOption[];
  selected: readonly string[];
  onToggle: (value: string) => boolean | void;
  max?: number;
  className?: string;
}) {
  const [notice, setNotice] = useState("");
  const labelId = useId();

  function handleClick(value: string) {
    const result = onToggle(value);
    if (result === false) {
      setNotice(max ? `Choose up to ${max}. Remove one first.` : "That selection is not available.");
    } else {
      setNotice("");
    }
  }

  return (
    <div className={className}>
      {label ? (
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <span id={labelId} className="field-label mb-0">
            {label}
          </span>
          {max ? (
            <span className="text-[10px] tabular-nums text-muted">
              {selected.length}/{max}
            </span>
          ) : null}
        </div>
      ) : null}
      <div
        role="group"
        aria-labelledby={label ? labelId : undefined}
        className="flex flex-wrap gap-1.5"
      >
        {options.map((option) => (
          <Chip
            key={option.value}
            label={option.label ?? option.value}
            icon={option.icon}
            selected={selected.includes(option.value)}
            onClick={() => handleClick(option.value)}
          />
        ))}
      </div>
      {hint ? <p className="field-hint">{hint}</p> : null}
      <p className="mt-1 min-h-[14px] text-[11px] font-medium text-ink" aria-live="polite">
        {notice}
      </p>
    </div>
  );
}

/**
 * Range selector for Travel Pace / Adventure Level.
 *
 * Watermelon's adaptive-slider hides the native input under a motion track.
 * We keep the native range visible and interactive (keyboard, screen readers,
 * focus ring all work for free) and only add decoration: tick dots and a value
 * bubble that slides with the selection. The stored value is unchanged.
 */
export function RangeControl({
  label,
  value,
  options,
  onChange,
  hint,
  className,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  hint?: string;
  className?: string;
}) {
  const id = useId();
  const index = Math.max(0, options.indexOf(value));
  const hintsId = `${id}-hint`;
  const progress = options.length > 1 ? (index / (options.length - 1)) * 100 : 0;

  return (
    <div className={cn("min-w-0", className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="field-label">
          {label}
        </label>
        <span className="mb-1.5 rounded-full border border-ink bg-sun px-2 py-0.5 text-[10px] font-bold text-ink">
          {value}
        </span>
      </div>

      <div className="relative mt-1 pb-1">
        <input
          id={id}
          type="range"
          min={0}
          max={options.length - 1}
          step={1}
          value={index}
          onChange={(event) => onChange(options[Number(event.target.value)])}
          aria-valuetext={value}
          aria-describedby={hint ? hintsId : undefined}
          className="mt-1 w-full cursor-pointer"
          style={{ "--range-progress": `${progress}%` } as CSSProperties}
        />
      </div>

      <div className="mt-1 flex justify-between text-[10px] font-medium text-muted">
        {options.map((option) => (
          <span key={option} className={cn(option === value && "font-bold text-ember")}>
            {option}
          </span>
        ))}
      </div>
      {hint ? (
        <p id={hintsId} className="field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function YesNo({
  label,
  value,
  onChange,
  hint,
  className,
}: {
  label: string;
  value: string | undefined;
  onChange: (value: "Yes" | "No") => void;
  hint?: string;
  className?: string;
}) {
  const labelId = useId();
  const reduced = useReducedMotion();

  return (
    <div className={className}>
      <span id={labelId} className="field-label">
        {label}
      </span>
      <div
        role="group"
        aria-labelledby={labelId}
        className="inline-flex rounded-full border-2 border-ink bg-paper p-1"
      >
        {(["Yes", "No"] as const).map((option) => {
          const active = value === option;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option)}
              className={cn(
                "relative rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
                active ? "text-primary-foreground" : "text-muted hover:text-ink",
              )}
            >
              {active ? (
                <motion.span
                  layoutId={`yesno-${labelId}`}
                  className="absolute inset-0 rounded-full border-2 border-ink bg-coral"
                  transition={
                    reduced ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 30 }
                  }
                  aria-hidden="true"
                />
              ) : null}
              <span className="relative z-10">{option}</span>
            </button>
          );
        })}
      </div>
      {hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  );
}

export function ToggleRow({
  label,
  checked,
  onChange,
  description,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  description?: string;
}) {
  return (
    <label className="group flex cursor-pointer items-start gap-3 rounded-xl border-2 border-ink/25 bg-paper/70 p-3 transition hover:border-ink hover:bg-sun/30">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[rgb(var(--primary))]"
      />
      <span>
        <span className="block text-xs font-semibold text-ink">{label}</span>
        {description ? (
          <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">{description}</span>
        ) : null}
      </span>
    </label>
  );
}

export function SectionCard({
  icon: Icon,
  title,
  subtitle,
  children,
  className,
  id,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  const headingId = useId();

  return (
    <section
      id={id}
      aria-labelledby={headingId}
      className={cn("boarding-card glass-soft flex min-w-0 flex-col", className)}
    >
      <div className="boarding-head flex items-start gap-3 p-4 pr-16">
        <IconTile icon={Icon} size="sm" />
        <div>
          <h2 id={headingId} className="text-sm font-extrabold tracking-tight text-ink sm:text-base">
            {title}
          </h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-ink/80">{subtitle}</p>
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4 sm:p-5">{children}</div>
      <div
        aria-hidden="true"
        className="mt-1 flex items-end justify-between gap-3 border-t-2 border-dashed border-ink/25 px-4 pb-3 pt-2"
      >
        <span className="text-[8px] font-bold uppercase tracking-[0.18em] text-muted">
          WanderWise · keep this pass
        </span>
        <span
          className="h-6 w-16 opacity-60"
          style={{
            backgroundImage:
              "repeating-linear-gradient(90deg, var(--ink) 0 2px, transparent 2px 5px)",
          }}
        />
      </div>
    </section>
  );
}

export function InlineWarning({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="status-warning flex items-start gap-2 rounded-xl px-3 py-2 text-[11px] leading-relaxed"
    >
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}
