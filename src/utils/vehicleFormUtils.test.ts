import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCerfaSpecsUpdatePayload,
  buildSaleWizardInitialState,
  buildSoldRevertUpdate,
  buildVehicleSubmitPayload,
  computeVehicleMarginPreview,
  estimatePhotosPayloadBytes,
  formatBuyerFullAddress,
  hasVehicleCerfaDetails,
  LEGACY_SALE_FIELDS,
  mapProfileTypeToPurchaseStatus,
  MAX_VEHICLE_PHOTOS_BYTES,
  resolveDefaultPurchaseStatus,
  resolveDefaultSellerProfileId,
  resolveInitialCommercialDesignation,
  resolveInitialConsolidatedModel,
  resolveInitialHasRegistrationCertificate,
  resolvePendingVehicleSelection,
  resolveTargetGarageId,
  resolveVehiclePurchaseStatus,
  resolveVehicleSellerProfileId,
  stripSaleFieldsFromLocalVehicle,
  validateCerfaSpecsForm,
  validateQuickVehicleForm,
  validateVehicleFormDetailed,
  VehicleFormInput,
  normalizeRegistrationPlate,
  isActiveVehicleForDuplicateCheck,
  findDuplicateActiveVehicleByPlate,
  formatDuplicatePlateWarning,
} from './vehicleFormUtils';
import { Vehicle } from '../types/garage';

function createBaseInput(overrides: Partial<VehicleFormInput> = {}): VehicleFormInput {
  return {
    make: 'Peugeot',
    model: '208',
    commercialDesignation: '208 GT Line 130ch',
    firstRegistrationDate: '2021-04-15',
    trim: '',
    year: 2021,
    registrationNumber: 'AB-123-CD',
    purchasePrice: 8500,
    vin: '',
    mileage: '',
    fuelType: '',
    gearbox: '',
    typeVariantVersion: '',
    nationalGenre: 'VP',
    bodyType: '',
    hasRegistrationCertificate: true,
    formulaNumber: '2021AB12345',
    certificateDate: '',
    absenceReason: '',
    purchaseDate: '2026-11-15',
    targetSalePrice: '',
    status: 'preparation',
    photos: [],
    ...overrides,
  };
}

test('validateQuickVehicleForm allows creating a vehicle with only the 5 standard fields and without Cerfa registration fields', () => {
  assert.equal(
    validateQuickVehicleForm(
      createBaseInput({
        commercialDesignation: '',
        firstRegistrationDate: '',
        hasRegistrationCertificate: null,
        formulaNumber: '',
        certificateDate: '',
        absenceReason: '',
      }),
      'ru'
    ),
    null
  );
  assert.equal(validateQuickVehicleForm(createBaseInput(), 'fr'), null);
});

test('validateVehicleFormDetailed catches missing standard fields & invalid VIN/mileage without blocking on Cerfa fields', () => {
  const noCerfaErrors = validateVehicleFormDetailed(
    createBaseInput({
      commercialDesignation: '',
      firstRegistrationDate: '',
      hasRegistrationCertificate: null,
      formulaNumber: '',
      certificateDate: '',
      absenceReason: '',
    }),
    'ru'
  );
  assert.equal(noCerfaErrors.firstError, null);
  assert.deepEqual(noCerfaErrors.fieldErrors, {});

  const missingCore = validateVehicleFormDetailed(
    createBaseInput({
      make: '',
      model: '  ',
      year: 1850,
      registrationNumber: '',
      purchasePrice: '',
    }),
    'ru'
  );
  assert.ok(missingCore.fieldErrors.make);
  assert.ok(missingCore.fieldErrors.model);
  assert.ok(missingCore.fieldErrors.year);
  assert.ok(missingCore.fieldErrors.registrationNumber);
  assert.ok(missingCore.fieldErrors.purchasePrice);
  assert.ok(missingCore.toastMessage?.startsWith('Заполните обязательные поля автомобиля:'));

  assert.ok(validateQuickVehicleForm(createBaseInput({ vin: 'SHORT123' }), 'ru'));
  assert.ok(validateQuickVehicleForm(createBaseInput({ mileage: -10 }), 'ru'));
  assert.equal(
    validateQuickVehicleForm(createBaseInput({ vin: 'VF3UPHNK0MT129841' }), 'fr'),
    null
  );
});

