"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

import type { TripPlan } from "@/lib/schemas/plan";

function pinIcon(day: number | null, name: string) {
  const container = document.createElement("div");
  container.style.cssText =
    "display:grid;place-items:center;width:28px;height:28px;border-radius:9999px;background:#5b4bff;color:#fff;font:700 11px ui-sans-serif,system-ui;border:2px solid white;box-shadow:0 3px 10px rgba(30,20,90,.35)";

  const visual = document.createElement("span");
  visual.textContent = String(day ?? "•");
  visual.setAttribute("aria-hidden", "true");

  const label = document.createElement("span");
  label.textContent = name;
  label.style.cssText =
    "position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;";

  container.append(visual, label);

  return L.divIcon({
    className: "",
    html: container,
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    popupAnchor: [0, -14],
  });
}

function popupContent(name: string, day: number | null) {
  const content = document.createElement("div");
  const heading = document.createElement("strong");
  heading.textContent = name;
  content.appendChild(heading);

  if (day) {
    content.appendChild(document.createElement("br"));
    const line = document.createElement("span");
    line.textContent = `Day ${day}`;
    content.appendChild(line);
  }

  return content;
}

export default function PlanMap({ plan }: { plan: TripPlan }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const hasCenter = plan.map.center !== null || plan.map.pins.length > 0;
  const screenReaderPins = plan.map.pins.map((pin) => pin.name).join(", ") || "none available";

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const pins = plan.map.pins.filter(
      (pin) => Number.isFinite(pin.lat) && Number.isFinite(pin.lng),
    );
    const center =
      plan.map.center ?? (pins[0] ? { lat: pins[0].lat, lng: pins[0].lng } : null);
    if (!center) return;

    // Create and clean up Leaflet ourselves. This avoids container reuse errors when
    // React re-runs effects in development or the plan updates.
    const map = L.map(container, { scrollWheelZoom: false });
    map.setView([center.lat, center.lng], 11);

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const route: L.LatLngExpression[] = [];
    for (const pin of pins) {
      route.push([pin.lat, pin.lng]);
      const marker = L.marker([pin.lat, pin.lng], {
        icon: pinIcon(pin.day, pin.name),
        title: pin.name,
        alt: pin.name,
      }).addTo(map);
      marker.bindPopup(popupContent(pin.name, pin.day));
    }

    if (route.length > 1) {
      L.polyline(route, {
        color: "#5b4bff",
        weight: 2,
        dashArray: "6 8",
        opacity: 0.75,
      }).addTo(map);
    }

    return () => {
      map.remove();
    };
  }, [plan]);

  if (!hasCenter) {
    return (
      <div className="rounded-2xl border border-white/55 bg-white/45 p-6 text-center dark:border-white/10 dark:bg-white/[0.05]">
        <p className="text-sm font-semibold text-ink">Map coordinates are not available</p>
        <p className="mt-1 text-xs text-muted">
          The planner could not find reliable coordinates for this destination. Use the Google
          Maps search link in Booking help instead.
        </p>
      </div>
    );
  }

  return (
    <div className="relative">
      <div
        ref={containerRef}
        className="h-[380px] w-full overflow-hidden rounded-2xl border border-white/60 dark:border-white/10"
      />
      <span className="pointer-events-none absolute left-3 top-3 z-[500] rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-semibold text-ink shadow-sm dark:bg-[#0b1024]/90 dark:text-white">
        Approximate locations
      </span>
      <p className="sr-only">
        Map pins, in order: {screenReaderPins}. Coordinates are approximate.
      </p>
    </div>
  );
}
