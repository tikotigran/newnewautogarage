import test from 'node:test';
import assert from 'node:assert/strict';
import {
  arePublicListingsEqualForSync,
  areShowroomSettingsEqual,
  buildBrandFilterOptions,
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsEmbedUrl,
  buildModelFilterOptions,
  buildPublicCarPath,
  buildPublicGaragePayload,
  buildPublicInquiryPayload,
  buildPublicListingPayload,
  buildPublicReprisePath,
  buildPublicVehiclesPath,
  buildPublicVehicleTechnicalRows,
  buildRepriseClientReplyMailtoUrl,
  buildRepriseClientWhatsappUrl,
  buildRepriseGarageNotificationMailtoUrl,
  buildRepriseRequestPayload,
  buildStandalonePublicListingPayload,
  buildWazeNavigationUrl,
  copyMondayToWeekdays,
  countUnprocessedRepriseRequests,
  createDefaultWeeklySchedule,
  filterPublicListings,
  FORBIDDEN_PUBLIC_LISTING_KEYS,
  formatDayScheduleFr,
  formatFirstRegistrationDate,
  formatGroupedScheduleLines,
  formatPublicGarageFullAddress,
  formatPublicGarageLegalAddress,
  formatWeeklyScheduleSummaryFr,
  getCurrentFrenchWeekdayKey,
  getPublicListingId,
  getRepriseConditionLabel,
  getReprisePreferredContactLabel,
  getRepriseStatusFilterGroup,
  getRepriseYearOptions,
  getVisibleRepriseStepCount,
  hasPublicListingGarageMetadataChanged,
  isGarageOpenAtTime,
  isGarageRepriseEnabled,
  isValidPublicSlug,
  mapVehicleBodyTypeToPublic,
  matchesRepriseStatusFilter,
  normalizeCritAir,
  normalizeWhatsappHref,
  parsePublicRoute,
  pruneSelectedModelsForBrandChange,
  PUBLIC_GARAGE_SERVICE_OPTIONS,
  PUBLIC_LISTING_ALLOWED_KEYS,
  isAllowedRepriseImageFile,
  REPRISE_MANUAL_STATUS_OPTIONS,
  REPRISE_STATUS_OPTIONS,
  resolveCompanyLegalInfoFromSettings,
  resolveShowroomSettingsFromGarage,
  sanitizePublicGarageServices,
  sanitizeReprisePhotoUrls,
  sanitizeWeeklySchedule,
  SCHEDULE_TIME_OPTIONS,
  shouldVehicleBePublished,
  slugifyGarageSlug,
  sortPublicListings,
  stripCoordinatesFromPayload,
  validatePublicInquiryInput,
  validateRepriseRequestInput,
  validateStandaloneListingInput,
  WEEKDAY_KEYS,
  WEEKDAY_LABELS_FR,
} from './publicShowroomUtils';
import { DaySchedule, PublicGarageProfile, Vehicle, WeeklySchedule } from '../types/garage';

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

import {
  buildGarageBrandFilterOptions,
  countActiveMarketplaceFilters,
  getCollapsibleFilterSlice,
  getEligibleGarageVehiclesForShowroom,
  wrapCarouselPhotoIndex,
} from './publicShowroomUtils';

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

test('filterPublicListings supports multi-select brands/fuelTypes/transmissions, maxYear, and buildBrandFilterOptions', () => {
  const listings = [
    buildPublicListingPayload({
      vehicle: makeSensitiveVehicle({
        id: 'v1',
        make: 'Peugeot',
        year: 2020,
        fuelType: 'Diesel',
        gearbox: 'Automatique',
      }),
      garage: SAMPLE_GARAGE,
    }),
    buildPublicListingPayload({
      vehicle: makeSensitiveVehicle({
        id: 'v2',
        make: 'Peugeot',
        year: 2024,
        fuelType: 'Essence',
        gearbox: 'Manuelle',
      }),
      garage: SAMPLE_GARAGE,
    }),
    buildPublicListingPayload({
      vehicle: makeSensitiveVehicle({
        id: 'v3',
        make: 'Citroen',
        year: 2016,
        fuelType: 'Diesel',
        gearbox: 'Manuelle',
      }),
      garage: SAMPLE_GARAGE,
    }),
    buildPublicListingPayload({
      vehicle: makeSensitiveVehicle({
        id: 'v4',
        make: 'bugatti',
        year: 2025,
        fuelType: 'Essence',
        gearbox: 'Automatique',
      }),
      garage: SAMPLE_GARAGE,
    }),
  ];

  const brandCatalog = buildBrandFilterOptions(listings);
  assert.equal(brandCatalog.popular.length, 6);
  assert.equal(brandCatalog.popular.find((b) => b.label === 'Peugeot')?.count, 2);
  assert.equal(brandCatalog.popular.find((b) => b.label === 'Renault')?.count, 0);
  assert.ok(brandCatalog.alphabetical.some((b) => b.label === 'Citroen' && b.count === 1));
  assert.ok(brandCatalog.alphabetical.some((b) => b.label === 'Bugatti' && b.count === 1));

  // Multi-select brands (Peugeot + Bugatti)
  assert.deepEqual(
    filterPublicListings(listings, { brands: ['peugeot', 'bugatti'] }).map((l) => l.id),
    ['v1', 'v2', 'v4']
  );

  // Multi-select fuels + maxYear
  assert.deepEqual(
    filterPublicListings(listings, {
      fuelTypes: ['diesel', 'essence'],
      minYear: 2019,
      maxYear: 2022,
    }).map((l) => l.id),
    ['v1']
  );

  // Multi-select transmissions
  assert.deepEqual(
    filterPublicListings(listings, { transmissions: ['automatique'] }).map((l) => l.id),
    ['v1', 'v4']
  );
});

test('buildModelFilterOptions, pruneSelectedModelsForBrandChange, and filterPublicListings handle linked Marque -> Modèle', () => {
  const listings = [
    buildPublicListingPayload({
      vehicle: makeSensitiveVehicle({ id: 'm1', make: 'Peugeot', model: '308' }),
      garage: SAMPLE_GARAGE,
    }),
    buildPublicListingPayload({
      vehicle: makeSensitiveVehicle({ id: 'm2', make: 'Peugeot', model: '208' }),
      garage: SAMPLE_GARAGE,
    }),
    buildPublicListingPayload({
      vehicle: makeSensitiveVehicle({ id: 'm3', make: 'Peugeot', model: '308' }),
      garage: SAMPLE_GARAGE,
    }),
    buildPublicListingPayload({
      vehicle: makeSensitiveVehicle({ id: 'm4', make: 'Citroen', model: 'C4' }),
      garage: SAMPLE_GARAGE,
    }),
    buildPublicListingPayload({
      vehicle: makeSensitiveVehicle({ id: 'm5', make: 'bugatti', model: 'veyronn' }),
      garage: SAMPLE_GARAGE,
    }),
  ];

  // No brand selected -> shows all models with brand prefix
  const allModels = buildModelFilterOptions(listings, []);
  assert.equal(allModels.length, 4);
  assert.ok(allModels.some((m) => m.key === 'peugeot::308' && m.displayLabel === 'Peugeot 308' && m.count === 2));
  assert.ok(allModels.some((m) => m.key === 'bugatti::veyronn' && m.displayLabel === 'Bugatti Veyronn' && m.count === 1));

  // Single brand selected -> only Peugeot models, clean model label without repeating brand
  const peugeotModels = buildModelFilterOptions(listings, ['peugeot']);
  assert.deepEqual(
    peugeotModels.map((m) => `${m.modelLabel} (${m.count})`),
    ['208 (1)', '308 (2)']
  );

  // Two brands selected -> shows models of both brands with brand prefix
  const twoBrandModels = buildModelFilterOptions(listings, ['peugeot', 'citroen']);
  assert.deepEqual(
    twoBrandModels.map((m) => m.displayLabel),
    ['Citroen C4', 'Peugeot 208', 'Peugeot 308']
  );

  // Filtering by multiple selected models
  assert.deepEqual(
    filterPublicListings(listings, {
      brands: ['peugeot', 'citroen'],
      models: ['peugeot::308', 'citroen::c4'],
    }).map((l) => l.id),
    ['m1', 'm3', 'm4']
  );

  // Prune models when unchecking one of two brands
  assert.deepEqual(
    pruneSelectedModelsForBrandChange(
      ['peugeot::308', 'citroen::c4'],
      ['peugeot', 'citroen'],
      ['citroen']
    ),
    ['citroen::c4']
  );

  // Prune models when unchecking the last selected brand
  assert.deepEqual(
    pruneSelectedModelsForBrandChange(['peugeot::308'], ['peugeot'], []),
    []
  );
});

