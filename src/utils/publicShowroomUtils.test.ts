import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPublicCarPath,
  buildPublicGaragePayload,
  buildPublicInquiryPayload,
  buildPublicListingPayload,
  buildPublicVehicleTechnicalRows,
  buildStandalonePublicListingPayload,
  filterPublicListings,
  FORBIDDEN_PUBLIC_LISTING_KEYS,
  formatFirstRegistrationDate,
  getPublicListingId,
  isValidPublicSlug,
  mapVehicleBodyTypeToPublic,
  normalizeCritAir,
  normalizeWhatsappHref,
  parsePublicRoute,
  PUBLIC_LISTING_ALLOWED_KEYS,
  shouldVehicleBePublished,
  slugifyGarageSlug,
  sortPublicListings,
  stripCoordinatesFromPayload,
  validatePublicInquiryInput,
  validateStandaloneListingInput,
} from './publicShowroomUtils';
import { PublicGarageProfile, Vehicle } from '../types/garage';

const SAMPLE_GARAGE: PublicGarageProfile = {
  garageId: 'garage_lyon_1',
  ownerId: 'owner_uid_123',
  slug: 'garage-prestige-lyon',
  enabled: true,
  showInGlobalMarketplace: true,
  title: 'Garage Prestige Lyon',
  description: 'Véhicules révisés et garantis.',
  city: 'Lyon',
  postalCode: '69007',
  phone: '06 12 34 56 78',
  email: 'contact@prestige-lyon.fr',
  whatsapp: '0612345678',
  accentColor: '#294E7A',
  updatedAt: '2026-12-09T10:00:00.000Z',
};

function makeSensitiveVehicle(overrides: Partial<Vehicle> = {}): Vehicle {
  return {
    id: 'veh_101',
    userId: 'owner_uid_123',
    garageId: 'garage_lyon_1',
    make: 'Peugeot',
    model: '3008',
    trim: 'GT Line EAT8',
    commercialDesignation: '1.5 BlueHDi 130ch GT Line EAT8',
    year: 2021,
    mileage: 54000,
    vin: 'VF3MJYHZPMS123456',
    registrationNumber: 'FZ-308-LY',
    fuelType: 'Diesel',
    gearbox: 'Automatique',
    powerHp: 130,
    color: 'Gris Artense',
    purchaseDate: '2026-09-12',
    purchasePrice: 14200,
    targetSalePrice: 19900,
    supplierId: 'sup_private_1',
    supplierName: 'Jean Dupont (Vendeur privé)',
    clientId: 'client_99',
    status: 'for_sale',
    purchaseStatus: 'micro',
    purchaseBasis: 'company',
    purchasePaymentMethod: 'bank_transfer',
    sellerProfileId: 'biz_profile_1',
    photos: ['data:image/jpeg;base64,AAA', 'data:image/jpeg;base64,BBB'],
    documents: [{ id: 'doc_1', name: 'Carte grise', url: 'data:...', date: '2026-09-12', type: 'carte_grise' }],
    buyerInfo: {
      fullName: 'Paul Martin',
      address: '10 Rue Victor Hugo, Lyon',
      salePrice: 19500,
      saleDate: '2026-10-01',
      phone: '0600000000',
    },
    repairCostTotal: 650,
    generalExpensesTotal: 220,
    totalExpenses: 870,
    totalInvested: 15070,
    netProfit: 4830,
    marginPercentage: 24.27,
    createdByRole: 'employee',
    createdByUserId: 'emp_uid_999',
    createdByName: 'Employé Secret',
    createdByEmail: 'employe@secret.fr',
    publishedToPublic: true,
    publicDescription: 'Première main, carnet d’entretien complet Peugeot.',
    createdAt: '2026-09-12T10:00:00.000Z',
    updatedAt: '2026-12-09T10:00:00.000Z',
    ...overrides,
  };
}

