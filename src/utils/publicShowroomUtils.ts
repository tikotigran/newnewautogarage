import {
  GarageSettings,
  PublicGarageProfile,
  PublicShowroomSettings,
  PublicVehicleListing,
  Vehicle,
} from '../types/garage';

export const PUBLIC_LISTING_ALLOWED_KEYS = [
  'garageId',
  'garageSlug',
  'garageTitle',
  'garageCity',
  'garagePostalCode',
  'garagePhone',
  'garageWhatsapp',
  'garageEmail',
  'showInGlobalMarketplace',
  'vehicleId',
  'brand',
  'model',
  'commercialDesignation',
  'year',
  'mileage',
  'fuelType',
  'transmission',
  'powerHp',
  'color',
  'sellingPrice',
  'description',
  'photos',
  'status',
  'updatedAt',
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
  | { kind: 'marketplace' }
  | null;

export type PublicListingSortOrder = 'newest' | 'price_asc' | 'price_desc' | 'mileage_asc' | 'year_desc';

export interface PublicListingFilters {
  search?: string;
  brand?: string;
  cityOrDept?: string;
  fuelType?: string;
  transmission?: string;
  minPrice?: number | null;
  maxPrice?: number | null;
  minYear?: number | null;
}

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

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

export function parsePublicRoute(pathname?: string, search?: string): PublicRouteMatch {
  const resolvedPath =
    pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  const resolvedSearch =
    search ?? (typeof window !== 'undefined' ? window.location.search : '');

  const normalizedPath = resolvedPath.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(resolvedSearch);

  if (normalizedPath === '/catalogue' || normalizedPath === '/marketplace') {
    return { kind: 'marketplace' };
  }
  const viewParam = params.get('view') || params.get('mode');
  if (viewParam === 'catalogue' || viewParam === 'marketplace') {
    return { kind: 'marketplace' };
  }

  const showroomParam = params.get('showroom');
  if (showroomParam) {
    const cleaned = slugifyGarageSlug(showroomParam);
    if (isValidPublicSlug(cleaned)) {
      return { kind: 'showroom', slug: cleaned };
    }
  }

  const vMatch = normalizedPath.match(/^\/v\/([^/]+)$/);
  if (vMatch && vMatch[1]) {
    let decoded = vMatch[1];
    try {
      decoded = decodeURIComponent(decoded);
    } catch {
      // keep raw
    }
    const cleaned = slugifyGarageSlug(decoded);
    return { kind: 'showroom', slug: cleaned || decoded.toLowerCase() };
  }

  return null;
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
  updatedAt?: string;
}): PublicGarageProfile {
  const slug = slugifyGarageSlug(params.showroom.slug);
  const title = (params.showroom.title || 'Garage').trim().slice(0, 120);
  const logoUrl =
    typeof params.logoUrl === 'string' && params.logoUrl.trim().length <= 420_000
      ? params.logoUrl.trim()
      : '';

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

export function buildPublicListingPayload(params: {
  vehicle: Vehicle;
  garage: PublicGarageProfile;
  updatedAt?: string;
}): PublicVehicleListing {
  const { vehicle, garage } = params;
  const sellingPrice = Math.max(0, Math.round((Number(vehicle.targetSalePrice) || 0) * 100) / 100);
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

  const rawPowerHp = Number(vehicle.powerHp);
  const powerHp = Number.isFinite(rawPowerHp) && rawPowerHp > 0 ? Math.min(5000, Math.round(rawPowerHp)) : undefined;

  const listing: PublicVehicleListing = {
    garageId: String(garage.garageId).trim().slice(0, 128),
    garageSlug: slugifyGarageSlug(garage.slug),
    garageTitle: String(garage.title || 'Garage').trim().slice(0, 120),
    garageCity: (garage.city || '').trim().slice(0, 100),
    garagePostalCode: (garage.postalCode || '').trim().slice(0, 20),
    garagePhone: (garage.phone || '').trim().slice(0, 40),
    garageWhatsapp: (garage.whatsapp || '').trim().slice(0, 40),
    garageEmail: (garage.email || '').trim().slice(0, 160),
    showInGlobalMarketplace: Boolean(garage.enabled && garage.showInGlobalMarketplace),
    vehicleId: String(vehicle.id).trim().slice(0, 128),
    brand: String(vehicle.make || '').trim().slice(0, 80),
    model: String(vehicle.model || '').trim().slice(0, 80),
    commercialDesignation,
    year: Math.min(2100, Math.max(1900, Math.round(Number(vehicle.year) || new Date().getFullYear()))),
    mileage: Math.max(0, Math.round(Number(vehicle.mileage) || 0)),
    fuelType: String(vehicle.fuelType || '').trim().slice(0, 60),
    transmission: String(vehicle.gearbox || '').trim().slice(0, 60),
    ...(powerHp !== undefined ? { powerHp } : {}),
    color: String(vehicle.color || '').trim().slice(0, 60),
    sellingPrice,
    description: String(vehicle.publicDescription || '').trim().slice(0, 3000),
    photos: sanitizePublicPhotos(vehicle.photos),
    status: safeStatus,
    updatedAt: params.updatedAt || new Date().toISOString(),
  };

  return listing;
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
  const fuelFilter = (filters.fuelType || '').trim().toLowerCase();
  const txFilter = (filters.transmission || '').trim().toLowerCase();
  const minPrice = filters.minPrice != null && filters.minPrice > 0 ? filters.minPrice : null;
  const maxPrice = filters.maxPrice != null && filters.maxPrice > 0 ? filters.maxPrice : null;
  const minYear = filters.minYear != null && filters.minYear > 1900 ? filters.minYear : null;

  return listings.filter((item) => {
    if (searchTerm) {
      const hay = `${item.brand} ${item.model} ${item.commercialDesignation || ''} ${item.garageTitle} ${item.garageCity || ''} ${item.description || ''}`.toLowerCase();
      if (!hay.includes(searchTerm)) return false;
    }
    if (brandFilter && brandFilter !== 'all' && item.brand.toLowerCase() !== brandFilter) {
      return false;
    }
    if (cityOrDept) {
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
    if (minPrice !== null && item.sellingPrice < minPrice) {
      return false;
    }
    if (maxPrice !== null && item.sellingPrice > maxPrice) {
      return false;
    }
    if (minYear !== null && item.year < minYear) {
      return false;
    }
    return true;
  });
}

export function sortPublicListings(
  listings: PublicVehicleListing[],
  sortBy: PublicListingSortOrder
): PublicVehicleListing[] {
  const copy = [...listings];
  switch (sortBy) {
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
