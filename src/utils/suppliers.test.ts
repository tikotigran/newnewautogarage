import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSupplierGoogleMapsUrl,
  buildSyncedExpenseFromPurchase,
  buildSyncedRepairTaskFromPurchase,
  buildVehiclePayloadFromPurchase,
  computeChannelProfitability,
  computeSupplierSummaries,
  filterPurchasesByGarage,
  filterSuppliersByGarage,
  formatSupplierFullAddress,
  getIdentityDocTypeLabel,
  getPurchaseCategoryLabel,
  getSupplierCivilityLabel,
  getSupplierInitials,
  getSupplierLinkedVehiclesData,
  hasSupplierIdentityDetails,
  inferSupplierMode,
  normalizeOperationalPurchaseCategory,
  OPERATIONAL_PURCHASE_CATEGORIES,
  parseMakeModelFromPurchaseDescription,
  resolveInitialPurchaseSupplierId,
  resolveRetainedSupplierSelection,
  shouldCreateVehicleForPurchase,
  shouldShowVehicleDocumentsForPurchase,
  shouldSyncExpenseForPurchase,
  shouldSyncRepairForPurchase,
  SUPPLIER_TYPES,
  validatePurchaseInput,
  validateSupplierInput,
} from './suppliers';
import { Purchase, Supplier, Vehicle } from '../types/garage';

const suppliers: Supplier[] = [
  {
    id: 'sup_auction',
    userId: 'u1',
    garageId: 'garage_default',
    name: 'BCA Enchères Paris',
    type: 'auction',
    city: 'Paris',
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-01T10:00:00Z',
  },
  {
    id: 'sup_private',
    userId: 'u1',
    garageId: 'garage_default',
    name: 'Jean Martin (Particulier)',
    type: 'private_seller',
    city: 'Lyon',
    createdAt: '2026-10-05T10:00:00Z',
    updatedAt: '2026-10-05T10:00:00Z',
  },
  {
    id: 'sup_parts',
    userId: 'u1',
    garageId: 'garage_2',
    name: 'Oscaro Pro',
    type: 'parts_supplier',
    city: 'Paris',
    createdAt: '2026-10-10T10:00:00Z',
    updatedAt: '2026-10-10T10:00:00Z',
  },
];

const vehicles: Vehicle[] = [
  {
    id: 'veh_1',
    userId: 'u1',
    garageId: 'garage_default',
    make: 'Audi',
    model: 'A3',
    trim: 'S-Line',
    year: 2021,
    mileage: 45000,
    vin: 'WAUZZZ1',
    purchaseDate: '2026-10-01',
    purchasePrice: 18000,
    targetSalePrice: 23000,
    status: 'sold',
    buyerInfo: {
      fullName: 'Client A',
      address: 'Paris',
      phone: '0600',
      email: 'a@test.fr',
      salePrice: 22500,
      saleDate: '2026-10-20',
    },
    photos: [],
    documents: [],
    repairCostTotal: 500,
    generalExpensesTotal: 500,
    totalExpenses: 1000,
    totalInvested: 19000,
    netProfit: 3500,
    marginPercentage: 15.56,
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-20T10:00:00Z',
  },
  {
    id: 'veh_2',
    userId: 'u1',
    garageId: 'garage_default',
    make: 'Peugeot',
    model: '208',
    trim: 'GT',
    year: 2021,
    mileage: 38000,
    vin: 'VF3UPH1',
    purchaseDate: '2026-10-06',
    purchasePrice: 11000,
    targetSalePrice: 14500,
    status: 'sold',
    buyerInfo: {
      fullName: 'Client B',
      address: 'Lyon',
      phone: '0611',
      email: 'b@test.fr',
      salePrice: 14000,
      saleDate: '2026-10-25',
    },
    photos: [],
    documents: [],
    repairCostTotal: 400,
    generalExpensesTotal: 100,
    totalExpenses: 500,
    totalInvested: 11500,
    netProfit: 2500,
    marginPercentage: 17.86,
    createdAt: '2026-10-06T10:00:00Z',
    updatedAt: '2026-10-25T10:00:00Z',
  },
];

