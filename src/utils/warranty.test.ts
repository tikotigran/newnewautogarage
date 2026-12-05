import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWarrantyDraftFromVehicle,
  buildWarrantyPrintHtml,
  computeWarrantyEndDate,
  generateNextWarrantyNumber,
  sanitizeWarrantyDocNumber,
} from './warranty';
import { Vehicle } from '../types/garage';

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
