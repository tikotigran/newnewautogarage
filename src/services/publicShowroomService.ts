import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, handleFirestoreError, OperationType, storage } from './firebase';
import {
  compressImageFileToDataUrl,
  compressReprisePhotoDataUrl,
} from '../utils/documentFileHelpers';
import {
  GarageSettings,
  PublicGarageProfile,
  PublicInquiryRecord,
  PublicVehicleListing,
  RepriseRequest,
  RepriseRequestStatus,
  Vehicle,
} from '../types/garage';
import {
  arePublicListingsEqualForSync,
  buildPublicGaragePayload,
  buildPublicInquiryPayload,
  buildPublicListingPayload,
  buildRepriseRequestPayload,
  buildStandalonePublicListingPayload,
  extractPublicListingSpecs,
  getPublicListingId,
  hasPublicListingGarageMetadataChanged,
  isValidPublicSlug,
  PublicInquiryInput,
  RepriseRequestInput,
  resolveShowroomSettingsFromGarage,
  sanitizePublicPhotos,
  shouldVehicleBePublished,
  slugifyGarageSlug,
  StandaloneListingInput,
  stripCoordinatesFromPayload,
  validatePublicInquiryInput,
  validateRepriseRequestInput,
  validateStandaloneListingInput,
} from '../utils/publicShowroomUtils';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';
import { geocodeFrenchAddress, geocodeFrenchLocation, isValidCoordinates } from '../utils/geoUtils';

export const LOCAL_PUBLIC_GARAGES_KEY = 'autogarage_public_garages_store';
export const LOCAL_PUBLIC_LISTINGS_KEY = 'autogarage_public_listings_store';
export const LOCAL_PUBLIC_INQUIRIES_KEY = 'autogarage_public_inquiries_store';
export const LOCAL_REPRISE_REQUESTS_KEY = 'autogarage_reprise_requests_store';

function withPublicReadTimeout<T>(promise: Promise<T>, ms = 10000): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('firestore_read_timeout'));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function isUnownedOrPlaceholderOwnerId(ownerId?: unknown): boolean {
  if (typeof ownerId !== 'string') return true;
  const clean = ownerId.trim();
  return (
    !clean ||
    clean === 'garage_pro_dealer' ||
    clean === 'demo_owner' ||
    clean === 'demo_owner_2'
  );
}

function resolveAuthoritativeOwnerId(explicitOwnerId?: string | null): string {
  const authUid = auth.currentUser?.uid;
  const clean = (explicitOwnerId || '').trim();
  if (authUid && isUnownedOrPlaceholderOwnerId(clean)) {
    return authUid;
  }
  return clean || authUid || 'garage_pro_dealer';
}

function isPermissionDeniedFirestoreError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = String((err as { code?: unknown }).code || '').toLowerCase();
  const msg = String((err as { message?: unknown }).message || '').toLowerCase();
  return (
    code === 'permission-denied' ||
    code === 'firestore/permission-denied' ||
    msg.includes('missing or insufficient permissions') ||
    msg.includes('permission-denied')
  );
}

async function setDocWithGeoFallback<T extends object>(
  ref: ReturnType<typeof doc>,
  payload: T,
  options?: { merge?: boolean }
): Promise<void> {
  const cleanPayload = stripUndefined(payload);
  try {
    if (options?.merge) {
      await setDoc(ref, cleanPayload, { merge: true });
    } else {
      await setDoc(ref, cleanPayload);
    }
  } catch (err) {
    const record = cleanPayload as { lat?: unknown; lng?: unknown };
    const hasCoords = record.lat !== undefined || record.lng !== undefined;
    if (hasCoords && isPermissionDeniedFirestoreError(err)) {
      const stripped = stripUndefined(stripCoordinatesFromPayload(cleanPayload));
      if (options?.merge) {
        await setDoc(ref, stripped, { merge: true });
      } else {
        await setDoc(ref, stripped);
      }
      return;
    }
    throw err;
  }
}

async function upsertPublicGarageDoc(
  garageRef: ReturnType<typeof doc>,
  garageProfile: PublicGarageProfile,
  passedOwnerId?: string | null
): Promise<PublicGarageProfile> {
  const currentUid = auth.currentUser?.uid;
  if (!currentUid) return garageProfile;

  const isActingAsOwner =
    !passedOwnerId ||
    isUnownedOrPlaceholderOwnerId(passedOwnerId) ||
    passedOwnerId === currentUid;

  // If acting as an employee on an owner-owned showroom, avoid overwriting ownerId on public_garages/{slug}
  if (!isActingAsOwner) {
    return garageProfile;
  }

  const cleanData = stripUndefined({
    ...garageProfile,
    showroomAddress: garageProfile.showroomAddress || '',
    address: garageProfile.showroomAddress || '',
    ownerId: currentUid,
  });

  try {
    await setDocWithGeoFallback(garageRef, cleanData, { merge: true });
    return cleanData;
  } catch (err) {
    if (isPermissionDeniedFirestoreError(err)) {
      throw new Error(
        'Ce lien de vitrine (/v/' + garageProfile.slug + ') appartient déjà à un autre garage.'
      );
    }
    throw err;
  }
}

