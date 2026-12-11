import {
  GarageSettings,
  PublicGarageProfile,
  PublicInquiryRecord,
  PublicShowroomSettings,
  PublicVehicleListing,
  Vehicle,
} from '../types/garage';
import {
  calculateDistanceKm,
  Coordinates,
  isValidCoordinates,
  matchesFrenchDepartmentPostalCode,
  normalizeFrenchText,
} from './geoUtils';

export const PUBLIC_LISTING_ALLOWED_KEYS = [
  'id',
  'source',
  'garageId',
  'garageSlug',
  'garageTitle',
  'garageCity',
  'garagePostalCode',
  'garagePhone',
  'garageWhatsapp',
  'garageEmail',
  'lat',
  'lng',
  'showInGlobalMarketplace',
  'vehicleId',
  'brand',
  'model',
  'commercialDesignation',
  'versionConstructeur',
  'finitionConstructeur',
  'year',
  'firstRegistrationDate',
  'mileage',
  'fuelType',
  'transmission',
  'bodyType',
  'doors',
  'seats',
  'fiscalPowerCv',
  'powerHp',
  'critAir',
  'color',
  'warrantyMonths',
  'sellingPrice',
  'description',
  'photos',
  'status',
  'updatedAt',
] as const;

export const PUBLIC_BODY_TYPE_OPTIONS = [
  'Berline',
  'Break',
  'SUV / 4x4',
  'Citadine',
  'Monospace',
  'Coupé',
  'Cabriolet',
  'Utilitaire',
  'Autre',
] as const;

export const PUBLIC_FUEL_TYPE_SUGGESTIONS = [
  'Essence',
  'Diesel',
  'Hybride',
  'Hybride rechargeable',
  'Électrique',
  'GPL',
  'Bioéthanol E85',
] as const;

export const PUBLIC_TRANSMISSION_SUGGESTIONS = [
  'Manuelle',
  'Automatique',
  'Semi-automatique',
] as const;

export const PUBLIC_DOORS_OPTIONS = [2, 3, 4, 5] as const;
export const PUBLIC_SEATS_OPTIONS = [2, 4, 5, 7, 9] as const;
export const PUBLIC_CRIT_AIR_LEVELS = ['0', '1', '2', '3', '4', '5'] as const;
export const PUBLIC_WARRANTY_MONTHS_OPTIONS = [3, 6, 12, 24, 36] as const;

export const FORBIDDEN_PUBLIC_LISTING_KEYS = [
  'purchasePrice',
  'expenses',
  'repairs',
  'repairCostTotal',
  'generalExpensesTotal',
  'totalExpenses',
  'totalInvested',
  'netProfit',
  'margin',
  'marginPercentage',
  'vin',
  'registrationNumber',
  'purchaseStatus',
  'purchaseBasis',
  'purchasePaymentMethod',
  'purchaseDate',
  'sellerProfileId',
  'buyer',
  'buyerInfo',
  'documents',
  'clientId',
  'supplierId',
  'supplierName',
  'userId',
  'createdByRole',
  'createdByUserId',
  'createdByName',
  'createdByEmail',
  'typeVariantVersion',
  'formulaNumber',
  'certificateDate',
  'absenceReason',
  'hasRegistrationCertificate',
] as const;

export type PublicRouteMatch =
  | { kind: 'showroom'; slug: string }
  | { kind: 'showroom_car'; slug: string; listingId: string }
  | { kind: 'marketplace' }
  | { kind: 'marketplace_car'; listingId: string }
  | null;

export type PublicListingSortOrder =
  | 'newest'
  | 'distance_asc'
  | 'price_asc'
  | 'price_desc'
  | 'mileage_asc'
  | 'year_desc';

export interface PublicListingFilters {
  search?: string;
  brand?: string;
  cityOrDept?: string;
  departmentCode?: string | null;
  buyerLocation?: Coordinates | null;
  buyerCity?: string | null;
  radiusKm?: number | null;
  fuelType?: string;
  transmission?: string;
  minPrice?: number | null;
  maxPrice?: number | null;
  minYear?: number | null;
}

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

export function getPublicListingId(
  listing: Pick<PublicVehicleListing, 'id' | 'vehicleId'> | null | undefined
): string {
  if (!listing) return '';
  return (listing.id || listing.vehicleId || '').trim();
}

export function slugifyGarageSlug(raw: string): string {
  const normalized = (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 80)
    .replace(/-+$/, '');
  return normalized;
}

export function isValidPublicSlug(slug: string): boolean {
  const s = (slug || '').trim();
  return s.length >= 2 && s.length <= 80 && SLUG_REGEX.test(s);
}

