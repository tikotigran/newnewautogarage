import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPublicGaragePayload,
  buildPublicListingPayload,
  filterPublicListings,
  FORBIDDEN_PUBLIC_LISTING_KEYS,
  isValidPublicSlug,
  normalizeWhatsappHref,
  parsePublicRoute,
  PUBLIC_LISTING_ALLOWED_KEYS,
  shouldVehicleBePublished,
  slugifyGarageSlug,
  sortPublicListings,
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
  // Inject extra toxic fields to verify strict allowlisting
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

  // Ensure every forbidden key is strictly absent
  for (const forbiddenKey of FORBIDDEN_PUBLIC_LISTING_KEYS) {
    assert.equal(
      Object.prototype.hasOwnProperty.call(listing, forbiddenKey),
      false,
      `Forbidden key "${forbiddenKey}" leaked into public listing!`
    );
  }

  // Ensure every emitted key belongs to PUBLIC_LISTING_ALLOWED_KEYS
  const allowedSet = new Set<string>(PUBLIC_LISTING_ALLOWED_KEYS);
  for (const key of Object.keys(listing)) {
    assert.equal(allowedSet.has(key), true, `Unexpected key "${key}" in public listing`);
  }

  // Verify public fields are mapped accurately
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

test('parsePublicRoute recognizes /v/:slug, /catalogue, /marketplace and query aliases', () => {
  assert.deepEqual(parsePublicRoute('/v/garage-lyon', ''), { kind: 'showroom', slug: 'garage-lyon' });
  assert.deepEqual(parsePublicRoute('/v/garage-lyon/', ''), { kind: 'showroom', slug: 'garage-lyon' });
  assert.deepEqual(parsePublicRoute('/', '?showroom=Garage+Paris+15'), {
    kind: 'showroom',
    slug: 'garage-paris-15',
  });
  assert.deepEqual(parsePublicRoute('/catalogue', ''), { kind: 'marketplace' });
  assert.deepEqual(parsePublicRoute('/marketplace/', ''), { kind: 'marketplace' });
  assert.deepEqual(parsePublicRoute('/', '?view=catalogue'), { kind: 'marketplace' });
  assert.equal(parsePublicRoute('/', ''), null);
  assert.equal(parsePublicRoute('/admin', ''), null);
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