function sanitizePublicListingForWrite(
  raw: PublicVehicleListing,
  profile: PublicGarageProfile
): PublicVehicleListing {
  const isStandalone = raw.source === 'standalone' || raw.vehicleId === null;
  const safeId = (raw.id || raw.vehicleId || '').trim();
  const rawPrice = Number(raw.sellingPrice);
  const rawMileage = Number(raw.mileage);
  const rawYear = Number(raw.year);
  const safeStatus =
    typeof raw.status === 'string' && raw.status !== 'sold' && /^[a-zA-Z0-9_-]+$/.test(raw.status)
      ? raw.status.slice(0, 64)
      : 'for_sale';
  const resolvedExteriorColor = String(raw.exteriorColor || raw.color || '').trim().slice(0, 60);
  const specs = extractPublicListingSpecs({
    versionConstructeur: raw.versionConstructeur || raw.commercialDesignation || '',
    finitionConstructeur: raw.finitionConstructeur || '',
    firstRegistrationDate: raw.firstRegistrationDate || '',
    bodyType: raw.bodyType || '',
    doors: raw.doors,
    seats: raw.seats,
    fiscalPowerCv: raw.fiscalPowerCv,
    powerHp: raw.powerHp,
    critAir: raw.critAir,
    exteriorColor: resolvedExteriorColor,
    paintType: raw.paintType,
    interiorColor: raw.interiorColor,
    seatMaterial: raw.seatMaterial,
    vehicleCondition: raw.vehicleCondition,
    completedRepairs: raw.completedRepairs,
    equipments: raw.equipments,
    warrantyMonths: raw.warrantyMonths,
  });

  const hasProfileCoords = isValidCoordinates(profile.lat, profile.lng);
  const hasRawCoords = isValidCoordinates(raw.lat, raw.lng);
  const resolvedLat = hasProfileCoords
    ? Number(profile.lat)
    : hasRawCoords
      ? Number(raw.lat)
      : undefined;
  const resolvedLng = hasProfileCoords
    ? Number(profile.lng)
    : hasRawCoords
      ? Number(raw.lng)
      : undefined;

  return stripUndefined({
    id: safeId,
    source: isStandalone ? 'standalone' : 'inventory',
    garageId: profile.garageId,
    garageSlug: profile.slug,
    garageTitle: profile.title || 'Garage',
    garageCity: profile.city || '',
    garagePostalCode: profile.postalCode || '',
    garagePhone: profile.phone || '',
    garageWhatsapp: profile.whatsapp || '',
    garageEmail: profile.email || '',
    ...(isValidCoordinates(resolvedLat, resolvedLng)
      ? { lat: resolvedLat, lng: resolvedLng }
      : {}),
    showInGlobalMarketplace: isStandalone
      ? Boolean(profile.enabled && raw.showInGlobalMarketplace)
      : Boolean(profile.enabled && profile.showInGlobalMarketplace),
    vehicleId: isStandalone ? null : (raw.vehicleId || safeId),
    brand: String(raw.brand || '').trim().slice(0, 80) || 'Véhicule',
    model: String(raw.model || '').trim().slice(0, 80) || 'Modèle',
    commercialDesignation: String(raw.commercialDesignation || raw.versionConstructeur || '').trim().slice(0, 120),
    year:
      Number.isFinite(rawYear) && rawYear >= 1900 && rawYear <= 2100
        ? Math.round(rawYear)
        : new Date().getFullYear(),
    mileage: Number.isFinite(rawMileage) && rawMileage >= 0 ? Math.round(rawMileage) : 0,
    fuelType: String(raw.fuelType || '').trim().slice(0, 60),
    transmission: String(raw.transmission || '').trim().slice(0, 60),
    ...specs,
    color: resolvedExteriorColor,
    sellingPrice:
      Number.isFinite(rawPrice) && rawPrice >= 0 ? Math.round(rawPrice * 100) / 100 : 0,
    description: String(raw.description || '').trim().slice(0, 3000),
    photos: sanitizePublicPhotos(raw.photos),
    status: safeStatus,
    updatedAt: profile.updatedAt,
  });
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value
      .filter((item) => item !== undefined)
      .map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function readLocalGaragesMap(): Record<string, PublicGarageProfile> {
  try {
    const raw = localStorage.getItem(LOCAL_PUBLIC_GARAGES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, PublicGarageProfile>) : {};
  } catch {
    return {};
  }
}

function writeLocalGaragesMap(
  map: Record<string, PublicGarageProfile>,
  options?: { silent?: boolean }
): void {
  try {
    localStorage.setItem(LOCAL_PUBLIC_GARAGES_KEY, JSON.stringify(map));
    if (!options?.silent) {
      window.dispatchEvent(new Event('autogarage_public_showroom_updated'));
    }
  } catch {
    // ignore storage quota
  }
}

function readLocalListingsMap(): Record<string, PublicVehicleListing> {
  try {
    const raw = localStorage.getItem(LOCAL_PUBLIC_LISTINGS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, PublicVehicleListing>) : {};
  } catch {
    return {};
  }
}

function writeLocalListingsMap(
  map: Record<string, PublicVehicleListing>,
  options?: { silent?: boolean }
): void {
  try {
    localStorage.setItem(LOCAL_PUBLIC_LISTINGS_KEY, JSON.stringify(map));
    if (!options?.silent) {
      window.dispatchEvent(new Event('autogarage_public_showroom_updated'));
    }
  } catch {
    // ignore storage quota
  }
}

const DEMO_PUBLIC_GARAGE: PublicGarageProfile = {
  garageId: 'garage_demo_lyon',
  ownerId: 'demo_owner',
  slug: 'garage-demo',
  enabled: true,
  showInGlobalMarketplace: true,
  title: 'Garage Prestige Lyon',
  tagline: "Achat, vente et reprise de véhicules d'occasion révisés et garantis à Lyon",
  description:
    'Sélection contrôlée de véhicules d’occasion révisés, garantis et prêts à prendre la route. Reprise, carte grise et livraison France entière.',
  aboutText:
    "Installé à Lyon 7e depuis plus de 12 ans, Garage Prestige Lyon sélectionne des véhicules d'occasion rigoureusement inspectés sur plus de 100 points de contrôle. Chaque véhicule bénéficie d'un historique vérifié, d'une révision mécanique complète avant la remise des clés et d'une garantie contractuelle extensible jusqu'à 24 mois.",
  bannerImageUrl:
    'https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?auto=format&fit=crop&w=1600&q=80',
  streetAddress: '48 Avenue Jean Jaurès',
  city: 'Lyon',
  postalCode: '69007',
  phone: '+33 4 78 55 12 90',
  whatsapp: '+33 6 42 18 90 12',
  email: 'contact@garage-prestige-lyon.fr',
  openingHours: 'Lun - Ven : 09h00 - 19h00 | Sam : 09h30 - 18h00',
  siret: '842 910 331 00018',
  services: [
    'Véhicules révisés et contrôlés',
    'Garantie mécanique',
    'Reprise de votre véhicule',
    'Service Carte Grise',
    'Financement',
  ],
  logoUrl: '',
  accentColor: '#1E3A5F',
  lat: 45.733631,
  lng: 4.840586,
  updatedAt: '2026-12-01T10:00:00.000Z',
};

const DEMO_PUBLIC_GARAGE_PARIS: PublicGarageProfile = {
  garageId: 'garage_demo_paris',
  ownerId: 'demo_owner_2',
  slug: 'atelier-auto-paris',
  enabled: true,
  showInGlobalMarketplace: true,
  title: 'Atelier Auto Étoile',
  tagline: 'Spécialiste citadines et hybrides inspectées à Paris 17e',
  description:
    'Spécialiste citadines et hybrides inspectées sur 100 points de contrôle. Essai sur rendez-vous.',
  aboutText:
    'Notre atelier parisien vous accompagne pour trouver votre prochaine citadine ou hybride faiblement kilométrée avec dossier complet et formalités carte grise sur place.',
  streetAddress: '112 Avenue de Villiers',
  city: 'Paris',
  postalCode: '75017',
  phone: '+33 1 44 20 88 15',
  whatsapp: '+33 6 19 88 42 01',
  email: 'ventes@atelier-auto-etoile.fr',
  openingHours: 'Lun - Sam : 09h30 - 19h00',
  siret: '903 441 215 00024',
  services: [
    'Véhicules révisés et contrôlés',
    'Garantie mécanique',
    'Service Carte Grise',
  ],
  logoUrl: '',
  accentColor: '#0F766E',
  lat: 48.8846,
  lng: 2.3095,
  updatedAt: '2026-12-02T11:30:00.000Z',
};

const DEMO_PUBLIC_LISTINGS: PublicVehicleListing[] = [
  {
    id: 'demo_pub_peugeot_208',
    source: 'inventory',
    garageId: DEMO_PUBLIC_GARAGE.garageId,
    garageSlug: DEMO_PUBLIC_GARAGE.slug,
    garageTitle: DEMO_PUBLIC_GARAGE.title,
    garageCity: DEMO_PUBLIC_GARAGE.city,
    garagePostalCode: DEMO_PUBLIC_GARAGE.postalCode,
    garagePhone: DEMO_PUBLIC_GARAGE.phone,
    garageWhatsapp: DEMO_PUBLIC_GARAGE.whatsapp,
    garageEmail: DEMO_PUBLIC_GARAGE.email,
    lat: DEMO_PUBLIC_GARAGE.lat,
    lng: DEMO_PUBLIC_GARAGE.lng,
    showInGlobalMarketplace: true,
    vehicleId: 'demo_pub_peugeot_208',
    brand: 'Peugeot',
    model: '208',
    commercialDesignation: '1.2 PureTech 130ch GT Line EAT8',
    versionConstructeur: '208 1.2 PureTech 130ch S&S GT Line EAT8',
    finitionConstructeur: 'GT Line',
    year: 2021,
    firstRegistrationDate: '04/2021',
    mileage: 48500,
    fuelType: 'Essence',
    transmission: 'Automatique',
    bodyType: 'Citadine',
    doors: 5,
    seats: 5,
    fiscalPowerCv: 7,
    powerHp: 130,
    critAir: '1',
    color: 'Jaune Faro',
    warrantyMonths: 6,
    sellingPrice: 14900,
    description:
      'Entretien complet constructeur, révision récente (vidange + filtres + plaquettes avant). CarPlay, caméra de recul, feux Full LED.',
    photos: [
      'https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=1200&q=80',
      'https://images.unsplash.com/photo-1552519507-da3b142c6e3d?auto=format&fit=crop&w=1200&q=80',
    ],
    status: 'for_sale',
    updatedAt: '2026-12-05T09:15:00.000Z',
  },
  {
    id: 'demo_pub_bmw_320d',
    source: 'inventory',
    garageId: DEMO_PUBLIC_GARAGE.garageId,
    garageSlug: DEMO_PUBLIC_GARAGE.slug,
    garageTitle: DEMO_PUBLIC_GARAGE.title,
    garageCity: DEMO_PUBLIC_GARAGE.city,
    garagePostalCode: DEMO_PUBLIC_GARAGE.postalCode,
    garagePhone: DEMO_PUBLIC_GARAGE.phone,
    garageWhatsapp: DEMO_PUBLIC_GARAGE.whatsapp,
    garageEmail: DEMO_PUBLIC_GARAGE.email,
    lat: DEMO_PUBLIC_GARAGE.lat,
    lng: DEMO_PUBLIC_GARAGE.lng,
    showInGlobalMarketplace: true,
    vehicleId: 'demo_pub_bmw_320d',
    brand: 'BMW',
    model: 'Série 3',
    commercialDesignation: '320d 190ch M Sport Touring BVA8',
    versionConstructeur: 'Série 3 Touring G21 320d 190ch M Sport BVA8',
    finitionConstructeur: 'M Sport',
    year: 2020,
    firstRegistrationDate: '09/2020',
    mileage: 76400,
    fuelType: 'Diesel',
    transmission: 'Automatique',
    bodyType: 'Break',
    doors: 5,
    seats: 5,
    fiscalPowerCv: 10,
    powerHp: 190,
    critAir: '2',
    color: 'Gris Mineralgrau',
    warrantyMonths: 12,
    sellingPrice: 26400,
    description:
      'Suivi exclusif réseau BMW, contrôle technique vierge, Pack M Sport, hayon électrique, attelage escamotable et garantie 12 mois.',
    photos: [
      'https://images.unsplash.com/photo-1555215695-3004980ad54e?auto=format&fit=crop&w=1200&q=80',
    ],
    status: 'for_sale',
    updatedAt: '2026-12-06T14:20:00.000Z',
  },
  {
    id: 'demo_pub_toyota_yaris',
    source: 'inventory',
    garageId: DEMO_PUBLIC_GARAGE_PARIS.garageId,
    garageSlug: DEMO_PUBLIC_GARAGE_PARIS.slug,
    garageTitle: DEMO_PUBLIC_GARAGE_PARIS.title,
    garageCity: DEMO_PUBLIC_GARAGE_PARIS.city,
    garagePostalCode: DEMO_PUBLIC_GARAGE_PARIS.postalCode,
    garagePhone: DEMO_PUBLIC_GARAGE_PARIS.phone,
    garageWhatsapp: DEMO_PUBLIC_GARAGE_PARIS.whatsapp,
    garageEmail: DEMO_PUBLIC_GARAGE_PARIS.email,
    lat: DEMO_PUBLIC_GARAGE_PARIS.lat,
    lng: DEMO_PUBLIC_GARAGE_PARIS.lng,
    showInGlobalMarketplace: true,
    vehicleId: 'demo_pub_toyota_yaris',
    brand: 'Toyota',
    model: 'Yaris',
    commercialDesignation: '116h Hybride Dynamic Business',
    versionConstructeur: 'Yaris IV 1.5 Hybride 116ch Dynamic Business e-CVT',
    finitionConstructeur: 'Dynamic Business',
    year: 2022,
    firstRegistrationDate: '06/2022',
    mileage: 31200,
    fuelType: 'Hybride',
    transmission: 'Automatique',
    bodyType: 'Citadine',
    doors: 5,
    seats: 5,
    fiscalPowerCv: 5,
    powerHp: 116,
    critAir: '1',
    color: 'Blanc Nacré',
    warrantyMonths: 12,
    sellingPrice: 17850,
    description:
      'Crit’Air 1, idéale ville et périphérie, faible consommation (3,9L/100 km), carnet d’entretien à jour Toyota.',
    photos: [
      'https://images.unsplash.com/photo-1542362567-b07e54358753?auto=format&fit=crop&w=1200&q=80',
    ],
    status: 'for_sale',
    updatedAt: '2026-12-07T16:40:00.000Z',
  },
];

export function seedLocalDemoShowroomIfEmpty(): {
  garages: Record<string, PublicGarageProfile>;
  listings: Record<string, PublicVehicleListing>;
} {
  const existingGarages = readLocalGaragesMap();
  const existingListings = readLocalListingsMap();
  if (
    Object.keys(existingGarages).length === 0 &&
    Object.keys(existingListings).length === 0
  ) {
    const nextGarages: Record<string, PublicGarageProfile> = {
      [DEMO_PUBLIC_GARAGE.slug]: DEMO_PUBLIC_GARAGE,
      [DEMO_PUBLIC_GARAGE_PARIS.slug]: DEMO_PUBLIC_GARAGE_PARIS,
    };
    const nextListings: Record<string, PublicVehicleListing> = {};
    for (const item of DEMO_PUBLIC_LISTINGS) {
      const id = getPublicListingId(item);
      if (id) nextListings[id] = item;
    }
    writeLocalGaragesMap(nextGarages);
    writeLocalListingsMap(nextListings);
    return { garages: nextGarages, listings: nextListings };
  }
  return { garages: existingGarages, listings: existingListings };
}

export async function checkPublicSlugAvailability(
  rawSlug: string,
  currentGarageId: string,
  currentOwnerId?: string
): Promise<{ available: boolean; normalizedSlug: string; reason?: 'invalid' | 'taken' }> {
  const normalizedSlug = slugifyGarageSlug(rawSlug);
  if (!isValidPublicSlug(normalizedSlug)) {
    return { available: false, normalizedSlug, reason: 'invalid' };
  }

  const localGarages = readLocalGaragesMap();
  const localMatch = localGarages[normalizedSlug];
  if (localMatch && localMatch.garageId !== currentGarageId) {
    return { available: false, normalizedSlug, reason: 'taken' };
  }

  try {
    const snap = await withPublicReadTimeout(getDoc(doc(db, 'public_garages', normalizedSlug)));
    if (snap.exists()) {
      const data = snap.data() as PublicGarageProfile;
      const sameOwner =
        Boolean(currentOwnerId) &&
        Boolean(data.ownerId) &&
        data.ownerId === currentOwnerId;
      const sameGarageOrUnowned =
        data.garageId === currentGarageId &&
        (!data.ownerId || !currentOwnerId || data.ownerId === currentOwnerId);
      if (!sameOwner && !sameGarageOrUnowned) {
        return { available: false, normalizedSlug, reason: 'taken' };
      }
    }
  } catch {
    // Offline or unauthenticated read error falls back cleanly
  }

  return { available: true, normalizedSlug };
}

async function resolveGarageCoordinates(params: {
  slug: string;
  showroomAddress?: string;
  streetAddress?: string;
  postalCode?: string;
  city?: string;
  legalAddress?: string;
}): Promise<{ lat?: number; lng?: number }> {
  const cleanShowroomAddress = (params.showroomAddress || '').trim();
  const cleanStreet = (params.streetAddress || '').trim();
  const cleanPostal = (params.postalCode || '').trim();
  const cleanCity = (params.city || '').trim();
  const cleanLegalAddress = (params.legalAddress || '').trim();

  const structuredPhysical = [cleanStreet, [cleanPostal, cleanCity].filter(Boolean).join(' ')]
    .filter(Boolean)
    .join(', ');
  const primaryQuery = cleanShowroomAddress || structuredPhysical || cleanLegalAddress;
  if (!primaryQuery && !cleanPostal && !cleanCity) return {};

  const localGarages = readLocalGaragesMap();
  const cached = localGarages[params.slug];
  if (
    cached &&
    (cached.showroomAddress || cached.address || '').trim() === cleanShowroomAddress &&
    (cached.streetAddress || '').trim() === cleanStreet &&
    (cached.postalCode || '').trim() === cleanPostal &&
    (cached.city || '').trim().toLowerCase() === cleanCity.toLowerCase() &&
    (cached.legalAddress || '').trim() === cleanLegalAddress &&
    isValidCoordinates(cached.lat, cached.lng)
  ) {
    return { lat: Number(cached.lat), lng: Number(cached.lng) };
  }

  if (primaryQuery) {
    const geocodedByAddress = await geocodeFrenchAddress(primaryQuery, { timeoutMs: 1200 });
    if (geocodedByAddress) {
      return geocodedByAddress;
    }
  }

  if (cleanPostal || cleanCity) {
    const geocodedByCity = await geocodeFrenchLocation(cleanPostal, cleanCity, { timeoutMs: 1200 });
    if (geocodedByCity) {
      return geocodedByCity;
    }
  }
  return {};
}

export async function syncPublicGarageProfile(params: {
  garageId?: string | null;
  ownerId?: string | null;
  settings: GarageSettings;
  previousSlug?: string;
  silentLocalEvents?: boolean;
  skipListingPropagation?: boolean;
}): Promise<PublicGarageProfile | null> {
  const garageId = params.garageId || params.settings.garageId || DEFAULT_GARAGE_ID;
  const ownerId = resolveAuthoritativeOwnerId(params.ownerId);
  const showroom = resolveShowroomSettingsFromGarage(params.settings, garageId);

  if (!isValidPublicSlug(showroom.slug)) {
    return null;
  }

  const coords = await resolveGarageCoordinates({
    slug: showroom.slug,
    showroomAddress: showroom.showroomAddress,
    streetAddress: showroom.streetAddress,
    postalCode: showroom.postalCode,
    city: showroom.city,
    legalAddress: showroom.legalAddress,
  });

  const profile = stripUndefined(
    buildPublicGaragePayload({
      garageId,
      ownerId,
      showroom,
      logoUrl: params.settings.logoDataUrl || '',
      ...coords,
    })
  );

  // Update local cache
  const localGarages = readLocalGaragesMap();
  const prevSlug = params.previousSlug ? slugifyGarageSlug(params.previousSlug) : '';
  const previousCachedProfile = localGarages[prevSlug || profile.slug] || localGarages[profile.slug];
  if (prevSlug && prevSlug !== profile.slug && localGarages[prevSlug]?.garageId === garageId) {
    delete localGarages[prevSlug];
  }
  localGarages[profile.slug] = profile;
  writeLocalGaragesMap(localGarages, { silent: params.silentLocalEvents });

  const slugChanged = Boolean(prevSlug && prevSlug !== profile.slug);
  const listingGarageMetaChanged =
    slugChanged ||
    !profile.enabled ||
    hasPublicListingGarageMetadataChanged(previousCachedProfile, profile);

  // Update local listings metadata referencing this garageId only if listing-relevant garage data changed
  if (listingGarageMetaChanged) {
    const localListings = readLocalListingsMap();
    let listingsMutated = false;
    for (const [id, listing] of Object.entries(localListings)) {
      const belongsToGarage =
        listing.garageId === garageId &&
        (!prevSlug || listing.garageSlug === prevSlug || listing.garageSlug === profile.slug || garageId !== DEFAULT_GARAGE_ID);
      if (belongsToGarage) {
        if (!profile.enabled || listing.status === 'sold') {
          delete localListings[id];
          listingsMutated = true;
        } else {
          const nextLocalListing = sanitizePublicListingForWrite(
            { ...listing, id: listing.id || id },
            profile
          );
          if (!arePublicListingsEqualForSync(listing, nextLocalListing)) {
            localListings[id] = nextLocalListing;
            listingsMutated = true;
          }
        }
      }
    }
    if (listingsMutated) {
      writeLocalListingsMap(localListings, { silent: params.silentLocalEvents });
    }
  }

  if (!auth.currentUser) {
    return profile;
  }

  let activePath = `public_garages/${profile.slug}`;
  try {
    // 1) Write public_garages/{slug} directly with merge:true (no prior getDoc round-trip)
    const targetRef = doc(db, 'public_garages', profile.slug);
    const persistedProfile = await upsertPublicGarageDoc(targetRef, profile, params.ownerId);

    // 2) Propagate garage profile updates & slug changes only when listing-facing metadata changed
    if (!params.skipListingPropagation && listingGarageMetaChanged) {
      const slugsToSync = Array.from(
        new Set([profile.slug, ...(slugChanged ? [prevSlug] : [])].filter(isValidPublicSlug))
      );
      const seenDocIds = new Set<string>();
      const snaps = await Promise.all(
        slugsToSync.map((slugCandidate) =>
          getDocs(query(collection(db, 'public_listings'), where('garageSlug', '==', slugCandidate), limit(150)))
        )
      );
      const propagationTasks: Promise<void>[] = [];
      for (const listingsSnap of snaps) {
        for (const lDoc of listingsSnap.docs) {
          if (seenDocIds.has(lDoc.id)) continue;
          seenDocIds.add(lDoc.id);
          const lData = lDoc.data() as PublicVehicleListing;
          if (lData.garageId !== garageId) continue;

          if (!profile.enabled || lData.status === 'sold') {
            propagationTasks.push(deleteDoc(doc(db, 'public_listings', lDoc.id)).catch(() => {}));
            continue;
          }

          const nextListingData = sanitizePublicListingForWrite({ ...lData, id: lDoc.id }, profile);
          if (!arePublicListingsEqualForSync(lData, nextListingData)) {
            const listingPath = `public_listings/${lDoc.id}`;
            propagationTasks.push(
              setDocWithGeoFallback(doc(db, 'public_listings', lDoc.id), nextListingData).catch((err) => {
                activePath = listingPath;
                throw err;
              })
            );
          }
        }
      }
      if (propagationTasks.length > 0) {
        await Promise.all(propagationTasks);
      }
    }

    if (slugChanged) {
      await deleteDoc(doc(db, 'public_garages', prevSlug)).catch(() => {});
    }

    return persistedProfile;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Ce lien de vitrine')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, activePath);
  }
}

export async function removePublicListing(vehicleId: string): Promise<void> {
  if (!vehicleId) return;
  const localListings = readLocalListingsMap();
  if (localListings[vehicleId]) {
    delete localListings[vehicleId];
    writeLocalListingsMap(localListings);
  }

  if (!auth.currentUser) {
    return;
  }

  const path = `public_listings/${vehicleId}`;
  try {
    await deleteDoc(doc(db, 'public_listings', vehicleId));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!msg.includes('not-found') && !msg.includes('permission-denied')) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }
}

