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

export function iataMapForDisplay(): Array<[string, string]> {
  return Object.entries(CITY_TO_IATA);
}
