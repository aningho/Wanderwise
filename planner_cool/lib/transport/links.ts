export function googleMapsUrl(from: string, to: string): string {
  const params = new URLSearchParams({
    api: "1",
    origin: from,
    destination: to,
    travelmode: "transit",
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

const SAFE_ROME2RIO_NAME = /^[A-Za-z0-9 .,'()\-]+$/;

export function rome2rioUrl(from: string, to: string): string {
  if (!SAFE_ROME2RIO_NAME.test(from) || !SAFE_ROME2RIO_NAME.test(to)) {
    return "https://www.rome2rio.com/";
  }
  return `https://www.rome2rio.com/map/${encodeURIComponent(from.trim())}/${encodeURIComponent(to.trim())}`;
}

export function googleFlightsUrl(input: {
  from: string;
  to: string;
  fromIata?: string;
  toIata?: string;
  date?: string;
}): string {
  const from = input.fromIata ?? input.from;
  const to = input.toIata ?? input.to;
  const date = input.date ? ` on ${input.date}` : "";
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(
    `Flights from ${from} to ${to}${date}`,
  )}`;
}
