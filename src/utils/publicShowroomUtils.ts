import {
  DaySchedule,
  GarageSettings,
  PublicGarageProfile,
  PublicInquiryRecord,
  PublicShowroomSettings,
  PublicVehicleListing,
  RepriseCondition,
  ReprisePreferredContact,
  RepriseRequest,
  RepriseRequestStatus,
  Vehicle,
  WeekdayKey,
  WeeklySchedule,
} from '../types/garage';
import {
  calculateDistanceKm,
  Coordinates,
  isValidCoordinates,
  matchesFrenchDepartmentPostalCode,
  normalizeFrenchText,
} from './geoUtils';
import { sanitizeStringList } from './vehicleEquipmentCatalog';
import { sanitizeCompletedRepairsList } from './completedRepairsUtils';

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
  'exteriorColor',
  'paintType',
  'interiorColor',
  'seatMaterial',
  'vehicleCondition',
  'completedRepairs',
  'equipments',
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

export const PUBLIC_GARAGE_SERVICE_OPTIONS = [
  'Véhicules révisés et contrôlés',
  'Garantie mécanique',
  'Reprise de votre véhicule',
  'Service Carte Grise',
  'Financement',
  'Livraison possible en France',
] as const;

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
  | { kind: 'showroom_vehicles'; slug: string }
  | { kind: 'showroom_reprise'; slug: string }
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
  brands?: string[];
  models?: string[];
  cityOrDept?: string;
  departmentCode?: string | null;
  buyerLocation?: Coordinates | null;
  buyerCity?: string | null;
  radiusKm?: number | null;
  fuelType?: string;
  fuelTypes?: string[];
  transmission?: string;
  transmissions?: string[];
  minPrice?: number | null;
  maxPrice?: number | null;
  minYear?: number | null;
  maxYear?: number | null;
  minMileage?: number | null;
  maxMileage?: number | null;
}

export const POPULAR_FRENCH_BRANDS = [
  'Renault',
  'Peugeot',
  'Volkswagen',
  'BMW',
  'Audi',
  'Mercedes',
] as const;

export interface BrandFilterOption {
  value: string;
  label: string;
  count: number;
}

