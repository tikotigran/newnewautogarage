import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClientPayloadFromBuyer,
  filterClients,
  findDuplicateClientBySiret,
  formatClientDisplayName,
  formatClientFullAddress,
  formatDuplicateClientSiretWarning,
  getClientPurchasedVehicles,
  mapClientToBuyerFields,
  normalizeClientSiret,
  validateClientInput,
} from './clients';
import { Client, Vehicle } from '../types/garage';

function makeClient(overrides: Partial<Client> = {}): Client {
  return {
    id: 'cli-1',
    userId: 'user-1',
    garageId: 'main',
    type: 'individual',
    name: 'DUPONT Jean',
    civility: 'M',
    lastName: 'Dupont',
    firstName: 'Jean',
    birthDate: '1988-04-12',
    birthPlace: 'Lyon',
    phone: '+33 6 12 34 56 78',
    email: 'jean.dupont@example.fr',
    address: '14 bis Rue des Lilas',
    postalCode: '69003',
    city: 'Lyon',
    country: 'France',
    identityDocType: 'cni',
    identityDocNumber: '200469123456',
    identityDocIssueDate: '2021-06-01',
    identityDocIssuer: 'Préfecture du Rhône',
    createdAt: '2026-01-01T10:00:00.000Z',
    updatedAt: '2026-01-01T10:00:00.000Z',
    ...overrides,
  };
}

function makeVehicle(overrides: Partial<Vehicle> = {}): Vehicle {
  return {
    id: 'veh-1',
    userId: 'user-1',
    make: 'Peugeot',
    model: '308',
    trim: 'Allure',
    year: 2021,
    mileage: 45000,
    vin: 'VF3LBYHZPKS000001',
    purchaseDate: '2026-01-10',
    purchasePrice: 12000,
    targetSalePrice: 14900,
    status: 'sold',
    photos: [],
    documents: [],
    repairCostTotal: 0,
    generalExpensesTotal: 0,
    totalExpenses: 0,
    totalInvested: 12000,
    netProfit: 2900,
    marginPercentage: 19.4,
    buyerInfo: {
      fullName: 'DUPONT Jean',
      address: '14 bis Rue des Lilas, 69003 Lyon',
      salePrice: 14900,
      saleDate: '2026-02-15',
    },
    createdAt: '2026-01-10T10:00:00.000Z',
    updatedAt: '2026-02-15T10:00:00.000Z',
    ...overrides,
  };
}

test('formatClientDisplayName formats individual and company names', () => {
  const ind = makeClient();
  assert.equal(formatClientDisplayName(ind), 'DUPONT Jean');
  assert.equal(formatClientDisplayName(ind, true), 'M. DUPONT Jean');

  const comp = makeClient({
    type: 'company',
    name: 'Transport Express SAS',
    companyName: 'Transport Express SAS',
    siret: '91234567800019',
  });
  assert.equal(formatClientDisplayName(comp), 'Transport Express SAS');
});

test('mapClientToBuyerFields splits Cerfa street parts and maps civility and identity document', () => {
  const ind = makeClient();
  const mapped = mapClientToBuyerFields(ind);
  assert.equal(mapped.isCompany, false);
  assert.equal(mapped.sex, 'M');
  assert.equal(mapped.fullName, 'DUPONT Jean');
  assert.equal(mapped.streetNumber, '14');
  assert.equal(mapped.streetExtension, 'bis');
  assert.equal(mapped.streetType, 'Rue');
  assert.equal(mapped.streetName, 'des Lilas');
  assert.equal(mapped.postalCode, '69003');
  assert.equal(mapped.city, 'Lyon');
  assert.equal(mapped.birthDate, '1988-04-12');
  assert.equal(mapped.birthPlace, 'Lyon');
  assert.equal(mapped.identityDocType, 'cni');
  assert.equal(mapped.identityDocNumber, '200469123456');
});

