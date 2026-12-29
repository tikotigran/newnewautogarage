import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBillingCompanyProfileOptions,
  buildBillingEmitterSnapshot,
  buildConvertedFactureDraft,
  computeBillingDocumentTotals,
  computeBillingLedgerKpis,
  computeBillingLineAmounts,
  computeBillingStatistics,
  computeDueDate,
  computeUnitHtFromTtc,
  computeUnitTtcFromHt,
  decodeBillingEmitterOptionKey,
  filterBillingDocuments,
  filterCatalogItems,
  formatBillingLaborTotalLabel,
  formatBillingNumber,
  generateNextBillingNumber,
  normalizeBillingLineDesignation,
  parseBillingDecimal,
  resolveBillingEmitter,
  resolveBillingEmitterForVehicle,
  resolveDisplayedLaborRateHt,
  toPdfSafeText,
} from './billing';
import { buildBillingPrintHtml } from './billingPrintHtml';
import { buildBillingDocumentPdfBlob } from './billingPdf';
import { DEFAULT_GARAGE_SETTINGS } from '../services/garageService';
import { BillingCatalogItem, BillingDocument, GarageSettings, GarageWorkspace } from '../types/garage';

test('unit HT <-> TTC conversions round accurately', () => {
  assert.equal(computeUnitTtcFromHt(100, 20), 120);
  assert.equal(computeUnitHtFromTtc(120, 20), 100);
  assert.equal(computeUnitTtcFromHt(55, 20), 66);
  assert.equal(computeUnitHtFromTtc(66, 20), 55);
  assert.equal(computeUnitHtFromTtc(150, 0), 150);
});

test('computeBillingLineAmounts enforces discount, VAT, and 0% TVA on tax_siv', () => {
  const partLine = computeBillingLineAmounts({
    id: 'l1',
    type: 'piece',
    ref: 'PLQ-AV',
    designation: 'Plaquettes avant',
    qty: 2,
    unitPriceHt: 50,
    vatRate: 20,
    discountPercent: 10,
    purchaseCostHt: 25,
  });
  assert.equal(partLine.totalHt, 90);
  assert.equal(partLine.totalTtc, 108);

  const sivLine = computeBillingLineAmounts({
    id: 'l2',
    type: 'tax_siv',
    designation: 'Taxe carte grise',
    qty: 1,
    unitPriceHt: 282,
    vatRate: 20, // must be forced to 0 for SIV tax
    discountPercent: 0,
  });
  assert.equal(sivLine.vatRate, 0);
  assert.equal(sivLine.totalHt, 282);
  assert.equal(sivLine.totalTtc, 282);
});

test('labor QTÉ parses both dot and comma decimals and computes PU HT * QTÉ totals cleanly', () => {
  assert.equal(parseBillingDecimal('1,5'), 1.5);
  assert.equal(parseBillingDecimal('1.5'), 1.5);

  const laborLine = computeBillingLineAmounts({
    id: 'l_mo',
    type: 'labor',
    ref: 'MO-T3',
    designation: 'Intervention mécanique spécialisée (T3)',
    qty: 1.5,
    unitPriceHt: 85,
    vatRate: 20,
    discountPercent: 0,
  });
  assert.equal(laborLine.qty, 1.5);
  assert.equal(laborLine.hours, undefined);
  assert.equal(laborLine.totalHt, 127.5);
  assert.equal(laborLine.totalTtc, 153);

  const zeroQtyLabor = computeBillingLineAmounts({
    id: 'l_mo_zero',
    type: 'labor',
    designation: 'Main d’œuvre',
    qty: 0,
    unitPriceHt: 85,
    vatRate: 20,
    discountPercent: 0,
  });
  assert.equal(zeroQtyLabor.qty, 0);
  assert.equal(zeroQtyLabor.totalHt, 0);

  const legacyHoursMigrated = computeBillingLineAmounts({
    id: 'l_mo_legacy',
    type: 'labor',
    designation: 'Main d’œuvre',
    qty: 0,
    hours: 2.5,
    unitPriceHt: 65,
    vatRate: 20,
    discountPercent: 0,
  });
  assert.equal(legacyHoursMigrated.qty, 2.5);
  assert.equal(legacyHoursMigrated.totalHt, 162.5);
});

