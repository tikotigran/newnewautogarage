import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPoliceBookEntries,
  filterPoliceBookEntries,
  filterSuppliersForPicker,
  getPoliceBookAvailableYears,
  resolveVehiclePurchaseBasis,
} from './policeBook';
import { Client, Purchase, Supplier, Vehicle } from '../types/garage';

function makeVehicle(overrides: Partial<Vehicle> = {}): Vehicle {
  return {
    id: 'veh-1',
    userId: 'user-1',
    make: 'Peugeot',
    model: '208',
    trim: 'Allure',
    year: 2020,
    mileage: 54000,
    vin: 'VF3CAHMZ6KW000001',
    registrationNumber: 'AB-123-CD',
    firstRegistrationDate: '2020-05-12',
    purchaseDate: '2026-03-10',
    purchasePrice: 8500,
    targetSalePrice: 10900,
    status: 'for_sale',
    photos: [],
    documents: [],
    repairCostTotal: 0,
    generalExpensesTotal: 0,
    totalExpenses: 0,
    totalInvested: 8500,
    netProfit: 2400,
    marginPercentage: 22,
    createdAt: '2026-03-10T10:00:00.000Z',
    updatedAt: '2026-03-10T10:00:00.000Z',
    ...overrides,
  };
}

function makeIndividualSupplier(overrides: Partial<Supplier> = {}): Supplier {
  return {
    id: 'sup-ind-1',
    userId: 'user-1',
    name: 'Dupont Jean',
    type: 'private_seller',
    supplierMode: 'individual',
    civility: 'M',
    lastName: 'Dupont',
    firstName: 'Jean',
    professionOrQuality: 'Particulier',
    address: '12 Rue Victor Hugo',
    postalCode: '69002',
    city: 'Lyon',
    country: 'France',
    identityDocType: 'cni',
    identityDocNumber: '200469201234',
    identityDocIssueDate: '2020-04-15',
    identityDocIssuer: 'Préfecture du Rhône',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...overrides,
  };
}

function makeProSupplier(overrides: Partial<Supplier> = {}): Supplier {
  return {
    id: 'sup-pro-1',
    userId: 'user-1',
    name: 'Auto Distribution SAS',
    type: 'dealership',
    supplierMode: 'professional',
    siret: '81234567800019',
    address: '45 Avenue Jean Jaurès',
    postalCode: '75019',
    city: 'Paris',
    country: 'France',
    repFirstName: 'Marc',
    repLastName: 'Lefèvre',
    repAddress: 'Paris',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...overrides,
  };
}

function makePurchase(overrides: Partial<Purchase> = {}): Purchase {
  return {
    id: 'pur-1',
    userId: 'user-1',
    supplierId: 'sup-ind-1',
    supplierName: 'Dupont Jean',
    supplierType: 'private_seller',
    vehicleId: 'veh-1',
    category: 'vehicle',
    description: 'Achat Peugeot 208',
    amount: 8500,
    date: '2026-03-10',
    paymentMethod: 'bank_transfer',
    vehicleDocuments: [],
    createdAt: '2026-03-10T10:00:00.000Z',
    updatedAt: '2026-03-10T10:00:00.000Z',
    ...overrides,
  };
}

test('resolveVehiclePurchaseBasis uses unified purchaseStatus (and fallback profileType) for private/company classification', () => {
  assert.equal(resolveVehiclePurchaseBasis(undefined), 'company');
  assert.equal(resolveVehiclePurchaseBasis(makeVehicle()), 'company');
  assert.equal(resolveVehiclePurchaseBasis(makeVehicle({ purchaseStatus: 'micro' })), 'company');
  assert.equal(resolveVehiclePurchaseBasis(makeVehicle({ purchaseStatus: 'particulier' })), 'private');
  assert.equal(
    resolveVehiclePurchaseBasis(
      makeVehicle({
        purchaseStatus: 'micro',
        purchaseBasis: 'private',
      })
    ),
    'company'
  );
  assert.equal(
    resolveVehiclePurchaseBasis(
      makeVehicle({
        buyerInfo: {
          fullName: 'Jean Test',
          address: 'Paris',
          salePrice: 12000,
          saleDate: '2026-03-20',
          sellerProfileType: 'particulier',
        },
      })
    ),
    'private'
  );
  assert.equal(resolveVehiclePurchaseBasis(makeVehicle(), 'particulier'), 'private');
  assert.equal(
    resolveVehiclePurchaseBasis(makeVehicle({ purchaseStatus: 'micro' }), 'particulier'),
    'company'
  );
});

