export interface Coordinates {
  lat: number;
  lng: number;
}

export interface FrenchLocationSuggestion {
  label: string;
  city: string;
  postcode: string;
  context: string;
  lat: number;
  lng: number;
}

export const DISTANCE_RADIUS_OPTIONS_KM = [10, 20, 30, 50, 100] as const;

const EARTH_RADIUS_KM = 6371;
const DEFAULT_GEOCODE_TIMEOUT_MS = 4500;
const geocodeCache = new Map<string, Coordinates>();

export function isValidCoordinates(lat?: unknown, lng?: unknown): boolean {
  return (
    typeof lat === 'number' &&
    Number.isFinite(lat) &&
    lat >= -90 &&
    lat <= 90 &&
    typeof lng === 'number' &&
    Number.isFinite(lng) &&
    lng >= -180 &&
    lng <= 180
  );
}

/**
 * Exact Haversine distance between two WGS84 coordinates, rounded to whole kilometers.
 */
export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_KM * c);
}

export function parseGeoJsonFeatureToLocation(
  feature: unknown
): FrenchLocationSuggestion | null {
  if (!feature || typeof feature !== 'object') return null;
  const f = feature as {
    geometry?: { coordinates?: unknown };
    properties?: {
      label?: unknown;
      name?: unknown;
      city?: unknown;
      municipality?: unknown;
      postcode?: unknown;
      context?: unknown;
    };
  };

  const coords = f.geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  const lng = Number(coords[0]);
  const lat = Number(coords[1]);
  if (!isValidCoordinates(lat, lng)) return null;

  const props = f.properties || {};
  const city = String(props.city || props.municipality || props.name || '').trim();
  const postcode = String(props.postcode || '').trim();
  const label = String(props.label || city || postcode || '').trim();
  const context = String(props.context || '').trim();

  if (!label) return null;

  return {
    label,
    city: city || label,
    postcode,
    context,
    lat: Math.round(lat * 1_000_000) / 1_000_000,
    lng: Math.round(lng * 1_000_000) / 1_000_000,
  };
}

async function fetchJsonWithTimeout(
  url: string,
  fetchImpl: typeof fetch,
  timeoutMs = DEFAULT_GEOCODE_TIMEOUT_MS
): Promise<unknown> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const response = await fetchImpl(url, {
      signal: controller?.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    return await response.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export interface GeoFetchOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Geocodes a French postal code and/or city via the free official BAN API
 * (`https://api-adresse.data.gouv.fr`). Never throws so saving garages/listings is never blocked.
 */
export async function geocodeFrenchLocation(
  postalCode?: string,
  city?: string,
  options: GeoFetchOptions = {}
): Promise<Coordinates | null> {
  const cleanPostal = (postalCode || '').trim();
  const cleanCity = (city || '').trim();
  const query = [cleanPostal, cleanCity].filter(Boolean).join(' ').trim();
  if (!query) return null;

  const cacheKey = `${cleanPostal.toLowerCase()}|${cleanCity.toLowerCase()}`;
  const cached = geocodeCache.get(cacheKey);
  if (cached) {
    return cached;
  }

  const fetchImpl = options.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetchImpl) return null;

  try {
    const url = `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(query)}&limit=1`;
    const data = (await fetchJsonWithTimeout(url, fetchImpl, options.timeoutMs)) as {
      features?: unknown[];
    } | null;

    const first = Array.isArray(data?.features) ? data.features[0] : null;
    const parsed = parseGeoJsonFeatureToLocation(first);
    if (!parsed) return null;

    const coords: Coordinates = { lat: parsed.lat, lng: parsed.lng };
    geocodeCache.set(cacheKey, coords);
    return coords;
  } catch {
    return null;
  }
}

/**
 * Searches French cities and postal codes via `api-adresse.data.gouv.fr`.
 * Prefers municipalities so buyers get crisp city/postcode suggestions.
 */
export async function searchFrenchLocations(
  query: string,
  options: GeoFetchOptions & { limit?: number } = {}
): Promise<FrenchLocationSuggestion[]> {
  const cleanQuery = (query || '').trim();
  if (cleanQuery.length < 2) return [];

  const fetchImpl = options.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetchImpl) return [];

  const limit = Math.min(10, Math.max(1, options.limit ?? 6));

  try {
    const municipalityUrl = `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(cleanQuery)}&type=municipality&autocomplete=1&limit=${limit}`;
    const data = (await fetchJsonWithTimeout(municipalityUrl, fetchImpl, options.timeoutMs)) as {
      features?: unknown[];
    } | null;

    let features = Array.isArray(data?.features) ? data.features : [];
    if (features.length === 0) {
      const fallbackUrl = `https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(cleanQuery)}&autocomplete=1&limit=${limit}`;
      const fallbackData = (await fetchJsonWithTimeout(
        fallbackUrl,
        fetchImpl,
        options.timeoutMs
      )) as { features?: unknown[] } | null;
      features = Array.isArray(fallbackData?.features) ? fallbackData.features : [];
    }

    const seen = new Set<string>();
    const results: FrenchLocationSuggestion[] = [];
    for (const feature of features) {
      const loc = parseGeoJsonFeatureToLocation(feature);
      if (!loc) continue;
      const dedupeKey = `${loc.city.toLowerCase()}|${loc.postcode}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      results.push(loc);
    }
    return results;
  } catch {
    return [];
  }
}

/**
 * Reverse geocodes browser geolocation coordinates via `api-adresse.data.gouv.fr/reverse/`.
 */
export async function reverseGeocodeFrenchLocation(
  lat: number,
  lng: number,
  options: GeoFetchOptions = {}
): Promise<FrenchLocationSuggestion | null> {
  if (!isValidCoordinates(lat, lng)) return null;

  const fetchImpl = options.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetchImpl) return null;

  try {
    const url = `https://api-adresse.data.gouv.fr/reverse/?lon=${encodeURIComponent(String(lng))}&lat=${encodeURIComponent(String(lat))}`;
    const data = (await fetchJsonWithTimeout(url, fetchImpl, options.timeoutMs)) as {
      features?: unknown[];
    } | null;

    const first = Array.isArray(data?.features) ? data.features[0] : null;
    const parsed = parseGeoJsonFeatureToLocation(first);
    if (parsed) {
      return parsed;
    }

    return {
      label: `${lat.toFixed(3)}, ${lng.toFixed(3)}`,
      city: '',
      postcode: '',
      context: '',
      lat: Math.round(lat * 1_000_000) / 1_000_000,
      lng: Math.round(lng * 1_000_000) / 1_000_000,
    };
  } catch {
    return {
      label: `${lat.toFixed(3)}, ${lng.toFixed(3)}`,
      city: '',
      postcode: '',
      context: '',
      lat: Math.round(lat * 1_000_000) / 1_000_000,
      lng: Math.round(lng * 1_000_000) / 1_000_000,
    };
  }
}