export async function syncVehicleToPublicListing(params: {
  vehicle: Vehicle;
  settings: GarageSettings;
  ownerId?: string | null;
  garageId?: string | null;
}): Promise<boolean> {
  const { vehicle, settings } = params;
  const garageId = params.garageId || vehicle.garageId || settings.garageId || DEFAULT_GARAGE_ID;
  const ownerId = resolveAuthoritativeOwnerId(params.ownerId || vehicle.userId);
  const showroom = resolveShowroomSettingsFromGarage(settings, garageId);
  const coords = await resolveGarageCoordinates({
    slug: showroom.slug,
    postalCode: showroom.postalCode,
    city: showroom.city,
  });
  const garageProfile = buildPublicGaragePayload({
    garageId,
    ownerId,
    showroom,
    logoUrl: settings.logoDataUrl || '',
    ...coords,
  });

  if (!shouldVehicleBePublished(vehicle, garageProfile)) {
    await removePublicListing(vehicle.id);
    return false;
  }

  const listing = stripUndefined(
    buildPublicListingPayload({
      vehicle,
      garage: garageProfile,
    })
  );

  const localListings = readLocalListingsMap();
  localListings[vehicle.id] = listing;
  writeLocalListingsMap(localListings);

  if (!auth.currentUser) {
    return true;
  }

  let activePath = `public_garages/${garageProfile.slug}`;
  try {
    const garageRef = doc(db, 'public_garages', garageProfile.slug);
    await upsertPublicGarageDoc(garageRef, garageProfile, params.ownerId || vehicle.userId);

    activePath = `public_listings/${vehicle.id}`;
    await setDocWithGeoFallback(doc(db, 'public_listings', vehicle.id), listing);
    return true;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Ce lien de vitrine')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, activePath);
  }
}