const purchases: Purchase[] = [
  {
    id: 'pur_1',
    userId: 'u1',
    garageId: 'garage_default',
    supplierId: 'sup_auction',
    supplierName: 'BCA Enchères Paris',
    supplierType: 'auction',
    vehicleId: 'veh_1',
    vehicleLabel: 'Audi A3',
    category: 'vehicle',
    description: 'Audi A3 Lot #402',
    amount: 18000,
    date: '2026-10-01',
    paymentMethod: 'bank_transfer',
    invoiceNumber: 'BCA-2026-402',
    vehicleDocuments: [],
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-01T10:00:00Z',
  },
  {
    id: 'pur_2',
    userId: 'u1',
    garageId: 'garage_default',
    supplierId: 'sup_private',
    supplierName: 'Jean Martin (Particulier)',
    supplierType: 'private_seller',
    vehicleId: 'veh_2',
    vehicleLabel: 'Peugeot 208',
    category: 'vehicle',
    description: 'Peugeot 208 GT',
    amount: 11000,
    date: '2026-10-06',
    paymentMethod: 'cash',
    vehicleDocuments: [],
    createdAt: '2026-10-06T10:00:00Z',
    updatedAt: '2026-10-06T10:00:00Z',
  },
  {
    id: 'pur_3',
    userId: 'u1',
    garageId: 'garage_2',
    supplierId: 'sup_parts',
    supplierName: 'Oscaro Pro',
    supplierType: 'parts_supplier',
    category: 'parts',
    description: 'Plaquettes & Disques Brembo',
    amount: 320,
    date: '2026-10-12',
    paymentMethod: 'card',
    vehicleDocuments: [],
    createdAt: '2026-10-12T10:00:00Z',
    updatedAt: '2026-10-12T10:00:00Z',
  },
];

test('SUPPLIER_TYPES defines all 6 required supplier categories', () => {
  const ids = SUPPLIER_TYPES.map((t) => t.id);
  assert.deepEqual(ids, [
    'private_seller',
    'dealership',
    'auction',
    'parts_supplier',
    'workshop',
    'transport_company',
  ]);
});

test('filterSuppliersByGarage and filterPurchasesByGarage enforce garage isolation', () => {
  assert.equal(filterSuppliersByGarage(suppliers, 'garage_default').length, 2);
  assert.equal(filterSuppliersByGarage(suppliers, 'garage_2').length, 1);
  assert.equal(filterPurchasesByGarage(purchases, 'garage_default').length, 2);
  assert.equal(filterPurchasesByGarage(purchases, null).length, 3);
});

test('validateSupplierInput and validatePurchaseInput validate required fields and formats', () => {
  assert.deepEqual(
    validateSupplierInput({ name: 'BCA Paris', type: 'auction', email: 'pro@bca.fr' }),
    []
  );
  assert.ok(validateSupplierInput({ name: '', type: 'auction' }).includes('name_required'));
  assert.ok(
    validateSupplierInput({ name: 'Test', type: 'auction', email: 'bad-email' }).includes('invalid_email')
  );

  assert.deepEqual(
    validatePurchaseInput({
      supplierId: 'sup_1',
      category: 'vehicle',
      description: 'Peugeot 208',
      amount: 10500,
      date: '2026-11-01',
      paymentMethod: 'bank_transfer',
    }),
    []
  );
  assert.ok(
    validatePurchaseInput({
      supplierId: '',
      category: 'vehicle',
      description: '',
      amount: -5,
      date: '',
      paymentMethod: 'cash',
    }).length >= 3
  );
  assert.ok(
    validatePurchaseInput({
      supplierId: 'sup_1',
      category: 'vehicle',
      description: 'Peugeot 208',
      amount: 10500,
      date: '2026-11-01',
      dateRaw: '31.02.2026',
      paymentMethod: 'bank_transfer',
    }).includes('invalid_date')
  );
  assert.deepEqual(
    validatePurchaseInput({
      supplierId: 'sup_1',
      category: 'vehicle',
      description: 'Peugeot 208',
      amount: 10500,
      date: '2026-11-01',
      dateRaw: '01.11.2026',
      paymentMethod: 'bank_transfer',
    }),
    []
  );
});