test('buildClientPayloadFromBuyer builds individual and company payloads', () => {
  const indPayload = buildClientPayloadFromBuyer({
    userId: 'u1',
    isCompany: false,
    sex: 'F',
    fullName: 'Martin Sophie',
    birthDate: '1992-09-01',
    birthPlace: 'Paris',
    streetNumber: '8',
    streetType: 'Avenue',
    streetName: 'Jean Jaurès',
    postalCode: '75019',
    city: 'Paris',
    phone: '0611223344',
    email: 'sophie@example.fr',
    identityDocType: 'passport',
    identityDocNumber: '22FR999',
  });
  assert.equal(indPayload.type, 'individual');
  assert.equal(indPayload.civility, 'Mme');
  assert.equal(indPayload.lastName, 'Martin');
  assert.equal(indPayload.firstName, 'Sophie');
  assert.equal(indPayload.address, '8 Avenue Jean Jaurès');
  assert.equal(indPayload.streetType, 'Avenue');

  const compPayload = buildClientPayloadFromBuyer({
    userId: 'u1',
    isCompany: true,
    fullName: 'Garage Central SARL',
    siret: '55212022200018',
    streetNumber: '10',
    streetType: 'Rue',
    streetName: 'du Port',
    postalCode: '33000',
    city: 'Bordeaux',
  });
  assert.equal(compPayload.type, 'company');
  assert.equal(compPayload.companyName, 'Garage Central SARL');
  assert.equal(compPayload.siret, '55212022200018');
});

test('getClientPurchasedVehicles matches by clientId and falls back to sold buyerInfo.fullName', () => {
  const client = makeClient({ id: 'cli-1', name: 'DUPONT Jean', lastName: 'Dupont', firstName: 'Jean' });
  const v1 = makeVehicle({ id: 'v1', clientId: 'cli-1' });
  const v2 = makeVehicle({
    id: 'v2',
    clientId: undefined,
    buyerInfo: {
      fullName: 'Jean Dupont',
      address: 'Lyon',
      salePrice: 10000,
      saleDate: '2026-03-01',
    },
  });
  const v3 = makeVehicle({
    id: 'v3',
    clientId: 'cli-other',
    buyerInfo: {
      clientId: 'cli-other',
      fullName: 'DUPONT Jean',
      address: 'Lyon',
      salePrice: 9000,
      saleDate: '2026-03-05',
    },
  });

  const stats = getClientPurchasedVehicles(client, [v1, v2, v3]);
  assert.equal(stats.count, 2);
  assert.deepEqual(
    stats.vehicles.map((v) => v.id),
    ['v2', 'v1']
  );
  assert.equal(stats.totalSpent, 24900);
});

test('filterClients filters by search query across SIRET, city, phone, email and type', () => {
  const c1 = makeClient();
  const c2 = makeClient({
    id: 'cli-2',
    type: 'company',
    name: 'Auto Logistics SAS',
    companyName: 'Auto Logistics SAS',
    siret: '81234567800019',
    city: 'Marseille',
    email: 'contact@autologistics.fr',
  });

  assert.equal(filterClients([c1, c2], { searchQuery: '812345', typeFilter: 'all' }).length, 1);
  assert.equal(filterClients([c1, c2], { searchQuery: 'marseille', typeFilter: 'company' }).length, 1);
  assert.equal(filterClients([c1, c2], { searchQuery: 'lyon', typeFilter: 'company' }).length, 0);
  assert.equal(formatClientFullAddress(c1), '14 bis Rue des Lilas, 69003 Lyon, France');
});

test('validateClientInput catches missing required names and invalid formats', () => {
  assert.ok(validateClientInput({ type: 'individual', name: '' }).includes('lastname_required'));
  assert.ok(validateClientInput({ type: 'company', name: '', companyName: '' }).includes('company_name_required'));
  assert.ok(
    validateClientInput({
      type: 'individual',
      name: 'Dupont Jean',
      firstName: 'Jean',
      lastName: 'Dupont',
      email: 'not-an-email',
    }).includes('invalid_email')
  );
  assert.deepEqual(
    validateClientInput({
      type: 'individual',
      name: 'Dupont Jean',
      firstName: 'Jean',
      lastName: 'Dupont',
      email: 'jean@example.fr',
    }),
    []
  );
});