test('dealership official website fields sanitize cleanly and generate Maps/Waze URLs', () => {
  const showroomSettings = resolveShowroomSettingsFromGarage(
    {
      name: 'Garage Lumière',
      siret: '842 910 331 00018',
      streetNumber: '12',
      streetType: 'Rue',
      streetName: "de l'Industrie",
      postalCode: '69007',
      city: 'Lyon',
      phone: '04 78 00 11 22',
      email: 'contact@garage-lumiere.fr',
    },
    'garage_lumiere'
  );

  assert.equal(showroomSettings.streetAddress, "12 Rue de l'Industrie");
  assert.equal(showroomSettings.siret, '842 910 331 00018');
  assert.equal(showroomSettings.slug, 'garage-lumiere');

  const dedupedServices = sanitizePublicGarageServices([
    PUBLIC_GARAGE_SERVICE_OPTIONS[0],
    '  garantie mécanique  ',
    PUBLIC_GARAGE_SERVICE_OPTIONS[1],
    '',
    ...Array.from({ length: 15 }, (_, idx) => `Service ${idx + 1}`),
  ]);
  assert.equal(dedupedServices.length, 12);
  assert.equal(dedupedServices[0], 'Véhicules révisés et contrôlés');
  assert.equal(dedupedServices[1], 'garantie mécanique');

  const garagePayload = buildPublicGaragePayload({
    garageId: 'garage_lumiere',
    ownerId: 'owner_1',
    showroom: {
      ...showroomSettings,
      enabled: true,
      tagline: '  Véhicules contrôlés et garantis  ',
      aboutText: '  Notre équipe sélectionne chaque véhicule avec contrôle complet.  ',
      bannerImageUrl: 'https://example.com/banner.jpg',
      openingHours: 'Lun - Ven : 09h00 - 19h00 | Sam : 09h30 - 18h00',
      services: [PUBLIC_GARAGE_SERVICE_OPTIONS[0], PUBLIC_GARAGE_SERVICE_OPTIONS[1]],
    },
    lat: 45.733631,
    lng: 4.840586,
  });

  assert.equal(garagePayload.tagline, 'Véhicules contrôlés et garantis');
  assert.equal(
    garagePayload.aboutText,
    'Notre équipe sélectionne chaque véhicule avec contrôle complet.'
  );
  assert.equal(garagePayload.bannerImageUrl, 'https://example.com/banner.jpg');
  assert.equal(garagePayload.streetAddress, "12 Rue de l'Industrie");
  assert.equal(garagePayload.openingHours, 'Lun - Ven : 09h00 - 19h00 | Sam : 09h30 - 18h00');
  assert.equal(garagePayload.siret, '842 910 331 00018');
  assert.deepEqual(garagePayload.services, [
    'Véhicules révisés et contrôlés',
    'Garantie mécanique',
  ]);

  const fullAddress = formatPublicGarageFullAddress(garagePayload);
  assert.equal(fullAddress, "12 Rue de l'Industrie, 69007 Lyon");

  const mapsDir = buildGoogleMapsDirectionsUrl(fullAddress);
  assert.ok(mapsDir?.includes('google.com/maps/dir/?api=1&destination='));
  assert.ok(mapsDir?.includes(encodeURIComponent("12 Rue de l'Industrie, 69007 Lyon")));

  const mapsEmbed = buildGoogleMapsEmbedUrl(fullAddress);
  assert.ok(mapsEmbed?.includes('maps.google.com/maps?q='));
  assert.ok(mapsEmbed?.includes('output=embed'));

  const wazeUrl = buildWazeNavigationUrl(fullAddress, {
    lat: garagePayload.lat,
    lng: garagePayload.lng,
  });
  assert.equal(
    wazeUrl,
    `https://waze.com/ul?ll=45.733631,4.840586&q=${encodeURIComponent(fullAddress)}&navigate=yes`
  );
  assert.equal(buildGoogleMapsEmbedUrl('', undefined), null);
});

test('repriseEnabled defaults to true and respects explicit false override', () => {
  const defaultResolved = resolveShowroomSettingsFromGarage({ name: 'Garage Test' }, 'g1');
  assert.equal(defaultResolved.repriseEnabled, true);

  const disabledResolved = resolveShowroomSettingsFromGarage(
    {
      name: 'Garage Test',
      publicShowroom: {
        enabled: true,
        slug: 'garage-test',
        showInGlobalMarketplace: true,
        title: 'Garage Test',
        description: '',
        city: '',
        postalCode: '',
        phone: '',
        email: '',
        whatsapp: '',
        repriseEnabled: false,
      },
    },
    'g1'
  );
  assert.equal(disabledResolved.repriseEnabled, false);

  const garagePayloadDisabled = buildPublicGaragePayload({
    garageId: 'g1',
    ownerId: 'owner_1',
    showroom: disabledResolved,
  });
  assert.equal(isGarageRepriseEnabled(garagePayloadDisabled), false);
  assert.equal(isGarageRepriseEnabled({ repriseEnabled: undefined }), true);
});

test('repriseEmail is trimmed, clamped to 160 chars, and omitted from public payload when empty', () => {
  const withRepriseEmail = resolveShowroomSettingsFromGarage(
    {
      name: 'Garage Test',
      email: 'contact@garage-test.fr',
      publicShowroom: {
        enabled: true,
        slug: 'garage-test',
        showInGlobalMarketplace: true,
        title: 'Garage Test',
        description: '',
        city: '',
        postalCode: '',
        phone: '',
        email: 'contact@garage-test.fr',
        whatsapp: '',
        repriseEmail: '  reprise@garage-test.fr  ',
      },
    },
    'g1'
  );
  assert.equal(withRepriseEmail.repriseEmail, 'reprise@garage-test.fr');

  const payloadWithEmail = buildPublicGaragePayload({
    garageId: 'g1',
    ownerId: 'owner_1',
    showroom: withRepriseEmail,
  });
  assert.equal(payloadWithEmail.repriseEmail, 'reprise@garage-test.fr');
  assert.equal(payloadWithEmail.email, 'contact@garage-test.fr');

  const payloadWithoutEmail = buildPublicGaragePayload({
    garageId: 'g1',
    ownerId: 'owner_1',
    showroom: { ...withRepriseEmail, repriseEmail: '   ' },
  });
  assert.equal('repriseEmail' in payloadWithoutEmail, false);

  const oversized = `${'a'.repeat(180)}@example.fr`;
  const payloadClamped = buildPublicGaragePayload({
    garageId: 'g1',
    ownerId: 'owner_1',
    showroom: { ...withRepriseEmail, repriseEmail: oversized },
  });
  assert.equal(payloadClamped.repriseEmail?.length, 160);
});

