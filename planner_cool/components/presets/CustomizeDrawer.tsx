"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookmarkPlus,
  CalendarDays,
  Minus,
  Plus,
  Trash2,
  Users,
} from "lucide-react";

import { formatInrAmount } from "@/lib/currency/rates";
import { queueDraft, saveDraft } from "@/lib/drafts";
import type { PackageStop, PackageStyle, TravelPackage } from "@/lib/presets/packages";
import { priceForConfig } from "@/lib/presets/pricing";
import {
  defaultConfigForPackage,
  presetPlannerHref,
  type PresetConfig,
} from "@/lib/presets/url";
import { errorMessage } from "@/lib/utils";
import { useAuth } from "@/components/auth/AuthProvider";
import { Modal } from "@/components/ui/Modal";
import { Chip } from "@/components/wander";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const STYLE_OPTIONS: { value: PackageStyle; label: string }[] = [
  { value: "budget", label: "Budget" },
  { value: "balanced", label: "Balanced" },
  { value: "premium", label: "Premium" },
];

function Stepper({
  label,
  icon,
  value,
  min,
  max,
  suffix,
  onChange,
}: {
  label: string;
  icon: React.ReactNode;
  value: number;
  min: number;
  max: number;
  suffix: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="rounded-xl border border-ink/15 bg-paper p-2.5">
      <p className="flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide text-muted">
        {icon}
        {label}
      </p>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - 1))}
          disabled={value <= min}
          aria-label={`Decrease ${label}`}
          className="grid h-9 w-9 place-items-center rounded-full border-2 border-ink bg-card text-ink transition hover:bg-sun disabled:pointer-events-none disabled:opacity-40"
        >
          <Minus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <p className="text-sm font-bold text-ink">
          {value} <span className="text-[10px] font-medium text-muted">{suffix}</span>
        </p>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + 1))}
          disabled={value >= max}
          aria-label={`Increase ${label}`}
          className="grid h-9 w-9 place-items-center rounded-full border-2 border-ink bg-card text-ink transition hover:bg-sun disabled:pointer-events-none disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

