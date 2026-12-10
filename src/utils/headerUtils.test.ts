import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWorkspaceNotifications,
  countUnreadNotifications,
  getHeaderLanguageOption,
  HEADER_LANGUAGE_OPTIONS,
} from './headerUtils';
import type {
  BillingDocument,
  PublicInquiryRecord,
  ReminderRecord,
  Vehicle,
  WarrantyRecord,
} from '../types/garage';

const makeVehicle = (overrides: Partial<Vehicle>): Vehicle => ({
  id: 'v1',
  userId: 'u1',
  make: 'Peugeot',
  model: '208',
  trim: 'GT Line',
  year: 2021,
  mileage: 45000,
  vin: 'VF3UPHNK0MT129841',
  registrationNumber: 'AB-123-CD',
  purchasePrice: 10000,
  purchaseDate: '2026-01-10',
  targetSalePrice: 13500,
  status: 'for_sale',
  photos: [],
  documents: [],
  repairCostTotal: 0,
  generalExpensesTotal: 0,
  totalExpenses: 0,
  totalInvested: 10000,
  netProfit: 0,
  marginPercentage: 0,
  createdAt: '2026-10-01T10:00:00.000Z',
  updatedAt: '2026-10-02T10:00:00.000Z',
  ...overrides,
});

test('HEADER_LANGUAGE_OPTIONS exposes FR, RU, AM, GE badges mapped to internal locales', () => {
  assert.deepEqual(
    HEADER_LANGUAGE_OPTIONS.map((o) => ({ code: o.code, badge: o.badge })),
    [
      { code: 'fr', badge: 'FR' },
      { code: 'ru', badge: 'RU' },
      { code: 'hy', badge: 'AM' },
      { code: 'ka', badge: 'GE' },
    ]
  );
  assert.equal(getHeaderLanguageOption('hy').badge, 'AM');
  assert.equal(getHeaderLanguageOption('ka').badge, 'GE');
  assert.equal(getHeaderLanguageOption('ru').badge, 'RU');
  assert.equal(getHeaderLanguageOption('fr').badge, 'FR');
});