test('computeBillingDocumentTotals aggregates parts, labor, forfaits, SIV and VAT cleanly', () => {
  const lines = [
    computeBillingLineAmounts({
      id: '1',
      type: 'piece',
      designation: 'Filtre huile',
      qty: 1,
      unitPriceHt: 20,
      vatRate: 20,
      discountPercent: 0,
    }),
    computeBillingLineAmounts({
      id: '2',
      type: 'labor',
      designation: 'Main d’œuvre T2',
      qty: 2,
      unitPriceHt: 65,
      vatRate: 20,
      discountPercent: 0,
    }),
    computeBillingLineAmounts({
      id: '3',
      type: 'forfait',
      designation: 'Diagnostic complet',
      qty: 1,
      unitPriceHt: 50,
      vatRate: 20,
      discountPercent: 0,
    }),
    computeBillingLineAmounts({
      id: '4',
      type: 'tax_siv',
      designation: 'Taxe carte grise',
      qty: 1,
      unitPriceHt: 162,
      vatRate: 0,
      discountPercent: 0,
    }),
  ];

  const totals = computeBillingDocumentTotals(lines);
  assert.equal(totals.partsHt, 20);
  assert.equal(totals.laborHt, 130);
  assert.equal(totals.forfaitsHt, 50);
  assert.equal(totals.sivTotal, 162);
  assert.equal(totals.totalHt, 362);
  assert.equal(totals.totalTva, 40);
  assert.equal(totals.totalTtc, 402);
});

test('generateNextBillingNumber generates sequential digits-only numbers per year', () => {
  const docs: Pick<BillingDocument, 'type' | 'docNumber' | 'issueDate'>[] = [
    { type: 'devis', docNumber: '20260001', issueDate: '2026-12-01' },
    { type: 'facture', docNumber: '20260004', issueDate: '2026-12-02' },
    { type: 'facture', docNumber: 'FAC-2026-009', issueDate: '2026-12-03' },
  ];
  assert.equal(generateNextBillingNumber('devis', docs, '2026-12-04'), '20260010');
  assert.equal(generateNextBillingNumber('facture', docs, '2026-12-04'), '20260010');
  assert.equal(generateNextBillingNumber('odr', docs, '2026-12-04'), '20260010');
  assert.equal(generateNextBillingNumber('devis', docs, '2027-01-10'), '20270001');
});

test('computeDueDate adds default days safely', () => {
  assert.equal(computeDueDate('2026-12-04', 30), '2027-01-03');
  assert.equal(computeDueDate('2026-01-01', 15), '2026-01-16');
});

test('buildConvertedFactureDraft copies source Devis lines, client, vehicle and links origin', () => {
  const line = computeBillingLineAmounts({
    id: 'l1',
    type: 'forfait',
    ref: 'VID-01',
    designation: 'Vidange complète',
    qty: 1,
    unitPriceHt: 100,
    vatRate: 20,
    discountPercent: 0,
    purchaseCostHt: 35,
  });
  const currentYear = new Date().getFullYear();
  const devis: BillingDocument = {
    id: 'doc_devis_1',
    userId: 'u1',
    garageId: 'g1',
    docNumber: `${currentYear}0001`,
    type: 'devis',
    status: 'accepted',
    issueDate: `${currentYear}-12-01`,
    clientType: 'individual',
    clientName: 'Jean Martin',
    vehicleId: 'v1',
    vehicleMake: 'Peugeot',
    vehicleModel: '208',
    vehiclePlate: 'GH-208-AB',
    lines: [line],
    partsHt: 0,
    laborHt: 0,
    forfaitsHt: 100,
    sivTotal: 0,
    totalHt: 100,
    totalTva: 20,
    totalTtc: 120,
    createdAt: `${currentYear}-12-01T10:00:00Z`,
    updatedAt: `${currentYear}-12-01T10:00:00Z`,
  };

  const draft = buildConvertedFactureDraft(devis, [devis], 30);
  assert.equal(draft.type, 'facture');
  assert.equal(draft.status, 'issued');
  assert.equal(draft.docNumber, `${currentYear}0002`);
  assert.equal(draft.convertedFromId, 'doc_devis_1');
  assert.equal(draft.convertedFromNumber, `${currentYear}0001`);
  assert.equal(draft.totalTtc, 120);
  assert.equal(draft.lines[0].purchaseCostHt, 35);
});