export function CustomizeDrawer({
  pkg,
  onClose,
}: {
  pkg: TravelPackage | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const { user, configured } = useAuth();
  const [config, setConfig] = useState<PresetConfig | null>(() =>
    pkg ? defaultConfigForPackage(pkg) : null,
  );
  const [signInOpen, setSignInOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const priced = pkg && config ? priceForConfig(pkg, config) : null;
  const minDays = pkg ? Math.max(1, pkg.baseDays - 2) : 1;
  const maxDays = pkg ? pkg.baseDays + 7 : 1;

  function patch(next: Partial<PresetConfig>) {
    setConfig((current) => (current ? { ...current, ...next } : current));
    setNotice("");
  }

  function moveStop(index: number, direction: -1 | 1) {
    if (!config) return;
    const target = index + direction;
    if (target < 0 || target >= config.stops.length) return;
    const next = [...config.stops];
    [next[index], next[target]] = [next[target], next[index]];
    patch({ stops: next });
  }

  function removeStop(index: number) {
    if (!config || config.stops.length <= 1) return;
    patch({ stops: config.stops.filter((_, stopIndex) => stopIndex !== index) });
  }

  function addStop(stop: PackageStop) {
    if (!config || config.stops.length >= 6) return;
    if (config.stops.some((item) => item.city === stop.city)) return;
    patch({ stops: [...config.stops, { city: stop.city, nights: stop.nights }] });
  }

  function planThisTrip() {
    if (!pkg || !config) return;
    router.push(presetPlannerHref(pkg, config));
  }

  async function saveIdea() {
    if (!pkg || !config || saving) return;
    const input = {
      presetId: pkg.id,
      title: `${pkg.name} · ${config.days} days`,
      config,
    };

    if (!user) {
      queueDraft(input);
      setSignInOpen(true);
      return;
    }

    setSaving(true);
    setError("");
    try {
      await saveDraft(input);
      setNotice("Saved to My Trips under Saved ideas.");
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  }

  function goToSignIn(mode: "signin" | "signup") {
    if (!pkg || !config) return;
    const next = presetPlannerHref(pkg, config);
    const path = mode === "signup" ? "/signup" : "/login";
    router.push(`${path}?next=${encodeURIComponent(next)}`);
  }

  return (
    <>
      <Modal
        open={Boolean(pkg)}
        onClose={onClose}
        title={pkg ? `Customise ${pkg.name}` : "Customise this trip"}
        description="Days, group size and style change an indicative starting price. Real costs depend on your dates and choices."
      >
        {pkg && config && priced ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <Stepper
                label="Days"
                icon={<CalendarDays className="h-3 w-3" aria-hidden="true" />}
                value={config.days}
                min={minDays}
                max={maxDays}
                suffix="days"
                onChange={(days) => patch({ days })}
              />
              <Stepper
                label="Travellers"
                icon={<Users className="h-3 w-3" aria-hidden="true" />}
                value={config.travellers}
                min={1}
                max={30}
                suffix="people"
                onChange={(travellers) => patch({ travellers })}
              />
            </div>

            <div>
              <p className="field-label">Travel style</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {STYLE_OPTIONS.map((option) => (
                  <Chip
                    key={option.value}
                    label={option.label}
                    selected={config.style === option.value}
                    onClick={() => patch({ style: option.value })}
                  />
                ))}
              </div>
            </div>

            <label className="block">
              <span className="field-label">Travel month (optional)</span>
              <select
                value={config.month ?? ""}
                onChange={(event) => patch({ month: event.target.value || undefined })}
                className="glass-input mt-1 h-11 w-full px-3 text-sm"
              >
                <option value="">Any month</option>
                {MONTHS.map((month) => (
                  <option key={month} value={month}>
                    {month}
                  </option>
                ))}
              </select>
              <span className="field-hint">Best months for this idea: {pkg.bestMonths}.</span>
            </label>

            <div>
              <p className="field-label">Stops</p>
              <ul className="mt-1.5 space-y-1.5">
                {config.stops.map((stop, index) => (
                  <li
                    key={`${stop.city}-${index}`}
                    className="flex items-center gap-1.5 rounded-xl border border-ink/15 bg-paper px-2 py-1.5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-ink">{stop.city}</p>
                      <p className="text-[10px] text-muted">
                        {stop.nights} {stop.nights === 1 ? "night" : "nights"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => moveStop(index, -1)}
                      disabled={index === 0}
                      aria-label={`Move ${stop.city} earlier`}
                      className="grid h-7 w-7 place-items-center rounded-lg text-muted transition hover:bg-sun hover:text-ink disabled:pointer-events-none disabled:opacity-30"
                    >
                      <ArrowUp className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveStop(index, 1)}
                      disabled={index === config.stops.length - 1}
                      aria-label={`Move ${stop.city} later`}
                      className="grid h-7 w-7 place-items-center rounded-lg text-muted transition hover:bg-sun hover:text-ink disabled:pointer-events-none disabled:opacity-30"
                    >
                      <ArrowDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeStop(index)}
                      disabled={config.stops.length <= 1}
                      aria-label={`Remove ${stop.city}`}
                      className="grid h-7 w-7 place-items-center rounded-lg text-muted transition hover:bg-accent-soft hover:text-ink disabled:pointer-events-none disabled:opacity-30"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>

              {pkg.suggestedAddOns.some(
                (addOn) => !config.stops.some((stop) => stop.city === addOn.city),
              ) ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {pkg.suggestedAddOns
                    .filter((addOn) => !config.stops.some((stop) => stop.city === addOn.city))
                    .map((addOn) => (
                      <button
                        key={addOn.city}
                        type="button"
                        onClick={() => addStop({ city: addOn.city, nights: addOn.nights })}
                        className="chip text-[10px]"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        {addOn.label}
                      </button>
                    ))}
                </div>
              ) : null}
            </div>

            <div className="rounded-2xl border-2 border-ink bg-sun/30 p-3">
              <p className="flex items-end justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wide text-ember">
                  Indicative total
                </span>
                <span className="text-xl font-bold text-ink">{formatInrAmount(priced.total)}</span>
              </p>
              <p className="mt-0.5 text-right text-[11px] text-muted">
                {formatInrAmount(priced.perPerson)} per person
              </p>
              <p className="mt-2 text-[10px] leading-relaxed text-muted">
                Indicative starting budgets per person. Real costs depend on dates, flights and
                choices. The planner shows real details and marks anything unknown as NA.
              </p>
            </div>

            {notice ? (
              <p role="status" className="status-success rounded-xl px-3 py-2 text-xs">
                {notice}
              </p>
            ) : null}
            {error ? (
              <p role="alert" className="status-danger rounded-xl px-3 py-2 text-xs leading-relaxed">
                {error}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={planThisTrip} className="btn-primary flex-1 text-xs">
                Plan this trip
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => void saveIdea()}
                disabled={saving}
                className="btn-secondary flex-1 text-xs"
              >
                <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
                {saving ? "Saving…" : "Save this idea"}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={signInOpen}
        onClose={() => setSignInOpen(false)}
        title="Sign in to save this idea"
      >
        <p className="text-sm leading-relaxed text-ink">
          Your {pkg?.name ?? "trip"} idea is ready. Sign in or create a free account and we&apos;ll
          keep these choices in My Trips, then bring you back to the planner.
        </p>
        {!configured ? (
          <p className="status-warning mt-3 rounded-xl px-3 py-2 text-xs leading-relaxed">
            Sign-in is not configured on this deployment. You can keep planning, but this idea
            cannot be saved to an account.
          </p>
        ) : null}
        <div className="mt-4 space-y-2">
          {configured ? (
            <>
              <button
                type="button"
                onClick={() => goToSignIn("signin")}
                className="btn-primary w-full text-xs"
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => goToSignIn("signup")}
                className="btn-secondary w-full text-xs"
              >
                Create account
              </button>
            </>
          ) : null}
          <button
            type="button"
            onClick={() => setSignInOpen(false)}
            className="w-full rounded-xl px-3 py-2 text-xs font-semibold text-muted transition hover:bg-accent-soft hover:text-ink"
          >
            Not now
          </button>
        </div>
      </Modal>
    </>
  );
}
