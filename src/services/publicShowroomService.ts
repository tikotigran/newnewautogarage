import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  GarageSettings,
  PublicGarageProfile,
  PublicVehicleListing,
  Vehicle,
} from '../types/garage';
import {
  buildPublicGaragePayload,
  buildPublicListingPayload,
  isValidPublicSlug,
  resolveShowroomSettingsFromGarage,
  shouldVehicleBePublished,
  slugifyGarageSlug,
} from '../utils/publicShowroomUtils';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';

export const LOCAL_PUBLIC_GARAGES_KEY = 'autogarage_public_garages_store';
export const LOCAL_PUBLIC_LISTINGS_KEY = 'autogarage_public_listings_store';

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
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

function writeLocalGaragesMap(map: Record<string, PublicGarageProfile>): void {
  try {
    localStorage.setItem(LOCAL_PUBLIC_GARAGES_KEY, JSON.stringify(map));
    window.dispatchEvent(new Event('autogarage_public_showroom_updated'));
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

function writeLocalListingsMap(map: Record<string, PublicVehicleListing>): void {
  try {
    localStorage.setItem(LOCAL_PUBLIC_LISTINGS_KEY, JSON.stringify(map));
    window.dispatchEvent(new Event('autogarage_public_showroom_updated'));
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
  description:
    'Sélection contrôlée de véhicules d’occasion révisés, garantis et prêts à prendre la route. Reprise, carte grise et livraison France entière.',
  city: 'Lyon',
  postalCode: '69007',
  phone: '+33 4 78 55 12 90',
  whatsapp: '+33 6 42 18 90 12',
  email: 'contact@garage-prestige-lyon.fr',
  logoUrl: '',
  accentColor: '#1E3A5F',
  updatedAt: '2026-12-01T10:00:00.000Z',
};

const DEMO_PUBLIC_GARAGE_PARIS: PublicGarageProfile = {
  garageId: 'garage_demo_paris',
  ownerId: 'demo_owner_2',
  slug: 'atelier-auto-paris',
  enabled: true,
  showInGlobalMarketplace: true,
  title: 'Atelier Auto Étoile',
  description:
    'Spécialiste citadines et hybrides inspectées sur 100 points de contrôle. Essai sur rendez-vous.',
  city: 'Paris',
  postalCode: '75017',
  phone: '+33 1 44 20 88 15',
  whatsapp: '+33 6 19 88 42 01',
  email: 'ventes@atelier-auto-etoile.fr',
  logoUrl: '',
  accentColor: '#0F766E',
  updatedAt: '2026-12-02T11:30:00.000Z',
};

const DEMO_PUBLIC_LISTINGS: PublicVehicleListing[] = [
  {
    garageId: DEMO_PUBLIC_GARAGE.garageId,
    garageSlug: DEMO_PUBLIC_GARAGE.slug,
    garageTitle: DEMO_PUBLIC_GARAGE.title,
    garageCity: DEMO_PUBLIC_GARAGE.city,
    garagePostalCode: DEMO_PUBLIC_GARAGE.postalCode,
    garagePhone: DEMO_PUBLIC_GARAGE.phone,
    garageWhatsapp: DEMO_PUBLIC_GARAGE.whatsapp,
    garageEmail: DEMO_PUBLIC_GARAGE.email,
    showInGlobalMarketplace: true,
    vehicleId: 'demo_pub_peugeot_208',
    brand: 'Peugeot',
    model: '208',
    commercialDesignation: '1.2 PureTech 130ch GT Line EAT8',
    year: 2021,
    mileage: 48500,
    fuelType: 'Essence',
    transmission: 'Automatique',
    powerHp: 130,
    color: 'Jaune Faro',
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
    garageId: DEMO_PUBLIC_GARAGE.garageId,
    garageSlug: DEMO_PUBLIC_GARAGE.slug,
    garageTitle: DEMO_PUBLIC_GARAGE.title,
    garageCity: DEMO_PUBLIC_GARAGE.city,
    garagePostalCode: DEMO_PUBLIC_GARAGE.postalCode,
    garagePhone: DEMO_PUBLIC_GARAGE.phone,
    garageWhatsapp: DEMO_PUBLIC_GARAGE.whatsapp,
    garageEmail: DEMO_PUBLIC_GARAGE.email,
    showInGlobalMarketplace: true,
    vehicleId: 'demo_pub_bmw_320d',
    brand: 'BMW',
    model: 'Série 3',
    commercialDesignation: '320d 190ch M Sport Touring BVA8',
    year: 2020,
    mileage: 76400,
    fuelType: 'Diesel',
    transmission: 'Automatique',
    powerHp: 190,
    color: 'Gris Mineralgrau',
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
    garageId: DEMO_PUBLIC_GARAGE_PARIS.garageId,
    garageSlug: DEMO_PUBLIC_GARAGE_PARIS.slug,
    garageTitle: DEMO_PUBLIC_GARAGE_PARIS.title,
    garageCity: DEMO_PUBLIC_GARAGE_PARIS.city,
    garagePostalCode: DEMO_PUBLIC_GARAGE_PARIS.postalCode,
    garagePhone: DEMO_PUBLIC_GARAGE_PARIS.phone,
    garageWhatsapp: DEMO_PUBLIC_GARAGE_PARIS.whatsapp,
    garageEmail: DEMO_PUBLIC_GARAGE_PARIS.email,
    showInGlobalMarketplace: true,
    vehicleId: 'demo_pub_toyota_yaris',
    brand: 'Toyota',
    model: 'Yaris',
    commercialDesignation: '116h Hybride Dynamic Business',
    year: 2022,
    mileage: 31200,
    fuelType: 'Hybride',
    transmission: 'Automatique',
    powerHp: 116,
    color: 'Blanc Nacré',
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
      nextListings[item.vehicleId] = item;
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
    const snap = await getDoc(doc(db, 'public_garages', normalizedSlug));
    if (snap.exists()) {
      const data = snap.data() as PublicGarageProfile;
      const sameGarage = data.garageId === currentGarageId;
      const sameOwnerSingle =
        Boolean(currentOwnerId) &&
        data.ownerId === currentOwnerId &&
        data.garageId === currentGarageId;
      if (!sameGarage && !sameOwnerSingle) {
        return { available: false, normalizedSlug, reason: 'taken' };
      }
    }
  } catch {
    // Offline or unauthenticated read error falls back cleanly
  }

  return { available: true, normalizedSlug };
}

export async function syncPublicGarageProfile(params: {
  garageId?: string | null;
  ownerId?: string | null;
  settings: GarageSettings;
  previousSlug?: string;
}): Promise<PublicGarageProfile | null> {
  const garageId = params.garageId || params.settings.garageId || DEFAULT_GARAGE_ID;
  const ownerId = params.ownerId || auth.currentUser?.uid || 'garage_pro_dealer';
  const showroom = resolveShowroomSettingsFromGarage(params.settings, garageId);

  if (!isValidPublicSlug(showroom.slug)) {
    return null;
  }

  const profile = stripUndefined(
    buildPublicGaragePayload({
      garageId,
      ownerId,
      showroom,
      logoUrl: params.settings.logoDataUrl || '',
    })
  );

  // Update local cache
  const localGarages = readLocalGaragesMap();
  const prevSlug = params.previousSlug ? slugifyGarageSlug(params.previousSlug) : '';
  if (prevSlug && prevSlug !== profile.slug && localGarages[prevSlug]?.garageId === garageId) {
    delete localGarages[prevSlug];
  }
  localGarages[profile.slug] = profile;
  writeLocalGaragesMap(localGarages);

  // Update local listings metadata referencing this garageId
  const localListings = readLocalListingsMap();
  let listingsMutated = false;
  for (const [id, listing] of Object.entries(localListings)) {
    if (listing.garageId === garageId) {
      if (!profile.enabled) {
        delete localListings[id];
      } else {
        localListings[id] = {
          ...listing,
          garageSlug: profile.slug,
          garageTitle: profile.title,
          garageCity: profile.city || '',
          garagePostalCode: profile.postalCode || '',
          garagePhone: profile.phone || '',
          garageWhatsapp: profile.whatsapp || '',
          garageEmail: profile.email || '',
          showInGlobalMarketplace: Boolean(profile.enabled && profile.showInGlobalMarketplace),
          updatedAt: profile.updatedAt,
        };
      }
      listingsMutated = true;
    }
  }
  if (listingsMutated) {
    writeLocalListingsMap(localListings);
  }

  if (!auth.currentUser) {
    return profile;
  }

  const targetPath = `public_garages/${profile.slug}`;
  try {
    // 1) Write new or updated public_garages/{slug} first (required by Firestore security rules for listings)
    await setDoc(doc(db, 'public_garages', profile.slug), profile);

    // 2) If slug changed, migrate existing listings owned by this garage/previousSlug before deleting old doc
    if (prevSlug && prevSlug !== profile.slug) {
      const oldListingsSnap = await getDocs(
        query(collection(db, 'public_listings'), where('garageSlug', '==', prevSlug), limit(150))
      );
      for (const lDoc of oldListingsSnap.docs) {
        const lData = lDoc.data() as PublicVehicleListing;
        if (lData.garageId !== garageId) continue;
        if (!profile.enabled) {
          await deleteDoc(doc(db, 'public_listings', lDoc.id)).catch(() => {});
        } else {
          await setDoc(
            doc(db, 'public_listings', lDoc.id),
            stripUndefined({
              ...lData,
              garageSlug: profile.slug,
              garageTitle: profile.title,
              garageCity: profile.city || '',
              garagePostalCode: profile.postalCode || '',
              garagePhone: profile.phone || '',
              garageWhatsapp: profile.whatsapp || '',
              garageEmail: profile.email || '',
              showInGlobalMarketplace: Boolean(profile.enabled && profile.showInGlobalMarketplace),
              updatedAt: profile.updatedAt,
            })
          );
        }
      }
      await deleteDoc(doc(db, 'public_garages', prevSlug)).catch(() => {});
    }

    return profile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, targetPath);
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
    // Ignore not-found or permission issue if doc never existed in public_listings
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
  const ownerId = params.ownerId || vehicle.userId || auth.currentUser?.uid || 'garage_pro_dealer';
  const showroom = resolveShowroomSettingsFromGarage(settings, garageId);
  const garageProfile = buildPublicGaragePayload({
    garageId,
    ownerId,
    showroom,
    logoUrl: settings.logoDataUrl || '',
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

  const path = `public_listings/${vehicle.id}`;
  try {
    // Ensure public_garages/{slug} exists & matches owner before writing listing (required by rules)
    await setDoc(doc(db, 'public_garages', garageProfile.slug), stripUndefined(garageProfile));
    await setDoc(doc(db, 'public_listings', vehicle.id), listing);
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncAllGaragePublicListings(params: {
  vehicles: Vehicle[];
  settings: GarageSettings;
  ownerId?: string | null;
  garageId?: string | null;
  previousSlug?: string;
}): Promise<{ syncedCount: number; removedCount: number }> {
  const garageId = params.garageId || params.settings.garageId || DEFAULT_GARAGE_ID;
  const ownerId = params.ownerId || auth.currentUser?.uid || 'garage_pro_dealer';
  const profile = await syncPublicGarageProfile({
    garageId,
    ownerId,
    settings: params.settings,
    previousSlug: params.previousSlug,
  });

  let syncedCount = 0;
  let removedCount = 0;

  const scopedVehicles = params.vehicles.filter(
    (v) => !v.garageId || v.garageId === garageId
  );

  for (const v of scopedVehicles) {
    if (profile && shouldVehicleBePublished(v, profile)) {
      const listing = stripUndefined(buildPublicListingPayload({ vehicle: v, garage: profile }));
      const localListings = readLocalListingsMap();
      localListings[v.id] = listing;
      writeLocalListingsMap(localListings);

      if (auth.currentUser) {
        try {
          await setDoc(doc(db, 'public_listings', v.id), listing);
        } catch (err) {
          console.warn('syncAllGaragePublicListings write warning:', v.id, err);
        }
      }
      syncedCount += 1;
    } else if (v.publishedToPublic || readLocalListingsMap()[v.id]) {
      await removePublicListing(v.id);
      removedCount += 1;
    }
  }

  return { syncedCount, removedCount };
}

export async function fetchPublicGarageBySlug(rawSlug: string): Promise<PublicGarageProfile | null> {
  const slug = slugifyGarageSlug(rawSlug);
  if (!isValidPublicSlug(slug)) return null;

  try {
    const snap = await getDoc(doc(db, 'public_garages', slug));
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

export async function fetchPublicListingsForGarage(rawSlug: string): Promise<PublicVehicleListing[]> {
  const slug = slugifyGarageSlug(rawSlug);
  if (!isValidPublicSlug(slug)) return [];

  const mergedById = new Map<string, PublicVehicleListing>();

  const localListings = readLocalListingsMap();
  for (const item of Object.values(localListings)) {
    if (item.garageSlug === slug && item.status !== 'sold') {
      mergedById.set(item.vehicleId, item);
    }
  }

  if (slug === DEMO_PUBLIC_GARAGE.slug || slug === DEMO_PUBLIC_GARAGE_PARIS.slug) {
    for (const demo of DEMO_PUBLIC_LISTINGS) {
      if (demo.garageSlug === slug && !mergedById.has(demo.vehicleId)) {
        mergedById.set(demo.vehicleId, demo);
      }
    }
  }

  try {
    const q = query(
      collection(db, 'public_listings'),
      where('garageSlug', '==', slug),
      limit(120)
    );
    const snap = await getDocs(q);
    snap.forEach((d) => {
      const item = d.data() as PublicVehicleListing;
      if (item.status !== 'sold') {
        mergedById.set(d.id, { ...item, vehicleId: item.vehicleId || d.id });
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
  for (const item of Object.values(localListings)) {
    const g = localGarages[item.garageSlug];
    if (
      item.status !== 'sold' &&
      item.showInGlobalMarketplace &&
      (!g || (g.enabled && g.showInGlobalMarketplace))
    ) {
      mergedById.set(item.vehicleId, item);
    }
  }

  let hasCloudListings = false;
  try {
    const q = query(
      collection(db, 'public_listings'),
      where('showInGlobalMarketplace', '==', true),
      limit(150)
    );
    const snap = await getDocs(q);
    snap.forEach((d) => {
      const item = d.data() as PublicVehicleListing;
      if (item.status !== 'sold') {
        hasCloudListings = true;
        mergedById.set(d.id, { ...item, vehicleId: item.vehicleId || d.id });
      }
    });
  } catch (err) {
    console.warn('fetchGlobalMarketplaceListings warning:', err);
  }

  // Show curated demo listings if neither cloud nor local garages have populated listings yet
  if (!hasCloudListings && mergedById.size === 0) {
    const seeded = seedLocalDemoShowroomIfEmpty();
    for (const item of Object.values(seeded.listings)) {
      if (item.showInGlobalMarketplace && item.status !== 'sold') {
        mergedById.set(item.vehicleId, item);
      }
    }
  }

  return Array.from(mergedById.values());
}