test('computeSupplierSummaries calculates deal history, spend, realized net profit and ROI', () => {
  const summaries = computeSupplierSummaries({
    suppliers: suppliers.slice(0, 2),
    purchases: purchases.slice(0, 2),
    vehicles,
    taxRegime: 'sarl',
    taxRatePercent: 15,
  });

  // In SARL/SAS, corporate IS is assessed annually on company profit (never flat 15% per car):
  // Auction: profit before IS = 22500 - 19000 = 3500; ROI = 3500 / 19000 = 18.42%
  const auctionSummary = summaries.find((s) => s.supplier.id === 'sup_auction')!;
  assert.equal(auctionSummary.totalSpent, 18000);
  assert.equal(auctionSummary.soldVehiclesCount, 1);
  assert.equal(auctionSummary.realizedNetProfit, 3500);
  assert.equal(auctionSummary.roiPercent, 18.42);

  // Private seller: profit before IS = 14000 - 11500 = 2500; ROI = 2500 / 11500 = 21.74%
  const privateSummary = summaries.find((s) => s.supplier.id === 'sup_private')!;
  assert.equal(privateSummary.realizedNetProfit, 2500);
  assert.equal(privateSummary.roiPercent, 21.74);

  // Micro-entreprise (13.3% on turnover): Auction sale 22500 -> tax 2992.5 -> net 507.5
  const microSummaries = computeSupplierSummaries({
    suppliers: suppliers.slice(0, 1),
    purchases: purchases.slice(0, 1),
    vehicles,
    taxRegime: 'micro',
    taxRatePercent: 13.3,
  });
  assert.equal(microSummaries[0].realizedNetProfit, 507.5);
});

test('computeChannelProfitability identifies most profitable sourcing channel', () => {
  const result = computeChannelProfitability({
    suppliers,
    purchases,
    vehicles,
    taxRegime: 'sarl',
    taxRatePercent: 15,
  });

  assert.equal(result.totalPurchasesCount, 3);
  assert.equal(result.totalPurchasesSpend, 29320);
  assert.equal(result.totalVehiclesSourced, 2);
  assert.equal(result.bestVehicleChannel?.type, 'auction');
  assert.equal(result.bestVehicleChannel?.realizedNetProfit, 3500);
});

test('computeSupplierSummaries & computeChannelProfitability default to micro tax regime when omitted', () => {
  const summaries = computeSupplierSummaries({
    suppliers: suppliers.slice(0, 1),
    purchases: purchases.slice(0, 1),
    vehicles,
    taxRatePercent: 13.3,
  });
  // Sale 22500 -> micro 13.3% tax = 2992.5 -> netProfit = 3500 - 2992.5 = 507.5
  assert.equal(summaries[0].realizedNetProfit, 507.5);

  const channelStats = computeChannelProfitability({
    suppliers: suppliers.slice(0, 1),
    purchases: purchases.slice(0, 1),
    vehicles,
    taxRatePercent: 13.3,
  });
  assert.equal(channelStats.bestVehicleChannel?.realizedNetProfit, 507.5);
});