export function buildBrandFilterOptions(
  listings: Pick<PublicVehicleListing, 'brand'>[]
): {
  popular: BrandFilterOption[];
  alphabetical: BrandFilterOption[];
} {
  const countsByNorm = new Map<string, { display: string; count: number }>();

  for (const item of listings) {
    const raw = (item.brand || '').trim();
    if (!raw) continue;
    const norm = raw.toLowerCase();
    const existing = countsByNorm.get(norm);
    if (existing) {
      existing.count += 1;
      // Prefer capitalized label if available
      if (/^[A-Z]/.test(raw) && !/^[A-Z]/.test(existing.display)) {
        existing.display = raw;
      }
    } else {
      const formatted =
        raw.charAt(0) === raw.charAt(0).toLowerCase()
          ? raw.charAt(0).toUpperCase() + raw.slice(1)
          : raw;
      countsByNorm.set(norm, { display: formatted, count: 1 });
    }
  }

  const popular: BrandFilterOption[] = POPULAR_FRENCH_BRANDS.map((name) => {
    const entry = countsByNorm.get(name.toLowerCase());
    return {
      value: name.toLowerCase(),
      label: name,
      count: entry?.count ?? 0,
    };
  });

  // Ensure every popular brand + every catalog brand appears in the alphabetical list
  for (const name of POPULAR_FRENCH_BRANDS) {
    const norm = name.toLowerCase();
    if (!countsByNorm.has(norm)) {
      countsByNorm.set(norm, { display: name, count: 0 });
    } else {
      countsByNorm.get(norm)!.display = name;
    }
  }

  const alphabetical: BrandFilterOption[] = Array.from(countsByNorm.entries())
    .map(([value, entry]) => ({
      value,
      label: entry.display,
      count: entry.count,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'fr', { sensitivity: 'base' }));

  return { popular, alphabetical };
}

export function buildGarageBrandFilterOptions(
  listings: Pick<PublicVehicleListing, 'brand'>[]
): BrandFilterOption[] {
  const countsByNorm = new Map<string, { display: string; count: number }>();

  for (const item of listings) {
    const raw = (item.brand || '').trim();
    if (!raw) continue;
    const norm = raw.toLowerCase();
    const existing = countsByNorm.get(norm);
    if (existing) {
      existing.count += 1;
      if (/^[A-Z]/.test(raw) && !/^[A-Z]/.test(existing.display)) {
        existing.display = raw;
      }
    } else {
      const formatted =
        raw.charAt(0) === raw.charAt(0).toLowerCase()
          ? raw.charAt(0).toUpperCase() + raw.slice(1)
          : raw;
      countsByNorm.set(norm, { display: formatted, count: 1 });
    }
  }

  return Array.from(countsByNorm.entries())
    .map(([value, entry]) => ({
      value,
      label: entry.display,
      count: entry.count,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'fr', { sensitivity: 'base' }));
}

export interface ModelFilterOption {
  key: string; // `${brandNorm}::${modelNorm}`
  brandValue: string;
  brandLabel: string;
  modelValue: string;
  modelLabel: string;
  displayLabel: string;
  count: number;
}

function formatCatalogLabel(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return trimmed.charAt(0) === trimmed.charAt(0).toLowerCase()
    ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
    : trimmed;
}

export function buildModelFilterOptions(
  listings: Pick<PublicVehicleListing, 'brand' | 'model'>[],
  selectedBrands: string[] = []
): ModelFilterOption[] {
  const activeBrandSet = new Set(
    selectedBrands.map((b) => b.trim().toLowerCase()).filter(Boolean)
  );
  const singleBrandSelected = activeBrandSet.size === 1;

  const grouped = new Map<
    string,
    {
      brandValue: string;
      brandLabel: string;
      modelValue: string;
      modelLabel: string;
      count: number;
    }
  >();

  for (const item of listings) {
    const rawBrand = (item.brand || '').trim();
    const rawModel = (item.model || '').trim();
    if (!rawBrand || !rawModel) continue;

    const brandValue = rawBrand.toLowerCase();
    if (activeBrandSet.size > 0 && !activeBrandSet.has(brandValue)) {
      continue;
    }

    const modelValue = rawModel.toLowerCase();
    const key = `${brandValue}::${modelValue}`;
    const existing = grouped.get(key);

    if (existing) {
      existing.count += 1;
      if (/^[A-Z]/.test(rawBrand) && !/^[A-Z]/.test(existing.brandLabel)) {
        existing.brandLabel = rawBrand;
      }
      if (/^[A-Z]/.test(rawModel) && !/^[A-Z]/.test(existing.modelLabel)) {
        existing.modelLabel = rawModel;
      }
    } else {
      grouped.set(key, {
        brandValue,
        brandLabel: formatCatalogLabel(rawBrand),
        modelValue,
        modelLabel: formatCatalogLabel(rawModel),
        count: 1,
      });
    }
  }

  return Array.from(grouped.entries())
    .map(([key, entry]) => ({
      key,
      brandValue: entry.brandValue,
      brandLabel: entry.brandLabel,
      modelValue: entry.modelValue,
      modelLabel: entry.modelLabel,
      displayLabel: singleBrandSelected
        ? entry.modelLabel
        : `${entry.brandLabel} ${entry.modelLabel}`,
      count: entry.count,
    }))
    .sort((a, b) => a.displayLabel.localeCompare(b.displayLabel, 'fr', { sensitivity: 'base' }));
}

export function pruneSelectedModelsForBrandChange(
  selectedModels: string[],
  prevBrands: string[],
  nextBrands: string[]
): string[] {
  const prevSet = new Set(prevBrands.map((b) => b.trim().toLowerCase()).filter(Boolean));
  const nextSet = new Set(nextBrands.map((b) => b.trim().toLowerCase()).filter(Boolean));
  const removedBrands = new Set<string>();

  for (const brand of prevSet) {
    if (!nextSet.has(brand)) {
      removedBrands.add(brand);
    }
  }

  return selectedModels.filter((key) => {
    const sepIdx = key.indexOf('::');
    const brandPart = sepIdx >= 0 ? key.slice(0, sepIdx).trim().toLowerCase() : '';
    if (!brandPart) return true;
    if (removedBrands.has(brandPart)) return false;
    if (nextSet.size > 0 && !nextSet.has(brandPart)) return false;
    return true;
  });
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

  const showroomVehiclesMatch = normalizedPath.match(/^\/v\/([^/]+)\/vehicules$/i);
  if (showroomVehiclesMatch && showroomVehiclesMatch[1]) {
    const decodedSlug = safeDecodeSegment(showroomVehiclesMatch[1]);
    const cleanedSlug = slugifyGarageSlug(decodedSlug);
    return {
      kind: 'showroom_vehicles',
      slug: cleanedSlug || decodedSlug.toLowerCase(),
    };
  }

  const showroomRepriseMatch = normalizedPath.match(/^\/v\/([^/]+)\/reprise$/i);
  if (showroomRepriseMatch && showroomRepriseMatch[1]) {
    const decodedSlug = safeDecodeSegment(showroomRepriseMatch[1]);
    const cleanedSlug = slugifyGarageSlug(decodedSlug);
    return {
      kind: 'showroom_reprise',
      slug: cleanedSlug || decodedSlug.toLowerCase(),
    };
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

export function buildPublicVehiclesPath(slug: string): string {
  const safeSlug = encodeURIComponent(slugifyGarageSlug(slug) || slug.trim());
  return `/v/${safeSlug}/vehicules`;
}

export function buildPublicReprisePath(slug: string): string {
  const safeSlug = encodeURIComponent(slugifyGarageSlug(slug) || slug.trim());
  return `/v/${safeSlug}/reprise`;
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

export function sanitizePublicGarageServices(services?: unknown): string[] {
  if (!Array.isArray(services)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of services) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim().slice(0, 80);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
    if (result.length >= 12) break;
  }
  return result;
}

export function sanitizePublicBannerUrl(raw?: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 550_000) return '';
  return trimmed;
}

export function formatSettingsStreetAddress(
  settings: Partial<
    Pick<GarageSettings, 'streetNumber' | 'streetExtension' | 'streetType' | 'streetName'>
  >
): string {
  return [
    settings.streetNumber,
    settings.streetExtension,
    settings.streetType,
    settings.streetName,
  ]
    .map((part) => (part || '').trim())
    .filter(Boolean)
    .join(' ');
}

export function formatSettingsLegalAddress(
  settings: Partial<
    Pick<
      GarageSettings,
      'streetNumber' | 'streetExtension' | 'streetType' | 'streetName' | 'postalCode' | 'city'
    >
  >
): string {
  const street = formatSettingsStreetAddress(settings);
  const cityLine = [settings.postalCode, settings.city]
    .map((v) => (v || '').trim())
    .filter(Boolean)
    .join(' ');
  return [street, cityLine].filter(Boolean).join(', ');
}

export function resolveCompanyLegalInfoFromSettings(
  settings: Partial<GarageSettings>
): { legalName: string; siret: string; legalAddress: string } {
  const profiles = Array.isArray(settings.businessProfiles) ? settings.businessProfiles : [];
  const defaultBiz = profiles.find((b) => b?.isDefault) || profiles[0];
  const legalName = (defaultBiz?.name || settings.name || '').trim();
  const siret = (defaultBiz?.siret || settings.siret || '').trim();
  const legalAddress = formatSettingsLegalAddress({
    streetNumber: defaultBiz?.streetNumber ?? settings.streetNumber,
    streetExtension: defaultBiz?.streetExtension ?? settings.streetExtension,
    streetType: defaultBiz?.streetType ?? settings.streetType,
    streetName: defaultBiz?.streetName ?? settings.streetName,
    postalCode: defaultBiz?.postalCode ?? settings.postalCode,
    city: defaultBiz?.city ?? settings.city,
  });
  return { legalName, siret, legalAddress };
}

export function formatPublicGarageFullAddress(
  garage:
    | Pick<
        PublicGarageProfile,
        'showroomAddress' | 'address' | 'streetAddress' | 'postalCode' | 'city' | 'legalAddress'
      >
    | null
    | undefined
): string {
  if (!garage) return '';
  const explicitPhysicalAddress = (garage.showroomAddress || garage.address || '').trim();
  if (explicitPhysicalAddress) {
    return explicitPhysicalAddress;
  }
  const street = (garage.streetAddress || '').trim();
  const cityLine = [garage.postalCode, garage.city]
    .map((v) => (v || '').trim())
    .filter(Boolean)
    .join(' ');
  const structuredAddress = [street, cityLine].filter(Boolean).join(', ');
  if (structuredAddress) {
    return structuredAddress;
  }
  return (garage.legalAddress || '').trim();
}

export function formatPublicGarageLegalAddress(
  garage: Pick<PublicGarageProfile, 'legalAddress'> | null | undefined
): string {
  if (!garage) return '';
  return (garage.legalAddress || '').trim();
}

export function buildGoogleMapsDirectionsUrl(
  address: string,
  coords?: { lat?: number; lng?: number }
): string | null {
  const cleanAddress = (address || '').trim();
  if (cleanAddress) {
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(cleanAddress)}`;
  }
  if (isValidCoordinates(coords?.lat, coords?.lng)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${coords!.lat},${coords!.lng}`;
  }
  return null;
}

export function buildGoogleMapsEmbedUrl(
  address: string,
  coords?: { lat?: number; lng?: number }
): string | null {
  const cleanAddress = (address || '').trim();
  const queryTarget =
    cleanAddress ||
    (isValidCoordinates(coords?.lat, coords?.lng) ? `${coords!.lat},${coords!.lng}` : '');
  if (!queryTarget) return null;
  return `https://maps.google.com/maps?q=${encodeURIComponent(queryTarget)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
}

export function buildWazeNavigationUrl(
  address: string,
  coords?: { lat?: number; lng?: number }
): string | null {
  const cleanAddress = (address || '').trim();
  if (isValidCoordinates(coords?.lat, coords?.lng)) {
    const queryParam = cleanAddress ? `&q=${encodeURIComponent(cleanAddress)}` : '';
    return `https://waze.com/ul?ll=${coords!.lat},${coords!.lng}${queryParam}&navigate=yes`;
  }
  if (cleanAddress) {
    return `https://waze.com/ul?q=${encodeURIComponent(cleanAddress)}&navigate=yes`;
  }
  return null;
}

export const WEEKDAY_KEYS: readonly WeekdayKey[] = [
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
  'sun',
] as const;

export const WEEKDAY_LABELS_FR: Record<WeekdayKey, string> = {
  mon: 'Lundi',
  tue: 'Mardi',
  wed: 'Mercredi',
  thu: 'Jeudi',
  fri: 'Vendredi',
  sat: 'Samedi',
  sun: 'Dimanche',
};

const WEEKDAY_SHORT_FR: Record<WeekdayKey, string> = {
  mon: 'Lun',
  tue: 'Mar',
  wed: 'Mer',
  thu: 'Jeu',
  fri: 'Ven',
  sat: 'Sam',
  sun: 'Dim',
};

export const SCHEDULE_TIME_OPTIONS: readonly string[] = (() => {
  const options: string[] = [];
  for (let hour = 7; hour <= 21; hour++) {
    const h = String(hour).padStart(2, '0');
    options.push(`${h}:00`);
    if (hour < 21) {
      options.push(`${h}:30`);
    }
  }
  return options;
})();

const SCHEDULE_TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export function isValidScheduleTime(value: unknown): value is string {
  return typeof value === 'string' && SCHEDULE_TIME_REGEX.test(value.trim());
}

export function createDefaultDaySchedule(
  overrides?: Partial<DaySchedule>
): DaySchedule {
  return {
    isOpen: overrides?.isOpen ?? true,
    openTime: overrides?.openTime || '09:00',
    closeTime: overrides?.closeTime || '18:30',
    hasLunchBreak: overrides?.hasLunchBreak ?? false,
    ...(overrides?.hasLunchBreak
      ? {
          lunchStart: overrides?.lunchStart || '12:00',
          lunchEnd: overrides?.lunchEnd || '14:00',
        }
      : {}),
  };
}

export function createDefaultWeeklySchedule(): WeeklySchedule {
  return {
    mon: createDefaultDaySchedule({ isOpen: true, openTime: '09:00', closeTime: '18:30' }),
    tue: createDefaultDaySchedule({ isOpen: true, openTime: '09:00', closeTime: '18:30' }),
    wed: createDefaultDaySchedule({ isOpen: true, openTime: '09:00', closeTime: '18:30' }),
    thu: createDefaultDaySchedule({ isOpen: true, openTime: '09:00', closeTime: '18:30' }),
    fri: createDefaultDaySchedule({ isOpen: true, openTime: '09:00', closeTime: '18:30' }),
    sat: createDefaultDaySchedule({ isOpen: true, openTime: '09:30', closeTime: '18:00' }),
    sun: createDefaultDaySchedule({ isOpen: false, openTime: '09:00', closeTime: '18:30' }),
  };
}

export function sanitizeDaySchedule(
  raw?: Partial<DaySchedule> | null,
  fallback?: DaySchedule
): DaySchedule {
  const base = fallback || createDefaultDaySchedule();
  const isOpen = typeof raw?.isOpen === 'boolean' ? raw.isOpen : base.isOpen;
  const openTime = isValidScheduleTime(raw?.openTime) ? raw!.openTime.trim() : base.openTime;
  const closeTime = isValidScheduleTime(raw?.closeTime) ? raw!.closeTime.trim() : base.closeTime;
  const hasLunchBreak =
    typeof raw?.hasLunchBreak === 'boolean' ? raw.hasLunchBreak : Boolean(base.hasLunchBreak);

  if (!hasLunchBreak) {
    return {
      isOpen,
      openTime,
      closeTime,
      hasLunchBreak: false,
    };
  }

  return {
    isOpen,
    openTime,
    closeTime,
    hasLunchBreak: true,
    lunchStart: isValidScheduleTime(raw?.lunchStart)
      ? raw!.lunchStart.trim()
      : base.lunchStart || '12:00',
    lunchEnd: isValidScheduleTime(raw?.lunchEnd)
      ? raw!.lunchEnd.trim()
      : base.lunchEnd || '14:00',
  };
}

export function sanitizeWeeklySchedule(
  raw?: Partial<Record<WeekdayKey, Partial<DaySchedule>>> | null
): WeeklySchedule | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const hasAnyKey = WEEKDAY_KEYS.some((dayKey) => {
    const entry = raw[dayKey];
    return entry && typeof entry === 'object';
  });
  if (!hasAnyKey) return undefined;

  const defaults = createDefaultWeeklySchedule();
  return {
    mon: sanitizeDaySchedule(raw.mon, defaults.mon),
    tue: sanitizeDaySchedule(raw.tue, defaults.tue),
    wed: sanitizeDaySchedule(raw.wed, defaults.wed),
    thu: sanitizeDaySchedule(raw.thu, defaults.thu),
    fri: sanitizeDaySchedule(raw.fri, defaults.fri),
    sat: sanitizeDaySchedule(raw.sat, defaults.sat),
    sun: sanitizeDaySchedule(raw.sun, defaults.sun),
  };
}

