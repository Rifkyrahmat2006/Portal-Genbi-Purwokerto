const EARTH_RADIUS_METERS = 6371000;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Menghitung jarak antara dua titik koordinat GPS dalam satuan meter menggunakan rumus Haversine.
 */
export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export function formatDistanceMeters(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(2)} km`;
}

/**
 * Mengekstrak pasangan latitude & longitude dari teks koordinat atau tautan Google Maps.
 */
export function parseCoordinatesFromText(input: string): {
  latitude: number;
  longitude: number;
} | null {
  const text = input.trim();
  if (!text) return null;

  // Format link Google Maps: @-7.413611,109.2725 atau q=-7.413611,109.2725 atau teks "-7.413611, 109.2725"
  const match = text.match(
    /(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/
  );
  if (!match) return null;

  const lat = Number.parseFloat(match[1]);
  const lon = Number.parseFloat(match[2]);

  if (
    Number.isNaN(lat) ||
    Number.isNaN(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return null;
  }

  return { latitude: lat, longitude: lon };
}