test('supplier purchase sync helpers determine vehicle auto-creation, repair sync, make/model parsing, and documents cleanly', () => {
  assert.equal(shouldCreateVehicleForPurchase('vehicle', undefined), true);
  assert.equal(shouldCreateVehicleForPurchase('vehicle', ''), true);
  assert.equal(shouldCreateVehicleForPurchase('vehicle', 'veh_1'), false);
  assert.equal(shouldCreateVehicleForPurchase('parts', undefined), false);

  assert.equal(shouldSyncRepairForPurchase('parts', 'veh_1'), true);
  assert.equal(shouldSyncRepairForPurchase('repair', 'veh_1'), true);
  assert.equal(shouldSyncRepairForPurchase('transport', 'veh_1'), true);
  assert.equal(shouldSyncRepairForPurchase('other', 'veh_1'), true);
  assert.equal(shouldSyncRepairForPurchase('vehicle', 'veh_1'), false);
  assert.equal(shouldSyncRepairForPurchase('parts', undefined), false);

  assert.equal(shouldShowVehicleDocumentsForPurchase('vehicle', undefined), true);
  assert.equal(shouldShowVehicleDocumentsForPurchase('vehicle', 'veh_1'), true);
  assert.equal(shouldShowVehicleDocumentsForPurchase('parts', 'veh_1'), true);
  assert.equal(shouldShowVehicleDocumentsForPurchase('repair', 'veh_1'), true);
  assert.equal(shouldShowVehicleDocumentsForPurchase('parts', undefined), false);
  assert.equal(shouldShowVehicleDocumentsForPurchase('repair', ''), false);
  assert.equal(shouldShowVehicleDocumentsForPurchase('transport', undefined), false);
  assert.equal(shouldShowVehicleDocumentsForPurchase('other', undefined), false);

  assert.deepEqual(parseMakeModelFromPurchaseDescription('Peugeot 3008 GT Line — Lot 42'), {
    make: 'Peugeot',
    model: '3008 GT Line',
  });
  assert.deepEqual(parseMakeModelFromPurchaseDescription('Renault'), {
    make: 'Renault',
    model: 'Lot',
  });

  const vehiclePayload = buildVehiclePayloadFromPurchase({
    userId: 'u1',
    garageId: 'garage_default',
    supplier: { id: 'sup_auction', name: 'BCA Enchères Paris' },
    description: 'Volkswagen Golf VII 1.6 TDI | Lot #88',
    amount: 10500,
    date: '2026-10-18',
    vehicleDocuments: [
      {
        id: 'pdoc_1',
        name: 'Carte Grise.pdf',
        url: 'data:application/pdf;base64,AAA',
        kind: 'vehicle_doc',
        date: '2026-10-18',
      },
    ],
    invoiceProofName: 'Facture_BCA_88.pdf',
    invoiceProofUrl: 'data:application/pdf;base64,BBB',
  });
  assert.equal(vehiclePayload.garageId, 'garage_default');
  assert.equal(vehiclePayload.make, 'Volkswagen');
  assert.equal(vehiclePayload.model, 'Golf VII 1.6 TDI');
  assert.equal(vehiclePayload.purchasePrice, 10500);
  assert.equal(vehiclePayload.status, 'preparation');
  assert.equal(vehiclePayload.supplierId, 'sup_auction');
  assert.equal(vehiclePayload.documents.length, 2);
  assert.equal(vehiclePayload.documents[1].type, 'INVOICE');

  const syncedExpense = buildSyncedExpenseFromPurchase({
    purchaseId: 'pur_parts_1',
    garageId: 'garage_default',
    supplierName: 'Oscaro Pro',
    category: 'parts',
    description: 'Kit distribution + pompe à eau',
    amount: 425.5,
    date: '2026-10-19',
    invoiceNumber: 'FAC-771',
    invoiceProofUrl: 'https://example.com/inv.pdf',
  });
  assert.equal(syncedExpense.supplierPurchaseId, 'pur_parts_1');
  assert.equal(syncedExpense.category, 'parts_labor');
  assert.equal(syncedExpense.amount, 425.5);
  assert.equal(syncedExpense.date, '2026-10-19');
  assert.equal(syncedExpense.receiptUrl, 'https://example.com/inv.pdf');
  assert.ok(syncedExpense.description.includes('FAC-771'));
  assert.equal(shouldSyncExpenseForPurchase('parts', 'veh_1'), true);
  assert.equal(shouldSyncExpenseForPurchase('vehicle', 'veh_1'), false);

  const repairTask = buildSyncedRepairTaskFromPurchase({
    purchaseId: 'pur_parts_1',
    garageId: 'garage_default',
    supplierName: 'Oscaro Pro',
    category: 'parts',
    description: 'Kit distribution + pompe à eau',
    amount: 425.5,
    date: '2026-10-19',
    invoiceNumber: 'FAC-771',
  });
  assert.equal(repairTask.supplierPurchaseId, 'pur_parts_1');
  assert.equal(repairTask.partsCost, 425.5);
  assert.equal(repairTask.laborCost, 0);
  assert.equal(repairTask.date, '2026-10-19');
  assert.ok(repairTask.title.includes('FAC-771'));
});