test('validateRepriseRequestInput validates required vehicle/contact fields and email rules', () => {
  const emptyErrors = validateRepriseRequestInput({
    brand: '',
    model: '',
    year: '',
    mileage: '',
    fuelType: '',
    transmission: '',
    condition: '',
    clientName: '',
    clientPhone: '123',
    clientEmail: 'not-an-email',
    preferredContact: 'email',
  });

  assert.equal(emptyErrors.licensePlate, true);
  assert.equal(emptyErrors.brand, true);
  assert.equal(emptyErrors.model, true);
  assert.equal(emptyErrors.year, true);
  assert.equal(emptyErrors.mileage, true);
  assert.equal(emptyErrors.fuelType, true);
  assert.equal(emptyErrors.transmission, true);
  assert.equal(emptyErrors.condition, true);
  assert.equal(emptyErrors.clientName, true);
  assert.equal(emptyErrors.clientPhone, true);
  assert.equal(emptyErrors.clientEmail, true);

  // Too short / missing plate fails validation even when all other fields are valid
  const missingPlateErrors = validateRepriseRequestInput({
    licensePlate: ' ',
    brand: 'Peugeot',
    model: '3008',
    year: 2020,
    mileage: 64000,
    fuelType: 'Diesel',
    transmission: 'Automatique',
    condition: 'bon',
    clientName: 'Jean Dupont',
    clientPhone: '06 12 34 56 78',
    clientEmail: 'jean@example.fr',
    preferredContact: 'phone',
  });
  assert.equal(missingPlateErrors.licensePlate, true);

  // Email required when preferredContact === 'email'
  const missingPreferredEmailErrors = validateRepriseRequestInput({
    licensePlate: 'AA-123-BB',
    brand: 'Peugeot',
    model: '3008',
    year: 2020,
    mileage: 64000,
    fuelType: 'Diesel',
    transmission: 'Automatique',
    condition: 'bon',
    clientName: 'Jean Dupont',
    clientPhone: '06 12 34 56 78',
    clientEmail: '',
    preferredContact: 'email',
  });
  assert.equal(missingPreferredEmailErrors.clientEmail, true);
  assert.equal(missingPreferredEmailErrors.licensePlate, undefined);
  assert.equal(missingPreferredEmailErrors.brand, undefined);

  const validErrors = validateRepriseRequestInput({
    licensePlate: 'aa-123-bb',
    brand: 'Peugeot',
    model: '3008',
    year: 2020,
    mileage: 64000,
    fuelType: 'Diesel',
    transmission: 'Automatique',
    condition: 'excellent',
    notes: 'Première main, carnet complet',
    clientName: 'Jean Dupont',
    clientPhone: '06 12 34 56 78',
    clientEmail: 'jean.dupont@example.fr',
    preferredContact: 'whatsapp',
  });
  assert.deepEqual(validErrors, {});
});

test('buildRepriseRequestPayload and French notification/reply templates work properly', () => {
  const payload = buildRepriseRequestPayload({
    id: 'rep_100',
    garage: SAMPLE_GARAGE,
    input: {
      licensePlate: '  ab-456-cd  ',
      brand: '  Renault ',
      model: ' Clio V ',
      year: '2021',
      mileage: '42500',
      fuelType: 'Essence',
      transmission: 'Manuelle',
      condition: 'bon',
      notes: '  Pneus neufs  ',
      clientName: '  Claire Martin ',
      clientPhone: '06 11 22 33 44',
      clientEmail: 'claire.martin@example.fr',
      preferredContact: 'email',
    },
    createdAt: '2026-12-11T12:00:00.000Z',
  });

  assert.equal(payload.id, 'rep_100');
  assert.equal(payload.garageId, SAMPLE_GARAGE.garageId);
  assert.equal(payload.garageSlug, SAMPLE_GARAGE.slug);
  assert.equal(payload.ownerId, SAMPLE_GARAGE.ownerId);
  assert.equal(payload.licensePlate, 'AB-456-CD');
  assert.equal(payload.brand, 'Renault');
  assert.equal(payload.model, 'Clio V');
  assert.equal(payload.year, 2021);
  assert.equal(payload.mileage, 42500);
  assert.equal(payload.notes, 'Pneus neufs');
  assert.equal(payload.status, 'new');
  assert.equal(getRepriseConditionLabel(payload.condition), 'Bon état');
  assert.equal(getReprisePreferredContactLabel(payload.preferredContact), 'Email');

  const notifyMailto = buildRepriseGarageNotificationMailtoUrl(
    'contact@garage-prestige-lyon.fr',
    payload
  );
  assert.ok(notifyMailto?.startsWith('mailto:contact@garage-prestige-lyon.fr?subject='));
  const decodedNotify = decodeURIComponent(notifyMailto!);
  assert.ok(decodedNotify.includes('Renault Clio V (2021)'));
  assert.ok(decodedNotify.includes('AB-456-CD'));
  assert.ok(decodedNotify.includes('Claire Martin'));
  assert.ok(decodedNotify.includes('06 11 22 33 44'));
  assert.equal(buildRepriseGarageNotificationMailtoUrl('', payload), null);

  const quotedRequest = { ...payload, offeredPrice: 12500 };
  const replyMailto = buildRepriseClientReplyMailtoUrl(quotedRequest, 'Garage Prestige Lyon');
  assert.ok(replyMailto?.startsWith('mailto:claire.martin@example.fr?subject='));
  const decodedReply = decodeURIComponent(replyMailto!);
  assert.ok(decodedReply.includes('Bonjour Claire Martin'));
  assert.ok(decodedReply.includes('12'));
  assert.ok(decodedReply.includes('500 €'));
  assert.ok(decodedReply.includes('Garage Prestige Lyon'));

  const whatsappUrl = buildRepriseClientWhatsappUrl(quotedRequest, 'Garage Prestige Lyon');
  assert.ok(whatsappUrl?.startsWith('https://wa.me/33611223344?text='));
  const decodedWa = decodeURIComponent(whatsappUrl!);
  assert.ok(decodedWa.includes('Renault Clio V'));
  assert.ok(decodedWa.includes('500 €'));
});

test('parsePublicRoute handles /v/:slug/reprise and buildPublicReprisePath formats canonical path', () => {
  assert.deepEqual(parsePublicRoute('/v/garage-demo/reprise', ''), {
    kind: 'showroom_reprise',
    slug: 'garage-demo',
  });
  assert.deepEqual(parsePublicRoute('/v/Atelier-Auto-Paris/reprise/', ''), {
    kind: 'showroom_reprise',
    slug: 'atelier-auto-paris',
  });
  assert.equal(buildPublicReprisePath('Garage Demo'), '/v/garage-demo/reprise');
});

test('getVisibleRepriseStepCount reveals steps progressively and gates on earlier answers', () => {
  const base = {
    brand: '',
    model: '',
    year: '',
    bodyType: '',
    fuelType: '',
    transmission: '',
    doors: '',
  };
  assert.equal(getVisibleRepriseStepCount(base), 1);
  assert.equal(getVisibleRepriseStepCount({ ...base, brand: 'Peugeot', model: '308' }), 1);
  assert.equal(
    getVisibleRepriseStepCount({ ...base, brand: 'Peugeot', model: '308', year: '2020' }),
    2
  );
  assert.equal(
    getVisibleRepriseStepCount({
      ...base,
      brand: 'Peugeot',
      model: '308',
      year: '2020',
      bodyType: 'Berline',
    }),
    3
  );
  assert.equal(
    getVisibleRepriseStepCount({
      ...base,
      brand: 'Peugeot',
      model: '308',
      year: '2020',
      bodyType: 'Berline',
      fuelType: 'Diesel',
    }),
    4
  );
  assert.equal(
    getVisibleRepriseStepCount({
      ...base,
      brand: 'Peugeot',
      model: '308',
      year: '2020',
      bodyType: 'Berline',
      fuelType: 'Diesel',
      transmission: 'Boîte de vitesses manuelle',
    }),
    4
  );
  assert.equal(
    getVisibleRepriseStepCount({
      ...base,
      brand: 'Peugeot',
      model: '308',
      year: '2020',
      bodyType: 'Berline',
      fuelType: 'Diesel',
      transmission: 'Boîte de vitesses manuelle',
      doors: '5 Portes',
    }),
    5
  );

  const years = getRepriseYearOptions(1995, 2026);
  assert.equal(years[0], 2026);
  assert.equal(years[years.length - 1], 1995);
  assert.equal(years.length, 32);
});