test('buildVehicleSubmitPayload preserves unset Cerfa fields without fallback synthesis and normalizes Carte Grise codes', () => {
  const quickPayload = buildVehicleSubmitPayload(
    createBaseInput({
      commercialDesignation: '',
      firstRegistrationDate: '',
      hasRegistrationCertificate: null,
      formulaNumber: '',
      certificateDate: '',
      absenceReason: '',
    }),
    'user_1'
  );
  assert.equal(quickPayload.make, 'Peugeot');
  assert.equal(quickPayload.model, '208');
  assert.equal(quickPayload.commercialDesignation, '208');
  assert.equal(quickPayload.firstRegistrationDate, '');
  assert.equal(quickPayload.registrationNumber, 'AB-123-CD');
  assert.equal(quickPayload.hasRegistrationCertificate, undefined);
  assert.equal(quickPayload.formulaNumber, '');
  assert.equal(quickPayload.mileage, 0);
  assert.equal(quickPayload.vin, '');
  assert.equal(quickPayload.nationalGenre, 'VP');
  assert.equal(quickPayload.totalInvested, 8500);
  assert.equal(hasVehicleCerfaDetails(quickPayload), false);

  const fullPayload = buildVehicleSubmitPayload(
    createBaseInput({
      vin: ' vf3uphnk0mt129841 ',
      mileage: 64200,
      fuelType: 'Essence',
      gearbox: 'Automatique EAT8',
      typeVariantVersion: 'UPHNK-D2',
      nationalGenre: 'VP',
      bodyType: 'ci',
      formulaNumber: '2021 ab 12345',
      certificateDate: '2021-05-12',
    }),
    'user_1'
  );
  assert.equal(fullPayload.vin, 'VF3UPHNK0MT129841');
  assert.equal(fullPayload.mileage, 64200);
  assert.equal(fullPayload.fuelType, 'Essence');
  assert.equal(fullPayload.gearbox, 'Automatique EAT8');
  assert.equal(fullPayload.typeVariantVersion, 'UPHNK-D2');
  assert.equal(fullPayload.bodyType, 'CI');
  assert.equal(fullPayload.formulaNumber, '2021AB12345');
  assert.equal(fullPayload.certificateDate, '2021-05-12');
  assert.equal(hasVehicleCerfaDetails(fullPayload), true);
  assert.equal(
    hasVehicleCerfaDetails({
      ...fullPayload,
      formulaNumber: '',
      certificateDate: '',
    }),
    false
  );
});

test('buildVehicleSubmitPayload recalculates totalInvested when purchasePrice or mileage is edited on an existing vehicle', () => {
  const existing = {
    id: 'veh_99',
    userId: 'user_1',
    make: 'Renault',
    model: 'Clio V',
    commercialDesignation: 'Clio V Intens',
    firstRegistrationDate: '2020-02-01',
    trim: 'Intens',
    year: 2020,
    mileage: 50000,
    vin: '',
    registrationNumber: 'AA-111-BB',
    hasRegistrationCertificate: true,
    formulaNumber: '2020CD99999',
    purchaseDate: '2026-09-01',
    purchasePrice: 8900,
    targetSalePrice: 12500,
    status: 'repair' as const,
    photos: [],
    documents: [],
    repairCostTotal: 700,
    generalExpensesTotal: 500,
    totalExpenses: 1200,
    totalInvested: 10100,
    netProfit: 2400,
    marginPercentage: 19.2,
    createdAt: '2026-09-01T10:00:00Z',
    updatedAt: '2026-09-01T10:00:00Z',
  };

  const edited = buildVehicleSubmitPayload(
    createBaseInput({
      make: 'Renault',
      model: 'Clio V',
      commercialDesignation: 'Clio V Intens',
      firstRegistrationDate: '2020-02-01',
      year: 2020,
      registrationNumber: 'cc-222-dd',
      mileage: 54320,
      purchasePrice: 9500,
      targetSalePrice: 12500,
      status: 'repair',
    }),
    'user_1',
    existing
  );

  assert.equal(edited.registrationNumber, 'CC-222-DD');
  assert.equal(edited.mileage, 54320);
  assert.equal(edited.repairCostTotal, 700);
  assert.equal(edited.generalExpensesTotal, 500);
  assert.equal(edited.totalExpenses, 1200);
  assert.equal(edited.totalInvested, 10700);
});

test('resolveDefaultPurchaseStatus and resolveVehiclePurchaseStatus track active profile and per-vehicle override', () => {
  assert.equal(mapProfileTypeToPurchaseStatus('micro_entrepreneur'), 'micro');
  assert.equal(mapProfileTypeToPurchaseStatus('particulier'), 'particulier');

  assert.equal(resolveDefaultPurchaseStatus('micro_entrepreneur'), 'micro');
  assert.equal(resolveDefaultPurchaseStatus('particulier'), 'particulier');
  assert.equal(
    resolveDefaultPurchaseStatus(undefined, { profileType: 'particulier' }),
    'particulier'
  );
  assert.equal(
    resolveDefaultPurchaseStatus(undefined, { legalStatus: 'micro_entreprise' }),
    'micro'
  );

  // Explicit vehicle purchaseStatus overrides workspace fallback
  assert.equal(
    resolveVehiclePurchaseStatus({ purchaseStatus: 'particulier' }, 'micro_entrepreneur'),
    'particulier'
  );
  assert.equal(
    resolveVehiclePurchaseStatus({ purchaseStatus: 'micro' }, 'particulier'),
    'micro'
  );

  // Build payload persists purchaseStatus both on creation and edit
  const createdParticulier = buildVehicleSubmitPayload(
    createBaseInput({ purchaseStatus: 'particulier' }),
    'user_1'
  );
  assert.equal(createdParticulier.purchaseStatus, 'particulier');

  const createdMicro = buildVehicleSubmitPayload(
    createBaseInput({ purchaseStatus: 'micro' }),
    'user_1'
  );
  assert.equal(createdMicro.purchaseStatus, 'micro');
});

