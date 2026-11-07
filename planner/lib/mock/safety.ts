import { formatDateRange, parseDateOnly, todayISO } from "@/lib/dates";
import { findMockDestination, genericDestination } from "@/lib/mock/data";
import type { SafetyReport } from "@/lib/schemas/plan";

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

export function generateMockSafety(
  destinationName: string,
  startDate?: string,
  endDate?: string,
): SafetyReport {
  const destination = findMockDestination(destinationName) ?? genericDestination(destinationName);
  const today = todayISO();
  const month = parseDateOnly(startDate ?? null)?.getUTCMonth() ?? new Date().getUTCMonth();
  const monthName = MONTHS[month];
  const isGood = destination.bestMonths.includes(month);

  return {
    destination: destination.name,
    overview: `A short safety overview for ${destination.name}, ${destination.region}. This is sample data: always confirm current advice with official sources before you travel. ${startDate ? `Trip dates: ${formatDateRange(startDate, endDate)}.` : "No dates were supplied, so this is general guidance."}`,
    currentWeather: [
      `${monthName}: ${isGood ? destination.weatherGood : destination.weatherShoulder}`,
      `Check the IMD forecast 48 hours before leaving. Seasonal guidance checked ${today}.`,
    ],
    advisories: [
      `Check the latest national and local travel advisory for ${destination.region}. Last checked ${today}.`,
      "Keep a copy of your accommodation address in the local language if possible.",
      "Share your itinerary with someone at home and check in regularly.",
    ],
    health: [
      "Carry prescription medicines in original packaging, plus a basic first-aid kit.",
      "Drink bottled or filtered water if you are not used to the local supply.",
      "For allergies, never assume a restaurant is safe. Ask about ingredients and cross-contamination; allergy information is unconfirmed unless a reliable source confirms it.",
    ],
    localLaws: [
      "Carry a government photo ID at all times.",
      "Alcohol and smoking rules vary by state; check before you travel.",
      "Dress modestly at temples and religious sites, and ask before taking photographs of people.",
    ],
    emergencyNumbers: [
      { label: "Emergency (police, fire, ambulance)", number: "112" },
      { label: "Ambulance", number: "108" },
      { label: "Police", number: "100" },
      { label: "Fire", number: "101" },
      { label: "Women's helpline", number: "1091" },
      { label: "Road accident helpline", number: "1073" },
    ],
    lastUpdated: today,
    sources: [
      ...destination.sources,
      { title: "National emergency numbers (India)", url: "https://112.gov.in/" },
      { title: "India Meteorological Department", url: "https://mausam.imd.gov.in/" },
    ],
  };
}