test('buildRepriseRequestPayload and garage mailto include bodyType, doors, version, sellTimeline, and notes', () => {
  const payload = buildRepriseRequestPayload({
    id: 'rep_step_200',
    garage: SAMPLE_GARAGE,
    input: {
      licensePlate: 'ef-789-gh',
      brand: 'Peugeot',
      model: '3008',
      year: '2021',
      bodyType: '  SUV / 4x4 ',
      fuelType: 'Hybride',
      transmission: 'Boîte de vitesses automatique',
      doors: '5 Portes',
      version: '  1.6 Hybrid 225 GT Pack  ',
      mileage: '54200',
      condition: 'excellent',
      sellTimeline: 'Sous 1 mois',
      notes: 'Toit ouvrant panoramique, entretien Peugeot complet.',
      clientName: 'Marc Leroy',
      clientPhone: '06 22 33 44 55',
      clientEmail: 'marc.leroy@example.fr',
      preferredContact: 'phone',
    },
    createdAt: '2026-12-11T13:15:00.000Z',
  });

  assert.equal(payload.licensePlate, 'EF-789-GH');
  assert.equal(payload.bodyType, 'SUV / 4x4');
  assert.equal(payload.doors, '5 Portes');
  assert.equal(payload.version, '1.6 Hybrid 225 GT Pack');
  assert.equal(payload.sellTimeline, 'Sous 1 mois');
  assert.equal(payload.notes, 'Toit ouvrant panoramique, entretien Peugeot complet.');

  const mailto = buildRepriseGarageNotificationMailtoUrl('contact@garage-demo.fr', payload);
  assert.ok(mailto);
  const decoded = decodeURIComponent(mailto!);
  assert.ok(decoded.includes('Immatriculation : EF-789-GH'));
  assert.ok(decoded.includes('Carrosserie : SUV / 4x4'));
  assert.ok(decoded.includes('Portières : 5 Portes'));
  assert.ok(decoded.includes('Version / Finition : 1.6 Hybrid 225 GT Pack'));
  assert.ok(decoded.includes('Délai de vente souhaité : Sous 1 mois'));
  assert.ok(decoded.includes('Toit ouvrant panoramique, entretien Peugeot complet.'));
});

test('isAllowedRepriseImageFile and sanitizeReprisePhotoUrls enforce safe bounded photo lists', () => {
  assert.equal(isAllowedRepriseImageFile({ type: 'image/jpeg', size: 250_000 }), true);
  assert.equal(isAllowedRepriseImageFile({ type: '', size: 250_000, name: 'voiture.JPG' }), true);
  assert.equal(isAllowedRepriseImageFile({ type: '', size: 250_000, name: 'doc.pdf' }), false);
  assert.equal(isAllowedRepriseImageFile({ type: 'image/webp', size: 1_500_000 }), true);
  assert.equal(isAllowedRepriseImageFile({ type: 'image/svg+xml', size: 1_200 }), false);
  assert.equal(isAllowedRepriseImageFile({ type: 'application/pdf', size: 10_000 }), false);
  assert.equal(isAllowedRepriseImageFile({ type: 'image/png', size: 11 * 1024 * 1024 }), false);
  assert.equal(isAllowedRepriseImageFile({ type: 'image/png', size: 0 }), false);

  const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const oversizedDataUrl = `data:image/jpeg;base64,${'A'.repeat(185_000)}`;
  const raw = [
    'https://firebasestorage.googleapis.com/v0/b/app/o/1.jpg?alt=media',
    'https://firebasestorage.googleapis.com/v0/b/app/o/1.jpg?alt=media',
    'javascript:alert(1)',
    dataUrl,
    'https://firebasestorage.googleapis.com/v0/b/app/o/2.jpg?alt=media',
    'https://firebasestorage.googleapis.com/v0/b/app/o/3.jpg?alt=media',
    'https://firebasestorage.googleapis.com/v0/b/app/o/4.jpg?alt=media',
    'https://firebasestorage.googleapis.com/v0/b/app/o/5.jpg?alt=media',
    'https://firebasestorage.googleapis.com/v0/b/app/o/6.jpg?alt=media',
  ];

  const cloudUrls = sanitizeReprisePhotoUrls(raw);
  assert.equal(cloudUrls.length, 5);
  assert.equal(cloudUrls.includes(dataUrl), false);
  assert.equal(cloudUrls.some((u) => u.startsWith('javascript:')), false);

  const localDemoUrls = sanitizeReprisePhotoUrls([dataUrl, oversizedDataUrl], { allowLocalDataUrls: true });
  assert.deepEqual(localDemoUrls, [dataUrl]);

  const withPhotos = buildRepriseRequestPayload({
    id: 'reprise_with_photos',
    garage: { garageId: 'g1', slug: 'garage-demo', ownerId: 'owner_1' },
    input: {
      licensePlate: 'AA-123-BB',
      brand: 'Peugeot',
      model: '308',
      year: 2020,
      mileage: 62000,
      fuelType: 'Essence',
      transmission: 'Manuelle',
      condition: 'bon',
      photoUrls: cloudUrls,
      clientName: 'Jean Dupont',
      clientPhone: '0612345678',
      preferredContact: 'phone',
    },
  });
  assert.equal(withPhotos.photoUrls?.length, 5);

  const withoutPhotos = buildRepriseRequestPayload({
    id: 'reprise_no_photos',
    garage: { garageId: 'g1', slug: 'garage-demo', ownerId: 'owner_1' },
    input: {
      licensePlate: 'AA-123-BB',
      brand: 'Peugeot',
      model: '308',
      year: 2020,
      mileage: 62000,
      fuelType: 'Essence',
      transmission: 'Manuelle',
      condition: 'bon',
      clientName: 'Jean Dupont',
      clientPhone: '0612345678',
      preferredContact: 'phone',
    },
  });
  assert.equal('photoUrls' in withoutPhotos, false);
});

test('parsePublicRoute handles /v/:slug/vehicules and buildPublicVehiclesPath formats canonical path', () => {
  assert.deepEqual(parsePublicRoute('/v/garage-demo/vehicules', ''), {
    kind: 'showroom_vehicles',
    slug: 'garage-demo',
  });
  assert.deepEqual(parsePublicRoute('/v/Garage-Prestige-Lyon/VEHICULES/', ''), {
    kind: 'showroom_vehicles',
    slug: 'garage-prestige-lyon',
  });
  assert.equal(buildPublicVehiclesPath('Garage Prestige Lyon'), '/v/garage-prestige-lyon/vehicules');
});

test('filterPublicListings filters accurately by minMileage and maxMileage', () => {
  const lowKm = buildPublicListingPayload({
    vehicle: makeSensitiveVehicle({ id: 'km_low', mileage: 15000 }),
    garage: SAMPLE_GARAGE,
  });
  const midKm = buildPublicListingPayload({
    vehicle: makeSensitiveVehicle({ id: 'km_mid', mileage: 58000 }),
    garage: SAMPLE_GARAGE,
  });
  const highKm = buildPublicListingPayload({
    vehicle: makeSensitiveVehicle({ id: 'km_high', mileage: 124000 }),
    garage: SAMPLE_GARAGE,
  });
  const fleet = [lowKm, midKm, highKm];

  assert.deepEqual(
    filterPublicListings(fleet, { minMileage: 20000 }).map((l) => l.id),
    ['km_mid', 'km_high']
  );
  assert.deepEqual(
    filterPublicListings(fleet, { maxMileage: 60000 }).map((l) => l.id),
    ['km_low', 'km_mid']
  );
  assert.deepEqual(
    filterPublicListings(fleet, { minMileage: 20000, maxMileage: 90000 }).map((l) => l.id),
    ['km_mid']
  );
  assert.equal(filterPublicListings(fleet, { minMileage: 0, maxMileage: 0 }).length, 3);
});