test('resolveTargetGarageId and buildVehicleSubmitPayload enforce strict per-garage assignment', () => {
  assert.equal(resolveTargetGarageId({ garageId: 'garage_alpha' }, 'garage_beta'), 'garage_alpha');
  assert.equal(resolveTargetGarageId({ garageId: undefined }, 'garage_beta'), 'garage_beta');
  assert.equal(resolveTargetGarageId(null, 'garage_beta'), 'garage_beta');
  assert.equal(resolveTargetGarageId(null, null), undefined);

  // New vehicle created inside active garage gets assigned activeGarageId
  const createdInBeta = buildVehicleSubmitPayload(
    createBaseInput(),
    'user_1',
    null,
    'garage_beta'
  );
  assert.equal(createdInBeta.garageId, 'garage_beta');

  // Editing an existing vehicle preserves its own garageId even if activeGarageId differs
  const editedAlpha = buildVehicleSubmitPayload(
    createBaseInput({ purchasePrice: 9100 }),
    'user_1',
    {
      ...createdInBeta,
      id: 'veh_alpha_1',
      garageId: 'garage_alpha',
      createdAt: '2026-10-01T10:00:00Z',
      updatedAt: '2026-10-01T10:00:00Z',
    },
    'garage_beta'
  );
  assert.equal(editedAlpha.garageId, 'garage_alpha');

  // Editing a legacy vehicle missing garageId adopts activeGarageId
  const editedLegacy = buildVehicleSubmitPayload(
    createBaseInput(),
    'user_1',
    {
      ...createdInBeta,
      id: 'veh_legacy',
      garageId: undefined,
      createdAt: '2026-10-01T10:00:00Z',
      updatedAt: '2026-10-01T10:00:00Z',
    },
    'garage_beta'
  );
  assert.equal(editedLegacy.garageId, 'garage_beta');
});

test('buildVehicleSubmitPayload and buildSoldRevertUpdate clear stale buyerInfo when leaving sold status', () => {
  const soldVehicle = {
    id: 'veh_sold_1',
    userId: 'user_1',
    make: 'Audi',
    model: 'A3',
    trim: 'S-Line',
    year: 2022,
    mileage: 30000,
    vin: 'WAUZZZ11111111111',
    registrationNumber: 'AA-123-BB',
    purchaseDate: '2026-09-01',
    purchasePrice: 15000,
    targetSalePrice: 20000,
    status: 'sold' as const,
    photos: [],
    documents: [],
    buyerInfo: {
      fullName: 'Jean Dupont',
      address: '10 Rue de Rivoli, Paris',
      phone: '0600000000',
      email: 'jean@dupont.fr',
      salePrice: 19500,
      saleDate: '2026-10-15',
    },
    repairCostTotal: 600,
    generalExpensesTotal: 400,
    totalExpenses: 1000,
    totalInvested: 16000,
    netProfit: 3500,
    marginPercentage: 17.95,
    createdAt: '2026-09-01T10:00:00Z',
    updatedAt: '2026-10-15T10:00:00Z',
  };

  // Staying sold keeps buyerInfo and realized margin
  const stillSold = buildVehicleSubmitPayload(
    createBaseInput({
      make: 'Audi',
      model: 'A3',
      purchasePrice: 15000,
      targetSalePrice: 20000,
      status: 'sold',
    }),
    'user_1',
    soldVehicle
  );
  assert.equal(stillSold.buyerInfo?.fullName, 'Jean Dupont');
  assert.equal(stillSold.netProfit, 3500);

  // Reverting to for_sale clears buyerInfo and computes expected profit from targetSalePrice
  const revertedViaModal = buildVehicleSubmitPayload(
    createBaseInput({
      make: 'Audi',
      model: 'A3',
      purchasePrice: 15000,
      targetSalePrice: 20000,
      status: 'for_sale',
    }),
    'user_1',
    soldVehicle
  );
  assert.equal(revertedViaModal.buyerInfo, undefined);
  assert.equal(revertedViaModal.totalInvested, 16000);
  assert.equal(revertedViaModal.netProfit, 4000);
  assert.equal(revertedViaModal.marginPercentage, 20);

  // Reverting via quick status change to preparation or for_sale clears buyerInfo
  const prepRevert = buildSoldRevertUpdate(soldVehicle, 'preparation');
  assert.equal(prepRevert.shouldClearBuyerInfo, true);
  assert.equal(prepRevert.updates.status, 'preparation');
  assert.equal(prepRevert.updates.buyerInfo, undefined);
  assert.equal(prepRevert.updates.totalInvested, 16000);
  assert.equal(prepRevert.updates.netProfit, 4000);
  assert.equal(prepRevert.updates.marginPercentage, 20);

  const forSaleRevert = buildSoldRevertUpdate(soldVehicle, 'for_sale');
  assert.equal(forSaleRevert.shouldClearBuyerInfo, true);
  assert.equal(forSaleRevert.updates.status, 'for_sale');
  assert.equal(forSaleRevert.updates.buyerInfo, undefined);

  // Non-sold transitions do not flag buyerInfo cleanup
  const nonSold = buildSoldRevertUpdate({ ...soldVehicle, status: 'preparation', buyerInfo: undefined }, 'for_sale');
  assert.equal(nonSold.shouldClearBuyerInfo, false);
  assert.equal(nonSold.updates.status, 'for_sale');
});