export interface SyncAllPublicListingsResult {
  syncedCount: number;
  removedCount: number;
  failedCount: number;
  syncedVehicleIds: string[];
  removedVehicleIds: string[];
  failedVehicleIds: string[];
  errorsByVehicleId: Record<string, string>;
  profileSynced: boolean;
  profileError?: string;
  updatedListingsById: Record<string, PublicVehicleListing>;
}

export async function syncAllGaragePublicListings(params: {
  vehicles: Vehicle[];
  settings: GarageSettings;
  ownerId?: string | null;
  garageId?: string | null;
  previousSlug?: string;
  silentLocalEvents?: boolean;
  skipProfileWrite?: boolean;
  skipUnchanged?: boolean;
  knownCloudListings?: PublicVehicleListing[];
  knownCloudListingIds?: string[];
  hasVerifiedCloudListings?: boolean;
  syncErrorVehicleIds?: string[];
}): Promise<SyncAllPublicListingsResult> {
  const garageId = params.garageId || params.settings.garageId || DEFAULT_GARAGE_ID;
  const ownerId = resolveAuthoritativeOwnerId(params.ownerId);

  let profile: PublicGarageProfile | null = null;
  let profileSynced = true;
  let profileError: string | undefined;

  const canSkipProfileWrite = Boolean(params.skipProfileWrite);

  // 1) Resolve or save public_garages/{slug} profile first (without triggering per-step UI events)
  if (canSkipProfileWrite) {
    const showroom = resolveShowroomSettingsFromGarage(params.settings, garageId);
    if (isValidPublicSlug(showroom.slug)) {
      const coords = await resolveGarageCoordinates({
        slug: showroom.slug,
        postalCode: showroom.postalCode,
        city: showroom.city,
      });
      profile = stripUndefined(
        buildPublicGaragePayload({
          garageId,
          ownerId,
          showroom,
          logoUrl: params.settings.logoDataUrl || '',
          ...coords,
        })
      );
    }
  } else {
    try {
      profile = await syncPublicGarageProfile({
        garageId,
        ownerId,
        settings: params.settings,
        previousSlug: params.previousSlug,
        silentLocalEvents: true,
        skipListingPropagation: Boolean(params.hasVerifiedCloudListings),
      });
    } catch (err) {
      profileSynced = false;
      profileError = err instanceof Error ? err.message : String(err);
      const showroom = resolveShowroomSettingsFromGarage(params.settings, garageId);
      if (isValidPublicSlug(showroom.slug)) {
        const coords = await resolveGarageCoordinates({
          slug: showroom.slug,
          postalCode: showroom.postalCode,
          city: showroom.city,
        });
        profile = buildPublicGaragePayload({
          garageId,
          ownerId,
          showroom,
          logoUrl: params.settings.logoDataUrl || '',
          ...coords,
        });
      }
    }
  }

  const scopedVehicles = params.vehicles.filter(
    (v) => !v.garageId || v.garageId === garageId
  );

  const localListings = readLocalListingsMap();
  let localListingsMutated = false;

  const knownCloudById = new Map<string, PublicVehicleListing>();
  for (const item of params.knownCloudListings || []) {
    const lid = getPublicListingId(item);
    if (lid) knownCloudById.set(lid, item);
  }
  const knownCloudIdSet = new Set(params.knownCloudListingIds || []);
  const syncErrorIdSet = new Set(params.syncErrorVehicleIds || []);
  const canDiffCloud = Boolean(params.skipUnchanged && params.hasVerifiedCloudListings);

  type ListingSyncTaskResult =
    | { kind: 'synced'; id: string; listing?: PublicVehicleListing }
    | { kind: 'removed'; id: string }
    | { kind: 'failed'; id: string; error: string };

  const tasks: Array<Promise<ListingSyncTaskResult>> = [];
  const immediateResults: ListingSyncTaskResult[] = [];
  const updatedListingsById: Record<string, PublicVehicleListing> = {};

  for (const v of scopedVehicles) {
    if (profile && shouldVehicleBePublished(v, profile)) {
      const listing = stripUndefined(buildPublicListingPayload({ vehicle: v, garage: profile }));
      const existingCloud = knownCloudById.get(v.id);
      const isAlreadySyncedAndUnchanged =
        canDiffCloud &&
        knownCloudIdSet.has(v.id) &&
        !syncErrorIdSet.has(v.id) &&
        Boolean(existingCloud) &&
        arePublicListingsEqualForSync(listing, existingCloud);

      if (isAlreadySyncedAndUnchanged && existingCloud) {
        updatedListingsById[v.id] = existingCloud;
        immediateResults.push({ kind: 'synced', id: v.id, listing: existingCloud });
        continue;
      }

      if (!arePublicListingsEqualForSync(localListings[v.id], listing)) {
        localListings[v.id] = listing;
        localListingsMutated = true;
      }
      updatedListingsById[v.id] = listing;

      tasks.push(
        (async (): Promise<ListingSyncTaskResult> => {
          if (!auth.currentUser) {
            return { kind: 'synced', id: v.id, listing };
          }
          if (!profileSynced) {
            return {
              kind: 'failed',
              id: v.id,
              error: profileError || 'Erreur de profil vitrine',
            };
          }
          try {
            await setDocWithGeoFallback(doc(db, 'public_listings', v.id), listing);
            return { kind: 'synced', id: v.id, listing };
          } catch (err) {
            console.warn('syncAllGaragePublicListings write error:', v.id, err);
            return {
              kind: 'failed',
              id: v.id,
              error: err instanceof Error ? err.message : String(err),
            };
          }
        })()
      );
    } else {
      const existsInCloud = params.hasVerifiedCloudListings ? knownCloudIdSet.has(v.id) : true;
      const existsLocally = Boolean(localListings[v.id]);
      if (!v.publishedToPublic && !existsLocally && (!params.hasVerifiedCloudListings || !existsInCloud)) {
        continue;
      }
      if (existsLocally) {
        delete localListings[v.id];
        localListingsMutated = true;
      }
      if (!existsInCloud && params.hasVerifiedCloudListings) {
        immediateResults.push({ kind: 'removed', id: v.id });
        continue;
      }
      tasks.push(
        (async (): Promise<ListingSyncTaskResult> => {
          if (auth.currentUser && v.id) {
            try {
              await deleteDoc(doc(db, 'public_listings', v.id));
            } catch (err) {
              const msg = err instanceof Error ? err.message : String(err);
              if (!msg.includes('not-found') && !msg.includes('permission-denied')) {
                handleFirestoreError(err, OperationType.DELETE, `public_listings/${v.id}`);
              }
            }
          }
          return { kind: 'removed', id: v.id };
        })()
      );
    }
  }

  // Also diff standalone listings when verified cloud listings were provided
  if (params.hasVerifiedCloudListings && params.knownCloudListings && profile) {
    for (const item of params.knownCloudListings) {
      const isStandalone = item.source === 'standalone' || item.vehicleId === null;
      if (!isStandalone) continue;
      const lid = getPublicListingId(item);
      if (!lid) continue;

      if (!profile.enabled || item.status === 'sold') {
        if (localListings[lid]) {
          delete localListings[lid];
          localListingsMutated = true;
        }
        if (knownCloudIdSet.has(lid)) {
          tasks.push(
            (async (): Promise<ListingSyncTaskResult> => {
              if (auth.currentUser) {
                try {
                  await deleteDoc(doc(db, 'public_listings', lid));
                } catch {
                  // ignore
                }
              }
              return { kind: 'removed', id: lid };
            })()
          );
        }
        continue;
      }

      const nextStandalone = sanitizePublicListingForWrite({ ...item, id: lid }, profile);
      const isUnchangedStandalone =
        canDiffCloud &&
        knownCloudIdSet.has(lid) &&
        !syncErrorIdSet.has(lid) &&
        arePublicListingsEqualForSync(nextStandalone, item);

      if (isUnchangedStandalone) {
        updatedListingsById[lid] = item;
        immediateResults.push({ kind: 'synced', id: lid, listing: item });
        continue;
      }

      localListings[lid] = nextStandalone;
      localListingsMutated = true;
      updatedListingsById[lid] = nextStandalone;
      tasks.push(
        (async (): Promise<ListingSyncTaskResult> => {
          if (!auth.currentUser) {
            return { kind: 'synced', id: lid, listing: nextStandalone };
          }
          if (!profileSynced) {
            return {
              kind: 'failed',
              id: lid,
              error: profileError || 'Erreur de profil vitrine',
            };
          }
          try {
            await setDocWithGeoFallback(doc(db, 'public_listings', lid), nextStandalone);
            return { kind: 'synced', id: lid, listing: nextStandalone };
          } catch (err) {
            return {
              kind: 'failed',
              id: lid,
              error: err instanceof Error ? err.message : String(err),
            };
          }
        })()
      );
    }
  }

  if (localListingsMutated) {
    writeLocalListingsMap(localListings, { silent: true });
  }

  // 2) Sync only changed / unsynced public_listings in parallel
  const taskResults = tasks.length > 0 ? await Promise.all(tasks) : [];
  const allResults = [...immediateResults, ...taskResults];

  let syncedCount = 0;
  let removedCount = 0;
  let failedCount = 0;
  const syncedVehicleIds: string[] = [];
  const removedVehicleIds: string[] = [];
  const failedVehicleIds: string[] = [];
  const errorsByVehicleId: Record<string, string> = {};

  for (const res of allResults) {
    if (res.kind === 'synced') {
      syncedCount += 1;
      syncedVehicleIds.push(res.id);
    } else if (res.kind === 'removed') {
      removedCount += 1;
      removedVehicleIds.push(res.id);
    } else {
      failedCount += 1;
      failedVehicleIds.push(res.id);
      errorsByVehicleId[res.id] = res.error;
    }
  }

  if (!params.silentLocalEvents && typeof window !== 'undefined') {
    window.dispatchEvent(new Event('autogarage_public_showroom_updated'));
  }

  return {
    syncedCount,
    removedCount,
    failedCount,
    syncedVehicleIds,
    removedVehicleIds,
    failedVehicleIds,
    errorsByVehicleId,
    profileSynced,
    profileError,
    updatedListingsById,
  };
}