test('Reprise 7-status workflow, filter groups, legacy fallback, and unprocessed counter work accurately', () => {
  assert.deepEqual([...REPRISE_STATUS_OPTIONS], [
    'new',
    'waiting_call',
    'contacted',
    'thinking',
    'bought',
    'not_interested',
    'client_refused',
  ]);
  assert.deepEqual([...REPRISE_MANUAL_STATUS_OPTIONS], [
    'waiting_call',
    'contacted',
    'thinking',
    'bought',
    'not_interested',
    'client_refused',
  ]);

  assert.equal(getRepriseStatusFilterGroup('new'), 'waiting');
  assert.equal(getRepriseStatusFilterGroup('waiting_call'), 'waiting');
  assert.equal(getRepriseStatusFilterGroup('contacted'), 'in_progress');
  assert.equal(getRepriseStatusFilterGroup('thinking'), 'in_progress');
  assert.equal(getRepriseStatusFilterGroup('quoted'), 'in_progress');
  assert.equal(getRepriseStatusFilterGroup('bought'), 'closed');
  assert.equal(getRepriseStatusFilterGroup('not_interested'), 'closed');
  assert.equal(getRepriseStatusFilterGroup('client_refused'), 'closed');
  assert.equal(getRepriseStatusFilterGroup('accepted'), 'closed');
  assert.equal(getRepriseStatusFilterGroup('rejected'), 'closed');

  assert.equal(matchesRepriseStatusFilter('new', 'all'), true);
  assert.equal(matchesRepriseStatusFilter('waiting_call', 'waiting'), true);
  assert.equal(matchesRepriseStatusFilter('thinking', 'in_progress'), true);
  assert.equal(matchesRepriseStatusFilter('bought', 'closed'), true);
  assert.equal(matchesRepriseStatusFilter('client_refused', 'waiting'), false);

  assert.equal(
    countUnprocessedRepriseRequests([
      { status: 'new' },
      { status: 'waiting_call' },
      { status: 'contacted' },
      { status: 'thinking' },
      { status: 'bought' },
      { status: 'not_interested' },
      { status: 'client_refused' },
    ]),
    2
  );
});

test('Weekly schedule builder helpers format French hours, copy Mon-Fri, evaluate open status, and preserve fallback', () => {
  assert.equal(WEEKDAY_KEYS.length, 7);
  assert.equal(WEEKDAY_LABELS_FR.mon, 'Lundi');
  assert.equal(WEEKDAY_LABELS_FR.sun, 'Dimanche');
  assert.equal(SCHEDULE_TIME_OPTIONS[0], '07:00');
  assert.equal(SCHEDULE_TIME_OPTIONS[SCHEDULE_TIME_OPTIONS.length - 1], '21:00');
  assert.equal(SCHEDULE_TIME_OPTIONS.length, 29);

  const base = createDefaultWeeklySchedule();
  assert.equal(formatDayScheduleFr(base.mon), '09h00 - 18h30');
  assert.equal(formatDayScheduleFr(base.sun), 'Fermé');

  const edited = {
    ...base,
    mon: {
      isOpen: true,
      openTime: '08:30',
      closeTime: '19:00',
      hasLunchBreak: true,
      lunchStart: '12:00',
      lunchEnd: '14:00',
    },
    sat: {
      isOpen: true,
      openTime: '10:00',
      closeTime: '17:00',
      hasLunchBreak: false,
    },
  };
  const copied = copyMondayToWeekdays(edited);
  assert.equal(formatDayScheduleFr(copied.mon), '08h30 - 12h00 / 14h00 - 19h00');
  assert.equal(formatDayScheduleFr(copied.fri), '08h30 - 12h00 / 14h00 - 19h00');
  assert.equal(formatDayScheduleFr(copied.sat), '10h00 - 17h00');
  assert.equal(formatDayScheduleFr(copied.sun), 'Fermé');

  const summary = formatWeeklyScheduleSummaryFr(copied);
  assert.equal(
    summary,
    'Lun - Ven : 08h30 - 12h00 / 14h00 - 19h00\nSam : 10h00 - 17h00\nDim : Fermé'
  );

  // Open status evaluation: Monday 10:30 (open), Monday 13:00 (lunch closed), Sunday 11:00 (closed)
  const monMorning = new Date(2026, 11, 14, 10, 30); // Monday Dec 14, 2026
  const monLunch = new Date(2026, 11, 14, 13, 0);
  const sunMorning = new Date(2026, 11, 13, 11, 0); // Sunday Dec 13, 2026
  assert.equal(getCurrentFrenchWeekdayKey(monMorning), 'mon');
  assert.equal(getCurrentFrenchWeekdayKey(sunMorning), 'sun');
  assert.equal(isGarageOpenAtTime(copied, monMorning).isOpenNow, true);
  assert.equal(isGarageOpenAtTime(copied, monLunch).isOpenNow, false);
  assert.equal(isGarageOpenAtTime(copied, sunMorning).isOpenNow, false);

  // Payload sanitization preserves weeklySchedule and auto-generates openingHours when omitted
  const sanitized = sanitizeWeeklySchedule(copied);
  assert.ok(sanitized);
  const payload = buildPublicGaragePayload({
    garageId: 'g1',
    ownerId: 'u1',
    showroom: {
      enabled: true,
      slug: 'garage-horaires',
      showInGlobalMarketplace: true,
      title: 'Garage Horaires',
      description: '',
      city: 'Lyon',
      postalCode: '69000',
      phone: '',
      email: '',
      whatsapp: '',
      weeklySchedule: sanitized,
    },
  });
  assert.equal(payload.openingHours, summary);
  assert.equal(payload.weeklySchedule?.fri.openTime, '08:30');
  assert.equal(payload.weeklySchedule?.sun.isOpen, false);

  // Legacy fallback: without weeklySchedule, old openingHours remains intact
  const legacyPayload = buildPublicGaragePayload({
    garageId: 'g2',
    ownerId: 'u2',
    showroom: {
      enabled: true,
      slug: 'garage-legacy',
      showInGlobalMarketplace: true,
      title: 'Garage Legacy',
      description: '',
      city: 'Nice',
      postalCode: '06000',
      phone: '',
      email: '',
      whatsapp: '',
      openingHours: 'Lun - Sam : 09h30 - 19h00',
    },
  });
  assert.equal(legacyPayload.weeklySchedule, undefined);
  assert.equal(legacyPayload.openingHours, 'Lun - Sam : 09h30 - 19h00');
});