test('ledger KPIs, filtering and billing statistics compute margin, conversion rate, and rankings', () => {
  const docs: BillingDocument[] = [
    {
      id: 'd1',
      userId: 'u1',
      docNumber: 'DEV-2026-001',
      type: 'devis',
      status: 'converted',
      issueDate: '2026-12-01',
      clientId: 'c1',
      clientType: 'individual',
      clientName: 'Alice Bernard',
      vehiclePlate: 'AA-123-BB',
      lines: [],
      partsHt: 0,
      laborHt: 0,
      forfaitsHt: 100,
      sivTotal: 0,
      totalHt: 100,
      totalTva: 20,
      totalTtc: 120,
      convertedToId: 'f1',
      createdAt: '2026-12-01T10:00:00Z',
      updatedAt: '2026-12-01T10:00:00Z',
    },
    {
      id: 'd2',
      userId: 'u1',
      docNumber: 'DEV-2026-002',
      type: 'devis',
      status: 'sent',
      issueDate: '2026-12-02',
      clientId: 'c2',
      clientType: 'company',
      clientName: 'Garage Express SARL',
      lines: [],
      partsHt: 0,
      laborHt: 0,
      forfaitsHt: 0,
      sivTotal: 0,
      totalHt: 50,
      totalTva: 10,
      totalTtc: 60,
      createdAt: '2026-12-02T10:00:00Z',
      updatedAt: '2026-12-02T10:00:00Z',
    },
    {
      id: 'f1',
      userId: 'u1',
      docNumber: 'FAC-2026-001',
      type: 'facture',
      status: 'paid',
      issueDate: '2026-12-04',
      clientId: 'c1',
      clientType: 'individual',
      clientName: 'Alice Bernard',
      vehiclePlate: 'AA-123-BB',
      lines: [
        computeBillingLineAmounts({
          id: 'l1',
          type: 'piece',
          ref: 'PLQ-01',
          designation: 'Plaquettes avant',
          qty: 2,
          unitPriceHt: 50,
          vatRate: 20,
          discountPercent: 0,
          purchaseCostHt: 20,
        }),
        computeBillingLineAmounts({
          id: 'l2',
          type: 'tax_siv',
          designation: 'Taxe carte grise',
          qty: 1,
          unitPriceHt: 100,
          vatRate: 0,
          discountPercent: 0,
        }),
      ],
      partsHt: 100,
      laborHt: 0,
      forfaitsHt: 0,
      sivTotal: 100,
      totalHt: 200,
      totalTva: 20,
      totalTtc: 220,
      createdAt: '2026-12-04T10:00:00Z',
      updatedAt: '2026-12-04T10:00:00Z',
    },
  ];

  const decFiltered = filterBillingDocuments(docs, { year: 2026, month: 12, searchQuery: 'AA-123-BB' });
  assert.equal(decFiltered.length, 2);

  const kpis = computeBillingLedgerKpis(docs);
  assert.equal(kpis.totalDocuments, 3);
  assert.equal(kpis.devisCount, 2);
  assert.equal(kpis.facturesCount, 1);
  assert.equal(kpis.caFactureTtc, 220);
  assert.equal(kpis.caNetTtc, 120);

  const stats = computeBillingStatistics(docs, { mode: 'month', year: 2026, month: 12 });
  assert.equal(stats.facturesCount, 1);
  assert.equal(stats.conversionRatePercent, 50);
  assert.equal(stats.knownCostMargin.hasData, true);
  assert.equal(stats.knownCostMargin.revenueHt, 100);
  assert.equal(stats.knownCostMargin.costHt, 40);
  assert.equal(stats.knownCostMargin.marginHt, 60);
  assert.equal(stats.knownCostMargin.marginPercent, 60);
  assert.equal(stats.topClients[0].clientName, 'Alice Bernard');
  assert.equal(stats.topParts[0].designation, 'Plaquettes avant');
  assert.equal(stats.monthlySeries[11].caTtc, 220);
});

test('filterCatalogItems filters by type and search term', () => {
  const items: BillingCatalogItem[] = [
    {
      id: '1',
      userId: 'u1',
      type: 'piece',
      ref: 'LDR-5L',
      name: 'Liquide de refroidissement',
      salePriceHt: 10,
      vatRate: 20,
      createdAt: '',
      updatedAt: '',
    },
    {
      id: '2',
      userId: 'u1',
      type: 'forfait',
      ref: 'DIAG-01',
      name: 'Diagnostic électronique complet',
      salePriceHt: 45,
      vatRate: 20,
      createdAt: '',
      updatedAt: '',
    },
  ];
  assert.equal(filterCatalogItems(items, { typeFilter: 'forfait' }).length, 1);
  assert.equal(filterCatalogItems(items, { searchQuery: 'liquide' }).length, 1);
});