test('buildWorkspaceNotifications emits only reminders, expiring CT/warranty, and unpaid factures without activity noise', () => {
  const today = '2026-12-05';
  const vehicles = [
    makeVehicle({
      id: 'v-ct-soon',
      make: 'Renault',
      model: 'Clio V',
      status: 'for_sale',
      ctExpiryDate: '2026-12-20',
    }),
    makeVehicle({
      id: 'v-sold-ct',
      make: 'Audi',
      model: 'A3',
      status: 'sold',
      ctExpiryDate: '2026-12-10',
    }),
    makeVehicle({
      id: 'v-repair-no-ct',
      make: 'BMW',
      model: 'Serie 1',
      status: 'repair',
      vin: '',
    }),
  ];

  const reminders: ReminderRecord[] = [
    {
      id: 'r-due',
      userId: 'u1',
      text: 'Appeler le client',
      date: '2026-12-05',
      time: '14:30',
      vehicleId: 'v-ct-soon',
      completed: false,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'r-done',
      userId: 'u1',
      text: 'Déjà fait',
      date: '2026-12-04',
      completed: true,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'r-future',
      userId: 'u1',
      text: 'Dans 3 jours',
      date: '2026-12-08',
      completed: false,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
  ];

  const warranties: WarrantyRecord[] = [
    {
      id: 'w-soon',
      userId: 'u1',
      sourceMode: 'from_vehicle',
      docNumber: '20260001',
      vehicleMake: 'Peugeot',
      vehicleModel: '208',
      buyerName: 'Marc Dupont',
      startDate: '2026-06-25',
      durationMonths: 6,
      endDate: '2026-12-25',
      mileageLimitKm: 10000,
      coveredComponents: ['moteur'],
      createdAt: '2026-06-25T10:00:00.000Z',
      updatedAt: '2026-06-25T10:00:00.000Z',
    },
  ];

  const billingDocuments: BillingDocument[] = [
    {
      id: 'f-unpaid',
      userId: 'u1',
      docNumber: 'FAC-2026-001',
      type: 'facture',
      status: 'issued',
      paymentStatus: 'unpaid',
      issueDate: '2026-12-01',
      clientType: 'individual',
      clientName: 'Paul Martin',
      lines: [],
      partsHt: 100,
      laborHt: 100,
      forfaitsHt: 0,
      sivTotal: 0,
      totalHt: 200,
      totalTva: 40,
      totalTtc: 240,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'f-paid',
      userId: 'u1',
      docNumber: 'FAC-2026-002',
      type: 'facture',
      status: 'paid',
      paymentStatus: 'paid',
      issueDate: '2026-12-01',
      clientType: 'individual',
      clientName: 'Lucie Bernard',
      lines: [],
      partsHt: 100,
      laborHt: 0,
      forfaitsHt: 0,
      sivTotal: 0,
      totalHt: 100,
      totalTva: 20,
      totalTtc: 120,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'd-quote',
      userId: 'u1',
      docNumber: 'DEV-2026-001',
      type: 'devis',
      status: 'sent',
      paymentStatus: 'unpaid',
      issueDate: '2026-12-01',
      clientType: 'individual',
      clientName: 'Devis Client',
      lines: [],
      partsHt: 100,
      laborHt: 0,
      forfaitsHt: 0,
      sivTotal: 0,
      totalHt: 100,
      totalTva: 20,
      totalTtc: 120,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
  ];

  const notifications = buildWorkspaceNotifications({
    vehicles,
    reminders,
    warranties,
    billingDocuments,
    lang: 'ru',
    todayIso: today,
  });

  // Should contain 4 actionable items: r-due, ct-v-ct-soon, war-w-soon, fac-f-unpaid
  assert.deepEqual(
    notifications.map((n) => n.id),
    ['rem-r-due', 'ct-v-ct-soon', 'war-w-soon', 'fac-f-unpaid']
  );

  // Sold vehicle CT, repair status, missing VIN, paid facture, and devis must NOT appear
  assert.equal(notifications.some((n) => n.vehicleId === 'v-sold-ct'), false);
  assert.equal(notifications.some((n) => n.vehicleId === 'v-repair-no-ct'), false);
  assert.equal(notifications.some((n) => n.id.includes('f-paid') || n.id.includes('d-quote')), false);

  // Descriptions are strictly in Russian for lang='ru'
  assert.match(notifications[0].description, /Напоминание на сегодня/);
  assert.match(notifications[1].description, /Техосмотр \(CT\) истекает через 15 дн/);
  assert.match(notifications[2].description, /Гарантия заканчивается через 20 дн/);
  assert.match(notifications[3].description, /Счёт не оплачен/);

  const readSet = new Set<string>(['rem-r-due']);
  assert.equal(countUnreadNotifications(notifications, readSet), 3);
});

test('buildWorkspaceNotifications includes public showroom inquiries for owner with vehicle metadata and hides them from employees', () => {
  const inquiries: PublicInquiryRecord[] = [
    {
      id: 'inq_1',
      garageId: 'g1',
      ownerId: 'u1',
      garageSlug: 'garage-prestige-lyon',
      garageTitle: 'Garage Prestige Lyon',
      listingId: 'standalone_bmw',
      vehicleId: null,
      brand: 'BMW',
      model: 'Série 3',
      year: 2020,
      mileage: 76400,
      sellingPrice: 26400,
      vehicleTitle: 'BMW Série 3 · 320d M Sport',
      vehicleUrl: '/v/garage-prestige-lyon/car/standalone_bmw',
      firstName: 'Claire',
      lastName: 'Moreau',
      phone: '06 12 34 56 78',
      email: 'claire@example.fr',
      message: 'Je souhaite voir la voiture demain matin.',
      read: false,
      createdAt: '2026-12-10T10:30:00.000Z',
    },
  ];

  const ownerItems = buildWorkspaceNotifications({
    vehicles: [],
    publicInquiries: inquiries,
    isEmployee: false,
    lang: 'ru',
  });

  assert.equal(ownerItems.length, 1);
  assert.equal(ownerItems[0].kind, 'public_inquiry');
  assert.match(ownerItems[0].title, /Claire Moreau/);
  assert.match(ownerItems[0].title, /BMW Série 3/);
  assert.match(ownerItems[0].description, /06 12 34 56 78/);
  assert.equal(countUnreadNotifications(ownerItems, new Set()), 1);

  const employeeItems = buildWorkspaceNotifications({
    vehicles: [],
    publicInquiries: inquiries,
    isEmployee: true,
    lang: 'ru',
  });
  assert.equal(employeeItems.length, 0);
});