test('normalizeClientSiret strips spaces, dashes and non-digits consistently', () => {
  assert.equal(normalizeClientSiret('123 456 789 00012'), '12345678900012');
  assert.equal(normalizeClientSiret('123-456-789-00012'), '12345678900012');
  assert.equal(normalizeClientSiret('  12345678900012  '), '12345678900012');
  assert.equal(normalizeClientSiret('FR 123 456 789 00012'), '12345678900012');
  assert.equal(normalizeClientSiret('   '), '');
  assert.equal(normalizeClientSiret(null), '');
});

test('findDuplicateClientBySiret detects formatted duplicates, excludes edited client, and ignores empty SIRET', () => {
  const individualNoSiret = makeClient({ id: 'cli-ind', type: 'individual', siret: '' });
  const companyA = makeClient({
    id: 'cli-comp-a',
    type: 'company',
    name: 'Garage Alpha SAS',
    companyName: 'Garage Alpha SAS',
    siret: '123 456 789 00012',
  });
  const companyB = makeClient({
    id: 'cli-comp-b',
    type: 'company',
    name: 'Transport Beta SARL',
    companyName: 'Transport Beta SARL',
    siret: '987-654-321-00099',
  });

  const existing = [individualNoSiret, companyA, companyB];

  // Formatting-insensitive match on creation
  assert.equal(findDuplicateClientBySiret('12345678900012', existing)?.id, 'cli-comp-a');
  assert.equal(findDuplicateClientBySiret('123-456-789-00012', existing)?.id, 'cli-comp-a');
  assert.equal(findDuplicateClientBySiret('987 654 321 00099', existing)?.id, 'cli-comp-b');

  // Empty or non-digit SIRET never blocks (e.g. private individuals)
  assert.equal(findDuplicateClientBySiret('', existing), null);
  assert.equal(findDuplicateClientBySiret('   ', existing), null);
  assert.equal(findDuplicateClientBySiret(undefined, existing), null);

  // Self-exclusion when editing the same client
  assert.equal(findDuplicateClientBySiret('12345678900012', existing, 'cli-comp-a'), null);
  // Still catches collision with a different client on edit
  assert.equal(
    findDuplicateClientBySiret('987 654 321 00099', existing, 'cli-comp-a')?.id,
    'cli-comp-b'
  );

  const warnRu = formatDuplicateClientSiretWarning(companyA, 'ru');
  assert.ok(warnRu.message.includes('Garage Alpha SAS'));
  assert.ok(warnRu.message.includes('SIRET'));
});