export async function fetchPublicGarageBySlug(rawSlug: string): Promise<PublicGarageProfile | null> {
  const slug = slugifyGarageSlug(rawSlug);
  if (!isValidPublicSlug(slug)) return null;

  try {
    const snap = await withPublicReadTimeout(getDoc(doc(db, 'public_garages', slug)));
    if (snap.exists()) {
      const data = snap.data() as PublicGarageProfile;
      return { ...data, slug: snap.id };
    }
  } catch (err) {
    console.warn('fetchPublicGarageBySlug warning:', err);
  }

  const localGarages = readLocalGaragesMap();
  if (localGarages[slug]) {
    return localGarages[slug];
  }

  if (slug === DEMO_PUBLIC_GARAGE.slug) return DEMO_PUBLIC_GARAGE;
  if (slug === DEMO_PUBLIC_GARAGE_PARIS.slug) return DEMO_PUBLIC_GARAGE_PARIS;

  return null;
}

function normalizeFetchedListing(docId: string, raw: PublicVehicleListing): PublicVehicleListing {
  const isStandalone = raw.source === 'standalone' || raw.vehicleId === null;
  const rawPrice = Number(raw.sellingPrice);
  const rawMileage = Number(raw.mileage);
  const rawYear = Number(raw.year);
  const resolvedExteriorColor = String(raw.exteriorColor || raw.color || '').trim().slice(0, 60);
  const specs = extractPublicListingSpecs({
    versionConstructeur: raw.versionConstructeur || '',
    finitionConstructeur: raw.finitionConstructeur || '',
    firstRegistrationDate: raw.firstRegistrationDate || '',
    bodyType: raw.bodyType || '',
    doors: raw.doors,
    seats: raw.seats,
    fiscalPowerCv: raw.fiscalPowerCv,
    powerHp: raw.powerHp,
    critAir: raw.critAir,
    exteriorColor: resolvedExteriorColor,
    paintType: raw.paintType,
    interiorColor: raw.interiorColor,
    seatMaterial: raw.seatMaterial,
    vehicleCondition: raw.vehicleCondition,
    completedRepairs: raw.completedRepairs,
    equipments: raw.equipments,
    warrantyMonths: raw.warrantyMonths,
  });

  return {
    ...raw,
    id: raw.id || docId,
    source: isStandalone ? 'standalone' : 'inventory',
    vehicleId: isStandalone ? null : (raw.vehicleId || docId),
    brand: String(raw.brand || '').trim(),
    model: String(raw.model || '').trim(),
    commercialDesignation: String(raw.commercialDesignation || '').trim(),
    fuelType: String(raw.fuelType || '').trim(),
    transmission: String(raw.transmission || '').trim(),
    color: resolvedExteriorColor,
    description: String(raw.description || '').trim(),
    sellingPrice: Number.isFinite(rawPrice) && rawPrice >= 0 ? rawPrice : 0,
    mileage: Number.isFinite(rawMileage) && rawMileage >= 0 ? rawMileage : 0,
    year: Number.isFinite(rawYear) && rawYear >= 1900 ? rawYear : new Date().getFullYear(),
    ...specs,
    photos: Array.isArray(raw.photos)
      ? raw.photos.filter((p) => typeof p === 'string' && p.trim().length > 0)
      : [],
  };
}

export async function fetchPublicListingsForGarage(rawSlug: string): Promise<PublicVehicleListing[]> {
  const slug = slugifyGarageSlug(rawSlug);
  if (!isValidPublicSlug(slug)) return [];

  const mergedById = new Map<string, PublicVehicleListing>();

  const localListings = readLocalListingsMap();
  for (const [key, item] of Object.entries(localListings)) {
    if (item.garageSlug === slug && item.status !== 'sold') {
      const normalized = normalizeFetchedListing(item.id || key, item);
      const id = getPublicListingId(normalized);
      if (id) mergedById.set(id, normalized);
    }
  }

  if (slug === DEMO_PUBLIC_GARAGE.slug || slug === DEMO_PUBLIC_GARAGE_PARIS.slug) {
    for (const demo of DEMO_PUBLIC_LISTINGS) {
      const id = getPublicListingId(demo);
      if (demo.garageSlug === slug && id && !mergedById.has(id)) {
        mergedById.set(id, demo);
      }
    }
  }

  try {
    const q = query(
      collection(db, 'public_listings'),
      where('garageSlug', '==', slug),
      limit(120)
    );
    const snap = await withPublicReadTimeout(getDocs(q));
    snap.forEach((d) => {
      const item = d.data() as PublicVehicleListing;
      if (item.status !== 'sold') {
        mergedById.set(d.id, normalizeFetchedListing(d.id, item));
      }
    });
  } catch (err) {
    console.warn('fetchPublicListingsForGarage warning:', err);
  }

  return Array.from(mergedById.values());
}