function safeDecodeSegment(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function parsePublicRoute(pathname?: string, search?: string): PublicRouteMatch {
  const resolvedPath =
    pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  const resolvedSearch =
    search ?? (typeof window !== 'undefined' ? window.location.search : '');

  const normalizedPath = resolvedPath.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(resolvedSearch);

  const marketplaceCarMatch = normalizedPath.match(/^\/(?:catalogue|marketplace)\/car\/([^/]+)$/);
  if (marketplaceCarMatch && marketplaceCarMatch[1]) {
    const listingId = safeDecodeSegment(marketplaceCarMatch[1]).trim();
    if (listingId) {
      return { kind: 'marketplace_car', listingId };
    }
  }

  const showroomCarMatch = normalizedPath.match(/^\/v\/([^/]+)\/car\/([^/]+)$/);
  if (showroomCarMatch && showroomCarMatch[1] && showroomCarMatch[2]) {
    const decodedSlug = safeDecodeSegment(showroomCarMatch[1]);
    const cleanedSlug = slugifyGarageSlug(decodedSlug);
    const listingId = safeDecodeSegment(showroomCarMatch[2]).trim();
    if (listingId) {
      return {
        kind: 'showroom_car',
        slug: cleanedSlug || decodedSlug.toLowerCase(),
        listingId,
      };
    }
  }

  const carParam = (params.get('car') || '').trim();

  if (normalizedPath === '/catalogue' || normalizedPath === '/marketplace') {
    return carParam
      ? { kind: 'marketplace_car', listingId: carParam }
      : { kind: 'marketplace' };
  }
  const viewParam = params.get('view') || params.get('mode');
  if (viewParam === 'catalogue' || viewParam === 'marketplace') {
    return carParam
      ? { kind: 'marketplace_car', listingId: carParam }
      : { kind: 'marketplace' };
  }

  const showroomParam = params.get('showroom');
  if (showroomParam) {
    const cleaned = slugifyGarageSlug(showroomParam);
    if (isValidPublicSlug(cleaned)) {
      return carParam
        ? { kind: 'showroom_car', slug: cleaned, listingId: carParam }
        : { kind: 'showroom', slug: cleaned };
    }
  }

  const vMatch = normalizedPath.match(/^\/v\/([^/]+)$/);
  if (vMatch && vMatch[1]) {
    const decoded = safeDecodeSegment(vMatch[1]);
    const cleaned = slugifyGarageSlug(decoded);
    return { kind: 'showroom', slug: cleaned || decoded.toLowerCase() };
  }

  return null;
}

export function buildPublicCarPath(origin: 'showroom' | 'marketplace', slug: string, listingId: string): string {
  const safeListingId = encodeURIComponent(listingId.trim());
  if (origin === 'showroom' && slug) {
    return `/v/${encodeURIComponent(slugifyGarageSlug(slug) || slug)}/car/${safeListingId}`;
  }
  return `/catalogue/car/${safeListingId}`;
}

export function sanitizePublicPhotos(photos?: unknown[]): string[] {
  if (!Array.isArray(photos)) return [];
  const result: string[] = [];
  let totalBytes = 0;
  const MAX_COUNT = 12;
  const MAX_SINGLE_BYTES = 550_000;
  const MAX_TOTAL_BYTES = 750_000;

  for (const item of photos) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    if (trimmed.length > MAX_SINGLE_BYTES) continue;
    if (totalBytes + trimmed.length > MAX_TOTAL_BYTES) break;
    result.push(trimmed);
    totalBytes += trimmed.length;
    if (result.length >= MAX_COUNT) break;
  }
  return result;
}

export function resolveShowroomSettingsFromGarage(
  settings: Partial<GarageSettings>,
  fallbackGarageId = 'garage_default'
): PublicShowroomSettings {
  const existing = settings.publicShowroom;
  const defaultTitle = (existing?.title || settings.name || '').trim();
  const defaultSlug = existing?.slug
    ? slugifyGarageSlug(existing.slug)
    : slugifyGarageSlug(defaultTitle || fallbackGarageId);

  return {
    enabled: Boolean(existing?.enabled),
    slug: defaultSlug,
    showInGlobalMarketplace: existing?.showInGlobalMarketplace ?? true,
    title: defaultTitle,
    description: (existing?.description || '').trim(),
    city: (existing?.city ?? settings.city ?? '').trim(),
    postalCode: (existing?.postalCode ?? settings.postalCode ?? '').trim(),
    phone: (existing?.phone ?? settings.phone ?? '').trim(),
    email: (existing?.email ?? settings.email ?? '').trim(),
    whatsapp: (existing?.whatsapp ?? settings.phone ?? '').trim(),
    accentColor: (existing?.accentColor || settings.brandPrimaryColor || '#294E7A').trim(),
  };
}