test('buildBillingPrintHtml renders clean 7-column A4 HTML without TYPE/REM% or top TVA, escapes unsafe text, and includes auto-print', () => {
  const doc: BillingDocument = {
    id: 'f_print_1',
    userId: 'u1',
    docNumber: '20260015',
    type: 'facture',
    status: 'issued',
    issueDate: '2026-12-04',
    clientType: 'individual',
    clientName: 'Jean <script>alert(1)</script> Dupont',
    clientPhone: '+33782444441',
    clientEmail: 'secret.client@example.com',
    vehicleMake: 'Citroën',
    vehicleModel: 'C4',
    vehiclePlate: 'FS-624-VV',
    vehicleMileage: 209000,
    vehicleVin: 'VF7LC9HZC74176209',
    lines: [
      computeBillingLineAmounts({
        id: 'l1',
        type: 'labor',
        ref: 'MO-T3',
        designation: 'Работы сервиса (T1)',
        qty: 1.5,
        unitPriceHt: 85,
        vatRate: 20,
        discountPercent: 0,
      }),
    ],
    partsHt: 0,
    laborHt: 127.5,
    forfaitsHt: 0,
    sivTotal: 0,
    totalHt: 127.5,
    totalTva: 25.5,
    totalTtc: 153,
    createdAt: '2026-12-04T10:00:00Z',
    updatedAt: '2026-12-04T10:00:00Z',
  };

  const settingsWithVat: GarageSettings = {
    ...DEFAULT_GARAGE_SETTINGS,
    siret: '952 929 768 00010',
    vatNumber: 'FR78952929768',
  };
  const html = buildBillingPrintHtml(doc, settingsWithVat);
  assert.ok(html.includes('FACTURE'));
  assert.ok(html.includes('N° 20260015'));
  assert.ok(html.includes('Jean &lt;script&gt;alert(1)&lt;/script&gt; Dupont'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('+33782444441'));
  assert.ok(!html.includes('secret.client@example.com'));
  assert.ok(html.includes('209 000'));
  assert.ok(html.includes('<th>DESCRIPTION</th>'));
  assert.ok(!html.includes('<th>DÉSIGNATION</th>'));
  assert.ok(html.includes('<th class="num">PU TTC</th>'));
  assert.ok(!html.includes('<th>TYPE</th>'));
  assert.ok(!html.includes('<th class="num">REM%</th>'));
  assert.ok(!html.includes('TVA : FR78952929768'));
  assert.ok(html.includes('SIRET : 952 929 768 00010'));
  assert.ok(html.includes("Main d&#39;oeuvre atelier (T1)"));
  assert.ok(!html.includes('Работы сервиса'));
  assert.ok(!html.includes('TEMPS'));
  assert.ok(html.includes('1,50'));
  assert.ok(html.includes('102,00'));
  assert.ok(html.includes('window.print()'));
  assert.ok(html.includes('@media print'));
});

test('normalizeBillingLineDesignation and toPdfSafeText prevent mojibake in PDF output', () => {
  assert.equal(normalizeBillingLineDesignation('Работы сервиса (T1)'), "Main d'oeuvre atelier (T1)");
  assert.equal(normalizeBillingLineDesignation('Main d’œuvre atelier (T2)'), "Main d'oeuvre atelier (T2)");
  assert.equal(normalizeBillingLineDesignation('Արհեստանոցային աշխատանք (T3)'), "Main d'oeuvre atelier (T3)");
  assert.equal(normalizeBillingLineDesignation('Filtre à huile'), 'Filtre à huile');
  assert.equal(normalizeBillingLineDesignation(''), 'Prestation');
  assert.equal(toPdfSafeText('Работы сервиса (T1)'), 'Raboty servisa (T1)');
  assert.equal(toPdfSafeText('Main d’œuvre'), "Main d'oeuvre");
});

test('resolveBillingEmitter uses default/selected business profile, skips empty proProfile strings, and isolates per-document emitterGarageId', () => {
  const activeSettings: GarageSettings = {
    ...DEFAULT_GARAGE_SETTINGS,
    garageId: 'garage_a',
    name: 'Active Garage A',
    siret: '11111111111111',
    vatNumber: 'FR11111111111',
    streetNumber: '1',
    streetName: 'Rue Alpha',
    postalCode: '75001',
    city: 'Paris',
    phone: '0101010101',
    email: 'a@garage.fr',
    logoDataUrl: 'data:image/png;base64,AAAA',
    proProfile: {
      name: '',
      lastName: '',
      firstName: '',
      sex: '',
      siret: '',
      streetNumber: '',
      streetExtension: '',
      streetType: '',
      streetName: '',
      postalCode: '',
      city: '',
      country: '',
      phone: '',
      email: '',
      legalForm: '',
      tvaMention: '',
      vatNumber: '',
      iban: '',
    },
  };

  const garageBSettings: GarageSettings = {
    ...DEFAULT_GARAGE_SETTINGS,
    garageId: 'garage_b',
    name: 'Garage Lyon Sud',
    siret: '99988877766655',
    vatNumber: 'FR99988877766',
    tvaMention: 'TVA 20% incluse',
    streetNumber: '42',
    streetType: 'Avenue',
    streetName: 'Jean Jaurès',
    postalCode: '69007',
    city: 'Lyon',
    phone: '0472000000',
    email: 'lyon@atelier-sud.fr',
    proProfile: {
      name: '',
      lastName: '',
      firstName: '',
      sex: '',
      siret: '',
      streetNumber: '',
      streetExtension: '',
      streetType: '',
      streetName: '',
      postalCode: '',
      city: '',
      country: '',
      phone: '',
      email: '',
      legalForm: '',
      tvaMention: '',
      vatNumber: '',
      iban: '',
    },
    businessProfiles: [
      {
        id: 'prof_secondary',
        label: 'Atelier Secondaire',
        isDefault: false,
        name: 'Atelier Secondaire SAS',
        lastName: '',
        firstName: '',
        sex: '',
        siret: '22233344455566',
        streetNumber: '5',
        streetExtension: '',
        streetType: 'Rue',
        streetName: 'Victor Hugo',
        postalCode: '69002',
        city: 'Lyon',
        country: 'France',
        phone: '0472111111',
        email: 'secondaire@atelier-sud.fr',
        legalForm: 'SAS',
        tvaMention: 'TVA 20%',
        vatNumber: 'FR22233344455',
        iban: '',
      },
      {
        id: 'prof_default',
        label: 'Principal',
        isDefault: true,
        name: '',
        lastName: '',
        firstName: '',
        sex: '',
        siret: '',
        streetNumber: '',
        streetExtension: '',
        streetType: '',
        streetName: '',
        postalCode: '',
        city: '',
        country: '',
        phone: '',
        email: '',
        legalForm: '',
        tvaMention: '',
        vatNumber: '',
        iban: '',
      },
    ],
  };

  const garages: GarageWorkspace[] = [
    {
      id: 'garage_a',
      userId: 'u1',
      entityType: 'morale',
      name: 'Active Garage A',
      city: 'Paris',
      siret: '11111111111111',
      createdAt: '',
      updatedAt: '',
    },
    {
      id: 'garage_b',
      userId: 'u1',
      entityType: 'morale',
      name: 'Garage Lyon Sud',
      city: 'Lyon',
      siret: '99988877766655',
      createdAt: '',
      updatedAt: '',
    },
  ];

  // 1. Default profile with empty strings falls back cleanly to garageB flat settings without leaking garageA logo
  const resolvedBDefault = resolveBillingEmitter(
    { garageId: 'garage_a', emitterGarageId: 'garage_b' },
    activeSettings,
    { garages, settingsByGarageId: { garage_a: activeSettings, garage_b: garageBSettings } }
  );
  assert.equal(resolvedBDefault.name, 'Garage Lyon Sud');
  assert.equal(resolvedBDefault.street, '42 Avenue Jean Jaurès');
  assert.equal(resolvedBDefault.cityLine, '69007 Lyon');
  assert.equal(resolvedBDefault.siret, '99988877766655');
  assert.equal(resolvedBDefault.vatNumber, 'FR99988877766');
  assert.equal(resolvedBDefault.phone, '0472000000');
  assert.equal(resolvedBDefault.email, 'lyon@atelier-sud.fr');
  assert.equal(resolvedBDefault.logoDataUrl, undefined);

  // 2. Selecting specific emitterProfileId resolves that profile instead of [0] or default
  const resolvedBSecondary = resolveBillingEmitter(
    { garageId: 'garage_a', emitterGarageId: 'garage_b', emitterProfileId: 'prof_secondary' },
    activeSettings,
    { garages, settingsByGarageId: { garage_a: activeSettings, garage_b: garageBSettings } }
  );
  assert.equal(resolvedBSecondary.name, 'Atelier Secondaire SAS');
  assert.equal(resolvedBSecondary.siret, '22233344455566');
  assert.equal(resolvedBSecondary.email, 'secondaire@atelier-sud.fr');

  // 3. Never injects hardcoded AutoGarage Manager / AMGARAGE when empty
  const resolvedEmpty = resolveBillingEmitter(null, { ...DEFAULT_GARAGE_SETTINGS, name: '' });
  assert.equal(resolvedEmpty.name, 'Garage');
  assert.ok(!resolvedEmpty.name.includes('AutoGarage Manager'));
  assert.ok(!resolvedEmpty.name.includes('AMGARAGE'));

  // 4. Print HTML and PDF render selected emitter garage details even when workspace active garage differs
  const doc: BillingDocument = {
    id: 'f_emit_b',
    userId: 'u1',
    garageId: 'garage_a',
    emitterGarageId: 'garage_b',
    emitterProfileId: 'prof_default',
    emitterSnapshot: buildBillingEmitterSnapshot(resolvedBDefault),
    docNumber: '20260099',
    type: 'facture',
    status: 'issued',
    issueDate: '2026-12-05',
    clientType: 'individual',
    clientName: 'Paul Durand',
    lines: [],
    partsHt: 0,
    laborHt: 0,
    forfaitsHt: 0,
    sivTotal: 0,
    totalHt: 0,
    totalTva: 0,
    totalTtc: 0,
    createdAt: '2026-12-05T10:00:00Z',
    updatedAt: '2026-12-05T10:00:00Z',
  };

  const printHtml = buildBillingPrintHtml(doc, activeSettings, {
    garages,
    settingsByGarageId: { garage_a: activeSettings, garage_b: garageBSettings },
  });
  assert.ok(printHtml.includes('Garage Lyon Sud'));
  assert.ok(printHtml.includes('42 Avenue Jean Jaurès'));
  assert.ok(printHtml.includes('69007 Lyon'));
  assert.ok(printHtml.includes('99988877766655'));
  assert.ok(printHtml.includes('FR99988877766'));
  assert.ok(!printHtml.includes('Active Garage A'));

  const { blob } = buildBillingDocumentPdfBlob(doc, activeSettings, {
    garages,
    settingsByGarageId: { garage_a: activeSettings, garage_b: garageBSettings },
  });
  assert.ok(blob.size > 500);

  // 5. buildConvertedFactureDraft preserves per-document emitter choice and snapshot
  const converted = buildConvertedFactureDraft(
    { ...doc, id: 'd_emit_b', type: 'devis', status: 'accepted', docNumber: '20260098' },
    [doc],
    30
  );
  assert.equal(converted.emitterGarageId, 'garage_b');
  assert.equal(converted.emitterProfileId, 'prof_default');
  assert.equal(converted.emitterSnapshot?.name, 'Garage Lyon Sud');
});

test('buildBillingCompanyProfileOptions & resolveBillingEmitterForVehicle auto-match vehicle sellerProfileId and isolate secondary profiles', () => {
  const settingsAlpha: GarageSettings = {
    ...DEFAULT_GARAGE_SETTINGS,
    garageId: 'g_alpha',
    name: 'Garage Alpha Primary',
    siret: '11111111111111',
    vatNumber: 'FR11111111111',
    streetNumber: '1',
    streetName: 'Rue Alpha',
    postalCode: '75001',
    city: 'Paris',
    businessProfiles: [
      {
        id: 'biz_main',
        label: 'Principal',
        isDefault: true,
        name: 'Garage Alpha Primary',
        siret: '11111111111111',
        vatNumber: 'FR11111111111',
        streetNumber: '1',
        streetName: 'Rue Alpha',
        postalCode: '75001',
        city: 'Paris',
        phone: '0101010101',
        email: 'alpha@garage.fr',
      },
      {
        id: 'biz_micro',
        label: 'Auto Micro',
        isDefault: false,
        name: 'Alpha Micro Services',
        siret: '22222222222222',
        vatNumber: '', // intentionally no VAT number on micro profile
        streetNumber: '9',
        streetName: 'Rue Micro',
        postalCode: '75002',
        city: 'Paris',
        phone: '0102020202',
        email: 'micro@garage.fr',
        tvaMention: 'TVA non applicable, art. 293 B du CGI',
      },
    ],
  };

  const settingsBeta: GarageSettings = {
    ...DEFAULT_GARAGE_SETTINGS,
    garageId: 'g_beta',
    name: 'Beta Auto Lyon',
    siret: '33333333333333',
    businessProfiles: [
      {
        id: 'biz_beta',
        label: 'Principal',
        isDefault: true,
        name: 'Beta Auto Lyon',
        siret: '33333333333333',
        vatNumber: 'FR33333333333',
        streetNumber: '5',
        streetName: 'Rue Beta',
        postalCode: '69001',
        city: 'Lyon',
        phone: '0400000000',
        email: 'beta@garage.fr',
      },
    ],
  };

  const garages: GarageWorkspace[] = [
    { id: 'g_alpha', userId: 'u1', entityType: 'morale', name: 'Garage Alpha Primary', createdAt: '', updatedAt: '' },
    { id: 'g_beta', userId: 'u1', entityType: 'morale', name: 'Beta Auto Lyon', createdAt: '', updatedAt: '' },
  ];
  const settingsByGarageId = { g_alpha: settingsAlpha, g_beta: settingsBeta };

  // 1. Options include all company profiles in a single flat list
  const opts = buildBillingCompanyProfileOptions({
    activeGarageId: 'g_alpha',
    fallbackSettings: settingsAlpha,
    garages,
    settingsByGarageId,
    defaultTag: 'осн.',
  });
  assert.equal(opts.length, 3);
  assert.deepEqual(decodeBillingEmitterOptionKey(opts[0].key), { garageId: 'g_alpha', profileId: 'biz_main' });
  assert.deepEqual(decodeBillingEmitterOptionKey(opts[1].key), { garageId: 'g_alpha', profileId: 'biz_micro' });
  assert.deepEqual(decodeBillingEmitterOptionKey(opts[2].key), { garageId: 'g_beta', profileId: 'biz_beta' });
  assert.ok(opts[0].label.includes('осн.'));

  // 2. Vehicle without sellerProfileId -> defaults to active garage primary company profile
  const noVehicleMatch = resolveBillingEmitterForVehicle(null, {
    activeGarageId: 'g_alpha',
    fallbackSettings: settingsAlpha,
    garages,
    settingsByGarageId,
  });
  assert.deepEqual(noVehicleMatch, { garageId: 'g_alpha', profileId: 'biz_main' });

  // 3. Vehicle added under biz_micro -> auto-selects biz_micro
  const microVehicleMatch = resolveBillingEmitterForVehicle(
    { garageId: 'g_alpha', sellerProfileId: 'biz_micro' },
    { activeGarageId: 'g_alpha', fallbackSettings: settingsAlpha, garages, settingsByGarageId }
  );
  assert.deepEqual(microVehicleMatch, { garageId: 'g_alpha', profileId: 'biz_micro' });

  // 4. Vehicle added under g_beta -> auto-selects g_beta::biz_beta
  const betaVehicleMatch = resolveBillingEmitterForVehicle(
    { garageId: 'g_beta', sellerProfileId: 'biz_beta' },
    { activeGarageId: 'g_alpha', fallbackSettings: settingsAlpha, garages, settingsByGarageId }
  );
  assert.deepEqual(betaVehicleMatch, { garageId: 'g_beta', profileId: 'biz_beta' });

  // 5. Vehicle added as personal (pers_1 not in businessProfiles) -> falls back to default company profile
  const personalVehicleFallback = resolveBillingEmitterForVehicle(
    { garageId: 'g_alpha', sellerProfileId: 'pers_1' },
    { activeGarageId: 'g_alpha', fallbackSettings: settingsAlpha, garages, settingsByGarageId }
  );
  assert.deepEqual(personalVehicleFallback, { garageId: 'g_alpha', profileId: 'biz_main' });

  // 6. Secondary business profile does NOT bleed primary VAT number from flat matchedSettings
  const resolvedMicro = resolveBillingEmitter(
    { garageId: 'g_alpha', emitterGarageId: 'g_alpha', emitterProfileId: 'biz_micro' },
    settingsAlpha,
    { garages, settingsByGarageId }
  );
  assert.equal(resolvedMicro.name, 'Alpha Micro Services');
  assert.equal(resolvedMicro.siret, '22222222222222');
  assert.equal(resolvedMicro.vatNumber, '');
  assert.equal(resolvedMicro.tvaMention, 'TVA non applicable, art. 293 B du CGI');
});

test('resolveDisplayedLaborRateHt and formatBillingLaborTotalLabel follow edited MO line rate instead of stale appliedLaborRateHt', () => {
  const editedRateDoc: BillingDocument = {
    id: 'f_mo_45',
    userId: 'u1',
    docNumber: '20250138',
    type: 'facture',
    status: 'issued',
    issueDate: '2025-04-18',
    clientType: 'individual',
    clientName: 'TIGRAN SERGOYAN',
    appliedLaborRateHt: 55,
    lines: [
      computeBillingLineAmounts({
        id: 'l_mo',
        type: 'labor',
        ref: 'MO-T1',
        designation: "Main d'oeuvre atelier (T1)",
        qty: 4,
        unitPriceHt: 45,
        vatRate: 20,
        discountPercent: 0,
      }),
    ],
    partsHt: 216.67,
    laborHt: 180,
    forfaitsHt: 0,
    sivTotal: 0,
    totalHt: 396.67,
    totalTva: 79.33,
    totalTtc: 476,
    createdAt: '2025-04-18T10:00:00Z',
    updatedAt: '2025-04-18T10:00:00Z',
  };

  assert.equal(resolveDisplayedLaborRateHt(editedRateDoc), 45);
  assert.equal(formatBillingLaborTotalLabel(editedRateDoc), 'Total MO HT (45€/h)');

  const html = buildBillingPrintHtml(editedRateDoc);
  assert.ok(html.includes('Total MO HT (45€/h)'));
  assert.ok(!html.includes('Total MO HT (55€/h)'));

  // Decimal hourly rate formats with comma
  const decimalRateDoc = {
    ...editedRateDoc,
    lines: [
      computeBillingLineAmounts({
        id: 'l_mo',
        type: 'labor',
        designation: "Main d'oeuvre atelier (T1)",
        qty: 2,
        unitPriceHt: 47.5,
        vatRate: 20,
        discountPercent: 0,
      }),
    ],
    laborHt: 95,
  };
  assert.equal(formatBillingLaborTotalLabel(decimalRateDoc), 'Total MO HT (47,5€/h)');

  // Multiple labor lines with different hourly rates omit a single misleading rate
  const mixedRatesDoc = {
    ...editedRateDoc,
    lines: [
      computeBillingLineAmounts({
        id: 'l_mo1',
        type: 'labor',
        designation: 'MO T1',
        qty: 2,
        unitPriceHt: 45,
        vatRate: 20,
        discountPercent: 0,
      }),
      computeBillingLineAmounts({
        id: 'l_mo2',
        type: 'labor',
        designation: 'MO T2',
        qty: 1,
        unitPriceHt: 65,
        vatRate: 20,
        discountPercent: 0,
      }),
    ],
    laborHt: 155,
  };
  assert.equal(resolveDisplayedLaborRateHt(mixedRatesDoc), null);
  assert.equal(formatBillingLaborTotalLabel(mixedRatesDoc), 'Total MO HT');

  // Zero labor hides rate
  assert.equal(
    formatBillingLaborTotalLabel({ lines: [], laborHt: 0, appliedLaborRateHt: 55 }),
    'Total MO HT'
  );
});

test('formatBillingNumber formats quantities, prices, and percentages with unified comma separator', () => {
  assert.equal(formatBillingNumber(154.17, 2), '154,17');
  assert.equal(formatBillingNumber(1, 2), '1,00');
  assert.equal(formatBillingNumber(43.33, 2), '43,33');
  assert.equal(formatBillingNumber(9.17, 2), '9,17');
  assert.equal(formatBillingNumber(20, 1), '20,0');
  assert.equal(formatBillingNumber(Number.NaN, 2), '0,00');
});