test('getClientBillingDocuments and hasClientIdentityDetails resolve client history and identity presence', async () => {
  const { getClientBillingDocuments, hasClientIdentityDetails } = await import('./clients');

  const client = makeClient({ id: 'cli-hist', name: 'DUPONT Jean', lastName: 'Dupont', firstName: 'Jean' });
  const bareIndividual = makeClient({
    id: 'cli-bare',
    type: 'individual',
    civility: undefined,
    firstName: '',
    lastName: '',
    birthDate: '',
    birthPlace: '',
    identityDocType: '',
    identityDocNumber: '',
    identityDocIssueDate: '',
    identityDocIssuer: '',
  });
  assert.equal(hasClientIdentityDetails(client), true);
  assert.equal(hasClientIdentityDetails(bareIndividual), false);

  const docs = [
    {
      id: 'b-1',
      userId: 'u1',
      docNumber: 'FAC-2026-001',
      type: 'facture' as const,
      status: 'issued' as const,
      issueDate: '2026-02-01',
      clientId: 'cli-hist',
      clientType: 'individual' as const,
      clientName: 'DUPONT Jean',
      lines: [],
      partsHt: 0,
      laborHt: 0,
      forfaitsHt: 0,
      sivTotal: 0,
      totalHt: 500,
      totalTva: 100,
      totalTtc: 600,
      createdAt: '2026-02-01T10:00:00Z',
      updatedAt: '2026-02-01T10:00:00Z',
    },
    {
      id: 'b-2',
      userId: 'u1',
      docNumber: 'DEV-2026-002',
      type: 'devis' as const,
      status: 'issued' as const,
      issueDate: '2026-03-01',
      clientType: 'individual' as const,
      clientName: 'Jean Dupont',
      lines: [],
      partsHt: 0,
      laborHt: 0,
      forfaitsHt: 0,
      sivTotal: 0,
      totalHt: 200,
      totalTva: 40,
      totalTtc: 240,
      createdAt: '2026-03-01T10:00:00Z',
      updatedAt: '2026-03-01T10:00:00Z',
    },
    {
      id: 'b-3',
      userId: 'u1',
      docNumber: 'FAC-2026-003',
      type: 'facture' as const,
      status: 'issued' as const,
      issueDate: '2026-03-10',
      clientId: 'cli-other',
      clientType: 'individual' as const,
      clientName: 'DUPONT Jean',
      lines: [],
      partsHt: 0,
      laborHt: 0,
      forfaitsHt: 0,
      sivTotal: 0,
      totalHt: 100,
      totalTva: 20,
      totalTtc: 120,
      createdAt: '2026-03-10T10:00:00Z',
      updatedAt: '2026-03-10T10:00:00Z',
    },
  ];

  const matched = getClientBillingDocuments(client, docs);
  assert.deepEqual(
    matched.map((d) => d.id),
    ['b-2', 'b-1']
  );
});

test('sanitizePhoneForTel and buildClientGoogleMapsUrl format tel links and Google Maps URLs safely', async () => {
  const { sanitizePhoneForTel, buildClientGoogleMapsUrl } = await import('./clients');

  assert.equal(sanitizePhoneForTel('+33 6 12-34.56(78)'), '+33612345678');
  assert.equal(sanitizePhoneForTel('06 12 34 56 78'), '0612345678');
  assert.equal(sanitizePhoneForTel('   ---  '), '');
  assert.equal(sanitizePhoneForTel(undefined), '');

  const withAddress = makeClient();
  const mapsUrl = buildClientGoogleMapsUrl(withAddress);
  assert.equal(
    mapsUrl,
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      '14 bis Rue des Lilas, 69003 Lyon, France'
    )}`
  );

  // Default country alone without street/postalCode/city must not enable route button
  const onlyCountry = makeClient({
    address: '',
    streetNumber: '',
    streetExtension: '',
    streetType: '',
    streetName: '',
    postalCode: '',
    city: '',
    country: 'France',
  });
  assert.equal(buildClientGoogleMapsUrl(onlyCountry), '');
});

test('mapClientToBuyerFields preserves saved streetType and falls back to canonicalized parsing for legacy clients', () => {
  const savedClient = makeClient({
    streetNumber: '22',
    streetExtension: 'ter',
    streetType: 'Boulevard',
    streetName: 'Gambetta',
    address: '22 ter Boulevard Gambetta',
  });
  const mappedSaved = mapClientToBuyerFields(savedClient);
  assert.equal(mappedSaved.streetNumber, '22');
  assert.equal(mappedSaved.streetExtension, 'ter');
  assert.equal(mappedSaved.streetType, 'Boulevard');
  assert.equal(mappedSaved.streetName, 'Gambetta');

  const legacyClientLower = makeClient({
    streetNumber: undefined,
    streetExtension: undefined,
    streetType: undefined,
    streetName: undefined,
    address: '9 bis allee des Chênes',
  });
  const mappedLegacy = mapClientToBuyerFields(legacyClientLower);
  assert.equal(mappedLegacy.streetNumber, '9');
  assert.equal(mappedLegacy.streetExtension, 'bis');
  assert.equal(mappedLegacy.streetType, 'Allée');
  assert.equal(mappedLegacy.streetName, 'des Chênes');
});