export function copyMondayToWeekdays(schedule: WeeklySchedule): WeeklySchedule {
  const clean = sanitizeWeeklySchedule(schedule) || createDefaultWeeklySchedule();
  const monCopy = sanitizeDaySchedule(clean.mon);
  return {
    ...clean,
    mon: { ...monCopy },
    tue: { ...monCopy },
    wed: { ...monCopy },
    thu: { ...monCopy },
    fri: { ...monCopy },
  };
}

export function formatTimeFr(hhmm: string): string {
  const trimmed = (hhmm || '').trim();
  if (!isValidScheduleTime(trimmed)) return '09h00';
  return trimmed.replace(':', 'h');
}

export function formatDayScheduleFr(day: DaySchedule): string {
  if (!day.isOpen) return 'Fermé';
  const openFr = formatTimeFr(day.openTime);
  const closeFr = formatTimeFr(day.closeTime);
  if (day.hasLunchBreak) {
    const lunchStartFr = formatTimeFr(day.lunchStart || '12:00');
    const lunchEndFr = formatTimeFr(day.lunchEnd || '14:00');
    return `${openFr} - ${lunchStartFr} / ${lunchEndFr} - ${closeFr}`;
  }
  return `${openFr} - ${closeFr}`;
}

export function formatGroupedScheduleLines(weeklySchedule?: WeeklySchedule | null): string[] {
  const clean = sanitizeWeeklySchedule(weeklySchedule);
  if (!clean) return [];

  const groups: { start: WeekdayKey; end: WeekdayKey; hours: string }[] = [];
  for (const key of WEEKDAY_KEYS) {
    const hours = formatDayScheduleFr(clean[key]);
    const prev = groups[groups.length - 1];
    if (prev && prev.hours === hours) {
      prev.end = key;
    } else {
      groups.push({ start: key, end: key, hours });
    }
  }

  return groups.map((g) => {
    const dayRange =
      g.start === g.end
        ? WEEKDAY_SHORT_FR[g.start]
        : `${WEEKDAY_SHORT_FR[g.start]} - ${WEEKDAY_SHORT_FR[g.end]}`;
    return `${dayRange} : ${g.hours}`;
  });
}

export function formatWeeklyScheduleSummaryFr(schedule?: WeeklySchedule | null): string {
  const lines = formatGroupedScheduleLines(schedule);
  if (lines.length === 0) return '';
  return lines.join('\n').slice(0, 300);
}

export function getCurrentFrenchWeekdayKey(now: Date = new Date()): WeekdayKey {
  const jsDay = now.getDay();
  switch (jsDay) {
    case 1:
      return 'mon';
    case 2:
      return 'tue';
    case 3:
      return 'wed';
    case 4:
      return 'thu';
    case 5:
      return 'fri';
    case 6:
      return 'sat';
    case 0:
    default:
      return 'sun';
  }
}

function timeStringToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  return Number(hStr) * 60 + Number(mStr);
}

