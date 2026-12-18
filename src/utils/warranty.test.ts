import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWarrantyDraftFromVehicle,
  buildWarrantyPrintHtml,
  computeWarrantyEndDate,
  generateNextWarrantyNumber,
  resolveWarrantySellerDetails,
  sanitizeWarrantyDocNumber,
} from './warranty';
import { GarageSettings, GarageWorkspace, Vehicle } from '../types/garage';
import { DEFAULT_GARAGE_SETTINGS } from '../services/garageService';

test('computeWarrantyEndDate adds 3, 6, 12 months and clamps month-end dates properly', () => {
  assert.equal(computeWarrantyEndDate('2026-03-15', 3), '2026-06-15');
  assert.equal(computeWarrantyEndDate('2026-03-15', 6), '2026-09-15');
  assert.equal(computeWarrantyEndDate('2026-03-15', 12), '2027-03-15');
  assert.equal(computeWarrantyEndDate('2026-01-31', 3), '2026-04-30');
  assert.equal(computeWarrantyEndDate('2026-08-31', 6), '2027-02-28');
});

test('generateNextWarrantyNumber produces sequential numeric identifiers', () => {
  assert.equal(generateNextWarrantyNumber([], '2026-05-01'), '20260001');
  assert.equal(
    generateNextWarrantyNumber(
      [{ docNumber: '20260001' }, { docNumber: '20260004' }, { docNumber: '20250099' }],
      '2026-05-01'
    ),
    '20260005'
  );
  assert.equal(sanitizeWarrantyDocNumber('GAR-2026-0012'), '20260012');
});

test('buildWarrantyDraftFromVehicle autofills vehicle specs and sold buyer info', () => {
  const vehicle: Vehicle = {
    id: 'veh_1',
    userId: 'user_1',
    make: 'Peugeot',
    model: '3008',
    trim: 'Allure',
    year: 2020,
    registrationNumber: 'AB-123-CD',
    vin: 'VF3MCBHZ6LS123456',
    mileage: 84500,
    purchasePrice: 12000,
    targetSalePrice: 15500,
    purchaseDate: '2026-01-10',
    status: 'sold',
    photos: [],
    documents: [],
    repairCostTotal: 0,
    generalExpensesTotal: 0,
    totalExpenses: 0,
    totalInvested: 12000,
    netProfit: 2000,
    marginPercentage: 16.7,
    createdAt: '2026-01-10T00:00:00Z',
    updatedAt: '2026-04-12T00:00:00Z',
    buyerInfo: {
      fullName: 'Jean Dupont',
      phone: '06 11 22 33 44',
      address: '12 Rue de Paris',
      postalCode: '75001',
      city: 'Paris',
      email: 'jean.dupont@example.com',
      salePrice: 15000,
      saleDate: '2026-04-12',
    },
  };

  const draft = buildWarrantyDraftFromVehicle(vehicle, []);
  assert.equal(draft.sourceMode, 'from_vehicle');
  assert.equal(draft.vehicleId, 'veh_1');
  assert.equal(draft.vehiclePlate, 'AB-123-CD');
  assert.equal(draft.vehicleMake, 'Peugeot');
  assert.equal(draft.vehicleModel, '3008');
  assert.equal(draft.vehicleMileage, '84500');
  assert.equal(draft.vehicleVin, 'VF3MCBHZ6LS123456');
  assert.equal(draft.buyerName, 'Jean Dupont');
  assert.equal(draft.buyerPhone, '06 11 22 33 44');
  assert.equal(draft.buyerAddress, '12 Rue de Paris, 75001 Paris');
  assert.equal(draft.buyerEmail, 'jean.dupont@example.com');
  assert.equal(draft.startDate, '2026-04-12');
  assert.equal(draft.endDate, '2026-10-12');
});

