"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Bus,
  CheckCircle2,
  ExternalLink,
  Hotel as HotelIcon,
  Info,
  MapPin,
  Plane,
  RefreshCw,
  Star,
  ThumbsDown,
  ThumbsUp,
  TrainFront,
  Utensils,
} from "lucide-react";

import { MAKEMYTRIP_LINKS } from "@/lib/ai/sources";
import { formatINR } from "@/lib/budget";
import { formatDate } from "@/lib/dates";
import { safeHttpUrl } from "@/lib/format";
import type {
  Bus as BusOption,
  Flight,
  FoodEnrichment,
  FoodPlace,
  Hotel,
  HotelEnrichment,
  Train,
  TransportEnrichment,
} from "@/lib/schemas/enrichment";
import type { TripPlan } from "@/lib/schemas/plan";
import type { TripRequest } from "@/lib/schemas/tripRequest";
import { cn } from "@/lib/utils";
import { PlanSection } from "@/components/plan/PlanSection";

type StateProps<T> = {
  data: T | null;
  loading: boolean;
  error: string;
  retry: () => void;
};

function RetryButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="btn-secondary px-3 py-1.5 text-[10px]">
      <RefreshCw className="h-3 w-3" aria-hidden="true" />
      Retry
    </button>
  );
}

function PartnerLink({
  url,
  children,
  className,
}: {
  url: string | null;
  children: React.ReactNode;
  className?: string;
}) {
  const safe = url ? safeHttpUrl(url) : null;
  if (!safe) return null;
  return (
    <a
      href={safe}
      target="_blank"
      rel="noopener noreferrer sponsored"
      className={className ?? "text-accent underline-offset-2 hover:underline"}
    >
      {children}
    </a>
  );
}

function PriceStatus({ status }: { status: "found" | "estimate" | "na" }) {
  const Icon = status === "found" ? CheckCircle2 : status === "estimate" ? Info : AlertTriangle;
  const label = status === "found" ? "found" : status === "estimate" ? "approx." : "NA";
  return (
    <span
      title={
        status === "found"
          ? "A price found in a source"
          : status === "estimate"
            ? "An approximate range derived from found data"
            : "Not found in live sources"
      }
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[9px] font-semibold",
        status === "found"
          ? "bg-emerald-100 text-emerald-700"
          : status === "estimate"
            ? "bg-amber-100 text-amber-800"
            : "bg-white/60 text-muted",
      )}
    >
      <Icon className="h-2.5 w-2.5" aria-hidden="true" />
      {label}
    </span>
  );
}

function SourceLine({
  name,
  url,
  checkedAt,
}: {
  name: string;
  url: string;
  checkedAt: string;
}) {
  return (
    <p className="text-[9px] leading-relaxed text-muted">
      Source: <PartnerLink url={url}>{name}</PartnerLink> · checked {formatDate(checkedAt.slice(0, 10))}
    </p>
  );
}

function LoadingCards({ label }: { label: string }) {
  return (
    <div className="grid gap-2 md:grid-cols-3" aria-label={label}>
      {[0, 1, 2].map((item) => (
        <div key={item} className="rounded-2xl border border-white/60 bg-white/40 p-4">
          <div className="h-3 w-28 animate-pulse rounded bg-accent-soft" />
          <div className="mt-3 h-5 w-44 animate-pulse rounded bg-accent-soft" />
          <div className="mt-3 h-16 animate-pulse rounded-xl bg-accent-soft/70" />
          <div className="mt-3 h-8 animate-pulse rounded-xl bg-accent-soft/70" />
        </div>
      ))}
    </div>
  );
}

function SectionError({ error, retry }: { error: string; retry: () => void }) {
  return (
    <div role="alert" className="status-danger flex flex-wrap items-start justify-between gap-2 rounded-xl px-3 py-2 text-xs">
      <span className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        {error}
      </span>
      <RetryButton onClick={retry} />
    </div>
  );
}