export function isGarageOpenAtTime(
  schedule: WeeklySchedule,
  now: Date = new Date()
): { isOpenNow: boolean; todayKey: WeekdayKey; todayFormatted: string } {
  const todayKey = getCurrentFrenchWeekdayKey(now);
  const day = sanitizeDaySchedule(schedule[todayKey]);
  const todayFormatted = formatDayScheduleFr(day);
  if (!day.isOpen) {
    return { isOpenNow: false, todayKey, todayFormatted };
  }

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const openMin = timeStringToMinutes(day.openTime);
  const closeMin = timeStringToMinutes(day.closeTime);
  if (nowMinutes < openMin || nowMinutes >= closeMin) {
    return { isOpenNow: false, todayKey, todayFormatted };
  }

  if (day.hasLunchBreak) {
    const lunchStartMin = timeStringToMinutes(day.lunchStart || '12:00');
    const lunchEndMin = timeStringToMinutes(day.lunchEnd || '14:00');
    if (nowMinutes >= lunchStartMin && nowMinutes < lunchEndMin) {
      return { isOpenNow: false, todayKey, todayFormatted };
    }
  }

  return { isOpenNow: true, todayKey, todayFormatted };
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
  const fallbackStreet = formatSettingsStreetAddress(settings);
  const companyLegal = resolveCompanyLegalInfoFromSettings(settings);
  const weeklySchedule = sanitizeWeeklySchedule(existing?.weeklySchedule);
  const openingHours = weeklySchedule
    ? formatWeeklyScheduleSummaryFr(weeklySchedule)
    : (existing?.openingHours || '').trim();
  const showroomAddress = (existing?.showroomAddress || '').trim();
  const legalName = companyLegal.legalName || (existing?.legalName || '').trim();
  const legalAddress = companyLegal.legalAddress || (existing?.legalAddress || '').trim();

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
    tagline: (existing?.tagline || '').trim(),
    aboutText: (existing?.aboutText || '').trim(),
    bannerImageUrl: sanitizePublicBannerUrl(existing?.bannerImageUrl),
    streetAddress: (existing?.streetAddress ?? fallbackStreet).trim(),
    ...(showroomAddress ? { showroomAddress } : {}),
    ...(legalName ? { legalName } : {}),
    ...(legalAddress ? { legalAddress } : {}),
    openingHours,
    ...(weeklySchedule ? { weeklySchedule } : {}),
    siret: (existing?.siret ?? (companyLegal.siret || settings.siret || '')).trim(),
    services: sanitizePublicGarageServices(existing?.services),
    repriseEnabled: existing?.repriseEnabled ?? true,
    repriseEmail: (existing?.repriseEmail || '').trim().slice(0, 160),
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

  const tagline = (params.showroom.tagline || '').trim().slice(0, 200);
  const aboutText = (params.showroom.aboutText || '').trim().slice(0, 4000);
  const bannerImageUrl = sanitizePublicBannerUrl(params.showroom.bannerImageUrl);
  const streetAddress = (params.showroom.streetAddress || '').trim().slice(0, 240);
  const showroomAddress = (params.showroom.showroomAddress || '').trim().slice(0, 300);
  const legalName = (params.showroom.legalName || '').trim().slice(0, 140);
  const legalAddress = (params.showroom.legalAddress || '').trim().slice(0, 300);
  const weeklySchedule = sanitizeWeeklySchedule(params.showroom.weeklySchedule);
  const openingHours = weeklySchedule
    ? formatWeeklyScheduleSummaryFr(weeklySchedule)
    : (params.showroom.openingHours || '').trim().slice(0, 300);
  const siret = (params.showroom.siret || '').trim().slice(0, 40);
  const services = sanitizePublicGarageServices(params.showroom.services);

  const repriseEmail = (params.showroom.repriseEmail || '').trim().slice(0, 160);

  const payload: PublicGarageProfile = {
    garageId: String(params.garageId).trim().slice(0, 128),
    ownerId: String(params.ownerId).trim().slice(0, 128),
    slug,
    enabled: Boolean(params.showroom.enabled),
    showInGlobalMarketplace: Boolean(params.showroom.showInGlobalMarketplace),
    repriseEnabled: params.showroom.repriseEnabled ?? true,
    ...(repriseEmail ? { repriseEmail } : {}),
    title,
    description: (params.showroom.description || '').trim().slice(0, 1500),
    ...(tagline ? { tagline } : {}),
    ...(aboutText ? { aboutText } : {}),
    ...(bannerImageUrl ? { bannerImageUrl } : {}),
    ...(streetAddress ? { streetAddress } : {}),
    ...(showroomAddress ? { showroomAddress, address: showroomAddress } : {}),
    ...(legalName ? { legalName } : {}),
    ...(legalAddress ? { legalAddress } : {}),
    city: (params.showroom.city || '').trim().slice(0, 100),
    postalCode: (params.showroom.postalCode || '').trim().slice(0, 20),
    phone: (params.showroom.phone || '').trim().slice(0, 40),
    email: (params.showroom.email || '').trim().slice(0, 160),
    whatsapp: (params.showroom.whatsapp || '').trim().slice(0, 40),
    ...(openingHours ? { openingHours } : {}),
    ...(weeklySchedule ? { weeklySchedule } : {}),
    ...(siret ? { siret } : {}),
    ...(services.length > 0 ? { services } : {}),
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
  exteriorColor?: unknown;
  paintType?: unknown;
  interiorColor?: unknown;
  seatMaterial?: unknown;
  vehicleCondition?: unknown;
  completedRepairs?: unknown;
  equipments?: unknown;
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
  | 'exteriorColor'
  | 'paintType'
  | 'interiorColor'
  | 'seatMaterial'
  | 'vehicleCondition'
  | 'completedRepairs'
  | 'equipments'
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
  const exteriorColor =
    typeof input.exteriorColor === 'string'
      ? input.exteriorColor.trim().slice(0, 60)
      : '';
  const paintType =
    typeof input.paintType === 'string'
      ? input.paintType.trim().slice(0, 60)
      : '';
  const interiorColor =
    typeof input.interiorColor === 'string'
      ? input.interiorColor.trim().slice(0, 60)
      : '';
  const seatMaterial =
    typeof input.seatMaterial === 'string'
      ? input.seatMaterial.trim().slice(0, 60)
      : '';
  const vehicleCondition =
    typeof input.vehicleCondition === 'string'
      ? input.vehicleCondition.trim().slice(0, 60)
      : '';
  const completedRepairs = sanitizeCompletedRepairsList(input.completedRepairs, 30, 100);
  const equipments = sanitizeStringList(input.equipments, 150, 80);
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
    ...(exteriorColor ? { exteriorColor } : {}),
    ...(paintType ? { paintType } : {}),
    ...(interiorColor ? { interiorColor } : {}),
    ...(seatMaterial ? { seatMaterial } : {}),
    ...(vehicleCondition ? { vehicleCondition } : {}),
    ...(completedRepairs.length > 0 ? { completedRepairs } : {}),
    ...(equipments.length > 0 ? { equipments } : {}),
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

  const resolvedExteriorColor = String(vehicle.exteriorColor || vehicle.color || '').trim().slice(0, 60);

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
    exteriorColor: resolvedExteriorColor,
    paintType: vehicle.paintType,
    interiorColor: vehicle.interiorColor,
    seatMaterial: vehicle.seatMaterial,
    vehicleCondition: vehicle.vehicleCondition,
    completedRepairs: vehicle.completedRepairs,
    equipments: vehicle.equipments,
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
    color: resolvedExteriorColor,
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
  exteriorColor?: string;
  paintType?: string;
  interiorColor?: string;
  seatMaterial?: string;
  vehicleCondition?: string;
  completedRepairs?: string[];
  equipments?: string[];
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
  const resolvedExteriorColor = String(input.exteriorColor || input.color || '').trim().slice(0, 60);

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
    exteriorColor: resolvedExteriorColor,
    paintType: input.paintType,
    interiorColor: input.interiorColor,
    seatMaterial: input.seatMaterial,
    vehicleCondition: input.vehicleCondition,
    completedRepairs: input.completedRepairs,
    equipments: input.equipments,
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
    color: resolvedExteriorColor,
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
  const brandsSet = new Set(
    (filters.brands || []).map((b) => b.trim().toLowerCase()).filter(Boolean)
  );
  const modelsSet = new Set(
    (filters.models || []).map((m) => m.trim().toLowerCase()).filter(Boolean)
  );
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
  const fuelsSet = new Set(
    (filters.fuelTypes || []).map((f) => f.trim().toLowerCase()).filter(Boolean)
  );
  const txFilter = (filters.transmission || '').trim().toLowerCase();
  const txSet = new Set(
    (filters.transmissions || []).map((t) => t.trim().toLowerCase()).filter(Boolean)
  );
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
  const maxYear =
    filters.maxYear != null && Number.isFinite(filters.maxYear) && filters.maxYear > 1900
      ? filters.maxYear
      : null;
  const minMileage =
    filters.minMileage != null && Number.isFinite(filters.minMileage) && filters.minMileage > 0
      ? filters.minMileage
      : null;
  const maxMileage =
    filters.maxMileage != null && Number.isFinite(filters.maxMileage) && filters.maxMileage > 0
      ? filters.maxMileage
      : null;

  return listings.filter((item) => {
    const brand = (item.brand || '').trim().toLowerCase();
    const model = (item.model || '').trim().toLowerCase();
    const sellingPrice = Number.isFinite(Number(item.sellingPrice)) ? Number(item.sellingPrice) : 0;
    const year = Number.isFinite(Number(item.year)) ? Number(item.year) : 0;
    const mileage = Number.isFinite(Number(item.mileage)) ? Number(item.mileage) : 0;

    if (searchTerm) {
      const hay = `${item.brand || ''} ${item.model || ''} ${item.commercialDesignation || ''} ${item.versionConstructeur || ''} ${item.finitionConstructeur || ''} ${item.bodyType || ''} ${item.garageTitle || ''} ${item.garageCity || ''} ${item.description || ''}`.toLowerCase();
      if (!hay.includes(searchTerm)) return false;
    }
    if (brandsSet.size > 0) {
      if (!brandsSet.has(brand)) return false;
    } else if (brandFilter && brandFilter !== 'all' && brand !== brandFilter) {
      return false;
    }
    if (modelsSet.size > 0) {
      const compositeKey = `${brand}::${model}`;
      if (!modelsSet.has(compositeKey) && !modelsSet.has(model)) {
        return false;
      }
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
    if (fuelsSet.size > 0) {
      if (!fuelsSet.has((item.fuelType || '').trim().toLowerCase())) return false;
    } else if (fuelFilter && fuelFilter !== 'all' && (item.fuelType || '').toLowerCase() !== fuelFilter) {
      return false;
    }
    if (txSet.size > 0) {
      if (!txSet.has((item.transmission || '').trim().toLowerCase())) return false;
    } else if (txFilter && txFilter !== 'all' && (item.transmission || '').toLowerCase() !== txFilter) {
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
    if (maxYear !== null && year > maxYear) {
      return false;
    }
    if (minMileage !== null && mileage < minMileage) {
      return false;
    }
    if (maxMileage !== null && mileage > maxMileage) {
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
    | 'vehicleCondition'
    | 'color'
    | 'paintType'
    | 'interiorColor'
    | 'seatMaterial'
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
    | 'vehicleCondition'
    | 'color'
    | 'exteriorColor'
    | 'paintType'
    | 'interiorColor'
    | 'seatMaterial'
    | 'warrantyMonths'
  > | null | undefined
): PublicTechnicalSpecRow[] {
  if (!listing) return [];

  const formattedFirstReg = formatFirstRegistrationDate(listing.firstRegistrationDate);
  const versionText = (listing.versionConstructeur || listing.commercialDesignation || '').trim();
  const finitionText = (listing.finitionConstructeur || '').trim();
  const resolvedExteriorColor = (listing.exteriorColor || listing.color || '').trim();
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
  if (listing.vehicleCondition?.trim()) {
    rows.push({
      key: 'vehicleCondition',
      label: 'État du véhicule',
      value: listing.vehicleCondition.trim(),
    });
  }
  if (resolvedExteriorColor) {
    rows.push({ key: 'color', label: 'Couleur extérieure', value: resolvedExteriorColor });
  }
  if (listing.paintType?.trim()) {
    rows.push({ key: 'paintType', label: 'Type de peinture', value: listing.paintType.trim() });
  }
  if (listing.interiorColor?.trim()) {
    rows.push({
      key: 'interiorColor',
      label: 'Couleur intérieure',
      value: listing.interiorColor.trim(),
    });
  }
  if (listing.seatMaterial?.trim()) {
    rows.push({
      key: 'seatMaterial',
      label: 'Matière des sièges',
      value: listing.seatMaterial.trim(),
    });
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

// --- Reprise (Client Vehicle Trade-In / Buyout Valuation) Helpers ---

export const REPRISE_OTHER_BRAND_VALUE = '__autre__';
export const REPRISE_OTHER_MODEL_VALUE = '__autre__';

export const REPRISE_BODY_TYPE_OPTIONS = [
  'Citadine',
  'Berline',
  'Break',
  'SUV / 4x4',
  'Coupé / Cabriolet',
  'Monospace',
  'Utilitaire',
] as const;

export type RepriseBodyType = (typeof REPRISE_BODY_TYPE_OPTIONS)[number];

export const REPRISE_FUEL_OPTIONS = [
  'Diesel',
  'Essence',
  'Hybride',
  'Électrique',
  'GPL',
] as const;

export const REPRISE_TRANSMISSION_OPTIONS = [
  'Manuelle',
  'Automatique',
] as const;

export const REPRISE_TRANSMISSION_STEP_OPTIONS = [
  { value: 'Boîte de vitesses manuelle', label: 'Boîte de vitesses manuelle' },
  { value: 'Boîte de vitesses automatique', label: 'Boîte de vitesses automatique' },
] as const;

export const REPRISE_DOORS_OPTIONS = [
  '3 Portes',
  '5 Portes',
  '4 Portes',
  '2 Portes',
] as const;

export const REPRISE_SELL_TIMELINE_OPTIONS = [
  'Dès que possible',
  'Sous 1 mois',
  'Dans 1 à 3 mois',
  'Je souhaite juste une estimation',
] as const;

export const REPRISE_POPULAR_BRAND_NAMES = [
  'Peugeot',
  'Renault',
  'Citroën',
  'Dacia',
  'Volkswagen',
  'Audi',
  'BMW',
  'Mercedes-Benz',
  'Toyota',
  'Ford',
] as const;

export const REPRISE_POPULAR_BRAND_MODELS: Readonly<Record<string, readonly string[]>> = {
  Peugeot: ['108', '206', '207', '208', '308', '408', '508', '2008', '3008', '5008', 'Rifter', 'Partner', 'Expert', 'Boxer'],
  Renault: ['Twingo', 'Clio', 'Zoe', 'Mégane', 'Mégane E-Tech', 'Captur', 'Austral', 'Arkana', 'Kadjar', 'Scénic', 'Espace', 'Talisman', 'Kangoo', 'Trafic', 'Master'],
  Citroën: ['C1', 'C3', 'C3 Aircross', 'C4', 'C4 Cactus', 'C4 Picasso / SpaceTourer', 'C4 X', 'C5', 'C5 Aircross', 'C5 X', 'Berlingo', 'Jumpy', 'Jumper'],
  Dacia: ['Sandero', 'Sandero Stepway', 'Duster', 'Jogger', 'Spring', 'Logan', 'Lodgy', 'Dokker'],
  Volkswagen: ['Up!', 'Polo', 'Golf', 'T-Cross', 'T-Roc', 'Taigo', 'Tiguan', 'Touareg', 'Passat', 'Arteon', 'Touran', 'ID.3', 'ID.4', 'Caddy', 'Transporter'],
  Audi: ['A1', 'A3', 'A4', 'A5', 'A6', 'A7', 'Q2', 'Q3', 'Q5', 'Q7', 'Q8', 'e-tron / Q4 e-tron', 'TT'],
  BMW: ['Série 1', 'Série 2', 'Série 3', 'Série 4', 'Série 5', 'X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'i3', 'i4', 'iX1'],
  'Mercedes-Benz': ['Classe A', 'Classe B', 'Classe C', 'Classe E', 'CLA', 'CLS', 'GLA', 'GLB', 'GLC', 'GLE', 'EQA', 'EQB', 'Vito', 'Sprinter'],
  Toyota: ['Aygo', 'Aygo X', 'Yaris', 'Yaris Cross', 'Corolla', 'C-HR', 'RAV4', 'Prius', 'Camry', 'Highlander', 'Proace', 'Hilux'],
  Ford: ['Ka+', 'Fiesta', 'Focus', 'Puma', 'Kuga', 'EcoSport', 'Mondeo', 'Mustang Mach-E', 'S-Max', 'Galaxy', 'Tourneo', 'Transit', 'Ranger'],
  'Alfa Romeo': ['MiTo', 'Giulietta', 'Giulia', 'Stelvio', 'Tonale'],
  Cupra: ['Born', 'Leon', 'Formentor', 'Ateca'],
  'DS Automobiles': ['DS 3', 'DS 3 Crossback', 'DS 4', 'DS 5', 'DS 7', 'DS 9'],
  Fiat: ['500', '500X', '500L', '500e', 'Panda', 'Tipo', 'Punto', 'Doblo', 'Ducato'],
  Honda: ['Jazz', 'Civic', 'HR-V', 'CR-V', 'ZR-V', 'Honda e'],
  Hyundai: ['i10', 'i20', 'i30', 'Bayon', 'Kona', 'Tucson', 'Santa Fe', 'Ioniq', 'Ioniq 5', 'Ioniq 6'],
  Jeep: ['Avenger', 'Renegade', 'Compass', 'Cherokee', 'Grand Cherokee', 'Wrangler'],
  Kia: ['Picanto', 'Rio', 'Ceed', 'XCeed', 'Stonic', 'Niro', 'Sportage', 'Sorento', 'EV6'],
  'Land Rover': ['Defender', 'Discovery', 'Discovery Sport', 'Range Rover', 'Range Rover Evoque', 'Range Rover Sport', 'Range Rover Velar'],
  Lexus: ['CT', 'LBX', 'UX', 'NX', 'RX', 'IS', 'ES'],
  Mazda: ['Mazda2', 'Mazda3', 'Mazda6', 'CX-3', 'CX-30', 'CX-5', 'CX-60', 'MX-5', 'MX-30'],
  MG: ['MG3', 'MG4', 'MG5', 'ZS', 'HS', 'Marvel R'],
  Mini: ['Mini 3 Portes', 'Mini 5 Portes', 'Mini Cabrio', 'Clubman', 'Countryman', 'Aceman'],
  Mitsubishi: ['Space Star', 'ASX', 'Eclipse Cross', 'Outlander', 'L200'],
  Nissan: ['Micra', 'Note', 'Juke', 'Qashqai', 'X-Trail', 'Leaf', 'Ariya', 'Navara', 'NV200 / Townstar'],
  Opel: ['Corsa', 'Astra', 'Mokka', 'Crossland', 'Grandland', 'Insignia', 'Combo', 'Vivaro', 'Movano'],
  Porsche: ['911', '718 Boxster / Cayman', 'Macan', 'Cayenne', 'Panamera', 'Taycan'],
  Seat: ['Mii', 'Ibiza', 'Leon', 'Arona', 'Ateca', 'Tarraco'],
  Skoda: ['Fabia', 'Scala', 'Octavia', 'Superb', 'Kamiq', 'Karoq', 'Kodiaq', 'Enyaq'],
  Suzuki: ['Ignis', 'Swift', 'Baleno', 'Vitara', 'S-Cross', 'Jimny', 'Swace', 'Across'],
  Tesla: ['Model 3', 'Model Y', 'Model S', 'Model X'],
  Volvo: ['V40', 'V60', 'V90', 'S60', 'S90', 'EX30', 'XC40', 'C40', 'XC60', 'XC90'],
};

export function getRepriseYearOptions(minYear = 1995, maxYear?: number): number[] {
  const endYear = typeof maxYear === 'number' ? maxYear : new Date().getFullYear();
  const years: number[] = [];
  for (let y = endYear; y >= minYear; y -= 1) {
    years.push(y);
  }
  return years;
}

export function getVisibleRepriseStepCount(state: {
  brand: string;
  model: string;
  year: string | number;
  bodyType: string;
  fuelType: string;
  transmission: string;
  doors: string;
}): 1 | 2 | 3 | 4 | 5 {
  const yearRaw = String(state.year ?? '').trim();
  const yearNum = Number(yearRaw);
  const step1Done =
    Boolean((state.brand || '').trim()) &&
    Boolean((state.model || '').trim()) &&
    Boolean(yearRaw) &&
    Number.isFinite(yearNum) &&
    yearNum >= 1950 &&
    yearNum <= 2100;
  if (!step1Done) return 1;

  if (!(state.bodyType || '').trim()) return 2;
  if (!(state.fuelType || '').trim()) return 3;
  if (!(state.transmission || '').trim() || !(state.doors || '').trim()) return 4;
  return 5;
}

export const REPRISE_CONDITION_OPTIONS: ReadonlyArray<{
  value: RepriseCondition;
  label: string;
}> = [
  { value: 'excellent', label: 'Excellent état' },
  { value: 'bon', label: 'Bon état' },
  { value: 'moyen', label: 'État moyen' },
  { value: 'a_reviser', label: 'Frais à prévoir' },
];

export const REPRISE_PREFERRED_CONTACT_OPTIONS: ReadonlyArray<{
  value: ReprisePreferredContact;
  label: string;
}> = [
  { value: 'phone', label: 'Téléphone' },
  { value: 'email', label: 'Email' },
  { value: 'whatsapp', label: 'WhatsApp' },
];

export const REPRISE_STATUS_OPTIONS: readonly RepriseRequestStatus[] = [
  'new',
  'waiting_call',
  'contacted',
  'thinking',
  'bought',
  'not_interested',
  'client_refused',
];

export const REPRISE_MANUAL_STATUS_OPTIONS: readonly RepriseRequestStatus[] = [
  'waiting_call',
  'contacted',
  'thinking',
  'bought',
  'not_interested',
  'client_refused',
];

export type RepriseStatusFilterGroup = 'all' | 'waiting' | 'in_progress' | 'closed';

export function getRepriseStatusFilterGroup(
  status: RepriseRequestStatus
): Exclude<RepriseStatusFilterGroup, 'all'> {
  if (status === 'new' || status === 'waiting_call') {
    return 'waiting';
  }
  if (status === 'contacted' || status === 'thinking' || status === 'quoted') {
    return 'in_progress';
  }
  return 'closed';
}

export function matchesRepriseStatusFilter(
  status: RepriseRequestStatus,
  filter: RepriseStatusFilterGroup
): boolean {
  if (filter === 'all') return true;
  return getRepriseStatusFilterGroup(status) === filter;
}

export function countUnprocessedRepriseRequests(
  requests: ReadonlyArray<Pick<RepriseRequest, 'status'>>
): number {
  return requests.filter(
    (item) => item.status === 'new' || item.status === 'waiting_call'
  ).length;
}

export function isGarageRepriseEnabled(
  garage: Pick<PublicGarageProfile, 'repriseEnabled'> | null | undefined
): boolean {
  return garage?.repriseEnabled !== false;
}

export function getRepriseConditionLabel(condition: RepriseCondition): string {
  return (
    REPRISE_CONDITION_OPTIONS.find((item) => item.value === condition)?.label ||
    'Bon état'
  );
}

export function getReprisePreferredContactLabel(
  preferredContact: ReprisePreferredContact
): string {
  return (
    REPRISE_PREFERRED_CONTACT_OPTIONS.find((item) => item.value === preferredContact)
      ?.label || 'Téléphone'
  );
}

export const MAX_REPRISE_PHOTOS = 5;
export const MAX_REPRISE_PHOTO_BYTES = 10 * 1024 * 1024;
export const MAX_REPRISE_PHOTO_URL_LENGTH = 2000;
const LOCAL_RASTER_DATA_URL_REGEX = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const MAX_LOCAL_REPRISE_DATA_URL_LENGTH = 180_000;
const ALLOWED_REPRISE_IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|heic|heif)$/i;

export function isAllowedRepriseImageFile(
  file: Pick<File, 'type' | 'size'> & { name?: string }
): boolean {
  const mime = (file.type || '').toLowerCase();
  const hasAllowedMime = mime.startsWith('image/') && mime !== 'image/svg+xml';
  const hasAllowedExt = !mime && ALLOWED_REPRISE_IMAGE_EXT_REGEX.test(file.name || '');
  if (!hasAllowedMime && !hasAllowedExt) return false;
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_REPRISE_PHOTO_BYTES) {
    return false;
  }
  return true;
}

export function sanitizeReprisePhotoUrls(
  raw: unknown,
  options?: { allowLocalDataUrls?: boolean }
): string[] {
  if (!Array.isArray(raw)) return [];
  const allowLocal = Boolean(options?.allowLocalDataUrls);
  const seen = new Set<string>();
  const cleaned: string[] = [];

  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;

    const isHttpUrl =
      /^https?:\/\/.+/i.test(trimmed) && trimmed.length <= MAX_REPRISE_PHOTO_URL_LENGTH;
    const isSafeLocalDataUrl =
      allowLocal &&
      trimmed.length <= MAX_LOCAL_REPRISE_DATA_URL_LENGTH &&
      LOCAL_RASTER_DATA_URL_REGEX.test(trimmed);

    if (!isHttpUrl && !isSafeLocalDataUrl) continue;
    seen.add(trimmed);
    cleaned.push(trimmed);
    if (cleaned.length >= MAX_REPRISE_PHOTOS) break;
  }

  return cleaned;
}

export interface RepriseRequestInput {
  licensePlate?: string;
  brand: string;
  model: string;
  year: number | string;
  bodyType?: string;
  mileage: number | string;
  fuelType: string;
  transmission: string;
  doors?: string;
  version?: string;
  condition: RepriseCondition | string;
  sellTimeline?: string;
  notes?: string;
  photoUrls?: string[];
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  preferredContact: ReprisePreferredContact | string;
}

export interface RepriseValidationErrors {
  licensePlate?: boolean;
  brand?: boolean;
  model?: boolean;
  year?: boolean;
  mileage?: boolean;
  fuelType?: boolean;
  transmission?: boolean;
  condition?: boolean;
  clientName?: boolean;
  clientPhone?: boolean;
  clientEmail?: boolean;
  preferredContact?: boolean;
}

export function validateRepriseRequestInput(
  input: RepriseRequestInput
): RepriseValidationErrors {
  const errors: RepriseValidationErrors = {};
  const currentYear = new Date().getFullYear() + 1;

  const plateTrimmed = (input.licensePlate || '').trim();
  const plateAlphaNumCount = plateTrimmed.replace(/[^a-zA-Z0-9]/g, '').length;
  if (!plateTrimmed || plateTrimmed.length < 2 || plateTrimmed.length > 24 || plateAlphaNumCount < 2) {
    errors.licensePlate = true;
  }

  if (!(input.brand || '').trim()) errors.brand = true;
  if (!(input.model || '').trim()) errors.model = true;

  const yearRaw = String(input.year ?? '').trim();
  const yearNum = Number(yearRaw);
  if (!yearRaw || !Number.isFinite(yearNum) || yearNum < 1950 || yearNum > currentYear) {
    errors.year = true;
  }

  const mileageRaw = String(input.mileage ?? '').trim();
  const mileageNum = Number(mileageRaw);
  if (
    !mileageRaw ||
    !Number.isFinite(mileageNum) ||
    mileageNum < 0 ||
    mileageNum > 2_000_000
  ) {
    errors.mileage = true;
  }

  if (!(input.fuelType || '').trim()) errors.fuelType = true;
  if (!(input.transmission || '').trim()) errors.transmission = true;

  if (
    !['excellent', 'bon', 'moyen', 'a_reviser'].includes(
      String(input.condition || '').trim()
    )
  ) {
    errors.condition = true;
  }

  if (!(input.clientName || '').trim()) errors.clientName = true;

  const phoneDigits = (input.clientPhone || '').replace(/\D/g, '');
  if (!(input.clientPhone || '').trim() || phoneDigits.length < 6) {
    errors.clientPhone = true;
  }

  const preferred = String(input.preferredContact || '').trim();
  if (!['phone', 'email', 'whatsapp'].includes(preferred)) {
    errors.preferredContact = true;
  }

  const emailTrimmed = (input.clientEmail || '').trim();
  if (
    (emailTrimmed && (!SIMPLE_EMAIL_REGEX.test(emailTrimmed) || emailTrimmed.length > 160)) ||
    (preferred === 'email' && (!emailTrimmed || !SIMPLE_EMAIL_REGEX.test(emailTrimmed)))
  ) {
    errors.clientEmail = true;
  }

  return errors;
}

export function buildRepriseRequestPayload(params: {
  id: string;
  garage: Pick<PublicGarageProfile, 'garageId' | 'slug' | 'ownerId'>;
  input: RepriseRequestInput;
  createdAt?: string;
  allowLocalPhotoDataUrls?: boolean;
}): RepriseRequest {
  const { id, garage, input } = params;
  const safeId = SAFE_ID_REGEX.test(id.trim()) ? id.trim() : `reprise_${Date.now()}`;
  const cleanPlate = (input.licensePlate || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .slice(0, 24);
  const cleanBodyType = (input.bodyType || '').trim().slice(0, 60);
  const cleanDoors = (input.doors || '').trim().slice(0, 24);
  const cleanVersion = (input.version || '').trim().slice(0, 120);
  const cleanSellTimeline = (input.sellTimeline || '').trim().slice(0, 80);
  const cleanNotes = (input.notes || '').trim().slice(0, 2000);
  const cleanPhotoUrls = sanitizeReprisePhotoUrls(input.photoUrls, {
    allowLocalDataUrls: params.allowLocalPhotoDataUrls,
  });
  const cleanEmail = (input.clientEmail || '').trim().slice(0, 160);
  const condition: RepriseCondition = ['excellent', 'bon', 'moyen', 'a_reviser'].includes(
    String(input.condition)
  )
    ? (input.condition as RepriseCondition)
    : 'bon';
  const preferredContact: ReprisePreferredContact = ['phone', 'email', 'whatsapp'].includes(
    String(input.preferredContact)
  )
    ? (input.preferredContact as ReprisePreferredContact)
    : 'phone';
  const ownerId = (garage.ownerId || '').trim().slice(0, 128);

  return {
    id: safeId,
    garageId: String(garage.garageId).trim().slice(0, 128),
    garageSlug: slugifyGarageSlug(garage.slug),
    ...(ownerId ? { ownerId } : {}),
    licensePlate: cleanPlate,
    brand: String(input.brand || '').trim().slice(0, 80),
    model: String(input.model || '').trim().slice(0, 80),
    year: Math.min(
      new Date().getFullYear() + 1,
      Math.max(1950, Math.round(Number(input.year) || new Date().getFullYear()))
    ),
    ...(cleanBodyType ? { bodyType: cleanBodyType } : {}),
    mileage: Math.max(0, Math.min(2_000_000, Math.round(Number(input.mileage) || 0))),
    fuelType: String(input.fuelType || '').trim().slice(0, 60),
    transmission: String(input.transmission || '').trim().slice(0, 60),
    ...(cleanDoors ? { doors: cleanDoors } : {}),
    ...(cleanVersion ? { version: cleanVersion } : {}),
    condition,
    ...(cleanSellTimeline ? { sellTimeline: cleanSellTimeline } : {}),
    ...(cleanNotes ? { notes: cleanNotes } : {}),
    ...(cleanPhotoUrls.length > 0 ? { photoUrls: cleanPhotoUrls } : {}),
    clientName: String(input.clientName || '').trim().slice(0, 120),
    clientPhone: String(input.clientPhone || '').trim().slice(0, 40),
    ...(cleanEmail ? { clientEmail: cleanEmail } : {}),
    preferredContact,
    status: 'new',
    createdAt: params.createdAt || new Date().toISOString(),
  };
}

export function buildRepriseGarageNotificationMailtoUrl(
  garageEmail: string | undefined,
  request: RepriseRequest
): string | null {
  const email = (garageEmail || '').trim();
  if (!email || !SIMPLE_EMAIL_REGEX.test(email)) return null;

  const subject = `Nouvelle demande de reprise — ${request.brand} ${request.model} (${request.year})`;
  const lines = [
    'Bonjour,',
    '',
    'Une nouvelle demande d’estimation de reprise a été déposée sur votre site :',
    '',
    `Véhicule : ${request.brand} ${request.model} (${request.year})`,
    `Immatriculation : ${(request.licensePlate || '').trim() || 'Non renseignée'}`,
    ...(request.version ? [`Version / Finition : ${request.version}`] : []),
    ...(request.bodyType ? [`Carrosserie : ${request.bodyType}`] : []),
    `Kilométrage : ${request.mileage.toLocaleString('fr-FR')} km`,
    `Énergie : ${request.fuelType}`,
    `Boîte de vitesses : ${request.transmission}`,
    ...(request.doors ? [`Portières : ${request.doors}`] : []),
    `État général : ${getRepriseConditionLabel(request.condition)}`,
    ...(request.sellTimeline ? [`Délai de vente souhaité : ${request.sellTimeline}`] : []),
    ...(request.notes ? [`Informations complémentaires : ${request.notes}`] : []),
    '',
    'Coordonnées du client :',
    `Nom : ${request.clientName}`,
    `Téléphone : ${request.clientPhone}`,
    ...(request.clientEmail ? [`Email : ${request.clientEmail}`] : []),
    `Moyen de contact souhaité : ${getReprisePreferredContactLabel(request.preferredContact)}`,
  ];

  return `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
    lines.join('\n')
  )}`;
}

function formatRepriseOfferSentence(request: RepriseRequest): string {
  const hasOffer =
    typeof request.offeredPrice === 'number' &&
    Number.isFinite(request.offeredPrice) &&
    request.offeredPrice > 0;
  if (hasOffer) {
    const formattedPrice = Math.round(request.offeredPrice!).toLocaleString('fr-FR');
    return `Nous avons le plaisir de vous proposer une estimation de reprise de ${formattedPrice} € pour votre ${request.brand} ${request.model} (${request.year}, ${request.mileage.toLocaleString('fr-FR')} km), sous réserve d'inspection physique en atelier.`;
  }
  return `Nous avons bien reçu votre demande de reprise concernant votre ${request.brand} ${request.model} (${request.year}, ${request.mileage.toLocaleString('fr-FR')} km) et souhaitons échanger avec vous afin d'affiner notre estimation.`;
}

export function buildRepriseClientReplyMailtoUrl(
  request: RepriseRequest,
  garageTitle?: string
): string | null {
  const clientEmail = (request.clientEmail || '').trim();
  if (!clientEmail || !SIMPLE_EMAIL_REGEX.test(clientEmail)) return null;

  const cleanTitle = (garageTitle || '').trim() || 'Votre garage';
  const subject = `Estimation de reprise — ${request.brand} ${request.model} (${request.year})`;
  const body = [
    `Bonjour ${request.clientName},`,
    '',
    formatRepriseOfferSentence(request),
    '',
    'Restant à votre disposition pour convenir d’un rendez-vous,',
    `L’équipe ${cleanTitle}`,
  ].join('\n');

  return `mailto:${clientEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
    body
  )}`;
}

export function buildRepriseClientWhatsappUrl(
  request: RepriseRequest,
  garageTitle?: string
): string | null {
  const baseHref = normalizeWhatsappHref(request.clientPhone);
  if (!baseHref) return null;

  const cleanTitle = (garageTitle || '').trim() || 'votre garage';
  const message = [
    `Bonjour ${request.clientName},`,
    `Suite à votre demande sur le site de ${cleanTitle} :`,
    formatRepriseOfferSentence(request),
  ].join(' ');

  return `${baseHref}?text=${encodeURIComponent(message)}`;
}

function areWeeklySchedulesEqual(a?: WeeklySchedule, b?: WeeklySchedule): boolean {
  const normA = sanitizeWeeklySchedule(a);
  const normB = sanitizeWeeklySchedule(b);
  if (!normA && !normB) return true;
  if (!normA || !normB) return false;
  for (const dayKey of WEEKDAY_KEYS) {
    const da = normA[dayKey];
    const db = normB[dayKey];
    if (
      da.isOpen !== db.isOpen ||
      da.openTime !== db.openTime ||
      da.closeTime !== db.closeTime ||
      Boolean(da.hasLunchBreak) !== Boolean(db.hasLunchBreak) ||
      (da.lunchStart || '') !== (db.lunchStart || '') ||
      (da.lunchEnd || '') !== (db.lunchEnd || '')
    ) {
      return false;
    }
  }
  return true;
}

export function areShowroomSettingsEqual(
  a?: PublicShowroomSettings | null,
  b?: PublicShowroomSettings | null
): boolean {
  if (!a || !b) return false;
  if (
    Boolean(a.enabled) !== Boolean(b.enabled) ||
    Boolean(a.showInGlobalMarketplace) !== Boolean(b.showInGlobalMarketplace) ||
    (a.repriseEnabled ?? true) !== (b.repriseEnabled ?? true) ||
    slugifyGarageSlug(a.slug) !== slugifyGarageSlug(b.slug) ||
    (a.title || '').trim() !== (b.title || '').trim() ||
    (a.tagline || '').trim() !== (b.tagline || '').trim() ||
    (a.description || '').trim() !== (b.description || '').trim() ||
    (a.aboutText || '').trim() !== (b.aboutText || '').trim() ||
    sanitizePublicBannerUrl(a.bannerImageUrl) !== sanitizePublicBannerUrl(b.bannerImageUrl) ||
    (a.streetAddress || '').trim() !== (b.streetAddress || '').trim() ||
    (a.showroomAddress || '').trim() !== (b.showroomAddress || '').trim() ||
    (a.legalName || '').trim() !== (b.legalName || '').trim() ||
    (a.legalAddress || '').trim() !== (b.legalAddress || '').trim() ||
    (a.city || '').trim() !== (b.city || '').trim() ||
    (a.postalCode || '').trim() !== (b.postalCode || '').trim() ||
    (a.phone || '').trim() !== (b.phone || '').trim() ||
    (a.whatsapp || '').trim() !== (b.whatsapp || '').trim() ||
    (a.email || '').trim() !== (b.email || '').trim() ||
    (a.openingHours || '').trim() !== (b.openingHours || '').trim() ||
    (a.siret || '').trim() !== (b.siret || '').trim() ||
    (a.accentColor || '').trim() !== (b.accentColor || '').trim() ||
    (a.repriseEmail || '').trim() !== (b.repriseEmail || '').trim()
  ) {
    return false;
  }

  const servicesA = sanitizePublicGarageServices(a.services);
  const servicesB = sanitizePublicGarageServices(b.services);
  if (servicesA.length !== servicesB.length) return false;
  for (let i = 0; i < servicesA.length; i += 1) {
    if (servicesA[i] !== servicesB[i]) return false;
  }

  return areWeeklySchedulesEqual(a.weeklySchedule, b.weeklySchedule);
}

export function hasPublicListingGarageMetadataChanged(
  prev?: Partial<PublicGarageProfile> | null,
  next?: Partial<PublicGarageProfile> | null
): boolean {
  if (!prev || !next) return true;
  return (
    (prev.slug || '') !== (next.slug || '') ||
    Boolean(prev.enabled) !== Boolean(next.enabled) ||
    Boolean(prev.showInGlobalMarketplace) !== Boolean(next.showInGlobalMarketplace) ||
    (prev.title || '') !== (next.title || '') ||
    (prev.city || '') !== (next.city || '') ||
    (prev.postalCode || '') !== (next.postalCode || '') ||
    (prev.phone || '') !== (next.phone || '') ||
    (prev.whatsapp || '') !== (next.whatsapp || '') ||
    (prev.email || '') !== (next.email || '') ||
    (prev.lat ?? null) !== (next.lat ?? null) ||
    (prev.lng ?? null) !== (next.lng ?? null)
  );
}

export function arePublicListingsEqualForSync(
  a?: Partial<PublicVehicleListing> | null,
  b?: Partial<PublicVehicleListing> | null
): boolean {
  if (!a || !b) return false;
  if (
    (a.id || '') !== (b.id || '') ||
    (a.source || 'inventory') !== (b.source || 'inventory') ||
    (a.garageId || '') !== (b.garageId || '') ||
    (a.garageSlug || '') !== (b.garageSlug || '') ||
    (a.garageTitle || '') !== (b.garageTitle || '') ||
    (a.garageCity || '') !== (b.garageCity || '') ||
    (a.garagePostalCode || '') !== (b.garagePostalCode || '') ||
    (a.garagePhone || '') !== (b.garagePhone || '') ||
    (a.garageWhatsapp || '') !== (b.garageWhatsapp || '') ||
    (a.garageEmail || '') !== (b.garageEmail || '') ||
    (a.lat ?? null) !== (b.lat ?? null) ||
    (a.lng ?? null) !== (b.lng ?? null) ||
    Boolean(a.showInGlobalMarketplace) !== Boolean(b.showInGlobalMarketplace) ||
    (a.vehicleId ?? null) !== (b.vehicleId ?? null) ||
    (a.brand || '') !== (b.brand || '') ||
    (a.model || '') !== (b.model || '') ||
    (a.commercialDesignation || '') !== (b.commercialDesignation || '') ||
    (a.versionConstructeur || '') !== (b.versionConstructeur || '') ||
    (a.finitionConstructeur || '') !== (b.finitionConstructeur || '') ||
    Number(a.year ?? 0) !== Number(b.year ?? 0) ||
    (a.firstRegistrationDate || '') !== (b.firstRegistrationDate || '') ||
    Number(a.mileage ?? 0) !== Number(b.mileage ?? 0) ||
    (a.fuelType || '') !== (b.fuelType || '') ||
    (a.transmission || '') !== (b.transmission || '') ||
    (a.bodyType || '') !== (b.bodyType || '') ||
    (a.doors ?? null) !== (b.doors ?? null) ||
    (a.seats ?? null) !== (b.seats ?? null) ||
    (a.fiscalPowerCv ?? null) !== (b.fiscalPowerCv ?? null) ||
    (a.powerHp ?? null) !== (b.powerHp ?? null) ||
    (a.critAir ?? '') !== (b.critAir ?? '') ||
    (a.color || '') !== (b.color || '') ||
    (a.exteriorColor || '') !== (b.exteriorColor || '') ||
    (a.paintType || '') !== (b.paintType || '') ||
    (a.interiorColor || '') !== (b.interiorColor || '') ||
    (a.seatMaterial || '') !== (b.seatMaterial || '') ||
    (a.vehicleCondition || '') !== (b.vehicleCondition || '') ||
    (a.warrantyMonths ?? null) !== (b.warrantyMonths ?? null) ||
    Number(a.sellingPrice ?? 0) !== Number(b.sellingPrice ?? 0) ||
    (a.description || '') !== (b.description || '') ||
    (a.status || 'for_sale') !== (b.status || 'for_sale')
  ) {
    return false;
  }

  const arraysEqual = (arrA?: readonly string[], arrB?: readonly string[]) => {
    const listA = Array.isArray(arrA) ? arrA : [];
    const listB = Array.isArray(arrB) ? arrB : [];
    if (listA.length !== listB.length) return false;
    for (let i = 0; i < listA.length; i += 1) {
      if (listA[i] !== listB[i]) return false;
    }
    return true;
  };

  if (!arraysEqual(a.photos, b.photos)) return false;
  if (!arraysEqual(a.completedRepairs, b.completedRepairs)) return false;
  if (!arraysEqual(a.equipments, b.equipments)) return false;

  return true;
}

export function resolvePublicCardSubtitle(
  brand?: string,
  model?: string,
  commercialDesignation?: string
): string {
  const cleanSubtitle = (commercialDesignation || '').trim().replace(/\s+/g, ' ');
  if (!cleanSubtitle) return '';

  const normalize = (val: string) =>
    val
      .trim()
      .replace(/\s+/g, ' ')
      .toLowerCase();

  const normSub = normalize(cleanSubtitle);
  const normBrand = normalize(brand || '');
  const normModel = normalize(model || '');
  const normTitle = normalize(`${brand || ''} ${model || ''}`);

  if (
    normSub === normModel ||
    normSub === normBrand ||
    (normTitle && normTitle.includes(normSub))
  ) {
    return '';
  }

  return cleanSubtitle;
}

export function countActiveMarketplaceFilters(filters: {
  brandsCount?: number;
  modelsCount?: number;
  hasLocation?: boolean;
  minPrice?: string;
  maxPrice?: string;
  minYear?: string;
  maxYear?: string;
  minMileage?: string;
  maxMileage?: string;
  fuelsCount?: number;
  transmissionsCount?: number;
}): number {
  let count = 0;
  if ((filters.brandsCount || 0) > 0) count += 1;
  if ((filters.modelsCount || 0) > 0) count += 1;
  if (filters.hasLocation) count += 1;
  if (Boolean(filters.minPrice?.trim() || filters.maxPrice?.trim())) count += 1;
  if (Boolean(filters.minYear?.trim() || filters.maxYear?.trim())) count += 1;
  if (Boolean(filters.minMileage?.trim() || filters.maxMileage?.trim())) count += 1;
  if ((filters.fuelsCount || 0) > 0) count += 1;
  if ((filters.transmissionsCount || 0) > 0) count += 1;
  return count;
}

export function getCollapsibleFilterSlice<T>(
  items: readonly T[],
  options: {
    expanded: boolean;
    searchQuery?: string;
    limit?: number;
    isSelected?: (item: T) => boolean;
  }
): {
  visibleItems: T[];
  hiddenCount: number;
  isCollapsible: boolean;
} {
  const limit = Math.max(1, options.limit ?? 6);
  const hasSearch = Boolean(options.searchQuery?.trim());
  const isCollapsible = !hasSearch && items.length > limit;

  if (!isCollapsible || options.expanded) {
    return {
      visibleItems: [...items],
      hiddenCount: 0,
      isCollapsible,
    };
  }

  const isSelected = options.isSelected;
  let visibleItems: T[];
  if (isSelected) {
    const selected = items.filter((item) => isSelected(item));
    const unselected = items.filter((item) => !isSelected(item));
    visibleItems = [...selected, ...unselected].slice(
      0,
      Math.max(limit, selected.length)
    );
  } else {
    visibleItems = items.slice(0, limit);
  }

  const hiddenCount = Math.max(0, items.length - visibleItems.length);
  return {
    visibleItems,
    hiddenCount,
    isCollapsible: hiddenCount > 0 || options.expanded,
  };
}

export function wrapCarouselPhotoIndex(
  currentIndex: number,
  delta: number,
  total: number
): number {
  if (total <= 1) return 0;
  const safeCurrent = Number.isFinite(currentIndex) ? Math.trunc(currentIndex) : 0;
  const safeDelta = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  return (((safeCurrent + safeDelta) % total) + total) % total;
}