test('AMGarage public_garages payload with weeklySchedule satisfies all firestore.rules schema and schedule bounds', () => {
  const allowedGarageKeys = new Set([
    'garageId',
    'ownerId',
    'slug',
    'enabled',
    'showInGlobalMarketplace',
    'repriseEnabled',
    'repriseEmail',
    'title',
    'description',
    'tagline',
    'aboutText',
    'bannerImageUrl',
    'streetAddress',
    'city',
    'postalCode',
    'phone',
    'email',
    'whatsapp',
    'openingHours',
    'weeklySchedule',
    'siret',
    'services',
    'logoUrl',
    'accentColor',
    'lat',
    'lng',
    'updatedAt',
  ]);
  const requiredGarageKeys = [
    'garageId',
    'ownerId',
    'slug',
    'enabled',
    'showInGlobalMarketplace',
    'title',
    'updatedAt',
  ];
  const allowedDayKeys = new Set([
    'isOpen',
    'openTime',
    'closeTime',
    'hasLunchBreak',
    'lunchStart',
    'lunchEnd',
  ]);

  const weeklyDefault = createDefaultWeeklySchedule();
  const weeklyWithLunch = {
    ...weeklyDefault,
    mon: {
      isOpen: true,
      openTime: '08:30',
      closeTime: '19:00',
      hasLunchBreak: true,
      lunchStart: '12:00',
      lunchEnd: '14:00',
    },
  };

  for (const ws of [weeklyDefault, weeklyWithLunch]) {
    const payload = buildPublicGaragePayload({
      garageId: 'garage_1794945103579_gu9gp02',
      ownerId: 'HdYOwscZu6fxA2hfm9KUAlLnuog1',
      showroom: {
        enabled: true,
        slug: 'amgarage',
        showInGlobalMarketplace: true,
        repriseEnabled: true,
        repriseEmail: 'tikjan1983@gmail.com',
        title: 'AMGarage',
        description: 'Véhicules occasion sélectionnés à Rennes.',
        tagline: 'Votre spécialiste véhicules révisés à Rennes',
        aboutText: 'AMGarage vous accompagne pour votre prochain véhicule.',
        streetAddress: '10 Rue de Rennes',
        city: 'Rennes',
        postalCode: '35000',
        phone: '+33 6 00 00 00 00',
        email: 'tikjan1983@gmail.com',
        whatsapp: '+33 6 00 00 00 00',
        weeklySchedule: ws,
        services: [...PUBLIC_GARAGE_SERVICE_OPTIONS],
        accentColor: '#294E7A',
      },
      lat: 48.110899,
      lng: -1.68365,
    });

    for (const reqKey of requiredGarageKeys) {
      assert.ok(reqKey in payload, `missing required key: ${reqKey}`);
    }
    for (const key of Object.keys(payload)) {
      assert.ok(allowedGarageKeys.has(key), `unexpected key in payload: ${key}`);
      assert.notEqual(
        (payload as unknown as Record<string, unknown>)[key],
        undefined,
        `undefined value for ${key}`
      );
    }

    const wsSchedule: WeeklySchedule | undefined = payload.weeklySchedule;
    assert.ok(wsSchedule);
    if (!wsSchedule) {
      throw new Error('Expected weeklySchedule');
    }
    assert.deepEqual(Object.keys(wsSchedule), [...WEEKDAY_KEYS]);
    const encoder = new TextEncoder();
    for (const dayKey of WEEKDAY_KEYS) {
      const day: DaySchedule = wsSchedule[dayKey];
      for (const k of Object.keys(day)) {
        assert.ok(allowedDayKeys.has(k), `unexpected DaySchedule key: ${k}`);
      }
      assert.equal(typeof day.isOpen, 'boolean');
      for (const tField of ['openTime', 'closeTime'] as const) {
        const val = day[tField];
        assert.equal(typeof val, 'string');
        assert.equal(encoder.encode(val).length, 5);
        assert.ok(val >= '00:00' && val <= '23:59');
      }
      if (day.lunchStart !== undefined) {
        assert.equal(encoder.encode(day.lunchStart).length, 5);
        assert.ok(day.lunchStart >= '00:00' && day.lunchStart <= '23:59');
      }
      if (day.lunchEnd !== undefined) {
        assert.equal(encoder.encode(day.lunchEnd).length, 5);
        assert.ok(day.lunchEnd >= '00:00' && day.lunchEnd <= '23:59');
      }
    }

    assert.ok(
      encoder.encode(payload.openingHours || '').length <= 300,
      'openingHours must fit within 300 UTF-8 bytes'
    );
  }
});

test('areShowroomSettingsEqual, hasPublicListingGarageMetadataChanged, and arePublicListingsEqualForSync detect dirty vs unchanged state accurately', () => {
  const baseShowroom = resolveShowroomSettingsFromGarage(
    {
      name: 'AMGarage',
      city: 'Rennes',
      postalCode: '35000',
      phone: '+33 6 00 00 00 00',
      email: 'contact@amgarage.fr',
      publicShowroom: {
        enabled: true,
        slug: 'amgarage',
        showInGlobalMarketplace: true,
        title: 'AMGarage',
        description: 'Garage Rennes',
        city: 'Rennes',
        postalCode: '35000',
        phone: '+33 6 00 00 00 00',
        email: 'contact@amgarage.fr',
        whatsapp: '+33 6 00 00 00 00',
        services: ['Garantie mécanique'],
        weeklySchedule: createDefaultWeeklySchedule(),
      },
    },
    'g_am'
  );

  // Identical values with extra whitespace should compare equal
  assert.equal(
    areShowroomSettingsEqual(baseShowroom, {
      ...baseShowroom,
      title: '  AMGarage  ',
      services: ['Garantie mécanique'],
    }),
    true
  );

  // Any changed field invalidates equality
  assert.equal(
    areShowroomSettingsEqual(baseShowroom, {
      ...baseShowroom,
      phone: '+33 6 11 22 33 44',
    }),
    false
  );
  assert.equal(
    areShowroomSettingsEqual(baseShowroom, {
      ...baseShowroom,
      weeklySchedule: {
        ...createDefaultWeeklySchedule(),
        sat: { ...createDefaultWeeklySchedule().sat, isOpen: false },
      },
    }),
    false
  );

  const baseProfile = buildPublicGaragePayload({
    garageId: 'g_am',
    ownerId: 'owner_1',
    showroom: baseShowroom,
    lat: 48.11,
    lng: -1.68,
  });

  // Changing non-listing profile fields (aboutText / tagline) does NOT require listing rewrites
  const aboutOnlyChanged = buildPublicGaragePayload({
    garageId: 'g_am',
    ownerId: 'owner_1',
    showroom: { ...baseShowroom, aboutText: 'Nouveau texte à propos', tagline: 'Nouveau slogan' },
    lat: 48.11,
    lng: -1.68,
  });
  assert.equal(hasPublicListingGarageMetadataChanged(baseProfile, aboutOnlyChanged), false);

  // Changing city DOES require listing updates
  const cityChanged = buildPublicGaragePayload({
    garageId: 'g_am',
    ownerId: 'owner_1',
    showroom: { ...baseShowroom, city: 'Nantes' },
    lat: 48.11,
    lng: -1.68,
  });
  assert.equal(hasPublicListingGarageMetadataChanged(baseProfile, cityChanged), true);

  // Listing equality ignores updatedAt timestamp
  const veh = makeSensitiveVehicle({ id: 'v_sync_1', targetSalePrice: 18500 });
  const listingA = buildPublicListingPayload({
    vehicle: veh,
    garage: baseProfile,
    updatedAt: '2026-12-01T10:00:00.000Z',
  });
  const listingB = buildPublicListingPayload({
    vehicle: veh,
    garage: baseProfile,
    updatedAt: '2026-12-12T12:00:00.000Z',
  });
  assert.equal(arePublicListingsEqualForSync(listingA, listingB), true);

  const listingPriceChanged = buildPublicListingPayload({
    vehicle: { ...veh, targetSalePrice: 19200 },
    garage: baseProfile,
  });
  assert.equal(arePublicListingsEqualForSync(listingA, listingPriceChanged), false);
});