test('resolvePendingVehicleSelection waits until created vehicle exists in resolved list', () => {
  const existingVehicle = {
    ...buildVehicleSubmitPayload(createBaseInput(), 'user_1'),
    id: 'veh_1',
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-01T10:00:00Z',
  };
  const newlyCreatedVehicle = {
    ...buildVehicleSubmitPayload(createBaseInput({ make: 'BMW', model: '320d' }), 'user_1'),
    id: 'veh_new_2',
    createdAt: '2026-11-18T10:00:00Z',
    updatedAt: '2026-11-18T10:00:00Z',
  };

  // Before subscription / store includes new vehicle -> returns null
  assert.equal(resolvePendingVehicleSelection('veh_new_2', [existingVehicle]), null);
  assert.equal(resolvePendingVehicleSelection(null, [existingVehicle, newlyCreatedVehicle]), null);

  // Once resolved list receives the new vehicle -> returns it
  const resolved = resolvePendingVehicleSelection('veh_new_2', [existingVehicle, newlyCreatedVehicle]);
  assert.equal(resolved?.id, 'veh_new_2');
  assert.equal(resolved?.make, 'BMW');
});

test('stripSaleFieldsFromLocalVehicle deletes buyerInfo and all legacy flat sale fields', () => {
  const dirtyVehicle = {
    ...buildVehicleSubmitPayload(createBaseInput({ status: 'sold' }), 'user_1'),
    id: 'veh_dirty_1',
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-15T10:00:00Z',
    buyerInfo: {
      fullName: 'Jean Dupont',
      address: '10 Rue de Rivoli, 75001 Paris',
      phone: '0600000000',
      email: 'jean@dupont.fr',
      salePrice: 12000,
      saleDate: '2026-10-15',
    },
    buyer: 'Jean Dupont',
    buyerName: 'Jean Dupont',
    buyerFirstName: 'Jean',
    buyerLastName: 'Dupont',
    buyerAddress: '10 Rue de Rivoli',
    buyerCity: 'Paris',
    buyerPostalCode: '75001',
    buyerBirthDate: '1990-01-01',
    buyerBirthPlace: 'Lyon',
    buyerPhone: '0600000000',
    buyerEmail: 'jean@dupont.fr',
    salePrice: 12000,
    saleDate: '2026-10-15',
    saleTime: '14:00',
    isSold: true,
    cerfaGenerated: true,
  };

  const cleaned = stripSaleFieldsFromLocalVehicle(dirtyVehicle as never);
  assert.equal(cleaned.buyerInfo, undefined);
  assert.equal('buyerInfo' in cleaned, false);
  for (const field of LEGACY_SALE_FIELDS) {
    assert.equal(field in (cleaned as unknown as Record<string, unknown>), false, `Expected ${field} to be removed`);
  }
  assert.equal(cleaned.make, 'Peugeot');
  assert.equal(cleaned.registrationNumber, 'AB-123-CD');
});