test('buildWarrantyPrintHtml outputs clean standalone A4 HTML with separate vehicle spec rows and signature blocks', () => {
  const html = buildWarrantyPrintHtml({
    docNumber: '20260007',
    vehiclePlate: 'GG-777-HH',
    vehicleMake: 'Renault',
    vehicleModel: 'Clio V',
    vehicleMileage: 42000,
    vehicleVin: 'VF1RJA00012345678',
    buyerName: 'Marie Martin',
    buyerPhone: '06 99 88 77 66',
    buyerAddress: '5 Avenue Victor Hugo, 69002 Lyon',
    buyerEmail: 'marie@example.com',
    startDate: '2026-05-01',
    durationMonths: 12,
    endDate: '2027-05-01',
    mileageLimitKm: 15000,
    coveredComponents: ['moteur', 'boite_vitesses', 'turbo'],
    conditionsText: 'Entretien constructeur obligatoire.',
  });

  assert.match(html, /CERTIFICAT DE GARANTIE/);
  assert.match(html, /20260007/);
  assert.match(html, /Immatriculation :/);
  assert.match(html, /Marque :/);
  assert.match(html, /Modèle :/);
  assert.match(html, /Kilométrage :/);
  assert.match(html, /VIN :/);
  assert.match(html, /CACHET ET SIGNATURE DU VENDEUR/);
  assert.match(html, /SIGNATURE DE L'ACHETEUR/);
});

test('resolveWarrantySellerDetails selects isDefault business profile over index 0 and never injects AutoGarage Manager', () => {
  const settings: GarageSettings = {
    ...DEFAULT_GARAGE_SETTINGS,
    garageId: 'g_main',
    logoDataUrl: 'data:image/png;base64,ACTIVE_LOGO',
    businessProfiles: [
      {
        id: 'old_biz',
        label: 'Ancienne société',
        isDefault: false,
        name: 'AMGarage',
        streetNumber: '18',
        streetType: 'Rue',
        streetName: 'de la République',
        postalCode: '75001',
        city: 'Paris',
        siret: '894 123 456 00012',
        vatNumber: 'FR12894123456',
        phone: '01 00 00 00 00',
        email: 'old@example.com',
      },
      {
        id: 'active_biz',
        label: 'Principale',
        isDefault: true,
        name: 'AH Auto Rennes',
        streetNumber: '4',
        streetType: 'Rue',
        streetName: 'Jean Mermoz',
        postalCode: '35131',
        city: 'Chartres-de-Bretagne',
        siret: '95292976800010',
        vatNumber: 'FR55952929768',
        phone: '06 12 34 56 78',
        email: 'contact@ah-auto.fr',
      },
    ],
  };

  const resolved = resolveWarrantySellerDetails(settings, { activeGarageId: 'g_main' });
  assert.equal(resolved.profileId, 'active_biz');
  assert.equal(resolved.name, 'AH Auto Rennes');
  assert.equal(resolved.street, '4 Rue Jean Mermoz');
  assert.equal(resolved.cityLine, '35131 Chartres-de-Bretagne');
  assert.equal(resolved.siret, '95292976800010');
  assert.equal(resolved.vat, 'FR55952929768');
  assert.equal(resolved.phone, '06 12 34 56 78');
  assert.equal(resolved.email, 'contact@ah-auto.fr');
  assert.equal(resolved.logoDataUrl, 'data:image/png;base64,ACTIVE_LOGO');

  const emptyResolved = resolveWarrantySellerDetails(DEFAULT_GARAGE_SETTINGS);
  assert.equal(emptyResolved.name, '');
  assert.ok(!emptyResolved.name.includes('AutoGarage Manager'));
});

test('resolveWarrantySellerDetails follows selected vehicle garageId and sellerProfileId without bleeding primary fields', () => {
  const mainSettings: GarageSettings = {
    ...DEFAULT_GARAGE_SETTINGS,
    garageId: 'g_main',
    name: 'AH Auto Rennes',
    streetNumber: '4',
    streetType: 'Rue',
    streetName: 'Jean Mermoz',
    postalCode: '35131',
    city: 'Chartres-de-Bretagne',
    siret: '95292976800010',
    phone: '06 12 34 56 78',
    email: 'contact@ah-auto.fr',
    vatNumber: 'FR55952929768',
    logoDataUrl: 'data:image/png;base64,MAIN_LOGO',
    businessProfiles: [
      {
        id: 'biz_main',
        label: 'Main',
        isDefault: true,
        name: 'AH Auto Rennes',
        streetNumber: '4',
        streetType: 'Rue',
        streetName: 'Jean Mermoz',
        postalCode: '35131',
        city: 'Chartres-de-Bretagne',
        siret: '95292976800010',
        phone: '06 12 34 56 78',
        email: 'contact@ah-auto.fr',
        vatNumber: 'FR55952929768',
      },
      {
        id: 'biz_secondary',
        label: 'Filiale',
        isDefault: false,
        name: 'Bretagne Cars',
        streetNumber: '',
        streetName: '',
        phone: '',
        email: '',
        siret: '11122233300044',
        city: 'Nantes',
        postalCode: '44000',
      },
    ],
  };

  const otherSettings: GarageSettings = {
    ...DEFAULT_GARAGE_SETTINGS,
    garageId: 'g_other',
    logoDataUrl: 'data:image/png;base64,OTHER_LOGO',
    businessProfiles: [
      {
        id: 'biz_other',
        label: 'Other Garage',
        isDefault: true,
        name: 'Lyon Prestige Auto',
        streetNumber: '12',
        streetType: 'Avenue',
        streetName: 'Foch',
        postalCode: '69006',
        city: 'Lyon',
        siret: '44455566600077',
        phone: '04 78 00 00 00',
        email: 'lyon@prestige.fr',
      },
    ],
  };

  const garages: GarageWorkspace[] = [
    {
      id: 'g_main',
      userId: 'u_1',
      name: 'AH Auto Rennes',
      entityType: 'morale',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
    {
      id: 'g_other',
      userId: 'u_1',
      name: 'Lyon Prestige Auto',
      entityType: 'morale',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    },
  ];
  const settingsByGarageId = { g_main: mainSettings, g_other: otherSettings };

  // 1. Vehicle linked to secondary profile on same garage must NOT inherit primary SIRET/phone/street/email/vat
  const secondary = resolveWarrantySellerDetails(mainSettings, {
    activeGarageId: 'g_main',
    vehicle: { garageId: 'g_main', sellerProfileId: 'biz_secondary' },
    garages,
    settingsByGarageId,
  });
  assert.equal(secondary.name, 'Bretagne Cars');
  assert.equal(secondary.siret, '11122233300044');
  assert.equal(secondary.street, '');
  assert.equal(secondary.phone, '');
  assert.equal(secondary.email, '');
  assert.equal(secondary.vat, '');
  assert.equal(secondary.cityLine, '44000 Nantes');

  // 2. Vehicle linked to a different garage uses that garage's company details AND logo
  const other = resolveWarrantySellerDetails(mainSettings, {
    activeGarageId: 'g_main',
    vehicle: { garageId: 'g_other', sellerProfileId: 'biz_other' },
    garages,
    settingsByGarageId,
  });
  assert.equal(other.garageId, 'g_other');
  assert.equal(other.name, 'Lyon Prestige Auto');
  assert.equal(other.street, '12 Avenue Foch');
  assert.equal(other.cityLine, '69006 Lyon');
  assert.equal(other.siret, '44455566600077');
  assert.equal(other.logoDataUrl, 'data:image/png;base64,OTHER_LOGO');

  // 3. Vehicle with personal sellerProfileId falls back to default business profile of its garage
  const personalFallback = resolveWarrantySellerDetails(mainSettings, {
    activeGarageId: 'g_main',
    vehicle: { garageId: 'g_main', sellerProfileId: 'pers_1' },
    garages,
    settingsByGarageId,
  });
  assert.equal(personalFallback.name, 'AH Auto Rennes');
  assert.equal(personalFallback.siret, '95292976800010');

  // 4. buildWarrantyPrintHtml uses pre-resolved sellerDetails verbatim
  const html = buildWarrantyPrintHtml(
    {
      docNumber: '20260008',
      vehicleMake: 'Audi',
      vehicleModel: 'A3',
      buyerName: 'Paul Durant',
      startDate: '2026-06-01',
      durationMonths: 6,
      endDate: '2026-12-01',
      mileageLimitKm: 10000,
      coveredComponents: ['moteur'],
    },
    mainSettings,
    { sellerDetails: other }
  );
  assert.match(html, /Lyon Prestige Auto/);
  assert.match(html, /44455566600077/);
  assert.match(html, /OTHER_LOGO/);
  assert.ok(!html.includes('95292976800010'));
});