export async function fetchGlobalMarketplaceListings(): Promise<PublicVehicleListing[]> {
  const mergedById = new Map<string, PublicVehicleListing>();

  const localGarages = readLocalGaragesMap();
  const localListings = readLocalListingsMap();
  const demoById = new Map<string, PublicVehicleListing>();
  for (const demo of DEMO_PUBLIC_LISTINGS) {
    const did = getPublicListingId(demo);
    if (did) demoById.set(did, demo);
  }
  for (const [key, item] of Object.entries(localListings)) {
    const g = localGarages[item.garageSlug];
    if (
      item.status !== 'sold' &&
      item.showInGlobalMarketplace &&
      (!g || (g.enabled && g.showInGlobalMarketplace))
    ) {
      const normalized = normalizeFetchedListing(item.id || key, item);
      const id = getPublicListingId(normalized);
      if (!isValidCoordinates(normalized.lat, normalized.lng)) {
        const fallbackGarage = g || (normalized.garageSlug === DEMO_PUBLIC_GARAGE.slug ? DEMO_PUBLIC_GARAGE : normalized.garageSlug === DEMO_PUBLIC_GARAGE_PARIS.slug ? DEMO_PUBLIC_GARAGE_PARIS : undefined);
        const demoMatch = id ? demoById.get(id) : undefined;
        if (fallbackGarage && isValidCoordinates(fallbackGarage.lat, fallbackGarage.lng)) {
          normalized.lat = Number(fallbackGarage.lat);
          normalized.lng = Number(fallbackGarage.lng);
        } else if (demoMatch && isValidCoordinates(demoMatch.lat, demoMatch.lng)) {
          normalized.lat = Number(demoMatch.lat);
          normalized.lng = Number(demoMatch.lng);
        }
      }
      if (id) mergedById.set(id, normalized);
    }
  }

  let hasCloudListings = false;
  try {
    const q = query(
      collection(db, 'public_listings'),
      where('showInGlobalMarketplace', '==', true),
      limit(150)
    );
    const snap = await withPublicReadTimeout(getDocs(q));
    snap.forEach((d) => {
      const item = d.data() as PublicVehicleListing;
      if (item.status !== 'sold') {
        hasCloudListings = true;
        mergedById.set(d.id, normalizeFetchedListing(d.id, item));
      }
    });
  } catch (err) {
    console.warn('fetchGlobalMarketplaceListings warning:', err);
  }

  // Show curated demo listings if neither cloud nor local garages have populated listings yet
  if (!hasCloudListings && mergedById.size === 0) {
    const seeded = seedLocalDemoShowroomIfEmpty();
    for (const [key, item] of Object.entries(seeded.listings)) {
      if (item.showInGlobalMarketplace && item.status !== 'sold') {
        const normalized = normalizeFetchedListing(item.id || key, item);
        const id = getPublicListingId(normalized);
        if (id) mergedById.set(id, normalized);
      }
    }
  }

  const list = Array.from(mergedById.values());
  return enrichListingsMissingCoordinates(list);
}

async function enrichListingsMissingCoordinates(
  listings: PublicVehicleListing[]
): Promise<PublicVehicleListing[]> {
  const missingLocations = new Map<string, { postalCode: string; city: string }>();
  for (const item of listings) {
    if (isValidCoordinates(item.lat, item.lng)) continue;
    const postalCode = (item.garagePostalCode || '').trim();
    const city = (item.garageCity || '').trim();
    if (!postalCode && !city) continue;
    const key = `${postalCode.toLowerCase()}|${city.toLowerCase()}`;
    if (!missingLocations.has(key)) {
      missingLocations.set(key, { postalCode, city });
    }
  }

  if (missingLocations.size === 0) {
    return listings;
  }

  const resolvedMap = new Map<string, { lat: number; lng: number }>();
  await Promise.all(
    Array.from(missingLocations.entries()).map(async ([key, loc]) => {
      const coords = await geocodeFrenchLocation(loc.postalCode, loc.city, {
        timeoutMs: 3000,
      });
      if (coords && isValidCoordinates(coords.lat, coords.lng)) {
        resolvedMap.set(key, coords);
      }
    })
  );

  if (resolvedMap.size === 0) {
    return listings;
  }

  return listings.map((item) => {
    if (isValidCoordinates(item.lat, item.lng)) return item;
    const key = `${(item.garagePostalCode || '').trim().toLowerCase()}|${(item.garageCity || '').trim().toLowerCase()}`;
    const coords = resolvedMap.get(key);
    return coords ? { ...item, lat: coords.lat, lng: coords.lng } : item;
  });
}

export async function fetchPublicListingById(
  listingId: string
): Promise<PublicVehicleListing | null> {
  const cleanId = (listingId || '').trim();
  if (!cleanId) return null;

  try {
    const snap = await withPublicReadTimeout(getDoc(doc(db, 'public_listings', cleanId)));
    if (snap.exists()) {
      const data = snap.data() as PublicVehicleListing;
      if (data.status !== 'sold') {
        return normalizeFetchedListing(snap.id, data);
      }
    }
  } catch (err) {
    console.warn('fetchPublicListingById warning:', err);
  }

  const localListings = readLocalListingsMap();
  if (localListings[cleanId] && localListings[cleanId].status !== 'sold') {
    return normalizeFetchedListing(cleanId, localListings[cleanId]);
  }
  for (const [key, item] of Object.entries(localListings)) {
    if ((item.id === cleanId || item.vehicleId === cleanId) && item.status !== 'sold') {
      return normalizeFetchedListing(item.id || key, item);
    }
  }

  const demoMatch = DEMO_PUBLIC_LISTINGS.find(
    (item) => getPublicListingId(item) === cleanId && item.status !== 'sold'
  );
  if (demoMatch) return demoMatch;

  return null;
}

export interface GaragePublicListingsFetchResult {
  listings: PublicVehicleListing[];
  cloudIds: string[];
  cloudCheckSucceeded: boolean;
}