test('buildPoliceBookEntries excludes Particulier (ЧАСТ.) vehicles and numbers Pro vehicles chronologically', () => {
  const vLatest = makeVehicle({
    id: 'veh-latest',
    make: 'Renault',
    model: 'Clio V',
    purchaseDate: '2026-04-02',
    purchaseStatus: 'micro',
    supplierId: 'sup-pro-1',
    purchasePaymentMethod: 'check',
  });
  const vEarliest = makeVehicle({
    id: 'veh-earliest',
    make: 'Peugeot',
    model: '208',
    purchaseDate: '2026-01-15',
    purchaseStatus: 'micro',
    supplierId: 'sup-ind-1',
    purchasePaymentMethod: 'bank_transfer',
  });
  const vPrivate = makeVehicle({
    id: 'veh-private',
    make: 'Citroën',
    model: 'C4',
    purchaseDate: '2026-02-01',
    purchaseStatus: 'particulier',
    status: 'sold',
  });
  const vPrivateSoldLegacy = makeVehicle({
    id: 'veh-private-sold-legacy',
    make: 'Bugatti',
    model: 'Veyron',
    purchaseDate: '2026-02-15',
    purchaseStatus: 'particulier',
    status: 'for_sale',
  });

  const result = buildPoliceBookEntries({
    vehicles: [vLatest, vPrivate, vPrivateSoldLegacy, vEarliest],
    suppliers: [makeIndividualSupplier(), makeProSupplier()],
    purchases: [],
    lang: 'ru',
  });

  assert.equal(result.entries.length, 2);
  assert.equal(result.excludedPrivateCount, 2);
  assert.equal(result.excludedPrivateEntries[0].vehicle.id, 'veh-private');
  assert.equal(result.excludedPrivateEntries[0].orderNumber, null);
  assert.equal(result.excludedPrivateEntries[1].vehicle.id, 'veh-private-sold-legacy');
  assert.equal(result.excludedPrivateEntries[1].orderNumber, null);

  // Counters reflect ONLY Pro vehicles (not excluded Particulier vehicles)
  assert.equal(result.inStockCount, 2);
  assert.equal(result.soldCount, 0);

  // Chronological order: vEarliest -> #1, vLatest -> #2 (Particulier vehicles skipped)
  assert.equal(result.entries[0].vehicle.id, 'veh-earliest');
  assert.equal(result.entries[0].orderNumber, 1);
  assert.equal(result.entries[1].vehicle.id, 'veh-latest');
  assert.equal(result.entries[1].orderNumber, 2);
});

test('buildPoliceBookEntries detects consignment (Dépôt-vente) and Art. R321-3 completeness', () => {
  const consignor = makeIndividualSupplier({
    id: 'sup-consignor',
    isConsignor: true,
    identityDocNumber: '', // missing ID doc number!
  });
  const v1 = makeVehicle({
    id: 'veh-1',
    supplierId: 'sup-consignor',
    purchasePaymentMethod: 'bank_transfer',
  });
  const v2 = makeVehicle({
    id: 'veh-2',
    purchaseDate: '2026-03-20',
    supplierId: 'sup-ind-1',
    // purchasePaymentMethod omitted on vehicle, resolved from Purchase
  });

  const result = buildPoliceBookEntries({
    vehicles: [v1, v2],
    suppliers: [consignor, makeIndividualSupplier()],
    purchases: [makePurchase({ vehicleId: 'veh-2', paymentMethod: 'card' })],
    lang: 'fr',
  });

  assert.equal(result.entries[0].operationType, 'consignment');
  assert.equal(result.entries[0].operationLabelFr, 'Dépôt-vente');
  assert.equal(result.entries[0].isComplete, false);
  assert.ok(result.entries[0].missingFields.some((f) => f.key === 'sellerIdentityDocNumber'));

  assert.equal(result.entries[1].operationType, 'purchase');
  assert.equal(result.entries[1].purchasePaymentMethod, 'card');
  assert.equal(result.entries[1].isComplete, true);
  assert.equal(result.completeCount, 1);
  assert.equal(result.incompleteCount, 1);
});