function LiveNote({ note }: { note: string | null }) {
  if (!note) return null;
  return (
    <p className="flex items-start gap-1.5 text-[10px] leading-relaxed text-muted">
      <Info className="mt-0.5 h-3 w-3 shrink-0 text-accent" aria-hidden="true" />
      {note}
    </p>
  );
}

const HOTEL_TIERS = ["Budget", "Best value", "Comfort"] as const;

export function HotelDetailsSection({
  state,
  plan,
  selectedName,
  onChoose,
}: {
  state: StateProps<HotelEnrichment>;
  plan: TripPlan;
  selectedName: string | null;
  onChoose: (hotel: Hotel) => void;
}) {
  const hotels = state.data?.hotels ?? [];
  const nights = Math.max(1, plan.facts.days - 1);
  const preferredHotel = hotels[1];
  const defaultHotel =
    preferredHotel &&
    preferredHotel.priceStatus !== "na" &&
    preferredHotel.pricePerNight !== null
      ? preferredHotel
      : hotels.find(
            (hotel) => hotel.priceStatus !== "na" && hotel.pricePerNight !== null,
          ) ??
        hotels[0] ??
        null;
  const activeName = selectedName ?? defaultHotel?.name ?? null;

  return (
    <PlanSection
      id="hotels"
      title="Live hotels"
      subtitle="Real hotel options and prices found through Tavily. Confirm before paying."
      icon={HotelIcon}
      action={
        <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-1 text-[9px] font-semibold text-accent">
          Live prices: {hotels.length} of 3
        </span>
      }
    >
      {state.loading ? (
        <LoadingCards label="Finding hotels" />
      ) : state.error ? (
        <SectionError error={state.error} retry={state.retry} />
      ) : hotels.length ? (
        <div className="grid gap-2 md:grid-cols-3">
          {hotels.map((hotel, index) => {
            const selected = hotel.name === activeName;
            const starCount =
              hotel.stars === null ? null : Math.min(5, Math.max(0, Math.round(hotel.stars)));
            const bookLabel = /makemytrip\.com/i.test(hotel.sourceUrl)
              ? "Book on MakeMyTrip"
              : "View deal";
            const tier = HOTEL_TIERS[index] ?? "Best value";
            return (
              <article
                key={`${hotel.name}-${hotel.sourceUrl}`}
                className={cn(
                  "flex flex-col rounded-2xl border bg-white/55 p-4 transition",
                  selected
                    ? "border-accent/60 bg-accent-soft/40 shadow-md shadow-accent/10 ring-2 ring-accent/20"
                    : "border-white/60",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-accent">
                    {tier}
                  </span>
                  {selected ? (
                    <span className="inline-flex items-center gap-1 text-[9px] font-bold text-emerald-700">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Selected
                    </span>
                  ) : null}
                </div>
                <h3 className="mt-2 text-base font-extrabold leading-snug text-ink">{hotel.name}</h3>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                  {starCount === null ? (
                    <span className="text-muted">Stars NA</span>
                  ) : (
                    <span className="flex items-center gap-0.5 text-amber-500" aria-label={`${starCount} stars`}>
                      {Array.from({ length: 5 }).map((_, starIndex) => (
                        <Star
                          key={starIndex}
                          className={cn("h-3 w-3", starIndex < starCount ? "fill-current" : "opacity-25")}
                          aria-hidden="true"
                        />
                      ))}
                    </span>
                  )}
                  <span className="font-semibold text-ink">
                    {hotel.guestRating === null ? "Rating NA" : `Guest ${hotel.guestRating}`}
                  </span>
                  <span className="text-muted">
                    {hotel.reviewCount === null ? "" : `(${hotel.reviewCount} reviews)`}
                  </span>
                </div>
                <p className="mt-1 flex items-center gap-1 text-[10px] text-muted">
                  <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {hotel.area ?? "Area NA"}
                </p>

                <div className="mt-3 rounded-xl bg-white/60 p-2.5">
                  <p className="text-sm font-extrabold text-ink">
                    {hotel.pricePerNight === null ? "NA" : `${formatINR(hotel.pricePerNight)} / night`}
                  </p>
                  <p className="text-[10px] text-muted">
                    {hotel.totalForStay === null
                      ? "Stay total NA"
                      : `${formatINR(hotel.totalForStay)} total for ${nights} night${nights === 1 ? "" : "s"}`}
                  </p>
                  <div className="mt-1">
                    <PriceStatus status={hotel.priceStatus} />
                  </div>
                  <p className="mt-1 text-[9px] leading-relaxed text-muted">
                    Prices seen on {formatDate(hotel.checkedAt.slice(0, 10))}. Please confirm on the
                    booking site before paying.
                  </p>
                </div>

                {hotel.amenities.length ? (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {hotel.amenities.slice(0, 3).map((amenity) => (
                      <span key={amenity} className="rounded-full bg-white/60 px-1.5 py-0.5 text-[9px] text-muted">
                        {amenity}
                      </span>
                    ))}
                  </div>
                ) : null}

                {hotel.reviewHighlights.length ? (
                  <ul className="mt-2 space-y-1">
                    {hotel.reviewHighlights.slice(0, 3).map((highlight) => {
                      const con = /^con\s*[:\-]/i.test(highlight);
                      return (
                        <li key={highlight} className="flex items-start gap-1.5 text-[10px] leading-relaxed text-muted">
                          {con ? (
                            <ThumbsDown className="mt-0.5 h-3 w-3 shrink-0 text-rose-500" aria-hidden="true" />
                          ) : (
                            <ThumbsUp className="mt-0.5 h-3 w-3 shrink-0 text-emerald-600" aria-hidden="true" />
                          )}
                          <span>{highlight.replace(/^(pro|con)\s*[:\-]\s*/i, "")}</span>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}

                <div className="mt-auto pt-3">
                  <SourceLine name={hotel.sourceName} url={hotel.sourceUrl} checkedAt={hotel.checkedAt} />
                  {hotel.alsoFoundOn?.length ? (
                    <p className="mt-1 flex flex-wrap items-center gap-1 text-[9px] text-muted">
                      Also check on:
                      {hotel.alsoFoundOn.map((source) => (
                        <PartnerLink
                          key={source.url}
                          url={source.url}
                          className="font-semibold text-accent underline-offset-2 hover:underline"
                        >
                          {source.name}
                        </PartnerLink>
                      ))}
                    </p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <PartnerLink
                      url={hotel.bookingUrl ?? hotel.sourceUrl}
                      className="btn-primary px-2.5 py-1.5 text-[10px]"
                    >
                      {bookLabel}
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </PartnerLink>
                    <button
                      type="button"
                      onClick={() => onChoose(hotel)}
                      aria-pressed={selected}
                      className={cn(
                        "rounded-xl border px-2.5 py-1.5 text-[10px] font-semibold transition",
                        selected
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                          : "border-border bg-white/60 text-ink hover:bg-white",
                      )}
                    >
                      {selected ? "Chosen" : "Choose this hotel"}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-white/60 bg-white/45 p-4">
          <p className="text-xs leading-relaxed text-muted">
            {state.data?.note ??
              "We couldn't find live hotel prices for this trip. Search on MakeMyTrip →"}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <a
              href={MAKEMYTRIP_LINKS.hotels}
              target="_blank"
              rel="noopener noreferrer sponsored"
              className="btn-secondary text-[10px]"
            >
              Search on MakeMyTrip
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <RetryButton onClick={state.retry} />
          </div>
          {plan.accommodation.length ? (
            <div className="mt-3 border-t border-border pt-2">
              <p className="text-[10px] font-bold uppercase tracking-wide text-muted">
                Approx. planning estimate
              </p>
              <ul className="mt-1 space-y-1">
                {plan.accommodation.slice(0, 2).map((stay) => (
                  <li key={stay.name} className="text-[11px] text-muted">
                    <span className="font-semibold text-ink">{stay.name}</span> · {stay.style} ·{" "}
                    {formatINR(stay.pricePerNight.amount)} / night approx.
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      )}
      <div className="mt-3">
        <LiveNote note={state.data?.note ?? null} />
        <p className="mt-1 text-[9px] text-muted">
          WanderWise doesn&apos;t sell rooms. You book on the partner site.
        </p>
      </div>
    </PlanSection>
  );
}

export type TransportOption = {
  id: string;
  mode: "Train" | "Bus" | "Flight";
  name: string;
  departure: string;
  arrival: string;
  duration: string;
  fare: number | null;
  priceStatus: "found" | "estimate" | "na";
  direction: "outbound" | "return";
  detail: string[];
  bookingUrl: string | null;
  sourceName: string;
  sourceUrl: string;
  checkedAt: string;
};

function minutesFromDuration(duration: string): number | null {
  const hours = duration.match(/(\d+)\s*(?:h|hr|hour)/i);
  const minutes = duration.match(/(\d+)\s*(?:m|min)/i);
  if (!hours && !minutes) return null;
  return (hours ? Number(hours[1]) * 60 : 0) + (minutes ? Number(minutes[1]) : 0);
}

function trainToOption(train: Train, index: number): TransportOption {
  const fares = train.fares.filter((fare) => fare.price !== null);
  const cheapest = fares.length
    ? Math.min(...fares.map((fare) => fare.price as number))
    : null;
  return {
    id: `train-${train.direction}-${train.name}-${index}`,
    mode: "Train",
    name: `${train.name}${train.number ? ` · ${train.number}` : ""}`,
    departure: train.departure ?? "NA",
    arrival: train.arrival ?? "NA",
    duration: train.duration ?? "NA",
    fare: cheapest,
    priceStatus: train.priceStatus,
    direction: train.direction,
    detail: train.fares.map(
      (fare) => `${fare.className} ${fare.price === null ? "NA" : formatINR(fare.price)}`,
    ),
    bookingUrl: train.bookingUrl,
    sourceName: train.sourceName,
    sourceUrl: train.sourceUrl,
    checkedAt: train.checkedAt,
  };
}

function busToOption(bus: BusOption, index: number): TransportOption {
  return {
    id: `bus-${bus.direction}-${bus.operator}-${index}`,
    mode: "Bus",
    name: `${bus.operator}${bus.busType ? ` · ${bus.busType}` : ""}`,
    departure: bus.departure ?? "NA",
    arrival: bus.arrival ?? "NA",
    duration: bus.duration ?? "NA",
    fare: bus.fare,
    priceStatus: bus.priceStatus,
    direction: bus.direction,
    detail: bus.rating === null ? [] : [`Rating ${bus.rating}`],
    bookingUrl: bus.bookingUrl,
    sourceName: bus.sourceName,
    sourceUrl: bus.sourceUrl,
    checkedAt: bus.checkedAt,
  };
}

function flightToOption(flight: Flight, index: number): TransportOption {
  return {
    id: `flight-${flight.direction}-${flight.airline}-${index}`,
    mode: "Flight",
    name: `${flight.airline}${flight.flightNumber ? ` · ${flight.flightNumber}` : ""}`,
    departure: flight.departure ?? "NA",
    arrival: flight.arrival ?? "NA",
    duration: flight.duration ?? "NA",
    fare: flight.fare,
    priceStatus: flight.priceStatus,
    direction: flight.direction,
    detail: [flight.stops ?? "Stops NA"],
    bookingUrl: flight.bookingUrl,
    sourceName: flight.sourceName,
    sourceUrl: flight.sourceUrl,
    checkedAt: flight.checkedAt,
  };
}

function TransportRows({
  rows,
  selectedId,
  onChoose,
  roundTrip,
}: {
  rows: TransportOption[];
  selectedId: string | null;
  onChoose: (option: TransportOption) => void;
  roundTrip: boolean;
}) {
  const numericFares = rows.map((row) => row.fare).filter((fare): fare is number => fare !== null);
  const cheapest = numericFares.length ? Math.min(...numericFares) : null;
  const durations = rows
    .map((row) => ({ id: row.id, minutes: minutesFromDuration(row.duration) }))
    .filter((item): item is { id: string; minutes: number } => item.minutes !== null);
  const fastest = durations.length
    ? durations.reduce((best, item) => (item.minutes < best.minutes ? item : best)).id
    : null;

  const groups = (["outbound", "return"] as const).map((direction) => ({
    direction,
    rows: rows.filter((row) => row.direction === direction),
  }));

  return (
    <>
      {groups.map(({ direction, rows: groupRows }) =>
        groupRows.length ? (
          <div key={direction} className="mt-3">
            <h3 className="mb-1.5 text-[10px] font-bold uppercase tracking-wide text-muted">
              {direction === "outbound" ? "To your destination" : "Return journey"}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-[10px]">
                <thead>
                  <tr className="border-b border-border text-[9px] uppercase tracking-wide text-muted">
                    <th className="py-1.5 pr-2 font-semibold">Mode</th>
                    <th className="py-1.5 pr-2 font-semibold">Option</th>
                    <th className="py-1.5 pr-2 font-semibold">Depart</th>
                    <th className="py-1.5 pr-2 font-semibold">Arrive</th>
                    <th className="py-1.5 pr-2 font-semibold">Duration</th>
                    <th className="py-1.5 pr-2 font-semibold">Fare</th>
                    <th className="py-1.5 pr-2 font-semibold">Book</th>
                    <th className="py-1.5 font-semibold">Choose</th>
                  </tr>
                </thead>
                <tbody>
                  {groupRows.map((row) => (
                    <tr key={row.id} className="border-b border-border last:border-0">
                      <td className="py-2 pr-2">
                        <span className="inline-flex items-center gap-1 font-semibold text-ink">
                          {row.mode === "Train" ? (
                            <TrainFront className="h-3 w-3" aria-hidden="true" />
                          ) : row.mode === "Bus" ? (
                            <Bus className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Plane className="h-3 w-3" aria-hidden="true" />
                          )}
                          {row.mode}
                        </span>
                      </td>
                      <td className="max-w-[220px] py-2 pr-2">
                        <span className="font-semibold text-ink">{row.name}</span>
                        {row.detail.length ? (
                          <span className="mt-0.5 block text-[9px] leading-relaxed text-muted">
                            {row.detail.join(" · ")}
                          </span>
                        ) : null}
                        <div className="mt-0.5">
                          <SourceLine name={row.sourceName} url={row.sourceUrl} checkedAt={row.checkedAt} />
                        </div>
                      </td>
                      <td className="py-2 pr-2 text-muted">{row.departure}</td>
                      <td className="py-2 pr-2 text-muted">{row.arrival}</td>
                      <td className="py-2 pr-2 text-muted">
                        {row.duration}
                        {row.id === fastest ? (
                          <span className="ml-1 rounded-full bg-sky-100 px-1.5 py-0.5 text-[8px] font-bold text-sky-700">
                            Fastest
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2 pr-2">
                        <span className="font-extrabold text-ink">
                          {row.fare === null ? "NA" : formatINR(row.fare)}
                        </span>
                        {row.fare !== null && row.fare === cheapest ? (
                          <span className="ml-1 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[8px] font-bold text-emerald-700">
                            Cheapest
                          </span>
                        ) : null}
                        <span className="mt-0.5 block">
                          <PriceStatus status={row.priceStatus} />
                        </span>
                      </td>
                      <td className="py-2 pr-2">
                        <PartnerLink
                          url={row.bookingUrl ?? row.sourceUrl}
                          className="inline-flex items-center gap-0.5 font-semibold text-accent hover:underline"
                        >
                          Book
                          <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
                        </PartnerLink>
                      </td>
                      <td className="py-2">
                        <label className="inline-flex cursor-pointer items-center gap-1 text-[9px] font-semibold text-muted">
                          <input
                            type="radio"
                            name="live-transport"
                            checked={selectedId === row.id}
                            onChange={() => onChoose(row)}
                            className="h-3 w-3 accent-[rgb(var(--primary))]"
                          />
                          {selectedId === row.id ? "Chosen" : "Choose"}
                        </label>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null,
      )}
      {roundTrip && !rows.some((row) => row.direction === "return") ? (
        <p className="mt-2 text-[10px] leading-relaxed text-amber-800">
          Return-journey details were not found. Search both directions before booking.
        </p>
      ) : null}
    </>
  );
}

export function LiveTransportSection({
  state,
  request,
  plan,
  selectedId,
  onChoose,
}: {
  state: StateProps<TransportEnrichment>;
  request: TripRequest;
  plan: TripPlan;
  selectedId: string | null;
  onChoose: (option: TransportOption) => void;
}) {
  const data = state.data;
  const rows: TransportOption[] = data
    ? [
        ...data.trains.map(trainToOption),
        ...data.buses.map(busToOption),
        ...data.flights.map(flightToOption),
      ]
    : [];
  const roundTrip = request.travelType === "Round Trip";
  const travellers = Math.max(1, plan.facts.travellers);
  const availableModes = (["Train", "Flight", "Bus"] as const).filter((mode) =>
    rows.some((row) => row.mode === mode),
  );
  const preferred = request.travelModes?.find(
    (mode) => mode !== "No preference" && availableModes.includes(mode as "Train" | "Flight" | "Bus"),
  ) as "Train" | "Flight" | "Bus" | undefined;
  const cheapestMode = availableModes
    .map((mode) => {
      const fares = rows
        .filter((row) => row.mode === mode && row.fare !== null)
        .map((row) => row.fare as number);
      return { mode, fare: fares.length ? Math.min(...fares) : Number.POSITIVE_INFINITY };
    })
    .sort((a, b) => a.fare - b.fare)[0]?.mode;
  const [activeMode, setActiveMode] = useState<"Train" | "Flight" | "Bus" | null>(null);
  const visibleMode = activeMode ?? preferred ?? cheapestMode ?? availableModes[0];
  const visibleRows = visibleMode ? rows.filter((row) => row.mode === visibleMode) : rows;
  const selectedRow = rows.find((row) => row.id === selectedId);

  const modeStats = availableModes.map((mode) => {
    const modeRows = rows.filter((row) => row.mode === mode);
    const fares = modeRows
      .map((row) => row.fare)
      .filter((fare): fare is number => fare !== null);
    const durations = modeRows
      .map((row) => minutesFromDuration(row.duration))
      .filter((minutes): minutes is number => minutes !== null);
    return {
      mode,
      count: modeRows.length,
      cheapest: fares.length ? Math.min(...fares) : null,
      fastest: durations.length ? Math.min(...durations) : null,
      best: fares.length
        ? Math.min(...fares) === Math.min(...rows.map((row) => row.fare ?? Number.POSITIVE_INFINITY))
        : false,
    };
  });

  return (
    <PlanSection
      id="transport-live"
      title="Live transport options"
      subtitle="Real trains, buses and flights found through Tavily. Confirm fares before booking."
      icon={TrainFront}
      action={
        <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-1 text-[9px] font-semibold text-accent">
          Live options: {rows.length}
        </span>
      }
    >
      {state.loading ? (
        <div className="space-y-2" aria-label="Finding transport">
          <div className="h-4 w-40 animate-pulse rounded bg-accent-soft" />
          <div className="h-24 animate-pulse rounded-2xl bg-accent-soft/70" />
          <div className="h-24 animate-pulse rounded-2xl bg-accent-soft/70" />
        </div>
      ) : state.error ? (
        <SectionError error={state.error} retry={state.retry} />
      ) : rows.length ? (
        <>
          <div className="grid gap-2 sm:grid-cols-3">
            {modeStats.map((stat) => (
              <button
                key={stat.mode}
                type="button"
                onClick={() => setActiveMode(stat.mode)}
                className={cn(
                  "rounded-2xl border p-3 text-left transition",
                  visibleMode === stat.mode
                    ? "border-accent/60 bg-accent-soft/50"
                    : "border-white/60 bg-white/45 hover:bg-white/70",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-ink">
                    {stat.mode === "Train" ? (
                      <TrainFront className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    ) : stat.mode === "Flight" ? (
                      <Plane className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    ) : (
                      <Bus className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    )}
                    {stat.mode}
                  </span>
                  {stat.best ? (
                    <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[8px] font-bold text-emerald-700">
                      Best value
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-[10px] text-muted">
                  Cheapest: <span className="font-semibold text-ink">{stat.cheapest === null ? "NA" : formatINR(stat.cheapest)}</span> pp
                </p>
                <p className="text-[10px] text-muted">
                  Group: {stat.cheapest === null ? "NA" : formatINR(stat.cheapest * travellers)}
                  {stat.fastest !== null ? ` · ${stat.fastest} min fastest` : ""}
                </p>
                <p className="mt-0.5 text-[9px] text-muted">{stat.count} option{stat.count === 1 ? "" : "s"}</p>
              </button>
            ))}
          </div>

          <div className="mt-3 inline-flex rounded-xl border border-border bg-white/55 p-1">
            {availableModes.map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setActiveMode(mode)}
                aria-pressed={visibleMode === mode}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-[10px] font-semibold transition",
                  visibleMode === mode ? "bg-accent text-white" : "text-muted hover:text-ink",
                )}
              >
                {mode}
              </button>
            ))}
          </div>
          {selectedRow ? (
            <p className="mt-2 text-[10px] font-semibold text-emerald-700">
              Selected: {selectedRow.name}
            </p>
          ) : null}
          <TransportRows
            rows={visibleRows}
            selectedId={selectedId}
            onChoose={onChoose}
            roundTrip={roundTrip}
          />
        </>
      ) : (
        <div className="rounded-2xl border border-white/60 bg-white/45 p-4">
          <p className="text-xs leading-relaxed text-muted">
            {data?.note ?? "Live transport details are unavailable right now."}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <a
              href={MAKEMYTRIP_LINKS.trains}
              target="_blank"
              rel="noopener noreferrer sponsored"
              className="btn-secondary text-[10px]"
            >
              Search trains on MakeMyTrip
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <a
              href={MAKEMYTRIP_LINKS.buses}
              target="_blank"
              rel="noopener noreferrer sponsored"
              className="btn-secondary text-[10px]"
            >
              Search buses
            </a>
            <RetryButton onClick={state.retry} />
          </div>
        </div>
      )}
      <div className="mt-3">
        <LiveNote note={data?.note ?? null} />
        <p className="mt-1 text-[9px] text-muted">
          WanderWise doesn&apos;t sell tickets. You book on the partner site.
        </p>
      </div>
    </PlanSection>
  );
}

function MealCell({ label, place }: { label: string; place: FoodPlace | null }) {
  return (
    <div className="rounded-xl border border-white/60 bg-white/45 p-2.5">
      <p className="text-[9px] font-bold uppercase tracking-wide text-muted">{label}</p>
      {place ? (
        <>
          <p className="mt-0.5 text-[11px] font-bold leading-snug text-ink">{place.name}</p>
          <p className="text-[9px] text-muted">{place.area ?? "Area NA"} · {place.type}</p>
          {place.famousFor.length ? (
            <p className="mt-0.5 text-[9px] leading-relaxed text-muted">
              Order: {place.famousFor.slice(0, 3).join(", ")}
            </p>
          ) : null}
          <div className="mt-1 flex flex-wrap items-center gap-1">
            <span
              className={cn(
                "rounded-full px-1.5 py-0.5 text-[8px] font-bold",
                place.vegFriendly === "yes"
                  ? "bg-emerald-100 text-emerald-700"
                  : place.vegFriendly === "no"
                    ? "bg-rose-100 text-rose-700"
                    : "bg-white/70 text-muted",
              )}
            >
              {place.vegFriendly === "yes" ? "Veg" : place.vegFriendly === "no" ? "Non-veg" : "Veg/Non-veg?"}
            </span>
            <span className="text-[9px] font-semibold text-ink">
              {place.typicalPrice === null ? "Price NA" : formatINR(place.typicalPrice)}
              {place.priceNote ? ` · ${place.priceNote}` : ""}
            </span>
            <PriceStatus status={place.priceStatus} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[9px]">
            {place.mapsLink ? (
              <PartnerLink url={place.mapsLink} className="font-semibold text-accent hover:underline">
                Open in Maps
              </PartnerLink>
            ) : null}
            <SourceLine name={place.sourceName} url={place.sourceUrl} checkedAt={place.checkedAt} />
          </div>
        </>
      ) : (
        <p className="mt-1 text-[11px] font-semibold text-muted">NA</p>
      )}
    </div>
  );
}

export function LiveFoodSection({
  state,
  plan,
  request,
  onUseFood,
  foodApplied,
}: {
  state: StateProps<FoodEnrichment>;
  plan: TripPlan;
  request: TripRequest;
  onUseFood: (estimate: number) => void;
  foodApplied: boolean;
}) {
  const data = state.data;
  const days = data?.days ?? [];
  const places = days.flatMap((day) =>
    [day.breakfast, day.lunch, day.dinner, day.snacks].filter(
      (place): place is FoodPlace => Boolean(place),
    ),
  );
  const prices = places
    .map((place) => place.typicalPrice)
    .filter((price): price is number => price !== null);
  const average = prices.length
    ? prices.reduce((sum, price) => sum + price, 0) / prices.length
    : null;
  const estimate = average
    ? Math.round(average * Math.max(1, plan.facts.days) * Math.max(1, plan.facts.travellers))
    : null;
  const allergies = request.health?.allergies?.trim();

  return (
    <PlanSection
      id="food-live"
      title="Live food picks"
      subtitle="Real places and prices found through Tavily. Ask about ingredients and allergies."
      icon={Utensils}
      action={
        <span className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-1 text-[9px] font-semibold text-accent">
          Places found: {places.length}
        </span>
      }
    >
      {data?.mustTry.length ? (
        <div className="mb-3">
          <p className="text-[9px] font-bold uppercase tracking-wide text-muted">Local must-try</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {data.mustTry.map((dish) => (
              <span key={dish} className="rounded-full bg-accent-soft px-2 py-0.5 text-[9px] font-semibold text-accent">
                {dish}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {state.loading ? (
        <div className="space-y-2" aria-label="Finding food">
          <div className="h-16 animate-pulse rounded-2xl bg-accent-soft/70" />
          <div className="h-16 animate-pulse rounded-2xl bg-accent-soft/70" />
        </div>
      ) : state.error ? (
        <SectionError error={state.error} retry={state.retry} />
      ) : days.length ? (
        <div className="space-y-3">
          {days.map((day) => (
            <div key={day.day}>
              <h3 className="mb-1 text-[10px] font-bold uppercase tracking-wide text-muted">
                Day {day.day}
              </h3>
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
                <MealCell label="Breakfast" place={day.breakfast} />
                <MealCell label="Lunch" place={day.lunch} />
                <MealCell label="Dinner" place={day.dinner} />
                <MealCell label="Snacks" place={day.snacks} />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-white/60 bg-white/45 p-4">
          <p className="text-xs leading-relaxed text-muted">
            {data?.note ?? "Live food details are unavailable right now."}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <a
              href="https://www.zomato.com/"
              target="_blank"
              rel="noopener noreferrer sponsored"
              className="btn-secondary text-[10px]"
            >
              Search restaurants
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <RetryButton onClick={state.retry} />
          </div>
        </div>
      )}

      {allergies ? (
        <p className="mt-3 flex items-start gap-1.5 rounded-xl bg-amber-50/80 p-2.5 text-[10px] leading-relaxed text-amber-800">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Please ask the restaurant about cross-contamination. Never treat a listing as allergy-safe.
        </p>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {estimate ? (
          <button
            type="button"
            onClick={() => onUseFood(estimate)}
            disabled={foodApplied}
            className="chip text-[10px] disabled:opacity-60"
          >
            {foodApplied
              ? "Food estimate applied"
              : `Use approx. ${formatINR(estimate)} food budget`}
          </button>
        ) : null}
        <LiveNote note={data?.note ?? null} />
      </div>
      <p className="mt-1 text-[9px] text-muted">
        Prices seen on the source dates. Confirm on the restaurant or booking site.
      </p>
    </PlanSection>
  );
}