test('buildPublicListingPayload strips all internal, financial, VIN, plate, buyer, and employee fields', () => {
  const vehicle = makeSensitiveVehicle();
  const noisyVehicle = {
    ...vehicle,
    expenses: [{ id: 'e1', amount: 150 }],
    repairs: [{ id: 'r1', laborCost: 300 }],
    margin: 4830,
    buyer: { fullName: 'Hidden Buyer' },
  } as unknown as Vehicle;

  const listing = buildPublicListingPayload({
    vehicle: noisyVehicle,
    garage: SAMPLE_GARAGE,
    updatedAt: '2026-12-09T12:00:00.000Z',
  });

  for (const forbiddenKey of FORBIDDEN_PUBLIC_LISTING_KEYS) {
    assert.equal(
      Object.prototype.hasOwnProperty.call(listing, forbiddenKey),
      false,
      `Forbidden key "${forbiddenKey}" leaked into public listing!`
    );
  }

  const allowedSet = new Set<string>(PUBLIC_LISTING_ALLOWED_KEYS);
  for (const key of Object.keys(listing)) {
    assert.equal(allowedSet.has(key), true, `Unexpected key "${key}" in public listing`);
  }

  assert.equal(listing.id, 'veh_101');
  assert.equal(listing.source, 'inventory');
  assert.equal(listing.vehicleId, 'veh_101');
  assert.equal(listing.garageSlug, 'garage-prestige-lyon');
  assert.equal(listing.garageCity, 'Lyon');
  assert.equal(listing.garagePostalCode, '69007');
  assert.equal(listing.brand, 'Peugeot');
  assert.equal(listing.model, '3008');
  assert.equal(listing.commercialDesignation, '1.5 BlueHDi 130ch GT Line EAT8');
  assert.equal(listing.sellingPrice, 19900);
  assert.equal(listing.powerHp, 130);
  assert.equal(listing.color, 'Gris Artense');
  assert.equal(listing.photos.length, 2);
});

test('shouldVehicleBePublished unpublishes sold vehicles and disabled showrooms', () => {
  assert.equal(shouldVehicleBePublished({ status: 'for_sale', publishedToPublic: true }, SAMPLE_GARAGE), true);
  assert.equal(shouldVehicleBePublished({ status: 'preparation', publishedToPublic: true }, SAMPLE_GARAGE), true);
  assert.equal(shouldVehicleBePublished({ status: 'sold', publishedToPublic: true }, SAMPLE_GARAGE), false);
  assert.equal(shouldVehicleBePublished({ status: 'for_sale', publishedToPublic: false }, SAMPLE_GARAGE), false);
  assert.equal(
    shouldVehicleBePublished(
      { status: 'for_sale', publishedToPublic: true },
      { ...SAMPLE_GARAGE, enabled: false }
    ),
    false
  );
});

test('slugifyGarageSlug and isValidPublicSlug normalize French accents and punctuation', () => {
  assert.equal(slugifyGarageSlug('Garage Étoile & Prestige Lyon!'), 'garage-etoile-prestige-lyon');
  assert.equal(isValidPublicSlug('garage-etoile-prestige-lyon'), true);
  assert.equal(isValidPublicSlug('a'), false);
  assert.equal(isValidPublicSlug('bad slug!'), false);
});

test('parsePublicRoute recognizes showroom, catalogue, and nested /car/:listingId detail URLs', () => {
  assert.deepEqual(parsePublicRoute('/v/garage-lyon', ''), { kind: 'showroom', slug: 'garage-lyon' });
  assert.deepEqual(parsePublicRoute('/v/garage-lyon/', ''), { kind: 'showroom', slug: 'garage-lyon' });
  assert.deepEqual(parsePublicRoute('/v/garage-lyon/car/veh_101', ''), {
    kind: 'showroom_car',
    slug: 'garage-lyon',
    listingId: 'veh_101',
  });
  assert.deepEqual(parsePublicRoute('/', '?showroom=Garage+Paris+15'), {
    kind: 'showroom',
    slug: 'garage-paris-15',
  });
  assert.deepEqual(parsePublicRoute('/', '?showroom=garage-lyon&car=standalone_77'), {
    kind: 'showroom_car',
    slug: 'garage-lyon',
    listingId: 'standalone_77',
  });
  assert.deepEqual(parsePublicRoute('/catalogue', ''), { kind: 'marketplace' });
  assert.deepEqual(parsePublicRoute('/marketplace/', ''), { kind: 'marketplace' });
  assert.deepEqual(parsePublicRoute('/catalogue/car/veh_202', ''), {
    kind: 'marketplace_car',
    listingId: 'veh_202',
  });
  assert.deepEqual(parsePublicRoute('/marketplace/car/standalone_5/', ''), {
    kind: 'marketplace_car',
    listingId: 'standalone_5',
  });
  assert.deepEqual(parsePublicRoute('/', '?view=catalogue'), { kind: 'marketplace' });
  assert.equal(parsePublicRoute('/', ''), null);
  assert.equal(parsePublicRoute('/admin', ''), null);
  assert.equal(buildPublicCarPath('showroom', 'Garage Lyon!', 'standalone_9'), '/v/garage-lyon/car/standalone_9');
  assert.equal(buildPublicCarPath('marketplace', 'garage-lyon', 'veh_101'), '/catalogue/car/veh_101');
});

