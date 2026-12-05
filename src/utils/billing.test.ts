import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConvertedFactureDraft,
  computeBillingDocumentTotals,
  computeBillingLedgerKpis,
  computeBillingLineAmounts,
  computeBillingStatistics,
  computeDueDate,
  computeUnitHtFromTtc,
  computeUnitTtcFromHt,
  filterBillingDocuments,
  filterCatalogItems,
  generateNextBillingNumber,
  parseBillingDecimal,
} from './billing';
import { buildBillingPrintHtml } from './billingPrintHtml';
import { BillingCatalogItem, BillingDocument } from '../types/garage';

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

test('buildBillingPrintHtml renders clean 9-column A4 HTML, escapes unsafe text, and includes auto-print', () => {
  const doc: BillingDocument = {
    id: 'f_print_1',
    userId: 'u1',
    docNumber: '20260015',
    type: 'facture',
    status: 'issued',
    issueDate: '2026-12-04',
    clientType: 'individual',
    clientName: 'Jean <script>alert(1)</script> Dupont',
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
        designation: 'Intervention mécanique (T3)',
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

  const html = buildBillingPrintHtml(doc);
  assert.ok(html.includes('FACTURE'));
  assert.ok(html.includes('N° 20260015'));
  assert.ok(html.includes('Jean &lt;script&gt;alert(1)&lt;/script&gt; Dupont'));
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('209 000'));
  assert.ok(html.includes('<th class="num">PU TTC</th>'));
  assert.ok(html.includes('<th class="num">REM%</th>'));
  assert.ok(!html.includes('TEMPS'));
  assert.ok(html.includes('1,50'));
  assert.ok(html.includes('102,00'));
  assert.ok(html.includes('window.print()'));
  assert.ok(html.includes('@media print'));
});

