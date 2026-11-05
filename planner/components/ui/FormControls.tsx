"use client";

import { useId, useState } from "react";
import type { CSSProperties, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { AlertTriangle, Check, ChevronDown, Minus, Plus, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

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
        {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden="true" /> : null}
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
            "glass-input",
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
            className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-full text-muted transition hover:bg-white/70 hover:text-ink "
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
          {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden="true" /> : null}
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
        {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden="true" /> : null}
        {label}
      </label>
      <div className="relative">
        <select
          id={inputId}
          value={value ?? ""}
          onChange={(event) => onValueChange(event.target.value)}
          aria-describedby={hint ? hintId : undefined}
          className="glass-input appearance-none pr-9"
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
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => update(value - 1)}
          disabled={value <= min}
          aria-label={`Decrease ${label.toLowerCase()}`}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border bg-white/60 text-ink transition hover:bg-white disabled:opacity-40   "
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
          className="glass-input text-center tabular-nums"
        />
        <button
          type="button"
          onClick={() => update(value + 1)}
          disabled={value >= max}
          aria-label={`Increase ${label.toLowerCase()}`}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border bg-white/60 text-ink transition hover:bg-white disabled:opacity-40   "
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
          <span id={labelId} className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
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
        {options.map((option) => {
          const active = selected.includes(option.value);
          const Icon = option.icon;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => handleClick(option.value)}
              aria-pressed={active}
              className={cn("chip", active && "chip-active")}
            >
              {active ? (
                <Check className="h-3 w-3" aria-hidden="true" />
              ) : Icon ? (
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              ) : null}
              {option.label ?? option.value}
            </button>
          );
        })}
      </div>
      {hint ? <p className="field-hint">{hint}</p> : null}
      <p className="mt-1 min-h-[14px] text-[11px] font-medium text-amber-700" aria-live="polite">
        {notice}
      </p>
    </div>
  );
}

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
        <span className="mb-1.5 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-semibold text-accent">
          {value}
        </span>
      </div>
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
      <div className="mt-1 flex justify-between text-[10px] font-medium text-muted">
        {options.map((option) => (
          <span key={option} className={cn(option === value && "text-accent")}>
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

  return (
    <div className={className}>
      <span id={labelId} className="field-label">{label}</span>
      <div
        role="group"
        aria-labelledby={labelId}
        className="inline-flex rounded-xl border border-border bg-white/55 p-1  "
      >
        {(["Yes", "No"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            className={cn(
              "rounded-lg px-4 py-1.5 text-xs font-semibold transition",
              value === option
                ? "bg-accent text-white shadow-sm"
                : "text-muted hover:text-ink",
            )}
          >
            {option}
          </button>
        ))}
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
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-white/40 p-3 transition hover:bg-white/60   ">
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
      className={cn("glass-soft flex min-w-0 flex-col p-4 sm:p-5", className)}
    >
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <h2 id={headingId} className="text-sm font-extrabold tracking-tight text-ink sm:text-base">
            {title}
          </h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{subtitle}</p>
        </div>
      </div>
      <div className="mt-4 flex flex-1 flex-col gap-3">{children}</div>
    </section>
  );
}

export function InlineWarning({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="flex items-start gap-2 rounded-xl border border-amber-300/60 bg-amber-50/80 px-3 py-2 text-[11px] leading-relaxed text-amber-800"
    >
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}