test('supplier detail helpers compute initials, identity labels, and linked VO vehicles breakdown cleanly', () => {
  assert.equal(getSupplierInitials({ name: 'BCA Enchères Paris' }), 'BE');
  assert.equal(
    getSupplierInitials({ name: 'Marc Delacroix (Particulier)', firstName: 'Marc', lastName: 'Delacroix' }),
    'MD'
  );
  assert.equal(getSupplierInitials({ name: 'Autodoc' }), 'AU');

  assert.equal(getSupplierCivilityLabel('M', 'ru'), 'Г-н (M.)');
  assert.equal(getSupplierCivilityLabel('Mme', 'fr'), 'Mme');
  assert.equal(getIdentityDocTypeLabel('cni', 'fr'), "Carte nationale d'identité");
  assert.equal(getIdentityDocTypeLabel('passport', 'ru'), 'Паспорт (Passeport)');

  assert.equal(inferSupplierMode(suppliers[0]), 'professional');
  assert.equal(inferSupplierMode(suppliers[1]), 'individual');

  const indErrors = validateSupplierInput({
    name: '',
    type: 'private_seller',
    supplierMode: 'individual',
    civility: '',
    firstName: '',
    lastName: '',
    address: '',
    postalCode: '',
    city: '',
    identityDocIssueDateRaw: '99.99.2022',
    requireFullFormFields: true,
  });
  assert.ok(indErrors.includes('civility_required'));
  assert.ok(indErrors.includes('lastname_required'));
  assert.ok(indErrors.includes('firstname_required'));
  assert.ok(indErrors.includes('address_required'));
  assert.ok(indErrors.includes('postal_code_required'));
  assert.ok(indErrors.includes('city_required'));
  assert.ok(indErrors.includes('invalid_issue_date'));

  assert.equal(hasSupplierIdentityDetails(suppliers[0]), false);
  assert.equal(
    hasSupplierIdentityDetails({
      ...suppliers[1],
      civility: 'M',
      lastName: 'Martin',
      firstName: 'Jean',
      identityDocType: 'cni',
      identityDocNumber: '190475100234',
    }),
    true
  );

  const fleetWithMixedStatuses: Vehicle[] = [
    ...vehicles,
    {
      ...vehicles[0],
      id: 'veh_3',
      supplierId: 'sup_auction',
      status: 'for_sale',
      purchaseDate: '2026-11-01',
    },
    {
      ...vehicles[0],
      id: 'veh_4',
      supplierId: 'sup_auction',
      status: 'preparation',
      purchaseDate: '2026-11-02',
    },
  ];

  const linked = getSupplierLinkedVehiclesData({
    supplierId: 'sup_auction',
    purchases,
    vehicles: fleetWithMixedStatuses,
  });

  // Matches veh_1 via purchase pur_1 + veh_3 & veh_4 via vehicle.supplierId without duplicates
  assert.equal(linked.counts.total, 3);
  assert.equal(linked.counts.forSale, 1);
  assert.equal(linked.counts.sold, 1);
  assert.equal(linked.counts.otherActive, 1);
  assert.deepEqual(
    linked.vehicles.map((v) => v.id),
    ['veh_4', 'veh_3', 'veh_1']
  );
});