test('filterPublicListings & sortPublicListings filter by city/postal department, price, year, fuel, and sort cleanly', () => {
  const l1 = buildPublicListingPayload({
    vehicle: makeSensitiveVehicle({ id: 'v1', make: 'Peugeot', year: 2021, mileage: 54000, targetSalePrice: 19900, fuelType: 'Diesel', gearbox: 'Automatique' }),
    garage: SAMPLE_GARAGE,
    updatedAt: '2026-12-01T10:00:00.000Z',
  });
  const l2 = buildPublicListingPayload({
    vehicle: makeSensitiveVehicle({ id: 'v2', make: 'Renault', model: 'Clio V', year: 2023, mileage: 18000, targetSalePrice: 14500, fuelType: 'Essence', gearbox: 'Manuelle' }),
    garage: { ...SAMPLE_GARAGE, garageId: 'g2', slug: 'auto-paris-15', title: 'Auto Paris 15', city: 'Paris', postalCode: '75015' },
    updatedAt: '2026-12-08T10:00:00.000Z',
  });

  assert.equal(filterPublicListings([l1, l2], { cityOrDept: '75' }).length, 1);
  assert.equal(filterPublicListings([l1, l2], { cityOrDept: 'Lyon' }).length, 1);
  assert.equal(filterPublicListings([l1, l2], { maxPrice: 16000 }).length, 1);
  assert.equal(filterPublicListings([l1, l2], { minYear: 2022, fuelType: 'Essence' }).length, 1);

  const byPriceAsc = sortPublicListings([l1, l2], 'price_asc');
  assert.equal(byPriceAsc[0].vehicleId, 'v2');
  const byNewest = sortPublicListings([l1, l2], 'newest');
  assert.equal(byNewest[0].vehicleId, 'v2');
});

test('buildPublicGaragePayload and normalizeWhatsappHref sanitize fields properly', () => {
  const profile = buildPublicGaragePayload({
    garageId: 'g1',
    ownerId: 'u1',
    showroom: {
      enabled: true,
      slug: 'Mon Garage Auto!',
      showInGlobalMarketplace: true,
      title: '  Mon Garage Auto  ',
      description: 'Description publique',
      city: 'Marseille',
      postalCode: '13001',
      phone: '06 11 22 33 44',
      email: 'ventes@mongarage.fr',
      whatsapp: '06 11 22 33 44',
    },
  });
  assert.equal(profile.slug, 'mon-garage-auto');
  assert.equal(profile.title, 'Mon Garage Auto');
  assert.equal(normalizeWhatsappHref(profile.whatsapp), 'https://wa.me/33611223344');
});

test('buildStandalonePublicListingPayload creates standalone listing with vehicleId null and sanitized keys', () => {
  const errorsBad = validateStandaloneListingInput({
    brand: '',
    model: 'Golf',
    year: 1850,
    mileage: -10,
    sellingPrice: '',
  });
  assert.equal(errorsBad.brand, true);
  assert.equal(errorsBad.year, true);
  assert.equal(errorsBad.mileage, true);
  assert.equal(errorsBad.sellingPrice, true);

  const errorsOk = validateStandaloneListingInput({
    brand: 'Volkswagen',
    model: 'Golf 8',
    year: 2022,
    mileage: 32000,
    sellingPrice: 23500,
  });
  assert.deepEqual(errorsOk, {});

  const standalone = buildStandalonePublicListingPayload({
    listingId: 'standalone_golf8',
    garage: SAMPLE_GARAGE,
    input: {
      brand: 'Volkswagen',
      model: 'Golf 8',
      commercialDesignation: '2.0 TDI 150 DSG7 R-Line',
      year: 2022,
      mileage: 32000,
      fuelType: 'Diesel',
      transmission: 'Automatique',
      powerHp: 150,
      color: 'Noir Intense',
      sellingPrice: 23500,
      description: 'Véhicule directement ajouté sur la vitrine.',
      photos: ['data:image/jpeg;base64,ABC'],
      showInGlobalMarketplace: false,
    },
    updatedAt: '2026-12-10T10:00:00.000Z',
  });

  assert.equal(standalone.id, 'standalone_golf8');
  assert.equal(getPublicListingId(standalone), 'standalone_golf8');
  assert.equal(standalone.source, 'standalone');
  assert.equal(standalone.vehicleId, null);
  assert.equal(standalone.showInGlobalMarketplace, false);

  const allowedSet = new Set<string>(PUBLIC_LISTING_ALLOWED_KEYS);
  for (const key of Object.keys(standalone)) {
    assert.equal(allowedSet.has(key), true, `Unexpected key "${key}" in standalone listing`);
  }
});

