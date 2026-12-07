const EARTH_RADIUS_KM = 6371;

function toRadians(value: number): number {
  return (value * Math.PI) / 180;
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const lat1 = toRadians(a.lat);
  const lat2 = toRadians(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function medianPoint(points: { lat: number; lng: number }[]): { lat: number; lng: number } | null {
  if (!points.length) return null;
  const latitudes = points.map((point) => point.lat).sort((a, b) => a - b);
  const longitudes = points.map((point) => point.lng).sort((a, b) => a - b);
  const middle = Math.floor(points.length / 2);
  const lat =
    points.length % 2 === 0
      ? (latitudes[middle - 1] + latitudes[middle]) / 2
      : latitudes[middle];
  const lng =
    points.length % 2 === 0
      ? (longitudes[middle - 1] + longitudes[middle]) / 2
      : longitudes[middle];
  return { lat, lng };
}