export function buildPublicGaragePayload(params: {
  garageId: string;
  ownerId: string;
  showroom: PublicShowroomSettings;
  logoUrl?: string;
  lat?: number;
  lng?: number;
  updatedAt?: string;
}): PublicGarageProfile {
  const slug = slugifyGarageSlug(params.showroom.slug);
  const title = (params.showroom.title || 'Garage').trim().slice(0, 120) || 'Garage';
  const logoUrl =
    typeof params.logoUrl === 'string' && params.logoUrl.trim().length <= 420_000
      ? params.logoUrl.trim()
      : '';
  const hasValidCoords = isValidCoordinates(params.lat, params.lng);

  const payload: PublicGarageProfile = {
    garageId: String(params.garageId).trim().slice(0, 128),
    ownerId: String(params.ownerId).trim().slice(0, 128),
    slug,
    enabled: Boolean(params.showroom.enabled),
    showInGlobalMarketplace: Boolean(params.showroom.showInGlobalMarketplace),
    title,
    description: (params.showroom.description || '').trim().slice(0, 1500),
    city: (params.showroom.city || '').trim().slice(0, 100),
    postalCode: (params.showroom.postalCode || '').trim().slice(0, 20),
    phone: (params.showroom.phone || '').trim().slice(0, 40),
    email: (params.showroom.email || '').trim().slice(0, 160),
    whatsapp: (params.showroom.whatsapp || '').trim().slice(0, 40),
    logoUrl,
    accentColor: (params.showroom.accentColor || '#294E7A').trim().slice(0, 20),
    ...(hasValidCoords
      ? {
          lat: Math.round(Number(params.lat) * 1_000_000) / 1_000_000,
          lng: Math.round(Number(params.lng) * 1_000_000) / 1_000_000,
        }
      : {}),
    updatedAt: params.updatedAt || new Date().toISOString(),
  };

  return payload;
}

export function shouldVehicleBePublished(
  vehicle: Pick<Vehicle, 'status' | 'publishedToPublic'>,
  garage?: Pick<PublicGarageProfile, 'enabled' | 'slug'> | null
): boolean {
  if (!garage || !garage.enabled || !isValidPublicSlug(garage.slug)) {
    return false;
  }
  if (!vehicle.publishedToPublic) {
    return false;
  }
  if (vehicle.status === 'sold') {
    return false;
  }
  return true;
}

export function getEligibleGarageVehiclesForShowroom(
  vehicles: Vehicle[],
  targetGarageId?: string | null,
  existingListings: Pick<PublicVehicleListing, 'id' | 'vehicleId' | 'source'>[] = []
): Vehicle[] {
  const publishedVehicleIds = new Set<string>();
  for (const item of existingListings) {
    if (item.source !== 'standalone' && item.vehicleId) {
      publishedVehicleIds.add(item.vehicleId);
    }
  }

  return vehicles.filter((v) => {
    if (targetGarageId && v.garageId && v.garageId !== targetGarageId) {
      return false;
    }
    if (v.status === 'sold') {
      return false;
    }
    if (v.publishedToPublic || publishedVehicleIds.has(v.id)) {
      return false;
    }
    return true;
  });
}

export function sanitizeBoundedInt(
  raw: unknown,
  min: number,
  max: number
): number | undefined {
  if (raw === '' || raw === null || raw === undefined) return undefined;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  const rounded = Math.round(num);
  if (rounded < min || rounded > max) return undefined;
  return rounded;
}