test('validatePublicInquiryInput & buildPublicInquiryPayload attach vehicle data and validate required fields', () => {
  const invalid = validatePublicInquiryInput({
    firstName: '',
    lastName: '   ',
    phone: '123',
    email: 'not-an-email',
    message: '',
  });
  assert.equal(invalid.firstName, true);
  assert.equal(invalid.lastName, true);
  assert.equal(invalid.phone, true);
  assert.equal(invalid.email, true);
  assert.equal(invalid.message, true);

  // Valid without optional email
  const validNoEmail = validatePublicInquiryInput({
    firstName: 'Marc',
    lastName: 'Lefèvre',
    phone: '+33 6 44 55 66 77',
    email: '',
    message: 'Bonjour, cette voiture est-elle toujours disponible ?',
  });
  assert.deepEqual(validNoEmail, {});

  const listing = buildStandalonePublicListingPayload({
    listingId: 'standalone_clio',
    garage: SAMPLE_GARAGE,
    input: {
      brand: 'Renault',
      model: 'Clio V',
      commercialDesignation: 'TCe 90 Techno',
      year: 2023,
      mileage: 19500,
      sellingPrice: 15900,
      photos: ['https://example.com/clio.jpg'],
      showInGlobalMarketplace: true,
    },
  });

  const inquiry = buildPublicInquiryPayload({
    id: 'inq_test_1',
    listing,
    ownerId: 'owner_uid_123',
    vehicleUrl: '/v/garage-prestige-lyon/car/standalone_clio',
    input: {
      firstName: '  Marc ',
      lastName: ' Lefèvre ',
      phone: '06 44 55 66 77',
      email: 'marc@example.fr',
      message: 'Je souhaite réserver un essai samedi.',
    },
    createdAt: '2026-12-10T11:00:00.000Z',
  });

  assert.equal(inquiry.listingId, 'standalone_clio');
  assert.equal(inquiry.vehicleId, null);
  assert.equal(inquiry.brand, 'Renault');
  assert.equal(inquiry.model, 'Clio V');
  assert.equal(inquiry.sellingPrice, 15900);
  assert.equal(inquiry.vehicleTitle, 'Renault Clio V · TCe 90 Techno');
  assert.equal(inquiry.vehiclePhoto, 'https://example.com/clio.jpg');
  assert.equal(inquiry.vehicleUrl, '/v/garage-prestige-lyon/car/standalone_clio');
  assert.equal(inquiry.firstName, 'Marc');
  assert.equal(inquiry.lastName, 'Lefèvre');
  assert.equal(inquiry.read, false);
});

test('filterPublicListings keeps vehicles with empty fuel/transmission and sellingPrice === 0 under default filters', () => {
  const minimalVehicle = makeSensitiveVehicle({
    id: 'veh_minimal',
    make: '',
    model: '',
    commercialDesignation: 'Clio IV',
    fuelType: '',
    gearbox: '',
    targetSalePrice: 0,
    powerHp: 0,
  });
  const listing = buildPublicListingPayload({
    vehicle: minimalVehicle,
    garage: SAMPLE_GARAGE,
  });

  assert.equal(listing.brand.length > 0, true);
  assert.equal(listing.model.length > 0, true);
  assert.equal(listing.sellingPrice, 0);
  assert.equal(listing.powerHp, undefined);

  const allowedSet = new Set<string>(PUBLIC_LISTING_ALLOWED_KEYS);
  for (const key of Object.keys(listing)) {
    assert.equal(allowedSet.has(key), true, `Unexpected key "${key}"`);
  }

  const res = filterPublicListings([listing], {
    search: '',
    brand: 'all',
    fuelType: 'all',
    transmission: 'all',
    maxPrice: 0,
  });
  assert.equal(res.length, 1);
});

import { getEligibleGarageVehiclesForShowroom } from './publicShowroomUtils';