test('formatSupplierFullAddress and buildSupplierGoogleMapsUrl handle full and empty addresses', () => {
  assert.equal(formatSupplierFullAddress(null), '');
  assert.equal(
    formatSupplierFullAddress({
      address: '12 Rue de la Paix',
      postalCode: '75002',
      city: 'Paris',
      country: 'France',
    }),
    '12 Rue de la Paix, 75002 Paris, France'
  );
  assert.equal(
    buildSupplierGoogleMapsUrl({
      address: '',
      postalCode: '',
      city: '',
      country: 'France',
    }),
    ''
  );
  assert.equal(
    buildSupplierGoogleMapsUrl({
      address: '12 Rue de la Paix',
      postalCode: '75002',
      city: 'Paris',
      country: 'France',
    }),
    'https://www.google.com/maps/search/?api=1&query=12%20Rue%20de%20la%20Paix%2C%2075002%20Paris%2C%20France'
  );
});

test('resolveRetainedSupplierSelection never auto-selects the first supplier and clears deleted selections', () => {
  const summaries = computeSupplierSummaries({
    suppliers,
    purchases: [],
    vehicles: [],
  });
  assert.equal(resolveRetainedSupplierSelection(null, summaries), null);
  assert.equal(resolveRetainedSupplierSelection('sup_private', summaries), 'sup_private');
  assert.equal(resolveRetainedSupplierSelection('sup_deleted', summaries), null);
  assert.equal(resolveRetainedSupplierSelection('sup_private', []), null);
});

test('operational purchase categories omit vehicle while preserving historical display and direct vehicle.supplierId linking', () => {
  assert.deepEqual(
    OPERATIONAL_PURCHASE_CATEGORIES.map((c) => c.id),
    ['parts', 'repair', 'transport', 'other']
  );
  assert.equal(normalizeOperationalPurchaseCategory(undefined), 'parts');
  assert.equal(normalizeOperationalPurchaseCategory('vehicle'), 'other');
  assert.equal(normalizeOperationalPurchaseCategory('repair'), 'repair');

  // Historical purchase rows with category === 'vehicle' still render properly
  assert.equal(getPurchaseCategoryLabel('vehicle', 'ru'), 'Покупка автомобиля');
  assert.equal(getPurchaseCategoryLabel('vehicle', 'fr'), 'Achat véhicule');

  // Vehicle linked solely via vehicle.supplierId (no purchase row) appears in supplier summary & linked VO tab
  const directLinkedVehicle: Vehicle = {
    ...vehicles[0],
    id: 'veh_direct_supplier',
    supplierId: 'sup_parts',
    supplierName: 'Oscaro Pro',
    status: 'for_sale',
    purchaseDate: '2026-11-15',
  };
  const directSummaries = computeSupplierSummaries({
    suppliers: [suppliers[2]],
    purchases: [],
    vehicles: [directLinkedVehicle],
  });
  assert.deepEqual(directSummaries[0].linkedVehicleIds, ['veh_direct_supplier']);

  const linkedVo = getSupplierLinkedVehiclesData({
    supplierId: 'sup_parts',
    purchases: [],
    vehicles: [directLinkedVehicle],
  });
  assert.equal(linkedVo.counts.total, 1);
  assert.equal(linkedVo.counts.forSale, 1);
  assert.equal(linkedVo.vehicles[0].id, 'veh_direct_supplier');
});

test('resolveInitialPurchaseSupplierId leaves supplier empty on global open and prefills only when opened from supplier context or edit', () => {
  assert.equal(resolveInitialPurchaseSupplierId({}), '');
  assert.equal(
    resolveInitialPurchaseSupplierId({ presetSupplierId: 'sup_auction' }),
    'sup_auction'
  );
  assert.equal(
    resolveInitialPurchaseSupplierId({ editingSupplierId: 'sup_private' }),
    'sup_private'
  );
  assert.equal(
    resolveInitialPurchaseSupplierId({
      initialDraftSupplierId: 'sup_parts',
      presetSupplierId: 'sup_auction',
    }),
    'sup_parts'
  );

  const missingSupplierErrors = validatePurchaseInput({
    supplierId: '',
    category: 'parts',
    description: 'Plaquettes de frein',
    amount: 120,
    date: '2026-12-14',
    paymentMethod: 'card',
  });
  assert.ok(missingSupplierErrors.includes('supplier_required'));
});

