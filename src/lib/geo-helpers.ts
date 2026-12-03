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

  // Prioritas 1: pin tempat persis pada URL Google Maps (!3d-7.413611!4d109.2725)
  const pinMatch = text.match(
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/
  );
  if (pinMatch) {
    const lat = Number.parseFloat(pinMatch[1]);
    const lon = Number.parseFloat(pinMatch[2]);
    if (
      !Number.isNaN(lat) &&
      !Number.isNaN(lon) &&
      lat >= -90 &&
      lat <= 90 &&
      lon >= -180 &&
      lon <= 180
    ) {
      return { latitude: lat, longitude: lon };
    }
  }

  // Prioritas 2: @lat,lng / q=lat,lng / ll=lat,lng / center=lat%2Clng / teks "lat, lng"
  const decoded = text.replace(/%2C/gi, ",");
  const match = decoded.match(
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

/**
 * Membuat URL Google Maps dari koordinat (atau nama lokasi sebagai fallback).
 */
export function buildGoogleMapsUrl(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
  fallbackLocation?: string | null
): string | null {
  if (latitude != null && longitude != null) {
    return `https://www.google.com/maps?q=${latitude},${longitude}`;
  }
  const cleanLoc = fallbackLocation?.trim();
  if (cleanLoc) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(cleanLoc)}`;
  }
  return null;
}