test('buildSaleWizardInitialState always starts at step 1 with complete Cerfa vehicle specs and blank buyer fields for unsold vehicles', () => {
  const unsoldWithStaleBuyer = {
    status: 'for_sale' as const,
    make: 'Peugeot',
    model: '208',
    trim: 'GT Line',
    typeVariantVersion: 'M10PGTVP000H451',
    commercialDesignation: '208 GT LINE',
    nationalGenre: 'CTTE',
    registrationNumber: 'EF-456-GH',
    vin: 'VF3UPHNK0MT129841',
    mileage: 45200,
    firstRegistrationDate: '2020-06-15',
    hasRegistrationCertificate: true,
    formulaNumber: '2020XY12345',
    certificateDate: '2020-06-20',
    absenceReason: '',
    targetSalePrice: 14900,
    purchasePrice: 11200,
    buyerInfo: {
      fullName: 'Stale Buyer',
      sex: 'F' as const,
      address: '99 bis Avenue Stale, 69000 Lyon',
      streetNumber: '99',
      streetExtension: 'bis',
      streetType: 'Avenue',
      streetName: 'Stale',
      postalCode: '69000',
      city: 'Lyon',
      birthDate: '1988-05-12',
      birthPlace: 'Marseille',
      phone: '',
      email: '',
      salePrice: 14000,
      saleDate: '2026-10-01',
    },
  };

  const state = buildSaleWizardInitialState(unsoldWithStaleBuyer, '2026-11-21');
  assert.equal(state.step, 1);
  assert.equal(state.make, 'Peugeot');
  assert.equal(state.typeVariantVersion, 'M10PGTVP000H451');
  assert.equal(state.commercialDesignation, '208 GT LINE');
  assert.equal(state.nationalGenre, 'CTTE');
  assert.equal(state.registrationNumber, 'EF-456-GH');
  assert.equal(state.vin, 'VF3UPHNK0MT129841');
  assert.equal(state.mileage, 45200);
  assert.equal(state.firstRegistrationDate, '2020-06-15');
  assert.equal(state.hasRegistrationCertificate, true);
  assert.equal(state.formulaNumber, '2020XY12345');
  assert.equal(state.certificateDate, '2020-06-20');
  assert.equal(state.absenceReason, '');
  assert.equal(state.saleDate, '2026-11-21');
  assert.equal(state.salePrice, 14900);

  // Strictly blank buyer fields when status !== 'sold'
  assert.equal(state.sex, '');
  assert.equal(state.fullName, '');
  assert.equal(state.birthDate, '');
  assert.equal(state.birthPlace, '');
  assert.equal(state.streetNumber, '');
  assert.equal(state.streetExtension, '');
  assert.equal(state.streetType, '');
  assert.equal(state.streetName, '');
  assert.equal(state.postalCode, '');
  assert.equal(state.city, '');
  assert.equal(state.phone, '');
  assert.equal(state.email, '');

  // When already sold, still starts at Step 1 and preserves active buyerInfo including sex & split address
  const soldState = buildSaleWizardInitialState(
    { ...unsoldWithStaleBuyer, status: 'sold' },
    '2026-11-21'
  );
  assert.equal(soldState.step, 1);
  assert.equal(soldState.sex, 'F');
  assert.equal(soldState.fullName, 'Stale Buyer');
  assert.equal(soldState.streetExtension, 'bis');
  assert.equal(soldState.streetType, 'Avenue');
  assert.equal(soldState.city, 'Lyon');
  assert.equal(soldState.salePrice, 14000);

  // Absent certificate initializes absenceReason cleanly
  const absentCertState = buildSaleWizardInitialState(
    {
      ...unsoldWithStaleBuyer,
      hasRegistrationCertificate: false,
      formulaNumber: '2020XY12345',
      absenceReason: 'Perte du certificat',
    },
    '2026-11-21'
  );
  assert.equal(absentCertState.hasRegistrationCertificate, false);
  assert.equal(absentCertState.formulaNumber, '');
  assert.equal(absentCertState.absenceReason, 'Perte du certificat');

  // formatBuyerFullAddress combines split Cerfa address parts cleanly
  assert.equal(
    formatBuyerFullAddress({
      streetNumber: '14',
      streetExtension: 'bis',
      streetType: 'Rue',
      streetName: 'des Lilas',
      postalCode: '69003',
      city: 'Lyon',
    }),
    '14 bis Rue des Lilas, 69003 Lyon'
  );
  assert.equal(
    formatBuyerFullAddress({
      streetNumber: '8',
      streetName: 'Rue Victor Hugo',
      postalCode: '75016',
      city: 'Paris',
    }),
    '8 Rue Victor Hugo, 75016 Paris'
  );
});

test('buildVehicleSubmitPayload persists supplierId/supplierName and estimatePhotosPayloadBytes tracks Firestore 1 MB budget', () => {
  const withSupplier = buildVehicleSubmitPayload(
    createBaseInput({
      supplierId: 'sup_bca',
      supplierName: 'BCA Enchères Paris',
    }),
    'user_1'
  );
  assert.equal(withSupplier.supplierId, 'sup_bca');
  assert.equal(withSupplier.supplierName, 'BCA Enchères Paris');

  const withCustomSource = buildVehicleSubmitPayload(
    createBaseInput({
      supplierId: undefined,
      supplierName: 'Leboncoin Particulier',
    }),
    'user_1'
  );
  assert.equal(withCustomSource.supplierId, undefined);
  assert.equal(withCustomSource.supplierName, 'Leboncoin Particulier');

  assert.equal(estimatePhotosPayloadBytes([]), 0);
  assert.equal(estimatePhotosPayloadBytes(['abc', '12345']), 8);
  assert.equal(MAX_VEHICLE_PHOTOS_BYTES, 750 * 1024);
});

test('computeVehicleMarginPreview calculates real-time euro and percentage margin and handles incomplete or negative inputs', () => {
  const empty = computeVehicleMarginPreview('', '');
  assert.equal(empty.isComplete, false);
  assert.equal(empty.hasPurchasePrice, false);
  assert.equal(empty.hasTargetSalePrice, false);

  const partial = computeVehicleMarginPreview(12500, '');
  assert.equal(partial.isComplete, false);
  assert.equal(partial.hasPurchasePrice, true);
  assert.equal(partial.purchasePrice, 12500);

  const positive = computeVehicleMarginPreview(12500, 15900);
  assert.equal(positive.isComplete, true);
  assert.equal(positive.grossMarginEuro, 3400);
  assert.equal(positive.grossMarginPercent, 21.38);

  const negative = computeVehicleMarginPreview(12000, 10000);
  assert.equal(negative.isComplete, true);
  assert.equal(negative.grossMarginEuro, -2000);
  assert.equal(negative.grossMarginPercent, -20);
});