test('getEligibleGarageVehiclesForShowroom excludes sold, other garage, and already published vehicles', () => {
  const eligible = makeSensitiveVehicle({
    id: 'veh_eligible',
    garageId: 'garage_lyon_1',
    status: 'for_sale',
    publishedToPublic: false,
  });
  const soldVeh = makeSensitiveVehicle({
    id: 'veh_sold',
    garageId: 'garage_lyon_1',
    status: 'sold',
    publishedToPublic: false,
  });
  const alreadyFlagged = makeSensitiveVehicle({
    id: 'veh_flagged',
    garageId: 'garage_lyon_1',
    status: 'for_sale',
    publishedToPublic: true,
  });
  const listedInCloud = makeSensitiveVehicle({
    id: 'veh_listed',
    garageId: 'garage_lyon_1',
    status: 'for_sale',
    publishedToPublic: false,
  });
  const otherGarage = makeSensitiveVehicle({
    id: 'veh_other',
    garageId: 'garage_paris_2',
    status: 'for_sale',
    publishedToPublic: false,
  });

  const result = getEligibleGarageVehiclesForShowroom(
    [eligible, soldVeh, alreadyFlagged, listedInCloud, otherGarage],
    'garage_lyon_1',
    [{ id: 'veh_listed', vehicleId: 'veh_listed', source: 'inventory' }]
  );

  assert.deepEqual(
    result.map((v) => v.id),
    ['veh_eligible']
  );
});

test('buildPublicListingPayload auto-populates French Carte Grise specs while still hiding VIN/plate/D.2/prices', () => {
  const vehicle = makeSensitiveVehicle({
    firstRegistrationDate: '2021-06-15',
    bodyType: 'BREAK',
    typeVariantVersion: 'SECRET-CNIT-D2',
    versionConstructeur: '3008 1.5 BlueHDi 130ch S&S GT Line EAT8',
    finitionConstructeur: 'GT Line',
    doors: 5,
    seats: 5,
    fiscalPowerCv: 7,
    powerHp: 130,
    critAir: '2',
    warrantyMonths: 12,
  });

  const listing = buildPublicListingPayload({
    vehicle,
    garage: SAMPLE_GARAGE,
  });

  assert.equal(listing.versionConstructeur, '3008 1.5 BlueHDi 130ch S&S GT Line EAT8');
  assert.equal(listing.finitionConstructeur, 'GT Line');
  assert.equal(listing.firstRegistrationDate, '2021-06-15');
  assert.equal(formatFirstRegistrationDate(listing.firstRegistrationDate), '15/06/2021');
  assert.equal(listing.bodyType, 'Break');
  assert.equal(listing.doors, 5);
  assert.equal(listing.seats, 5);
  assert.equal(listing.fiscalPowerCv, 7);
  assert.equal(listing.powerHp, 130);
  assert.equal(listing.critAir, '2');
  assert.equal(listing.warrantyMonths, 12);

  for (const forbiddenKey of FORBIDDEN_PUBLIC_LISTING_KEYS) {
    assert.equal(Object.prototype.hasOwnProperty.call(listing, forbiddenKey), false);
  }
});

test('buildStandalonePublicListingPayload sanitizes French technical specs including CritAir 0 and omits invalid/empty values', () => {
  assert.equal(normalizeCritAir('0'), '0');
  assert.equal(normalizeCritAir("Crit'Air 1"), '1');
  assert.equal(normalizeCritAir('9'), undefined);
  assert.equal(mapVehicleBodyTypeToPublic('CI'), 'Berline');

  const listing = buildStandalonePublicListingPayload({
    listingId: 'standalone_megane_etech',
    garage: SAMPLE_GARAGE,
    input: {
      brand: 'Renault',
      model: 'Mégane E-Tech',
      versionConstructeur: 'EV60 220ch super charge Techno',
      finitionConstructeur: 'Techno',
      year: 2023,
      firstRegistrationDate: '06/2023',
      mileage: 14000,
      fuelType: 'Électrique',
      transmission: 'Automatique',
      bodyType: 'SUV / 4x4',
      doors: '5',
      seats: '5',
      fiscalPowerCv: '4',
      powerHp: '220',
      critAir: '0',
      color: 'Bleu Nocturne',
      warrantyMonths: '0',
      sellingPrice: 28900,
    },
  });

  assert.equal(listing.critAir, '0');
  assert.equal(listing.doors, 5);
  assert.equal(listing.seats, 5);
  assert.equal(listing.fiscalPowerCv, 4);
  assert.equal(listing.powerHp, 220);
  assert.equal(listing.firstRegistrationDate, '06/2023');
  assert.equal(listing.warrantyMonths, undefined);

  const allowedSet = new Set<string>(PUBLIC_LISTING_ALLOWED_KEYS);
  for (const key of Object.keys(listing)) {
    assert.equal(allowedSet.has(key), true, `Unexpected key "${key}" in standalone listing`);
  }
});

