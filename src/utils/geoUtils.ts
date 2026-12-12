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
export const DEFAULT_CITY_RADIUS_KM = 30;
export const MIN_CITY_RADIUS_KM = 0;
export const MAX_CITY_RADIUS_KM = 200;
export const CITY_RADIUS_STEP_KM = 5;

export interface FrenchDepartment {
  code: string;
  nom: string;
}

export type FrenchUnifiedSuggestion =
  | {
      kind: 'department';
      id: string;
      label: string;
      departmentName: string;
      departmentCode: string;
    }
  | {
      kind: 'city';
      id: string;
      label: string;
      city: string;
      postcode: string;
      context: string;
      lat: number;
      lng: number;
    };

export function formatCityRadiusLabel(radiusKm: number): string {
  const safe = Number.isFinite(radiusKm) ? Math.max(0, Math.round(radiusKm)) : DEFAULT_CITY_RADIUS_KM;
  return `${safe} km`;
}

export function normalizeFrenchText(raw: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function matchesFrenchDepartmentPostalCode(
  postalCode?: string,
  departmentCode?: string
): boolean {
  const cleanPostal = (postalCode || '').trim().toUpperCase();
  const cleanDept = (departmentCode || '').trim().toUpperCase();
  if (!cleanPostal || !cleanDept) return false;

  if (cleanDept === '2A') {
    return (
      cleanPostal.startsWith('2A') ||
      cleanPostal.startsWith('200') ||
      cleanPostal.startsWith('201')
    );
  }
  if (cleanDept === '2B') {
    return (
      cleanPostal.startsWith('2B') ||
      cleanPostal.startsWith('202') ||
      cleanPostal.startsWith('206')
    );
  }
  return cleanPostal.startsWith(cleanDept);
}

const EARTH_RADIUS_KM = 6371;
const DEFAULT_GEOCODE_TIMEOUT_MS = 4500;
const geocodeCache = new Map<string, Coordinates>();
let departmentsCache: FrenchDepartment[] | null = null;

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

export async function geocodeFrenchAddress(
  fullAddress?: string,
  options: GeoFetchOptions = {}
): Promise<Coordinates | null> {
  const query = (fullAddress || '').replace(/\s+/g, ' ').trim();
  if (!query) return null;

  const cacheKey = `addr|${query.toLowerCase()}`;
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
 * Searches French departments by code (e.g. "35", "2A", "974") or name (e.g. "Ille-et-Vilaine")
 * via `https://geo.api.gouv.fr/departements`.
 */
export async function searchFrenchDepartments(
  query: string,
  options: GeoFetchOptions & { limit?: number } = {}
): Promise<FrenchDepartment[]> {
  const cleanQuery = (query || '').trim();
  if (cleanQuery.length < 2) return [];

  const normQuery = normalizeFrenchText(cleanQuery);
  const limit = Math.min(10, Math.max(1, options.limit ?? 3));

  const filterDepartments = (all: FrenchDepartment[]): FrenchDepartment[] => {
    const isCodeLike = /^[0-9]{2,3}$|^2[ab]$/i.test(cleanQuery);
    const scored: { dept: FrenchDepartment; rank: number }[] = [];

    for (const rawDept of all) {
      if (!rawDept || typeof rawDept.code !== 'string' || typeof rawDept.nom !== 'string') {
        continue;
      }
      const code = rawDept.code.trim();
      const nom = rawDept.nom.trim();
      if (!code || !nom) continue;

      const normCode = code.toLowerCase();
      const normNom = normalizeFrenchText(nom);

      if (normCode === normQuery) {
        scored.push({ dept: { code, nom }, rank: 0 });
      } else if (isCodeLike && normCode.startsWith(normQuery)) {
        scored.push({ dept: { code, nom }, rank: 1 });
      } else if (normNom.startsWith(normQuery)) {
        scored.push({ dept: { code, nom }, rank: 2 });
      } else if (normNom.includes(normQuery)) {
        scored.push({ dept: { code, nom }, rank: 3 });
      }
    }

    scored.sort((a, b) => a.rank - b.rank || a.dept.code.localeCompare(b.dept.code));
    return scored.slice(0, limit).map((s) => s.dept);
  };

  if (!options.fetchImpl && departmentsCache) {
    return filterDepartments(departmentsCache);
  }

  const fetchImpl = options.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!fetchImpl) return [];

  try {
    const url = 'https://geo.api.gouv.fr/departements?fields=nom,code';
    const data = await fetchJsonWithTimeout(url, fetchImpl, options.timeoutMs);
    if (!Array.isArray(data)) return [];

    const parsed: FrenchDepartment[] = data
      .filter(
        (d): d is { code: string; nom: string } =>
          Boolean(d && typeof d === 'object' && typeof (d as FrenchDepartment).code === 'string' && typeof (d as FrenchDepartment).nom === 'string')
      )
      .map((d) => ({ code: d.code.trim(), nom: d.nom.trim() }));

    if (!options.fetchImpl && parsed.length > 0) {
      departmentsCache = parsed;
    }

    return filterDepartments(parsed);
  } catch {
    return [];
  }
}

/**
 * Parses a geo.api.gouv.fr commune entry into a FrenchLocationSuggestion.
 */
function parseGeoApiCommuneToLocation(item: unknown): FrenchLocationSuggestion | null {
  if (!item || typeof item !== 'object') return null;
  const c = item as {
    nom?: unknown;
    code?: unknown;
    codesPostaux?: unknown;
    centre?: { coordinates?: unknown };
    departement?: { code?: unknown; nom?: unknown };
  };
  const coords = c.centre?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  const lng = Number(coords[0]);
  const lat = Number(coords[1]);
  if (!isValidCoordinates(lat, lng)) return null;

  const city = typeof c.nom === 'string' ? c.nom.trim() : '';
  if (!city) return null;
  const postcodes = Array.isArray(c.codesPostaux)
    ? c.codesPostaux.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
    : [];
  const postcode = postcodes[0]?.trim() || '';
  const deptCode = postcode.slice(0, 2);
  const context = deptCode ? `Département ${deptCode}` : '';

  return {
    label: postcode ? `${city} (${postcode})` : city,
    city,
    postcode,
    context,
    lat: Math.round(lat * 1_000_000) / 1_000_000,
    lng: Math.round(lng * 1_000_000) / 1_000_000,
  };
}

/**
 * Searches French cities and postal codes.
 * For 2-character queries (e.g. "35" or "Re"), uses `geo.api.gouv.fr` because
 * `api-adresse.data.gouv.fr` rejects queries shorter than 3 chars with HTTP 400.
 * For 3+ character queries, uses `api-adresse.data.gouv.fr/search/?type=municipality`.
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
    if (cleanQuery.length < 3) {
      const isTwoCharDeptCode = /^[0-9]{2}$|^2[ab]$/i.test(cleanQuery);
      const shortUrl = isTwoCharDeptCode
        ? `https://geo.api.gouv.fr/departements/${encodeURIComponent(cleanQuery.toUpperCase())}/communes?fields=nom,codesPostaux,centre,population`
        : `https://geo.api.gouv.fr/communes?nom=${encodeURIComponent(cleanQuery)}&fields=nom,codesPostaux,centre,population&boost=population&limit=${limit}`;

      const raw = await fetchJsonWithTimeout(shortUrl, fetchImpl, options.timeoutMs);
      if (Array.isArray(raw)) {
        const sorted = isTwoCharDeptCode
          ? [...raw].sort(
              (a, b) =>
                Number((b as { population?: number })?.population || 0) -
                Number((a as { population?: number })?.population || 0)
            )
          : raw;
        const seen = new Set<string>();
        const results: FrenchLocationSuggestion[] = [];
        for (const item of sorted) {
          const loc = parseGeoApiCommuneToLocation(item);
          if (!loc) continue;
          const dedupeKey = `${loc.city.toLowerCase()}|${loc.postcode}`;
          if (seen.has(dedupeKey)) continue;
          seen.add(dedupeKey);
          results.push(loc);
          if (results.length >= limit) break;
        }
        return results;
      }

      // Compatibility fallback if a test mock returns GeoJSON features
      const fallbackFeatures = (raw as { features?: unknown[] } | null)?.features;
      if (Array.isArray(fallbackFeatures)) {
        const seen = new Set<string>();
        const results: FrenchLocationSuggestion[] = [];
        for (const feature of fallbackFeatures) {
          const loc = parseGeoJsonFeatureToLocation(feature);
          if (!loc) continue;
          const dedupeKey = `${loc.city.toLowerCase()}|${loc.postcode}`;
          if (seen.has(dedupeKey)) continue;
          seen.add(dedupeKey);
          results.push(loc);
          if (results.length >= limit) break;
        }
        return results;
      }
      return [];
    }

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
 * Combined Leboncoin / La Centrale autocomplete: queries both `geo.api.gouv.fr/departements`
 * and `api-adresse.data.gouv.fr/search/?type=municipality` in parallel.
 */
export async function searchFrenchLocationsAndDepartments(
  query: string,
  options: GeoFetchOptions & { cityLimit?: number; departmentLimit?: number } = {}
): Promise<FrenchUnifiedSuggestion[]> {
  const cleanQuery = (query || '').trim();
  if (cleanQuery.length < 2) return [];

  const [departments, cities] = await Promise.all([
    searchFrenchDepartments(cleanQuery, {
      fetchImpl: options.fetchImpl,
      timeoutMs: options.timeoutMs,
      limit: options.departmentLimit ?? 3,
    }),
    searchFrenchLocations(cleanQuery, {
      fetchImpl: options.fetchImpl,
      timeoutMs: options.timeoutMs,
      limit: options.cityLimit ?? 6,
    }),
  ]);

  const deptSuggestions: FrenchUnifiedSuggestion[] = departments.map((d) => ({
    kind: 'department',
    id: `dept:${d.code}`,
    label: `${d.nom} (${d.code})`,
    departmentName: d.nom,
    departmentCode: d.code,
  }));

  const citySuggestions: FrenchUnifiedSuggestion[] = cities.map((c) => ({
    kind: 'city',
    id: `city:${c.city}|${c.postcode}`,
    label: c.postcode ? `${c.city} (${c.postcode})` : c.city,
    city: c.city,
    postcode: c.postcode,
    context: c.context,
    lat: c.lat,
    lng: c.lng,
  }));

  return [...deptSuggestions, ...citySuggestions];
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