test('validateCerfaSpecsForm and buildCerfaSpecsUpdatePayload handle D.1, B, D.3, and certificate YES/NO fields cleanly', () => {
  assert.equal(
    resolveInitialHasRegistrationCertificate({ hasRegistrationCertificate: undefined, absenceReason: '' }),
    true
  );
  assert.equal(
    resolveInitialHasRegistrationCertificate({ hasRegistrationCertificate: undefined, absenceReason: 'Perte' }),
    false
  );
  assert.equal(
    resolveInitialHasRegistrationCertificate({ hasRegistrationCertificate: false, absenceReason: '' }),
    false
  );

  assert.ok(validateCerfaSpecsForm({ make: '   ', vin: '', mileage: 50000 }, 'ru'));
  assert.ok(validateCerfaSpecsForm({ make: 'Peugeot', vin: 'BAD', mileage: 50000 }, 'ru'));
  assert.ok(validateCerfaSpecsForm({ make: 'Peugeot', vin: '', mileage: -5 }, 'ru'));
  assert.equal(
    validateCerfaSpecsForm({ make: 'Peugeot', vin: 'VF3UPHNK0MT129841', mileage: 50000 }, 'ru'),
    null
  );

  const yesPayload = buildCerfaSpecsUpdatePayload({
    make: ' Peugeot ',
    commercialDesignation: ' 208 GT Line ',
    registrationNumber: 'ab-123-cd',
    firstRegistrationDate: '2020-06-15',
    vin: ' vf3uphnk0mt129841 ',
    mileage: 84500,
    fuelType: 'Essence',
    gearbox: 'Automatique',
    typeVariantVersion: 'UPHNK0MT',
    nationalGenre: 'VP',
    bodyType: 'ci',
    hasRegistrationCertificate: true,
    formulaNumber: '2021 ab 12345',
    certificateDate: '2021-09-20',
    absenceReason: 'Stale reason',
  });
  assert.equal(yesPayload.make, 'Peugeot');
  assert.equal(yesPayload.commercialDesignation, '208 GT Line');
  assert.equal(yesPayload.firstRegistrationDate, '2020-06-15');
  assert.equal(yesPayload.hasRegistrationCertificate, true);
  assert.equal(yesPayload.formulaNumber, '2021AB12345');
  assert.equal(yesPayload.certificateDate, '2021-09-20');
  assert.equal(yesPayload.absenceReason, '');

  const noPayload = buildCerfaSpecsUpdatePayload({
    make: 'Peugeot',
    commercialDesignation: '208 GT Line',
    registrationNumber: 'AB-123-CD',
    firstRegistrationDate: '2020-06-15',
    vin: '',
    mileage: '',
    fuelType: '',
    gearbox: '',
    typeVariantVersion: '',
    nationalGenre: '',
    bodyType: '',
    hasRegistrationCertificate: false,
    formulaNumber: '2021AB12345',
    certificateDate: '2021-09-20',
    absenceReason: ' Perte du certificat ',
  });
  assert.equal(noPayload.hasRegistrationCertificate, false);
  assert.equal(noPayload.absenceReason, 'Perte du certificat');
  assert.equal(noPayload.formulaNumber, '');
  assert.equal(noPayload.certificateDate, '');
  assert.equal(noPayload.nationalGenre, 'VP');
});

test('resolveDefaultSellerProfileId, resolveVehicleSellerProfileId, and buildVehicleSubmitPayload preserve sellerProfileId', () => {
  const settings = {
    businessProfiles: [
      {
        id: 'biz_a',
        name: 'Garage A',
        siret: '11122233300011',
        streetNumber: '1',
        streetName: 'Rue A',
        postalCode: '69001',
        city: 'Lyon',
        phone: '0400000001',
        email: 'a@garage.fr',
        isDefault: false,
      },
      {
        id: 'biz_b',
        name: 'Garage B',
        siret: '22233344400022',
        streetNumber: '2',
        streetName: 'Rue B',
        postalCode: '75001',
        city: 'Paris',
        phone: '0100000002',
        email: 'b@garage.fr',
        isDefault: true,
      },
    ],
    personalProfiles: [
      {
        id: 'pers_1',
        name: '',
        siret: '',
        lastName: 'DUPONT',
        firstName: 'Jean',
        streetNumber: '3',
        streetName: 'Rue C',
        postalCode: '69002',
        city: 'Lyon',
        phone: '0600000001',
        email: 'jean@perso.fr',
        isDefault: true,
      },
      {
        id: 'pers_2',
        name: '',
        siret: '',
        lastName: 'DUPONT',
        firstName: 'Luc',
        streetNumber: '4',
        streetName: 'Rue D',
        postalCode: '13001',
        city: 'Marseille',
        phone: '0600000002',
        email: 'luc@perso.fr',
        isDefault: false,
      },
    ],
  };

  assert.equal(resolveDefaultSellerProfileId('micro', settings), 'biz_b');
  assert.equal(resolveDefaultSellerProfileId('particulier', settings), 'pers_1');
  assert.equal(
    resolveVehicleSellerProfileId(
      { purchaseStatus: 'particulier', sellerProfileId: 'pers_2' },
      'particulier',
      settings
    ),
    'pers_2'
  );

  const payload = buildVehicleSubmitPayload(
    createBaseInput({ purchaseStatus: 'particulier', sellerProfileId: 'pers_2' }),
    'user_1'
  );
  assert.equal(payload.purchaseStatus, 'particulier');
  assert.equal(payload.sellerProfileId, 'pers_2');

  // Editing an existing vehicle and clearing supplier removes old supplierId & supplierName
  const withSupplier = {
    ...payload,
    id: 'veh_sup_edit',
    supplierId: 'sup_old',
    supplierName: 'Old Auction',
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-01T10:00:00Z',
  };
  const clearedSupplierPayload = buildVehicleSubmitPayload(
    createBaseInput({ supplierId: '', supplierName: '' }),
    'user_1',
    withSupplier
  );
  assert.equal(clearedSupplierPayload.supplierId, undefined);
  assert.equal(clearedSupplierPayload.supplierName, undefined);
});