export async function fetchAllGaragePublicListingsWithSyncState(
  garageId: string,
  garageSlug?: string
): Promise<GaragePublicListingsFetchResult> {
  const mergedById = new Map<string, PublicVehicleListing>();
  const cloudIds = new Set<string>();
  let cloudCheckSucceeded = false;

  const cleanSlug = slugifyGarageSlug(garageSlug || '');
  const hasValidSlug = isValidPublicSlug(cleanSlug);

  const localListings = readLocalListingsMap();
  for (const [key, item] of Object.entries(localListings)) {
    const matchesSlug = hasValidSlug && item.garageSlug === cleanSlug;
    const matchesGarage =
      item.garageId === garageId && (!hasValidSlug || garageId !== DEFAULT_GARAGE_ID);
    if ((matchesSlug || matchesGarage) && item.status !== 'sold') {
      const normalized = normalizeFetchedListing(item.id || key, item);
      const id = getPublicListingId(normalized);
      if (id) mergedById.set(id, normalized);
    }
  }

  if (auth.currentUser) {
    try {
      const queries = [];
      if (hasValidSlug) {
        queries.push(
          query(
            collection(db, 'public_listings'),
            where('garageSlug', '==', cleanSlug),
            limit(150)
          )
        );
      }
      if (garageId && (garageId !== DEFAULT_GARAGE_ID || !hasValidSlug)) {
        queries.push(
          query(
            collection(db, 'public_listings'),
            where('garageId', '==', garageId),
            limit(150)
          )
        );
      }

      for (const q of queries) {
        const snap = await getDocs(q);
        cloudCheckSucceeded = true;
        snap.forEach((d) => {
          const item = d.data() as PublicVehicleListing;
          if (item.status !== 'sold') {
            cloudIds.add(d.id);
            mergedById.set(d.id, normalizeFetchedListing(d.id, item));
          }
        });
      }
    } catch (err) {
      console.warn('fetchAllGaragePublicListingsWithSyncState warning:', err);
    }
  }

  const sorted = Array.from(mergedById.values()).sort(
    (a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
  );

  return {
    listings: sorted,
    cloudIds: Array.from(cloudIds),
    cloudCheckSucceeded,
  };
}

export async function fetchAllGaragePublicListings(
  garageId: string,
  garageSlug?: string
): Promise<PublicVehicleListing[]> {
  const res = await fetchAllGaragePublicListingsWithSyncState(garageId, garageSlug);
  return res.listings;
}

export async function saveStandalonePublicListing(params: {
  garageId?: string | null;
  ownerId?: string | null;
  settings: GarageSettings;
  listingId?: string;
  input: StandaloneListingInput;
}): Promise<PublicVehicleListing> {
  const validationErrors = validateStandaloneListingInput(params.input);
  if (Object.keys(validationErrors).length > 0) {
    throw new Error('Veuillez remplir la marque, le modèle, l’année, le kilométrage et le prix.');
  }

  const garageId = params.garageId || params.settings.garageId || DEFAULT_GARAGE_ID;
  const ownerId = resolveAuthoritativeOwnerId(params.ownerId);
  const showroom = resolveShowroomSettingsFromGarage(params.settings, garageId);
  if (!isValidPublicSlug(showroom.slug)) {
    throw new Error('Configurez d’abord un slug de vitrine publique valide.');
  }

  const coords = await resolveGarageCoordinates({
    slug: showroom.slug,
    postalCode: showroom.postalCode,
    city: showroom.city,
  });

  const garageProfile = stripUndefined(
    buildPublicGaragePayload({
      garageId,
      ownerId,
      showroom: { ...showroom, enabled: true },
      logoUrl: params.settings.logoDataUrl || '',
      ...coords,
    })
  );

  const safeListingId =
    params.listingId?.trim() ||
    `standalone_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const payload = stripUndefined(
    buildStandalonePublicListingPayload({
      listingId: safeListingId,
      input: params.input,
      garage: garageProfile,
    })
  );

  const localGarages = readLocalGaragesMap();
  if (!localGarages[garageProfile.slug]) {
    localGarages[garageProfile.slug] = garageProfile;
    writeLocalGaragesMap(localGarages);
  }

  const localListings = readLocalListingsMap();
  localListings[safeListingId] = payload;
  writeLocalListingsMap(localListings);

  if (!auth.currentUser) {
    return payload;
  }

  let activePath = `public_garages/${garageProfile.slug}`;
  try {
    const garageRef = doc(db, 'public_garages', garageProfile.slug);
    await upsertPublicGarageDoc(garageRef, garageProfile, params.ownerId);
    activePath = `public_listings/${safeListingId}`;
    await setDocWithGeoFallback(doc(db, 'public_listings', safeListingId), payload);
    return payload;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('Ce lien de vitrine')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, activePath);
  }
}

export async function deleteStandalonePublicListing(listingId: string): Promise<void> {
  await removePublicListing(listingId);
}

// --- Public Buyer Inquiries (/public_inquiries) ---

function readLocalInquiriesList(): PublicInquiryRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_PUBLIC_INQUIRIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PublicInquiryRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalInquiriesList(list: PublicInquiryRecord[]): void {
  try {
    localStorage.setItem(LOCAL_PUBLIC_INQUIRIES_KEY, JSON.stringify(list.slice(0, 100)));
    window.dispatchEvent(new Event('autogarage_public_inquiries_updated'));
  } catch {
    // ignore storage quota
  }
}

export async function submitPublicInquiry(params: {
  listing: PublicVehicleListing;
  garage?: PublicGarageProfile | null;
  input: PublicInquiryInput;
  vehicleUrl: string;
}): Promise<PublicInquiryRecord> {
  const errors = validatePublicInquiryInput(params.input);
  if (Object.keys(errors).length > 0) {
    throw new Error('Veuillez vérifier les champs obligatoires de la demande.');
  }

  let resolvedGarage = params.garage || null;
  if (!resolvedGarage || !resolvedGarage.ownerId) {
    resolvedGarage = await fetchPublicGarageBySlug(params.listing.garageSlug);
  }

  const ownerId = resolvedGarage?.ownerId || auth.currentUser?.uid || 'garage_pro_dealer';
  const inquiryId = `inq_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  const payload = stripUndefined(
    buildPublicInquiryPayload({
      id: inquiryId,
      listing: params.listing,
      ownerId,
      input: params.input,
      vehicleUrl: params.vehicleUrl,
    })
  );

  // Persist locally so unauthenticated/demo storefronts also see the inquiry immediately
  const existing = readLocalInquiriesList();
  writeLocalInquiriesList([payload, ...existing]);

  const isLocalOnlyDemo =
    ownerId === 'demo_owner' ||
    ownerId === 'demo_owner_2' ||
    ownerId === 'garage_pro_dealer' ||
    payload.listingId.startsWith('demo_pub_');

  if (!isLocalOnlyDemo) {
    try {
      await setDoc(doc(db, 'public_inquiries', payload.id), payload);
    } catch (err) {
      // Do not fail buyer UX if the listing only existed locally/offline without a live Firestore public_garages doc
      console.warn('submitPublicInquiry Firestore write warning:', err);
    }
  }

  return payload;
}

export function subscribeOwnerPublicInquiries(
  ownerId: string | null | undefined,
  onData: (inquiries: PublicInquiryRecord[]) => void,
  includeDemoLocal = false
): () => void {
  const mergeWithLocal = (cloudItems: PublicInquiryRecord[]): PublicInquiryRecord[] => {
    const map = new Map<string, PublicInquiryRecord>();
    for (const item of cloudItems) {
      map.set(item.id, item);
    }
    const localItems = readLocalInquiriesList();
    for (const item of localItems) {
      const matchesOwner =
        includeDemoLocal ||
        !ownerId ||
        item.ownerId === ownerId ||
        item.ownerId === 'garage_pro_dealer' ||
        item.ownerId === 'demo_owner';
      if (matchesOwner && !map.has(item.id)) {
        map.set(item.id, item);
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
  };

  let latestCloud: PublicInquiryRecord[] = [];
  onData(mergeWithLocal(latestCloud));

  const onLocalEvent = () => {
    onData(mergeWithLocal(latestCloud));
  };
  window.addEventListener('autogarage_public_inquiries_updated', onLocalEvent);

  if (!auth.currentUser || !ownerId || ownerId === 'garage_pro_dealer') {
    return () => {
      window.removeEventListener('autogarage_public_inquiries_updated', onLocalEvent);
    };
  }

  const q = query(
    collection(db, 'public_inquiries'),
    where('ownerId', '==', ownerId),
    limit(60)
  );

  const unsubSnapshot = onSnapshot(
    q,
    (snap) => {
      const next: PublicInquiryRecord[] = [];
      snap.forEach((d) => {
        const data = d.data() as PublicInquiryRecord;
        next.push({ ...data, id: data.id || d.id });
      });
      latestCloud = next;
      onData(mergeWithLocal(latestCloud));
    },
    (err) => {
      console.warn('subscribeOwnerPublicInquiries snapshot warning:', err);
      onData(mergeWithLocal(latestCloud));
    }
  );

  return () => {
    window.removeEventListener('autogarage_public_inquiries_updated', onLocalEvent);
    unsubSnapshot();
  };
}

export async function markPublicInquiriesRead(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const idSet = new Set(ids);
  const local = readLocalInquiriesList();
  let mutated = false;
  const updated = local.map((item) => {
    if (idSet.has(item.id) && !item.read) {
      mutated = true;
      return { ...item, read: true };
    }
    return item;
  });
  if (mutated) {
    writeLocalInquiriesList(updated);
  }

  if (!auth.currentUser) return;
  await Promise.all(
    ids.map((id) =>
      updateDoc(doc(db, 'public_inquiries', id), { read: true }).catch(() => {})
    )
  );
}

export async function deletePublicInquiry(inquiryId: string): Promise<void> {
  if (!inquiryId) return;
  const local = readLocalInquiriesList();
  const next = local.filter((item) => item.id !== inquiryId);
  if (next.length !== local.length) {
    writeLocalInquiriesList(next);
  }

  if (!auth.currentUser) return;
  await deleteDoc(doc(db, 'public_inquiries', inquiryId)).catch(() => {});
}

// --- Client Reprise (Trade-In Valuation) Requests ---

function readLocalRepriseRequestsList(): RepriseRequest[] {
  try {
    const raw = localStorage.getItem(LOCAL_REPRISE_REQUESTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RepriseRequest[]) : [];
  } catch {
    return [];
  }
}

function writeLocalRepriseRequestsList(list: RepriseRequest[]): void {
  try {
    localStorage.setItem(LOCAL_REPRISE_REQUESTS_KEY, JSON.stringify(list.slice(0, 200)));
    window.dispatchEvent(new Event('autogarage_reprise_requests_updated'));
  } catch {
    // ignore storage quota
  }
}

function isLocalOnlyDemoGarage(garage: Pick<PublicGarageProfile, 'ownerId'>): boolean {
  const ownerId = (garage.ownerId || '').trim();
  return (
    !ownerId ||
    ownerId === 'demo_owner' ||
    ownerId === 'demo_owner_2' ||
    ownerId === 'garage_pro_dealer'
  );
}

async function prepareRepriseImageBlobForUpload(
  file: File
): Promise<{ blob: Blob; contentType: string; ext: string }> {
  const fallbackMime = (file.type || 'image/jpeg').toLowerCase();
  const mimeToExt = (mime: string): string => {
    if (mime === 'image/png') return 'png';
    if (mime === 'image/webp') return 'webp';
    if (mime === 'image/gif') return 'gif';
    if (mime === 'image/heic') return 'heic';
    if (mime === 'image/heif') return 'heif';
    return 'jpg';
  };

  // Compress large raster photos client-side before uploading to Storage for faster mobile submission
  if (file.size <= 1_000_000 || fallbackMime === 'image/heic' || fallbackMime === 'image/heif') {
    return { blob: file, contentType: fallbackMime, ext: mimeToExt(fallbackMime) };
  }

  try {
    const compressed = await compressImageFileToDataUrl(file);
    const response = await fetch(compressed.dataUrl);
    const blob = await response.blob();
    return {
      blob,
      contentType: compressed.mimeType || 'image/jpeg',
      ext: mimeToExt(compressed.mimeType || 'image/jpeg'),
    };
  } catch {
    return { blob: file, contentType: fallbackMime, ext: mimeToExt(fallbackMime) };
  }
}

function withStorageUploadTimeout<T>(promise: Promise<T>, ms = 4500): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('storage_upload_timeout'));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function compressRepriseFilesAsFallback(files: File[]): Promise<string[]> {
  const results = await Promise.all(
    files.map(async (file) => compressReprisePhotoDataUrl(file, 165_000))
  );
  return results.filter(Boolean).slice(0, 5);
}

export async function uploadReprisePhotos(
  garage: Pick<PublicGarageProfile, 'garageId' | 'ownerId'>,
  files: File[]
): Promise<string[]> {
  const validFiles = files
    .filter((file) => {
      const mime = (file.type || '').toLowerCase();
      const hasAllowedMime = mime.startsWith('image/') && mime !== 'image/svg+xml';
      const hasAllowedExt = !mime && /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name || '');
      return (hasAllowedMime || hasAllowedExt) && file.size > 0 && file.size <= 10 * 1024 * 1024;
    })
    .slice(0, 5);

  if (validFiles.length === 0) return [];

  // Local-only demo storefronts never write to Firestore, so keep compressed previews local
  if (isLocalOnlyDemoGarage(garage)) {
    return compressRepriseFilesAsFallback(validFiles);
  }

  const safeGarageId =
    String(garage.garageId || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 128) || 'garage';
  const batchTs = Date.now();

  try {
    const uploadedUrls = await withStorageUploadTimeout(
      Promise.all(
        validFiles.map(async (file, index) => {
          const prepared = await prepareRepriseImageBlobForUpload(file);
          const rand = Math.random().toString(36).slice(2, 8);
          const storagePath = `reprise_photos/${safeGarageId}/${batchTs}_${index + 1}_${rand}.${prepared.ext}`;
          const fileRef = ref(storage, storagePath);
          await uploadBytes(fileRef, prepared.blob, { contentType: prepared.contentType });
          return getDownloadURL(fileRef);
        })
      ),
      4500
    );

    const cleaned = uploadedUrls
      .filter((url) => typeof url === 'string' && url.trim().length > 0)
      .slice(0, 5);
    if (cleaned.length > 0) {
      return cleaned;
    }
  } catch (storageErr) {
    console.warn('uploadReprisePhotos Storage unavailable, using compressed Firestore fallback:', storageErr);
  }

  // Fallback when Firebase Storage bucket/rules/CORS are unavailable: compress safely under Firestore 1 MiB limit
  return compressRepriseFilesAsFallback(validFiles);
}

export async function submitRepriseRequest(params: {
  garage: PublicGarageProfile;
  input: RepriseRequestInput;
}): Promise<RepriseRequest> {
  const errors = validateRepriseRequestInput(params.input);
  if (Object.keys(errors).length > 0) {
    throw new Error('invalid_reprise_input');
  }

  const isLocalOnlyDemo = isLocalOnlyDemoGarage(params.garage);
  const requestId = `reprise_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const payload = stripUndefined(
    buildRepriseRequestPayload({
      id: requestId,
      garage: params.garage,
      input: params.input,
      allowLocalPhotoDataUrls: true,
    })
  );

  // Persist locally so unauthenticated/demo storefronts also see the request immediately
  const existing = readLocalRepriseRequestsList();
  writeLocalRepriseRequestsList([payload, ...existing]);

  // Persist to Firestore only for real garage accounts (never demo placeholders)

  if (!isLocalOnlyDemo) {
    try {
      await setDoc(doc(db, 'reprise_requests', payload.id), payload);
    } catch (err) {
      // Do not block customer UX if the showroom only existed locally/offline
      console.warn('submitRepriseRequest Firestore write warning:', err);
    }
  }

  return payload;
}

export function subscribeGarageRepriseRequests(params: {
  ownerId?: string | null;
  garageId?: string | null;
  onData: (requests: RepriseRequest[]) => void;
  includeDemoLocal?: boolean;
}): () => void {
  const { ownerId, garageId, onData, includeDemoLocal = false } = params;
  const targetGarageId = (garageId || '').trim();

  const matchesScope = (item: RepriseRequest): boolean => {
    if (targetGarageId) {
      const sameGarage = item.garageId === targetGarageId;
      const isDemoForLocal =
        includeDemoLocal &&
        (item.ownerId === 'demo_owner' ||
          item.ownerId === 'demo_owner_2' ||
          item.ownerId === 'garage_pro_dealer');
      if (!sameGarage && !isDemoForLocal) {
        return false;
      }
    }
    if (
      includeDemoLocal ||
      !ownerId ||
      item.ownerId === ownerId ||
      item.ownerId === 'garage_pro_dealer' ||
      item.ownerId === 'demo_owner'
    ) {
      return true;
    }
    return false;
  };

  const mergeWithLocal = (cloudItems: RepriseRequest[]): RepriseRequest[] => {
    const map = new Map<string, RepriseRequest>();
    for (const item of cloudItems) {
      if (!targetGarageId || item.garageId === targetGarageId) {
        map.set(item.id, item);
      }
    }
    const localItems = readLocalRepriseRequestsList();
    for (const item of localItems) {
      if (matchesScope(item) && !map.has(item.id)) {
        map.set(item.id, item);
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
    );
  };

  let latestCloud: RepriseRequest[] = [];
  onData(mergeWithLocal(latestCloud));

  const onLocalEvent = () => {
    onData(mergeWithLocal(latestCloud));
  };
  window.addEventListener('autogarage_reprise_requests_updated', onLocalEvent);

  if (!auth.currentUser || !ownerId || ownerId === 'garage_pro_dealer') {
    return () => {
      window.removeEventListener('autogarage_reprise_requests_updated', onLocalEvent);
    };
  }

  const q = query(
    collection(db, 'reprise_requests'),
    where('ownerId', '==', ownerId),
    limit(100)
  );

  const unsubSnapshot = onSnapshot(
    q,
    (snap) => {
      const next: RepriseRequest[] = [];
      snap.forEach((d) => {
        const data = d.data() as RepriseRequest;
        next.push({ ...data, id: data.id || d.id });
      });
      latestCloud = next;
      onData(mergeWithLocal(latestCloud));
    },
    (err) => {
      console.warn('subscribeGarageRepriseRequests snapshot warning:', err);
      onData(mergeWithLocal(latestCloud));
    }
  );

  return () => {
    window.removeEventListener('autogarage_reprise_requests_updated', onLocalEvent);
    unsubSnapshot();
  };
}

export async function updateRepriseRequest(
  requestId: string,
  patch: {
    status?: RepriseRequestStatus;
    offeredPrice?: number | null;
    internalNote?: string | null;
  }
): Promise<void> {
  if (!requestId) return;

  const cleanOfferedPrice =
    patch.offeredPrice === null
      ? undefined
      : typeof patch.offeredPrice === 'number' &&
          Number.isFinite(patch.offeredPrice) &&
          patch.offeredPrice >= 0
        ? Math.round(patch.offeredPrice)
        : undefined;

  const hasInternalNotePatch = patch.internalNote !== undefined;
  const cleanInternalNote =
    typeof patch.internalNote === 'string'
      ? patch.internalNote.trim().slice(0, 2000)
      : '';

  const local = readLocalRepriseRequestsList();
  let mutated = false;
  const updated = local.map((item) => {
    if (item.id !== requestId) return item;
    mutated = true;
    const nextItem: RepriseRequest = {
      ...item,
      ...(patch.status ? { status: patch.status } : {}),
    };
    if (patch.offeredPrice === null) {
      delete nextItem.offeredPrice;
    } else if (cleanOfferedPrice !== undefined) {
      nextItem.offeredPrice = cleanOfferedPrice;
    }
    if (hasInternalNotePatch) {
      if (cleanInternalNote) {
        nextItem.internalNote = cleanInternalNote;
      } else {
        delete nextItem.internalNote;
      }
    }
    return nextItem;
  });
  if (mutated) {
    writeLocalRepriseRequestsList(updated);
  }

  if (!auth.currentUser) return;
  const firestoreUpdate: Record<string, unknown> = {};
  if (patch.status) {
    firestoreUpdate.status = patch.status;
  }
  if (patch.offeredPrice === null) {
    firestoreUpdate.offeredPrice = deleteField();
  } else if (cleanOfferedPrice !== undefined) {
    firestoreUpdate.offeredPrice = cleanOfferedPrice;
  }
  if (hasInternalNotePatch) {
    firestoreUpdate.internalNote = cleanInternalNote ? cleanInternalNote : deleteField();
  }

  if (Object.keys(firestoreUpdate).length === 0) return;

  try {
    await updateDoc(doc(db, 'reprise_requests', requestId), firestoreUpdate);
  } catch (err) {
    console.warn('updateRepriseRequest Firestore warning:', err);
  }
}

export async function deleteRepriseRequest(requestId: string): Promise<void> {
  if (!requestId) return;
  const local = readLocalRepriseRequestsList();
  const next = local.filter((item) => item.id !== requestId);
  if (next.length !== local.length) {
    writeLocalRepriseRequestsList(next);
  }

  if (!auth.currentUser) return;
  try {
    await deleteDoc(doc(db, 'reprise_requests', requestId));
  } catch (err) {
    console.warn('deleteRepriseRequest Firestore warning:', err);
  }
}