test('formatGroupedScheduleLines groups consecutive identical days across all 3 standard showroom scenarios and writes newline-separated openingHours', () => {
  const weekdaySchedule = {
    isOpen: true,
    openTime: '09:00',
    closeTime: '18:30',
    hasLunchBreak: true,
    lunchStart: '12:00',
    lunchEnd: '14:00',
  };

  // Scenario 1: Lun-Ven same, Sam different, Dim closed
  const scenario1: WeeklySchedule = {
    mon: { ...weekdaySchedule },
    tue: { ...weekdaySchedule },
    wed: { ...weekdaySchedule },
    thu: { ...weekdaySchedule },
    fri: { ...weekdaySchedule },
    sat: { isOpen: true, openTime: '09:00', closeTime: '15:00', hasLunchBreak: false },
    sun: { isOpen: false, openTime: '09:00', closeTime: '18:00', hasLunchBreak: false },
  };
  assert.deepEqual(formatGroupedScheduleLines(scenario1), [
    'Lun - Ven : 09h00 - 12h00 / 14h00 - 18h30',
    'Sam : 09h00 - 15h00',
    'Dim : Fermé',
  ]);

  // Scenario 2: Lun-Sam same, Dim closed
  const scenario2: WeeklySchedule = {
    mon: { ...weekdaySchedule },
    tue: { ...weekdaySchedule },
    wed: { ...weekdaySchedule },
    thu: { ...weekdaySchedule },
    fri: { ...weekdaySchedule },
    sat: { ...weekdaySchedule },
    sun: { isOpen: false, openTime: '09:00', closeTime: '18:00', hasLunchBreak: false },
  };
  assert.deepEqual(formatGroupedScheduleLines(scenario2), [
    'Lun - Sam : 09h00 - 12h00 / 14h00 - 18h30',
    'Dim : Fermé',
  ]);

  // Scenario 3: Lun-Ven same, Sam & Dim closed
  const scenario3: WeeklySchedule = {
    mon: { ...weekdaySchedule },
    tue: { ...weekdaySchedule },
    wed: { ...weekdaySchedule },
    thu: { ...weekdaySchedule },
    fri: { ...weekdaySchedule },
    sat: { isOpen: false, openTime: '09:00', closeTime: '18:00', hasLunchBreak: false },
    sun: { isOpen: false, openTime: '09:00', closeTime: '18:00', hasLunchBreak: false },
  };
  assert.deepEqual(formatGroupedScheduleLines(scenario3), [
    'Lun - Ven : 09h00 - 12h00 / 14h00 - 18h30',
    'Sam - Dim : Fermé',
  ]);

  // Verify saving showroom profile writes newline-separated grouped openingHours even if legacy string had pipes
  const payload = buildPublicGaragePayload({
    garageId: 'garage_test_hours',
    ownerId: 'owner_test',
    showroom: {
      enabled: true,
      slug: 'garage-test-hours',
      showInGlobalMarketplace: true,
      title: 'Garage Test Hours',
      description: '',
      city: 'Lyon',
      postalCode: '69000',
      phone: '',
      email: '',
      whatsapp: '',
      openingHours: 'Lun - Ven : 09h00 - 12h00 | Sam - Dim : Fermé',
      weeklySchedule: scenario3,
    },
  });
  assert.equal(
    payload.openingHours,
    'Lun - Ven : 09h00 - 12h00 / 14h00 - 18h30\nSam - Dim : Fermé'
  );
  assert.equal(payload.openingHours?.includes('|'), false);

  const resolved = resolveShowroomSettingsFromGarage({
    name: 'Garage Test Hours',
    publicShowroom: {
      enabled: true,
      slug: 'garage-test-hours',
      showInGlobalMarketplace: true,
      title: 'Garage Test Hours',
      description: '',
      city: 'Lyon',
      postalCode: '69000',
      phone: '',
      email: '',
      whatsapp: '',
      openingHours: 'old | pipe | format',
      weeklySchedule: scenario2,
    },
  });
  assert.equal(
    resolved.openingHours,
    'Lun - Sam : 09h00 - 12h00 / 14h00 - 18h30\nDim : Fermé'
  );
});

test('legal company address (SIRET) and physical showroom address stay cleanly separated across settings, payload, and formatters', () => {
  const companySettings = {
    name: 'AMGarage SAS',
    siret: '95292976800010',
    streetNumber: '12',
    streetType: 'Rue',
    streetName: 'de Rennes',
    postalCode: '35131',
    city: 'Chartres-de-Bretagne',
    publicShowroom: {
      enabled: true,
      slug: 'amgarage',
      showInGlobalMarketplace: true,
      title: 'AMGarage Parc Auto',
      description: '',
      city: 'Rennes',
      postalCode: '35000',
      phone: '+33 6 00 00 00 00',
      email: 'contact@amgarage.fr',
      whatsapp: '+33 6 00 00 00 00',
      openingHours: 'Lun - Sam : 09h00 - 18h30',
      showroomAddress: '25 Avenue de la Gare, 35000 Rennes',
    },
  };

  const legalInfo = resolveCompanyLegalInfoFromSettings(companySettings);
  assert.deepEqual(legalInfo, {
    legalName: 'AMGarage SAS',
    siret: '95292976800010',
    legalAddress: '12 Rue de Rennes, 35131 Chartres-de-Bretagne',
  });

  const resolvedShowroom = resolveShowroomSettingsFromGarage(companySettings);
  assert.equal(resolvedShowroom.legalName, 'AMGarage SAS');
  assert.equal(resolvedShowroom.siret, '95292976800010');
  assert.equal(resolvedShowroom.legalAddress, '12 Rue de Rennes, 35131 Chartres-de-Bretagne');
  assert.equal(resolvedShowroom.showroomAddress, '25 Avenue de la Gare, 35000 Rennes');

  const payload = buildPublicGaragePayload({
    garageId: 'garage_test',
    ownerId: 'owner_test',
    showroom: resolvedShowroom,
  });
  assert.equal(payload.legalName, 'AMGarage SAS');
  assert.equal(payload.siret, '95292976800010');
  assert.equal(payload.legalAddress, '12 Rue de Rennes, 35131 Chartres-de-Bretagne');
  assert.equal(payload.showroomAddress, '25 Avenue de la Gare, 35000 Rennes');
  assert.equal(payload.address, '25 Avenue de la Gare, 35000 Rennes');

  // Public contact/map formatter prioritizes physical showroomAddress over streetAddress and legalAddress
  assert.equal(formatPublicGarageFullAddress(payload), '25 Avenue de la Gare, 35000 Rennes');
  assert.equal(
    formatPublicGarageLegalAddress(payload),
    '12 Rue de Rennes, 35131 Chartres-de-Bretagne'
  );

  // When physical showroomAddress and structured street/city are empty, fallback to legalAddress
  assert.equal(
    formatPublicGarageFullAddress({
      showroomAddress: '',
      address: '',
      streetAddress: '',
      postalCode: '',
      city: '',
      legalAddress: '12 Rue de Rennes, 35131 Chartres-de-Bretagne',
    }),
    '12 Rue de Rennes, 35131 Chartres-de-Bretagne'
  );

  // Dirty check detects changes to showroomAddress
  assert.equal(
    areShowroomSettingsEqual(resolvedShowroom, {
      ...resolvedShowroom,
      showroomAddress: '99 Boulevard Voltaire, 35000 Rennes',
    }),
    false
  );
  assert.equal(areShowroomSettingsEqual(resolvedShowroom, { ...resolvedShowroom }), true);
});

import { resolvePublicCardSubtitle } from './publicShowroomUtils';

test('resolvePublicCardSubtitle hides duplicated brand/model/title and keeps real trims', () => {
  assert.equal(resolvePublicCardSubtitle('Citroen', 'C4', 'C4'), '');
  assert.equal(resolvePublicCardSubtitle('Citroen', 'C4', '  c4  '), '');
  assert.equal(resolvePublicCardSubtitle('bugatti', 'veyronn', 'veyronn'), '');
  assert.equal(resolvePublicCardSubtitle('Renault', 'Clio V', 'Renault   Clio V'), '');
  assert.equal(resolvePublicCardSubtitle('Audi', 'A5', ''), '');
  assert.equal(resolvePublicCardSubtitle('Audi', 'A5', '   '), '');
  assert.equal(resolvePublicCardSubtitle('Peugeot', '308', '1.5 BlueHdi'), '1.5 BlueHdi');
  assert.equal(resolvePublicCardSubtitle('Peugeot', '308', '  GT Line EAT8  '), 'GT Line EAT8');
});