test('resolveInitialCommercialDesignation and buildVehicleSubmitPayload unify (D.3) commercialDesignation and legacy trim', () => {
  assert.equal(
    resolveInitialCommercialDesignation({ commercialDesignation: '208 GT Line', trim: 'Allure' }),
    '208 GT Line'
  );
  assert.equal(
    resolveInitialCommercialDesignation({ commercialDesignation: '', trim: 'Intens 130ch' }),
    'Intens 130ch'
  );
  assert.equal(resolveInitialCommercialDesignation(null), '');

  const payload = buildVehicleSubmitPayload(
    createBaseInput({
      commercialDesignation: 'Clio V R.S. Line',
      trim: '',
    }),
    'user_1'
  );
  assert.equal(payload.commercialDesignation, 'Clio V R.S. Line');
  assert.equal(payload.trim, 'Clio V R.S. Line');
});

test('resolveInitialConsolidatedModel and buildVehicleSubmitPayload keep model and (D.3) commercialDesignation synced', () => {
  assert.equal(
    resolveInitialConsolidatedModel({
      model: '3008 GT Line',
      commercialDesignation: '3008',
      trim: 'Allure',
    }),
    '3008 GT Line'
  );
  assert.equal(
    resolveInitialConsolidatedModel({
      model: '',
      commercialDesignation: 'Clio TCe 90',
      trim: '',
    }),
    'Clio TCe 90'
  );
  assert.equal(
    resolveInitialConsolidatedModel({
      model: '',
      commercialDesignation: '',
      trim: 'Intens',
    }),
    'Intens'
  );
  assert.equal(resolveInitialConsolidatedModel(null), '');

  const synced = buildVehicleSubmitPayload(
    createBaseInput({
      model: '3008 GT Line',
      commercialDesignation: '',
      trim: '',
    }),
    'user_1'
  );
  assert.equal(synced.model, '3008 GT Line');
  assert.equal(synced.commercialDesignation, '3008 GT Line');
  assert.equal(synced.trim, '3008 GT Line');
});

function createMockVehicle(overrides: Partial<Vehicle> & { archived?: boolean } = {}): Vehicle & { archived?: boolean } {
  return {
    id: 'veh_1',
    userId: 'u1',
    make: 'Peugeot',
    model: '308',
    trim: 'Allure',
    year: 2020,
    mileage: 55000,
    vin: 'VF3LBYHZPKS123456',
    registrationNumber: 'AA-123-BB',
    purchaseDate: '2026-01-10',
    purchasePrice: 9000,
    targetSalePrice: 11900,
    status: 'for_sale',
    photos: [],
    documents: [],
    repairCostTotal: 0,
    generalExpensesTotal: 0,
    totalExpenses: 0,
    totalInvested: 9000,
    netProfit: 2900,
    marginPercentage: 24.37,
    createdAt: '2026-01-10T10:00:00Z',
    updatedAt: '2026-01-10T10:00:00Z',
    ...overrides,
  };
}

test('normalizeRegistrationPlate strips spaces, dashes and uppercases consistently', () => {
  assert.equal(normalizeRegistrationPlate('  aa-123-bb  '), 'AA123BB');
  assert.equal(normalizeRegistrationPlate('aa 123 bb'), 'AA123BB');
  assert.equal(normalizeRegistrationPlate('AA123BB'), 'AA123BB');
  assert.equal(normalizeRegistrationPlate('ev–719—vw'), 'EV719VW');
  assert.equal(normalizeRegistrationPlate('   '), '');
  assert.equal(normalizeRegistrationPlate(null), '');
});