test('filterPublicListings & sortPublicListings filter by distance radius (10..100 km vs All France) and sort nearest-first', () => {
  // Buyer at Lyon Bellecour (45.7578, 4.8320)
  const buyerLyon = { lat: 45.7578, lng: 4.832 };

  // Listing 1: Lyon 7e (~3 km)
  const nearLyon = buildPublicListingPayload({
    vehicle: makeSensitiveVehicle({ id: 'v_lyon', make: 'Peugeot' }),
    garage: { ...SAMPLE_GARAGE, lat: 45.733631, lng: 4.840586 },
    updatedAt: '2026-12-01T10:00:00.000Z',
  });

  // Listing 2: Villefranche-sur-Saone (~28 km from Lyon)
  const mediumVillefranche = buildPublicListingPayload({
    vehicle: makeSensitiveVehicle({ id: 'v_villefranche', make: 'Renault' }),
    garage: {
      ...SAMPLE_GARAGE,
      garageId: 'g_villefranche',
      slug: 'garage-villefranche',
      city: 'Villefranche-sur-Saône',
      postalCode: '69400',
      lat: 45.9896,
      lng: 4.7192,
    },
    updatedAt: '2026-12-03T10:00:00.000Z',
  });

  // Listing 3: Paris 17e (~395 km from Lyon)
  const farParis = buildPublicListingPayload({
    vehicle: makeSensitiveVehicle({ id: 'v_paris', make: 'Toyota' }),
    garage: {
      ...SAMPLE_GARAGE,
      garageId: 'g_paris',
      slug: 'atelier-paris',
      city: 'Paris',
      postalCode: '75017',
      lat: 48.8846,
      lng: 2.3095,
    },
    updatedAt: '2026-12-09T10:00:00.000Z',
  });

  // Listing 4: Missing coordinates
  const noCoords = buildPublicListingPayload({
    vehicle: makeSensitiveVehicle({ id: 'v_nocoords', make: 'Audi' }),
    garage: { ...SAMPLE_GARAGE, lat: undefined, lng: undefined },
    updatedAt: '2026-12-10T10:00:00.000Z',
  });

  const all = [farParis, noCoords, mediumVillefranche, nearLyon];

  // Propagated coordinates exist on listings from geocoded garages
  assert.equal(nearLyon.lat, 45.733631);
  assert.equal(nearLyon.lng, 4.840586);
  assert.equal(noCoords.lat, undefined);

  // 10 km -> only Lyon
  assert.deepEqual(
    filterPublicListings(all, { buyerLocation: buyerLyon, radiusKm: 10 }).map((l) => l.id),
    ['v_lyon']
  );

  // 30 km -> Lyon + Villefranche
  assert.deepEqual(
    filterPublicListings(all, { buyerLocation: buyerLyon, radiusKm: 30 }).map((l) => l.id),
    ['v_villefranche', 'v_lyon']
  );

  // All France (radiusKm: null) even with buyerLocation -> keeps all including noCoords
  assert.equal(
    filterPublicListings(all, { buyerLocation: buyerLyon, radiusKm: null, cityOrDept: 'Lyon (69002)' }).length,
    4
  );

  // Text fallback when buyerLocation is null
  assert.deepEqual(
    filterPublicListings(all, { buyerLocation: null, radiusKm: null, cityOrDept: '75017' }).map((l) => l.id),
    ['v_paris']
  );

  // Nearest-first sorting puts Lyon -> Villefranche -> Paris -> noCoords
  const sorted = sortPublicListings(all, 'distance_asc', buyerLyon);
  assert.deepEqual(
    sorted.map((l) => l.id),
    ['v_lyon', 'v_villefranche', 'v_paris', 'v_nocoords']
  );

  // Coordinate stripping removes lat/lng while keeping all other keys intact
  const stripped = stripCoordinatesFromPayload(nearLyon);
  assert.equal('lat' in stripped, false);
  assert.equal('lng' in stripped, false);
  assert.equal(stripped.garageCity, 'Lyon');
  assert.equal(stripped.brand, 'Peugeot');
});