export function normalizeCritAir(raw: unknown): string | undefined {
  if (raw === null || raw === undefined) return undefined;
  const trimmed = String(raw).trim();
  if (!trimmed) return undefined;
  const match = trimmed.match(/^(?:crit'?air\s*)?([0-5])$/i);
  return match ? match[1] : undefined;
}

const CARTE_GRISE_BODY_MAP: Record<string, string> = {
  CI: 'Berline',
  CONDUITE_INTERIEURE: 'Berline',
  BERLINE: 'Berline',
  BREAK: 'Break',
  BRK: 'Break',
  TOURING: 'Break',
  SW: 'Break',
  ESTATE: 'Break',
  CABR: 'Cabriolet',
  CABRIOLET: 'Cabriolet',
  COUPE: 'Coupé',
  CP: 'Coupé',
  MONOSPACE: 'Monospace',
  MONO: 'Monospace',
  FOURGON: 'Utilitaire',
  DERIV_VP: 'Utilitaire',
  UTILITAIRE: 'Utilitaire',
  CAMIONNETTE: 'Utilitaire',
  SUV: 'SUV / 4x4',
  TT: 'SUV / 4x4',
  '4X4': 'SUV / 4x4',
  CITADINE: 'Citadine',
};

export function mapVehicleBodyTypeToPublic(raw?: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const normalizedKey = trimmed
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  if (CARTE_GRISE_BODY_MAP[normalizedKey]) {
    return CARTE_GRISE_BODY_MAP[normalizedKey];
  }
  return trimmed.slice(0, 60);
}

export function formatFirstRegistrationDate(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  return trimmed;
}

export function extractPublicListingSpecs(input: {
  versionConstructeur?: unknown;
  finitionConstructeur?: unknown;
  firstRegistrationDate?: unknown;
  bodyType?: unknown;
  doors?: unknown;
  seats?: unknown;
  fiscalPowerCv?: unknown;
  powerHp?: unknown;
  critAir?: unknown;
  warrantyMonths?: unknown;
}): Pick<
  PublicVehicleListing,
  | 'versionConstructeur'
  | 'finitionConstructeur'
  | 'firstRegistrationDate'
  | 'bodyType'
  | 'doors'
  | 'seats'
  | 'fiscalPowerCv'
  | 'powerHp'
  | 'critAir'
  | 'warrantyMonths'
> {
  const versionConstructeur =
    typeof input.versionConstructeur === 'string'
      ? input.versionConstructeur.trim().slice(0, 140)
      : '';
  const finitionConstructeur =
    typeof input.finitionConstructeur === 'string'
      ? input.finitionConstructeur.trim().slice(0, 80)
      : '';
  const firstRegistrationDate =
    typeof input.firstRegistrationDate === 'string'
      ? input.firstRegistrationDate.trim().slice(0, 20)
      : '';
  const bodyType = mapVehicleBodyTypeToPublic(input.bodyType);
  const doors = sanitizeBoundedInt(input.doors, 2, 9);
  const seats = sanitizeBoundedInt(input.seats, 1, 15);
  const fiscalPowerCv = sanitizeBoundedInt(input.fiscalPowerCv, 1, 200);
  const powerHp = sanitizeBoundedInt(input.powerHp, 1, 5000);
  const critAir = normalizeCritAir(input.critAir);
  const warrantyMonths = sanitizeBoundedInt(input.warrantyMonths, 1, 120);

  return {
    ...(versionConstructeur ? { versionConstructeur } : {}),
    ...(finitionConstructeur ? { finitionConstructeur } : {}),
    ...(firstRegistrationDate ? { firstRegistrationDate } : {}),
    ...(bodyType ? { bodyType } : {}),
    ...(doors !== undefined ? { doors } : {}),
    ...(seats !== undefined ? { seats } : {}),
    ...(fiscalPowerCv !== undefined ? { fiscalPowerCv } : {}),
    ...(powerHp !== undefined ? { powerHp } : {}),
    ...(critAir !== undefined ? { critAir } : {}),
    ...(warrantyMonths !== undefined ? { warrantyMonths } : {}),
  };
}

export function buildPublicListingPayload(params: {
  vehicle: Vehicle;
  garage: PublicGarageProfile;
  updatedAt?: string;
}): PublicVehicleListing {
  const { vehicle, garage } = params;
  const rawPrice = Number(vehicle.targetSalePrice);
  const sellingPrice =
    Number.isFinite(rawPrice) && rawPrice >= 0
      ? Math.round(rawPrice * 100) / 100
      : 0;
  const safeStatus =
    typeof vehicle.status === 'string' && vehicle.status !== 'sold' && /^[a-zA-Z0-9_-]+$/.test(vehicle.status)
      ? vehicle.status.slice(0, 64)
      : 'for_sale';

  const commercialDesignation = (
    vehicle.commercialDesignation ||
    vehicle.trim ||
    ''
  )
    .trim()
    .slice(0, 120);

  const vehicleId = String(vehicle.id).trim().slice(0, 128);
  const rawYear = Number(vehicle.year);
  const safeYear =
    Number.isFinite(rawYear) && rawYear > 0
      ? Math.min(2100, Math.max(1900, Math.round(rawYear)))
      : new Date().getFullYear();
  const rawMileage = Number(vehicle.mileage);
  const safeMileage =
    Number.isFinite(rawMileage) && rawMileage >= 0
      ? Math.round(rawMileage)
      : 0;
  const safeBrand = String(vehicle.make || '').trim().slice(0, 80) || 'Véhicule';
  const safeModel =
    String(vehicle.model || vehicle.commercialDesignation || '').trim().slice(0, 80) ||
    'Modèle';
  const safeGarageTitle = String(garage.title || 'Garage').trim().slice(0, 120) || 'Garage';

  const specs = extractPublicListingSpecs({
    versionConstructeur: vehicle.versionConstructeur || vehicle.commercialDesignation || '',
    finitionConstructeur: vehicle.finitionConstructeur || vehicle.trim || '',
    firstRegistrationDate: vehicle.firstRegistrationDate || '',
    bodyType: vehicle.bodyType || '',
    doors: vehicle.doors,
    seats: vehicle.seats,
    fiscalPowerCv: vehicle.fiscalPowerCv,
    powerHp: vehicle.powerHp,
    critAir: vehicle.critAir,
    warrantyMonths: vehicle.warrantyMonths,
  });

  const hasGarageCoords = isValidCoordinates(garage.lat, garage.lng);

  const listing: PublicVehicleListing = {
    id: vehicleId,
    source: 'inventory',
    garageId: String(garage.garageId).trim().slice(0, 128),
    garageSlug: slugifyGarageSlug(garage.slug),
    garageTitle: safeGarageTitle,
    garageCity: (garage.city || '').trim().slice(0, 100),
    garagePostalCode: (garage.postalCode || '').trim().slice(0, 20),
    garagePhone: (garage.phone || '').trim().slice(0, 40),
    garageWhatsapp: (garage.whatsapp || '').trim().slice(0, 40),
    garageEmail: (garage.email || '').trim().slice(0, 160),
    ...(hasGarageCoords
      ? {
          lat: Math.round(Number(garage.lat) * 1_000_000) / 1_000_000,
          lng: Math.round(Number(garage.lng) * 1_000_000) / 1_000_000,
        }
      : {}),
    showInGlobalMarketplace: Boolean(garage.enabled && garage.showInGlobalMarketplace),
    vehicleId,
    brand: safeBrand,
    model: safeModel,
    commercialDesignation,
    year: safeYear,
    mileage: safeMileage,
    fuelType: String(vehicle.fuelType || '').trim().slice(0, 60),
    transmission: String(vehicle.gearbox || '').trim().slice(0, 60),
    ...specs,
    color: String(vehicle.color || '').trim().slice(0, 60),
    sellingPrice,
    description: String(vehicle.publicDescription || '').trim().slice(0, 3000),
    photos: sanitizePublicPhotos(vehicle.photos),
    status: safeStatus,
    updatedAt: params.updatedAt || new Date().toISOString(),
  };

  return listing;
}

export interface StandaloneListingInput {
  brand: string;
  model: string;
  commercialDesignation?: string;
  versionConstructeur?: string;
  finitionConstructeur?: string;
  year: number | string;
  firstRegistrationDate?: string;
  mileage: number | string;
  fuelType?: string;
  transmission?: string;
  bodyType?: string;
  doors?: number | string;
  seats?: number | string;
  fiscalPowerCv?: number | string;
  powerHp?: number | string;
  critAir?: string;
  color?: string;
  warrantyMonths?: number | string;
  sellingPrice: number | string;
  description?: string;
  photos?: string[];
  showInGlobalMarketplace?: boolean;
}

export interface StandaloneListingValidationErrors {
  brand?: boolean;
  model?: boolean;
  year?: boolean;
  mileage?: boolean;
  sellingPrice?: boolean;
}

export function validateStandaloneListingInput(
  input: StandaloneListingInput
): StandaloneListingValidationErrors {
  const errors: StandaloneListingValidationErrors = {};
  if (!(input.brand || '').trim()) errors.brand = true;
  if (!(input.model || '').trim()) errors.model = true;
  const yearNum = Number(input.year);
  if (!Number.isFinite(yearNum) || yearNum < 1900 || yearNum > 2100) {
    errors.year = true;
  }
  const mileageNum = Number(input.mileage);
  if (input.mileage === '' || !Number.isFinite(mileageNum) || mileageNum < 0) {
    errors.mileage = true;
  }
  const priceNum = Number(input.sellingPrice);
  if (input.sellingPrice === '' || !Number.isFinite(priceNum) || priceNum < 0) {
    errors.sellingPrice = true;
  }
  return errors;
}

export function buildStandalonePublicListingPayload(params: {
  listingId: string;
  input: StandaloneListingInput;
  garage: PublicGarageProfile;
  updatedAt?: string;
}): PublicVehicleListing {
  const { listingId, input, garage } = params;
  const safeId = SAFE_ID_REGEX.test(listingId.trim())
    ? listingId.trim()
    : `standalone_${Date.now()}`;
  const specs = extractPublicListingSpecs({
    versionConstructeur: input.versionConstructeur || input.commercialDesignation || '',
    finitionConstructeur: input.finitionConstructeur || '',
    firstRegistrationDate: input.firstRegistrationDate || '',
    bodyType: input.bodyType || '',
    doors: input.doors,
    seats: input.seats,
    fiscalPowerCv: input.fiscalPowerCv,
    powerHp: input.powerHp,
    critAir: input.critAir,
    warrantyMonths: input.warrantyMonths,
  });

  const resolvedCommercialDesignation = String(
    input.commercialDesignation || input.versionConstructeur || ''
  )
    .trim()
    .slice(0, 120);

  const hasGarageCoords = isValidCoordinates(garage.lat, garage.lng);

  return {
    id: safeId,
    source: 'standalone',
    garageId: String(garage.garageId).trim().slice(0, 128),
    garageSlug: slugifyGarageSlug(garage.slug),
    garageTitle: String(garage.title || 'Garage').trim().slice(0, 120),
    garageCity: (garage.city || '').trim().slice(0, 100),
    garagePostalCode: (garage.postalCode || '').trim().slice(0, 20),
    garagePhone: (garage.phone || '').trim().slice(0, 40),
    garageWhatsapp: (garage.whatsapp || '').trim().slice(0, 40),
    garageEmail: (garage.email || '').trim().slice(0, 160),
    ...(hasGarageCoords
      ? {
          lat: Math.round(Number(garage.lat) * 1_000_000) / 1_000_000,
          lng: Math.round(Number(garage.lng) * 1_000_000) / 1_000_000,
        }
      : {}),
    showInGlobalMarketplace: Boolean(
      garage.enabled && (input.showInGlobalMarketplace ?? garage.showInGlobalMarketplace)
    ),
    vehicleId: null,
    brand: String(input.brand || '').trim().slice(0, 80),
    model: String(input.model || '').trim().slice(0, 80),
    commercialDesignation: resolvedCommercialDesignation,
    year: Math.min(2100, Math.max(1900, Math.round(Number(input.year) || new Date().getFullYear()))),
    mileage: Math.max(0, Math.round(Number(input.mileage) || 0)),
    fuelType: String(input.fuelType || '').trim().slice(0, 60),
    transmission: String(input.transmission || '').trim().slice(0, 60),
    ...specs,
    color: String(input.color || '').trim().slice(0, 60),
    sellingPrice: Math.max(0, Math.round((Number(input.sellingPrice) || 0) * 100) / 100),
    description: String(input.description || '').trim().slice(0, 3000),
    photos: sanitizePublicPhotos(input.photos),
    status: 'for_sale',
    updatedAt: params.updatedAt || new Date().toISOString(),
  };
}

export function stripCoordinatesFromPayload<T extends object>(
  payload: T
): Omit<T, 'lat' | 'lng'> {
  const { lat: _lat, lng: _lng, ...rest } = payload as T & {
    lat?: unknown;
    lng?: unknown;
  };
  return rest;
}

export interface PublicInquiryInput {
  firstName: string;
  lastName: string;
  phone: string;
  email?: string;
  message: string;
}

export interface PublicInquiryValidationErrors {
  firstName?: boolean;
  lastName?: boolean;
  phone?: boolean;
  email?: boolean;
  message?: boolean;
}

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validatePublicInquiryInput(
  input: PublicInquiryInput
): PublicInquiryValidationErrors {
  const errors: PublicInquiryValidationErrors = {};
  if (!(input.firstName || '').trim()) errors.firstName = true;
  if (!(input.lastName || '').trim()) errors.lastName = true;
  const phoneDigits = (input.phone || '').replace(/\D/g, '');
  if (!(input.phone || '').trim() || phoneDigits.length < 6) {
    errors.phone = true;
  }
  const emailTrimmed = (input.email || '').trim();
  if (emailTrimmed && (!SIMPLE_EMAIL_REGEX.test(emailTrimmed) || emailTrimmed.length > 160)) {
    errors.email = true;
  }
  if (!(input.message || '').trim()) errors.message = true;
  return errors;
}

export function buildPublicInquiryPayload(params: {
  id: string;
  listing: PublicVehicleListing;
  ownerId: string;
  input: PublicInquiryInput;
  vehicleUrl: string;
  createdAt?: string;
}): PublicInquiryRecord {
  const { id, listing, ownerId, input, vehicleUrl } = params;
  const safeId = SAFE_ID_REGEX.test(id.trim()) ? id.trim() : `inq_${Date.now()}`;
  const listingId = getPublicListingId(listing);
  const rawPhoto = (listing.photos?.[0] || '').trim();
  const safePhoto = rawPhoto && rawPhoto.length <= 380_000 ? rawPhoto : '';
  const vehicleTitle = [
    listing.brand,
    listing.model,
    listing.commercialDesignation ? `· ${listing.commercialDesignation}` : '',
  ]
    .filter(Boolean)
    .join(' ')
    .trim()
    .slice(0, 180);

  return {
    id: safeId,
    garageId: String(listing.garageId).trim().slice(0, 128),
    ownerId: String(ownerId).trim().slice(0, 128),
    garageSlug: slugifyGarageSlug(listing.garageSlug),
    garageTitle: String(listing.garageTitle || 'Garage').trim().slice(0, 120),
    listingId: String(listingId).trim().slice(0, 128),
    vehicleId: listing.vehicleId ? String(listing.vehicleId).trim().slice(0, 128) : null,
    brand: String(listing.brand || '').trim().slice(0, 80),
    model: String(listing.model || '').trim().slice(0, 80),
    year: Math.min(2100, Math.max(1900, Math.round(Number(listing.year) || new Date().getFullYear()))),
    mileage: Math.max(0, Math.round(Number(listing.mileage) || 0)),
    sellingPrice: Math.max(0, Math.round((Number(listing.sellingPrice) || 0) * 100) / 100),
    vehicleTitle: vehicleTitle || `${listing.brand} ${listing.model}`.trim(),
    ...(safePhoto ? { vehiclePhoto: safePhoto } : {}),
    vehicleUrl: String(vehicleUrl || buildPublicCarPath('showroom', listing.garageSlug, listingId))
      .trim()
      .slice(0, 300),
    firstName: input.firstName.trim().slice(0, 80),
    lastName: input.lastName.trim().slice(0, 80),
    phone: input.phone.trim().slice(0, 40),
    ...(input.email?.trim() ? { email: input.email.trim().slice(0, 160) } : {}),
    message: input.message.trim().slice(0, 2000),
    read: false,
    createdAt: params.createdAt || new Date().toISOString(),
  };
}


export function normalizeWhatsappHref(phone?: string): string | null {
  const digits = (phone || '').replace(/[^\d+]/g, '');
  if (!digits) return null;
  let normalized = digits.replace(/^\+/, '');
  if (normalized.startsWith('0') && normalized.length === 10) {
    normalized = `33${normalized.slice(1)}`;
  }
  return normalized.length >= 6 ? `https://wa.me/${normalized}` : null;
}

export function filterPublicListings(
  listings: PublicVehicleListing[],
  filters: PublicListingFilters
): PublicVehicleListing[] {
  const searchTerm = (filters.search || '').trim().toLowerCase();
  const brandFilter = (filters.brand || '').trim().toLowerCase();
  const cityOrDept = (filters.cityOrDept || '').trim().toLowerCase();
  const departmentCode = (filters.departmentCode || '').trim();
  const buyerCityNorm = normalizeFrenchText(filters.buyerCity || '');
  const hasBuyerPoint = isValidCoordinates(
    filters.buyerLocation?.lat,
    filters.buyerLocation?.lng
  );
  const radiusKm =
    filters.radiusKm != null && Number.isFinite(filters.radiusKm) && filters.radiusKm >= 0
      ? Number(filters.radiusKm)
      : null;
  const fuelFilter = (filters.fuelType || '').trim().toLowerCase();
  const txFilter = (filters.transmission || '').trim().toLowerCase();
  const minPrice =
    filters.minPrice != null && Number.isFinite(filters.minPrice) && filters.minPrice > 0
      ? filters.minPrice
      : null;
  const maxPrice =
    filters.maxPrice != null && Number.isFinite(filters.maxPrice) && filters.maxPrice > 0
      ? filters.maxPrice
      : null;
  const minYear =
    filters.minYear != null && Number.isFinite(filters.minYear) && filters.minYear > 1900
      ? filters.minYear
      : null;

  return listings.filter((item) => {
    const brand = (item.brand || '').toLowerCase();
    const sellingPrice = Number.isFinite(Number(item.sellingPrice)) ? Number(item.sellingPrice) : 0;
    const year = Number.isFinite(Number(item.year)) ? Number(item.year) : 0;

    if (searchTerm) {
      const hay = `${item.brand || ''} ${item.model || ''} ${item.commercialDesignation || ''} ${item.versionConstructeur || ''} ${item.finitionConstructeur || ''} ${item.bodyType || ''} ${item.garageTitle || ''} ${item.garageCity || ''} ${item.description || ''}`.toLowerCase();
      if (!hay.includes(searchTerm)) return false;
    }
    if (brandFilter && brandFilter !== 'all' && brand !== brandFilter) {
      return false;
    }
    if (departmentCode) {
      if (!matchesFrenchDepartmentPostalCode(item.garagePostalCode, departmentCode)) {
        return false;
      }
    } else if (hasBuyerPoint && radiusKm !== null) {
      if (radiusKm === 0) {
        const sameCity =
          Boolean(buyerCityNorm) &&
          normalizeFrenchText(item.garageCity || '') === buyerCityNorm;
        if (isValidCoordinates(item.lat, item.lng)) {
          const dist = calculateDistanceKm(
            filters.buyerLocation!.lat,
            filters.buyerLocation!.lng,
            item.lat!,
            item.lng!
          );
          if (!(dist <= 0 || (sameCity && dist <= 15))) {
            return false;
          }
        } else if (!sameCity) {
          return false;
        }
      } else {
        if (!isValidCoordinates(item.lat, item.lng)) {
          return false;
        }
        const dist = calculateDistanceKm(
          filters.buyerLocation!.lat,
          filters.buyerLocation!.lng,
          item.lat!,
          item.lng!
        );
        if (dist > radiusKm) {
          return false;
        }
      }
    } else if (!hasBuyerPoint && cityOrDept) {
      const city = (item.garageCity || '').toLowerCase();
      const postal = (item.garagePostalCode || '').toLowerCase();
      if (!city.includes(cityOrDept) && !postal.startsWith(cityOrDept) && !postal.includes(cityOrDept)) {
        return false;
      }
    }
    if (fuelFilter && fuelFilter !== 'all' && (item.fuelType || '').toLowerCase() !== fuelFilter) {
      return false;
    }
    if (txFilter && txFilter !== 'all' && (item.transmission || '').toLowerCase() !== txFilter) {
      return false;
    }
    if (minPrice !== null && sellingPrice < minPrice) {
      return false;
    }
    if (maxPrice !== null && sellingPrice > maxPrice) {
      return false;
    }
    if (minYear !== null && year < minYear) {
      return false;
    }
    return true;
  });
}

export function sortPublicListings(
  listings: PublicVehicleListing[],
  sortBy: PublicListingSortOrder,
  buyerLocation?: Coordinates | null
): PublicVehicleListing[] {
  const copy = [...listings];
  switch (sortBy) {
    case 'distance_asc': {
      if (!isValidCoordinates(buyerLocation?.lat, buyerLocation?.lng)) {
        return copy.sort(
          (a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
        );
      }
      return copy.sort((a, b) => {
        const aHas = isValidCoordinates(a.lat, a.lng);
        const bHas = isValidCoordinates(b.lat, b.lng);
        if (aHas && !bHas) return -1;
        if (!aHas && bHas) return 1;
        if (aHas && bHas) {
          const distA = calculateDistanceKm(buyerLocation!.lat, buyerLocation!.lng, a.lat!, a.lng!);
          const distB = calculateDistanceKm(buyerLocation!.lat, buyerLocation!.lng, b.lat!, b.lng!);
          if (distA !== distB) return distA - distB;
        }
        return new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime();
      });
    }
    case 'price_asc':
      return copy.sort((a, b) => a.sellingPrice - b.sellingPrice);
    case 'price_desc':
      return copy.sort((a, b) => b.sellingPrice - a.sellingPrice);
    case 'mileage_asc':
      return copy.sort((a, b) => a.mileage - b.mileage);
    case 'year_desc':
      return copy.sort((a, b) => b.year - a.year || a.sellingPrice - b.sellingPrice);
    case 'newest':
    default:
      return copy.sort(
        (a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
      );
  }
}

export interface PublicTechnicalSpecRow {
  key:
    | 'brand'
    | 'model'
    | 'version'
    | 'finition'
    | 'year'
    | 'bodyType'
    | 'doors'
    | 'seats'
    | 'color'
    | 'warranty';
  label: string;
  value: string;
}

/**
 * Builds the left-hand "Caractéristiques" rows for the public vehicle detail page.
 * Strictly excludes the 6 summary fields shown on the right-hand card
 * (1ère MEC / Année fallback, Kilométrage, Énergie, Boîte, Puissance, Crit'Air)
 * so there is zero visual duplication.
 */
export function buildPublicVehicleTechnicalRows(
  listing: Pick<
    PublicVehicleListing,
    | 'brand'
    | 'model'
    | 'versionConstructeur'
    | 'commercialDesignation'
    | 'finitionConstructeur'
    | 'year'
    | 'firstRegistrationDate'
    | 'bodyType'
    | 'doors'
    | 'seats'
    | 'color'
    | 'warrantyMonths'
  > | null | undefined
): PublicTechnicalSpecRow[] {
  if (!listing) return [];

  const formattedFirstReg = formatFirstRegistrationDate(listing.firstRegistrationDate);
  const versionText = (listing.versionConstructeur || listing.commercialDesignation || '').trim();
  const finitionText = (listing.finitionConstructeur || '').trim();
  const rows: PublicTechnicalSpecRow[] = [];

  if (listing.brand?.trim()) {
    rows.push({ key: 'brand', label: 'Marque', value: listing.brand.trim() });
  }
  if (listing.model?.trim()) {
    rows.push({ key: 'model', label: 'Modèle', value: listing.model.trim() });
  }
  if (versionText) {
    rows.push({ key: 'version', label: 'Version', value: versionText });
  }
  if (finitionText) {
    rows.push({ key: 'finition', label: 'Finition', value: finitionText });
  }
  // Only include Année on the left when 1ère MEC already occupies the first slot on the right.
  if (formattedFirstReg && Number(listing.year) > 0) {
    rows.push({ key: 'year', label: 'Année', value: String(listing.year) });
  }
  if (listing.bodyType?.trim()) {
    rows.push({ key: 'bodyType', label: 'Type de véhicule', value: listing.bodyType.trim() });
  }
  if (listing.doors && listing.doors > 0) {
    rows.push({ key: 'doors', label: 'Nombre de portes', value: String(listing.doors) });
  }
  if (listing.seats && listing.seats > 0) {
    rows.push({ key: 'seats', label: 'Nombre de places', value: String(listing.seats) });
  }
  if (listing.color?.trim()) {
    rows.push({ key: 'color', label: 'Couleur', value: listing.color.trim() });
  }
  if (listing.warrantyMonths && listing.warrantyMonths > 0) {
    rows.push({
      key: 'warranty',
      label: 'Garantie',
      value: `${listing.warrantyMonths} mois`,
    });
  }

  return rows;
}

