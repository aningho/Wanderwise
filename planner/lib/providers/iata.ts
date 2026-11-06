const CITY_TO_IATA: Record<string, string> = {
  mumbai: "BOM",
  delhi: "DEL",
  "new delhi": "DEL",
  bengaluru: "BLR",
  bangalore: "BLR",
  chennai: "MAA",
  kolkata: "CCU",
  hyderabad: "HYD",
  goa: "GOI",
  pune: "PNQ",
  kochi: "COK",
  cochin: "COK",
  ahmedabad: "AMD",
  jaipur: "JAI",
  lucknow: "LKO",
  varanasi: "VNS",
  udaipur: "UDR",
  thiruvananthapuram: "TRV",
  coimbatore: "CJB",
  vellore: "MAA",
  london: "LHR",
  paris: "CDG",
  dubai: "DXB",
  singapore: "SIN",
  bangkok: "BKK",
  tokyo: "HND",
  "new york": "JFK",
  sydney: "SYD",
};

export function resolveIata(place?: string | null): string | null {
  if (!place) return null;
  const clean = place.toLowerCase().trim();
  if (/^[a-z]{3}$/i.test(clean)) return clean.toUpperCase();
  for (const [city, code] of Object.entries(CITY_TO_IATA)) {
    if (clean.includes(city)) return code;
  }
  return null;
}

const GROUND_NOTES: Record<string, string> = {
  vellore:
    "Vellore's nearest major airport is Chennai (MAA), about 2.5–3 hours by road. Add a ground transfer; the fare is not included in the flight price.",
  coimbatore:
    "Coimbatore airport (CJB) is close to the city; confirm the transfer time from your exact stay.",
  pondicherry:
    "Puducherry's nearest major airport is Chennai (MAA); allow a road transfer of about 3 hours.",
  manali:
    "The nearest practical airport is Bhuntar/Kullu (KUU), with a mountain road transfer; allow extra time.",
};

export function airportGroundNote(place?: string | null): string | null {
  if (!place) return null;
  const clean = place.toLowerCase();
  const key = Object.keys(GROUND_NOTES).find((name) => clean.includes(name));
  return key ? GROUND_NOTES[key] : null;
}

export function iataMapForDisplay(): Array<[string, string]> {
  return Object.entries(CITY_TO_IATA);
}