test('buildPublicVehicleTechnicalRows excludes the 6 right-card summary specs and avoids year duplication', () => {
  const fullListing = buildStandalonePublicListingPayload({
    listingId: 'standalone_tech_full',
    garage: SAMPLE_GARAGE,
    input: {
      brand: 'Peugeot',
      model: '3008',
      versionConstructeur: '1.5 BlueHDi 130ch S&S EAT8',
      finitionConstructeur: 'GT Line',
      year: 2021,
      firstRegistrationDate: '2021-06-15',
      mileage: 54000,
      fuelType: 'Diesel',
      transmission: 'Automatique',
      bodyType: 'SUV / 4x4',
      doors: 5,
      seats: 5,
      fiscalPowerCv: 7,
      powerHp: 130,
      critAir: '2',
      color: 'Gris Artense',
      warrantyMonths: 12,
      sellingPrice: 19900,
    },
  });

  const rowsWithFirstReg = buildPublicVehicleTechnicalRows(fullListing);
  assert.deepEqual(
    rowsWithFirstReg.map((r) => r.key),
    ['brand', 'model', 'version', 'finition', 'year', 'bodyType', 'doors', 'seats', 'color', 'warranty']
  );
  assert.equal(rowsWithFirstReg.find((r) => r.key === 'warranty')?.value, '12 mois');
  assert.equal(rowsWithFirstReg.find((r) => r.key === 'color')?.value, 'Gris Artense');

  // When firstRegistrationDate is absent, right card already displays "Année", so left rows omit year too
  const noFirstRegRows = buildPublicVehicleTechnicalRows({
    ...fullListing,
    firstRegistrationDate: '',
    finitionConstructeur: '',
    warrantyMonths: undefined,
  });
  assert.deepEqual(
    noFirstRegRows.map((r) => r.key),
    ['brand', 'model', 'version', 'bodyType', 'doors', 'seats', 'color']
  );
});

test('filterPublicListings filters by departmentCode ("35") and radiusKm === 0 ("Uniquement cette ville")', () => {
  const rennesCenter = { lat: 48.1173, lng: -1.6778 };

  const inRennes = buildPublicListingPayload({
    vehicle: makeSensitiveVehicle({ id: 'v_rennes' }),
    garage: {
      ...SAMPLE_GARAGE,
      garageId: 'g_rennes',
      slug: 'garage-rennes',
      city: 'Rennes',
      postalCode: '35000',
      lat: 48.1173,
      lng: -1.6778,
    },
  });

  const inSaintMalo = buildPublicListingPayload({
    vehicle: makeSensitiveVehicle({ id: 'v_saint_malo' }),
    garage: {
      ...SAMPLE_GARAGE,
      garageId: 'g_malo',
      slug: 'garage-malo',
      city: 'Saint-Malo',
      postalCode: '35400',
      lat: 48.6493,
      lng: -2.0257,
    },
  });

  const inParis = buildPublicListingPayload({
    vehicle: makeSensitiveVehicle({ id: 'v_paris' }),
    garage: {
      ...SAMPLE_GARAGE,
      garageId: 'g_paris',
      slug: 'garage-paris',
      city: 'Paris',
      postalCode: '75017',
      lat: 48.8846,
      lng: 2.3095,
    },
  });

  const all = [inRennes, inSaintMalo, inParis];

  // Department 35 keeps both Rennes (35000) and Saint-Malo (35400)
  assert.deepEqual(
    filterPublicListings(all, { departmentCode: '35' }).map((l) => l.id),
    ['v_rennes', 'v_saint_malo']
  );

  // Slider at 0 km ("Uniquement cette ville") keeps only Rennes
  assert.deepEqual(
    filterPublicListings(all, {
      buyerLocation: rennesCenter,
      buyerCity: 'Rennes',
      radiusKm: 0,
    }).map((l) => l.id),
    ['v_rennes']
  );

  // Slider at 70 km keeps Rennes + Saint-Malo (~64 km)
  assert.deepEqual(
    filterPublicListings(all, {
      buyerLocation: rennesCenter,
      buyerCity: 'Rennes',
      radiusKm: 70,
    }).map((l) => l.id),
    ['v_rennes', 'v_saint_malo']
  );
});