test('filterPoliceBookEntries and getPoliceBookAvailableYears filter by status, year, and query', () => {
  const soldVeh = makeVehicle({
    id: 'veh-sold',
    purchaseDate: '2025-11-10',
    supplierId: 'sup-pro-1',
    purchasePaymentMethod: 'bank_transfer',
    status: 'sold',
    buyerInfo: {
      fullName: 'Martin Sophie',
      address: '8 Rue de la République, 69001 Lyon',
      salePrice: 11500,
      saleDate: '2026-01-12',
      paymentMethod: 'bank_transfer',
    },
  });
  const stockVeh = makeVehicle({
    id: 'veh-stock',
    make: 'Citroën',
    model: 'C3',
    registrationNumber: 'ZZ-999-AA',
    purchaseDate: '2026-02-18',
    vin: '',
    supplierId: 'sup-pro-1',
    status: 'for_sale',
  });

  const built = buildPoliceBookEntries({
    vehicles: [soldVeh, stockVeh],
    suppliers: [makeProSupplier()],
    purchases: [],
    lang: 'ru',
  });

  assert.deepEqual(getPoliceBookAvailableYears(built.entries), ['2026', '2025']);
  assert.equal(
    filterPoliceBookEntries(built.entries, {
      statusFilter: 'sold',
      yearFilter: 'all',
      searchQuery: '',
    }).length,
    1
  );
  assert.equal(
    filterPoliceBookEntries(built.entries, {
      statusFilter: 'incomplete',
      yearFilter: '2026',
      searchQuery: 'zz-999',
    }).length,
    1
  );
  assert.equal(
    filterPoliceBookEntries(built.entries, {
      statusFilter: 'all',
      yearFilter: 'all',
      searchQuery: 'martin',
    })[0].vehicle.id,
    'veh-sold'
  );
});

test('buildPoliceBookEntries resolves linked Client record and enriches buyer Sortie details', () => {
  const linkedClient: Client = {
    id: 'cli-42',
    userId: 'user-1',
    type: 'individual',
    name: 'LEROY Camille',
    civility: 'Mme',
    lastName: 'Leroy',
    firstName: 'Camille',
    address: '24 Rue Garibaldi',
    postalCode: '69006',
    city: 'Lyon',
    country: 'France',
    identityDocType: 'cni',
    identityDocNumber: '220169009876',
    identityDocIssueDate: '2022-01-10',
    identityDocIssuer: 'Préfecture du Rhône',
    createdAt: '2026-03-01T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
  };

  const soldVeh = makeVehicle({
    id: 'veh-linked-client',
    purchaseDate: '2026-03-05',
    supplierId: 'sup-pro-1',
    purchasePaymentMethod: 'bank_transfer',
    status: 'sold',
    clientId: 'cli-42',
    buyerInfo: {
      clientId: 'cli-42',
      fullName: '',
      address: '',
      salePrice: 12400,
      saleDate: '2026-03-22',
      paymentMethod: 'bank_transfer',
    },
  });

  const built = buildPoliceBookEntries({
    vehicles: [soldVeh],
    suppliers: [makeProSupplier()],
    purchases: [],
    clients: [linkedClient],
    lang: 'fr',
  });

  assert.equal(built.entries.length, 1);
  const entry = built.entries[0];
  assert.equal(entry.client?.id, 'cli-42');
  assert.equal(entry.buyerName, 'LEROY Camille');
  assert.equal(entry.buyerAddress, '24 Rue Garibaldi, 69006 Lyon, France');
  assert.ok(entry.buyerIdentitySummary.includes('220169009876'));
  assert.equal(entry.isComplete, true);
});