test('findDuplicateActiveVehicleByPlate detects active matches across formatting and ignores sold/archived or self', () => {
  const activePrep = createMockVehicle({
    id: 'v_prep',
    make: 'Renault',
    model: 'Clio',
    registrationNumber: 'AB-456-CD',
    status: 'preparation',
  });
  const activeRepair = createMockVehicle({
    id: 'v_repair',
    make: 'Volkswagen',
    model: 'Golf VII',
    registrationNumber: 'EV-719-VW',
    status: 'repair',
  });
  const soldCar = createMockVehicle({
    id: 'v_sold',
    make: 'BMW',
    model: 'Serie 1',
    registrationNumber: 'ZZ-999-AA',
    status: 'sold',
  });
  const archivedCar = createMockVehicle({
    id: 'v_arch',
    make: 'Audi',
    model: 'A3',
    registrationNumber: 'AR-111-CH',
    status: 'for_sale',
    archived: true,
  });

  const fleet = [soldCar, archivedCar, activePrep, activeRepair];

  // Formatting-insensitive match on active vehicles (including custom active statuses)
  const customActiveCar = createMockVehicle({
    id: 'v_custom',
    make: 'Audi',
    model: 'A4',
    registrationNumber: 'FS-624-VV',
    status: 'custom_transit',
  });
  const extendedFleet = [...fleet, customActiveCar];

  assert.equal(findDuplicateActiveVehicleByPlate('ab456cd', extendedFleet)?.id, 'v_prep');
  assert.equal(findDuplicateActiveVehicleByPlate('  ev 719 vw ', extendedFleet)?.id, 'v_repair');
  assert.equal(findDuplicateActiveVehicleByPlate('fs 624 vv', extendedFleet)?.id, 'v_custom');

  // Sold and archived vehicles must NOT trigger duplicate warnings (e.g. re-purchase of sold vehicle)
  assert.equal(isActiveVehicleForDuplicateCheck(soldCar), false);
  assert.equal(isActiveVehicleForDuplicateCheck(archivedCar), false);
  assert.equal(findDuplicateActiveVehicleByPlate('ZZ-999-AA', extendedFleet), null);
  assert.equal(findDuplicateActiveVehicleByPlate('zz 999 aa', extendedFleet), null);
  assert.equal(findDuplicateActiveVehicleByPlate('ar 111 ch', extendedFleet), null);

  // Self-exclusion when editing existing vehicle
  assert.equal(findDuplicateActiveVehicleByPlate('AB-456-CD', extendedFleet, 'v_prep'), null);
  // Still warns when editing v_prep to match another active vehicle v_repair
  assert.equal(findDuplicateActiveVehicleByPlate('EV719VW', extendedFleet, 'v_prep')?.id, 'v_repair');

  // Empty plate returns null
  assert.equal(findDuplicateActiveVehicleByPlate('  ', extendedFleet), null);
});

test('formatDuplicatePlateWarning includes vehicle make/model and localized status', () => {
  const match = createMockVehicle({
    make: 'Volkswagen',
    model: 'Golf VII',
    status: 'for_sale',
  });
  const ruWarn = formatDuplicatePlateWarning(match, 'ru');
  assert.ok(ruWarn.message.includes('Volkswagen Golf VII'));
  assert.ok(ruWarn.message.includes('В продаже'));
  assert.ok(ruWarn.message.includes('на складе'));

  const frWarn = formatDuplicatePlateWarning(match, 'fr');
  assert.ok(frWarn.message.includes('Volkswagen Golf VII'));
  assert.ok(frWarn.message.includes('En vente'));
});

test('buildVehicleSubmitPayload sanitizes condition, repairs, colors, seatMaterial, and equipments and allows clearing on edit', () => {
  const created = buildVehicleSubmitPayload(
    createBaseInput({
      vehicleCondition: ' Très bon état ',
      completedRepairs: ['Freins', 'Pneus', 'freins'],
      exteriorColor: ' Gris Artense ',
      paintType: ' Métallisée ',
      interiorColor: ' Noir ',
      seatMaterial: ' Cuir/alcantara ',
      equipments: ['Phares LED', 'ABS', 'abs', '  '],
    }),
    'user_1'
  );

  assert.equal(created.vehicleCondition, 'Très bon état');
  assert.deepEqual(created.completedRepairs, ['Freins', 'Pneus']);
  assert.equal(created.exteriorColor, 'Gris Artense');
  assert.equal(created.color, 'Gris Artense');
  assert.equal(created.paintType, 'Métallisée');
  assert.equal(created.interiorColor, 'Noir');
  assert.equal(created.seatMaterial, 'Cuir/alcantara');
  assert.deepEqual(created.equipments, ['Phares LED', 'ABS']);

  const existing = createMockVehicle({
    ...created,
    id: 'veh_eq_1',
    userId: 'user_1',
  });

  // Omitting optional new fields preserves existing values
  const preserved = buildVehicleSubmitPayload(createBaseInput(), 'user_1', existing);
  assert.equal(preserved.vehicleCondition, 'Très bon état');
  assert.deepEqual(preserved.completedRepairs, ['Freins', 'Pneus']);
  assert.deepEqual(preserved.equipments, ['Phares LED', 'ABS']);

  // Passing empty arrays/strings explicitly clears them
  const cleared = buildVehicleSubmitPayload(
    createBaseInput({
      vehicleCondition: '',
      completedRepairs: [],
      exteriorColor: '',
      paintType: '',
      interiorColor: '',
      seatMaterial: '',
      equipments: [],
    }),
    'user_1',
    existing
  );
  assert.equal(cleared.vehicleCondition, '');
  assert.deepEqual(cleared.completedRepairs, []);
  assert.equal(cleared.exteriorColor, '');
  assert.equal(cleared.color, '');
  assert.deepEqual(cleared.equipments, []);
});