test('public listing payloads, equality sync check, and technical rows include condition, colors, seatMaterial, repairs, and equipments safely', () => {
  const richListing = buildPublicListingPayload({
    vehicle: makeSensitiveVehicle({
      vehicleCondition: 'Très bon état',
      completedRepairs: ['Freins', 'Distribution', 'Pneus'],
      exteriorColor: 'Bleu Magnetic',
      paintType: 'Métallisée',
      interiorColor: 'Anthracite',
      seatMaterial: 'Cuir/alcantara',
      equipments: ['Phares LED', 'Caméra de recul', 'ABS'],
    }),
    garage: SAMPLE_GARAGE,
    updatedAt: '2026-12-10T10:00:00.000Z',
  });

  assert.equal(richListing.vehicleCondition, 'Très bon état');
  assert.deepEqual(richListing.completedRepairs, ['Freins', 'Distribution', 'Pneus']);
  assert.equal(richListing.exteriorColor, 'Bleu Magnetic');
  assert.equal(richListing.color, 'Bleu Magnetic');
  assert.equal(richListing.paintType, 'Métallisée');
  assert.equal(richListing.interiorColor, 'Anthracite');
  assert.equal(richListing.seatMaterial, 'Cuir/alcantara');
  assert.deepEqual(richListing.equipments, ['Phares LED', 'Caméra de recul', 'ABS']);

  const allowedSet = new Set<string>(PUBLIC_LISTING_ALLOWED_KEYS);
  for (const key of Object.keys(richListing)) {
    assert.equal(allowedSet.has(key), true, `Unexpected key "${key}" in public listing`);
  }

  const rows = buildPublicVehicleTechnicalRows(richListing);
  assert.equal(rows.find((r) => r.key === 'vehicleCondition')?.value, 'Très bon état');
  assert.equal(rows.find((r) => r.key === 'color')?.value, 'Bleu Magnetic');
  assert.equal(rows.find((r) => r.key === 'paintType')?.value, 'Métallisée');
  assert.equal(rows.find((r) => r.key === 'interiorColor')?.value, 'Anthracite');
  assert.equal(rows.find((r) => r.key === 'seatMaterial')?.value, 'Cuir/alcantara');

  assert.equal(arePublicListingsEqualForSync(richListing, { ...richListing }), true);
  assert.equal(
    arePublicListingsEqualForSync(richListing, {
      ...richListing,
      equipments: ['Phares LED', 'Caméra de recul'],
    }),
    false
  );
  assert.equal(
    arePublicListingsEqualForSync(richListing, {
      ...richListing,
      completedRepairs: ['Freins'],
    }),
    false
  );
});

test('countActiveMarketplaceFilters and wrapCarouselPhotoIndex compute mobile badge counts and photo wrapping accurately', () => {
  assert.equal(countActiveMarketplaceFilters({}), 0);
  assert.equal(
    countActiveMarketplaceFilters({
      brandsCount: 2,
      modelsCount: 1,
      hasLocation: true,
      minPrice: '5000',
      maxYear: '2024',
      fuelsCount: 1,
      transmissionsCount: 1,
    }),
    7
  );
  assert.equal(
    countActiveMarketplaceFilters({
      minPrice: '8000',
      maxPrice: '15000',
      brandsCount: 0,
    }),
    1
  );

  assert.equal(wrapCarouselPhotoIndex(0, 1, 0), 0);
  assert.equal(wrapCarouselPhotoIndex(0, 1, 1), 0);
  assert.equal(wrapCarouselPhotoIndex(0, -1, 4), 3);
  assert.equal(wrapCarouselPhotoIndex(3, 1, 4), 0);
  assert.equal(wrapCarouselPhotoIndex(1, 1, 4), 2);
});

test('buildGarageBrandFilterOptions returns only brands present in garage stock without zero-count placeholders', () => {
  const garageListings = [
    buildPublicListingPayload({
      vehicle: makeSensitiveVehicle({ id: 'g1', make: 'Peugeot', model: '3008' }),
      garage: SAMPLE_GARAGE,
    }),
    buildPublicListingPayload({
      vehicle: makeSensitiveVehicle({ id: 'g2', make: 'peugeot', model: '208' }),
      garage: SAMPLE_GARAGE,
    }),
    buildPublicListingPayload({
      vehicle: makeSensitiveVehicle({ id: 'g3', make: 'dacia', model: 'Sandero' }),
      garage: SAMPLE_GARAGE,
    }),
  ];

  // Global marketplace injects 0-count popular brands
  const globalCatalog = buildBrandFilterOptions(garageListings);
  assert.ok(globalCatalog.alphabetical.some((b) => b.label === 'Renault' && b.count === 0));

  // Garage showroom strictly includes only brands actually in stock (count > 0)
  const garageBrands = buildGarageBrandFilterOptions(garageListings);
  assert.deepEqual(
    garageBrands.map((b) => ({ value: b.value, label: b.label, count: b.count })),
    [
      { value: 'dacia', label: 'Dacia', count: 1 },
      { value: 'peugeot', label: 'Peugeot', count: 2 },
    ]
  );
  assert.equal(garageBrands.every((b) => b.count > 0), true);
  assert.deepEqual(buildGarageBrandFilterOptions([]), []);
});

test('getCollapsibleFilterSlice collapses long lists, expands on toggle or search, and prioritizes selected items', () => {
  const items = [
    { id: 'audi', label: 'Audi' },
    { id: 'bmw', label: 'BMW' },
    { id: 'citroen', label: 'Citroën' },
    { id: 'dacia', label: 'Dacia' },
    { id: 'fiat', label: 'Fiat' },
    { id: 'ford', label: 'Ford' },
    { id: 'peugeot', label: 'Peugeot' },
    { id: 'renault', label: 'Renault' },
    { id: 'volvo', label: 'Volvo' },
  ];

  // Collapsed by default to 6 items
  const collapsed = getCollapsibleFilterSlice(items, {
    expanded: false,
    searchQuery: '',
    limit: 6,
    isSelected: (item) => item.id === 'volvo',
  });
  assert.equal(collapsed.isCollapsible, true);
  assert.equal(collapsed.visibleItems.length, 6);
  assert.equal(collapsed.hiddenCount, 3);
  // Selected item beyond index 6 stays visible
  assert.equal(collapsed.visibleItems[0].id, 'volvo');

  // Expanded reveals all items with 0 hidden
  const expanded = getCollapsibleFilterSlice(items, {
    expanded: true,
    searchQuery: '',
    limit: 6,
  });
  assert.equal(expanded.isCollapsible, true);
  assert.equal(expanded.visibleItems.length, 9);
  assert.equal(expanded.hiddenCount, 0);

  // Active search disables collapse
  const searching = getCollapsibleFilterSlice(items.slice(0, 7), {
    expanded: false,
    searchQuery: 'peu',
    limit: 6,
  });
  assert.equal(searching.isCollapsible, false);
  assert.equal(searching.visibleItems.length, 7);

  // Short lists <= limit are never collapsible
  const shortList = getCollapsibleFilterSlice(items.slice(0, 5), {
    expanded: false,
    searchQuery: '',
    limit: 6,
  });
  assert.equal(shortList.isCollapsible, false);
  assert.equal(shortList.hiddenCount, 0);

  // Mileage counts as 1 active filter in countActiveMarketplaceFilters
  assert.equal(
    countActiveMarketplaceFilters({
      brandsCount: 1,
      minMileage: '10000',
      maxMileage: '90000',
    }),
    2
  );
});