test('filterSuppliersForPicker filters by name, company, type, city, and SIRET', () => {
  const proSupplier = makeProSupplier({
    id: 'sup-lyon',
    name: 'Garage Lumière Auto',
    type: 'dealership',
    city: 'Lyon',
    postalCode: '69003',
    siret: '812 345 678 00019',
  });
  const privateSupplier: Supplier = {
    id: 'sup-priv',
    userId: 'u1',
    name: 'DUPONT Jean',
    firstName: 'Jean',
    lastName: 'Dupont',
    type: 'private_seller',
    supplierMode: 'individual',
    city: 'Marseille',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const list = [proSupplier, privateSupplier];

  assert.equal(filterSuppliersForPicker(list, '', 'ru').length, 2);
  assert.deepEqual(filterSuppliersForPicker(list, 'lumière', 'ru').map((s) => s.id), ['sup-lyon']);
  assert.deepEqual(filterSuppliersForPicker(list, 'автосалон', 'ru').map((s) => s.id), ['sup-lyon']);
  assert.deepEqual(filterSuppliersForPicker(list, 'marseille', 'ru').map((s) => s.id), ['sup-priv']);
  assert.deepEqual(filterSuppliersForPicker(list, '812345678', 'ru').map((s) => s.id), ['sup-lyon']);
  assert.deepEqual(filterSuppliersForPicker(list, 'dupont', 'fr').map((s) => s.id), ['sup-priv']);
});

test('linking a supplier updates section 1 seller/address and clears missing supplier warnings', () => {
  const unlinkedVeh = makeVehicle({
    id: 'veh-unlinked',
    purchaseDate: '2026-04-01',
    purchasePaymentMethod: 'bank_transfer',
    supplierId: undefined,
    supplierName: undefined,
  });
  const proSupplier = makeProSupplier({
    id: 'sup-linked-now',
    name: 'EuroAuto Pro SAS',
    address: '5 Avenue Jean Jaurès',
    postalCode: '69007',
    city: 'Lyon',
    country: 'France',
    siret: '90011122200033',
  });

  const before = buildPoliceBookEntries({
    vehicles: [unlinkedVeh],
    suppliers: [proSupplier],
    purchases: [],
    lang: 'ru',
  }).entries[0];
  assert.equal(before.isComplete, false);
  assert.equal(before.supplier, null);
  assert.ok(before.missingFields.some((f) => f.target === 'supplier'));

  const linkedVeh: Vehicle = {
    ...unlinkedVeh,
    supplierId: proSupplier.id,
    supplierName: proSupplier.name,
  };
  const after = buildPoliceBookEntries({
    vehicles: [linkedVeh],
    suppliers: [proSupplier],
    purchases: [],
    lang: 'ru',
  }).entries[0];
  assert.equal(after.supplier?.id, proSupplier.id);
  assert.equal(after.sellerDisplayName, 'EuroAuto Pro SAS');
  assert.equal(after.sellerAddressFull, '5 Avenue Jean Jaurès, 69007 Lyon, France');
  assert.equal(after.isComplete, true);
  assert.equal(after.missingFields.length, 0);
});

test('buildPoliceBookEntries respects excludedFromPoliceBook toggle on Pro vehicles', () => {
  const proSupplier = makeProSupplier();
  const includedVeh = makeVehicle({
    id: 'veh-pro-toggle',
    purchaseStatus: 'micro',
    supplierId: proSupplier.id,
  });
  const excludedVeh = makeVehicle({
    id: 'veh-pro-toggle',
    purchaseStatus: 'micro',
    supplierId: proSupplier.id,
    excludedFromPoliceBook: true,
  });

  const whenIncluded = buildPoliceBookEntries({
    vehicles: [includedVeh],
    suppliers: [proSupplier],
    purchases: [],
    lang: 'ru',
  });
  assert.equal(whenIncluded.entries.length, 1);
  assert.equal(whenIncluded.excludedPrivateCount, 0);

  const whenExcluded = buildPoliceBookEntries({
    vehicles: [excludedVeh],
    suppliers: [proSupplier],
    purchases: [],
    lang: 'ru',
  });
  assert.equal(whenExcluded.entries.length, 0);
  assert.equal(whenExcluded.excludedPrivateCount, 0);

  const whenRestored = buildPoliceBookEntries({
    vehicles: [{ ...excludedVeh, excludedFromPoliceBook: false }],
    suppliers: [proSupplier],
    purchases: [],
    lang: 'ru',
  });
  assert.equal(whenRestored.entries.length, 1);
  assert.equal(whenRestored.excludedPrivateCount, 0);
});


