import {
  BillingCatalogItem,
  BillingCatalogType,
  BillingDocument,
  BillingDocumentLine,
  BillingDocumentStatus,
  BillingDocumentType,
  BillingEmitterSnapshot,
  BillingLaborRates,
  BillingLineType,
  GarageSettings,
  GarageWorkspace,
  PurchasePaymentMethod,
  StatusProfileData,
  Vehicle,
} from '../types/garage';
import { DEFAULT_GARAGE_ID } from './garageUtils';
import { roundToTwo } from './finance';
import { Language, pickLocalized } from './i18nUtils';

export const DEFAULT_BILLING_LABOR_RATES: BillingLaborRates = {
  t1: 55,
  t2: 65,
  t3: 85,
  defaultVatRate: 20,
  defaultDueDays: 30,
};

export function resolveBillingLaborRates(settings?: Partial<GarageSettings> | null): BillingLaborRates {
  const raw = settings?.billingRates;
  return {
    t1: raw && Number(raw.t1) > 0 ? roundToTwo(Number(raw.t1)) : DEFAULT_BILLING_LABOR_RATES.t1,
    t2: raw && Number(raw.t2) > 0 ? roundToTwo(Number(raw.t2)) : DEFAULT_BILLING_LABOR_RATES.t2,
    t3: raw && Number(raw.t3) > 0 ? roundToTwo(Number(raw.t3)) : DEFAULT_BILLING_LABOR_RATES.t3,
    defaultVatRate:
      raw && raw.defaultVatRate !== undefined && Number(raw.defaultVatRate) >= 0
        ? roundToTwo(Number(raw.defaultVatRate))
        : DEFAULT_BILLING_LABOR_RATES.defaultVatRate,
    defaultDueDays:
      raw && raw.defaultDueDays !== undefined && Number(raw.defaultDueDays) >= 0
        ? Math.round(Number(raw.defaultDueDays))
        : DEFAULT_BILLING_LABOR_RATES.defaultDueDays,
  };
}

export function resolveDefaultVatForSettings(settings?: Partial<GarageSettings> | null): number {
  if (!settings) return 20;
  if (
    settings.billingRates?.defaultVatRate !== undefined &&
    Number(settings.billingRates.defaultVatRate) >= 0
  ) {
    return roundToTwo(Number(settings.billingRates.defaultVatRate));
  }
  if (settings.taxRegime === 'none') {
    return 0;
  }
  return 20;
}

export function computeUnitTtcFromHt(unitPriceHt: number, vatRate: number): number {
  const safeHt = Math.max(0, Number(unitPriceHt) || 0);
  const safeVat = Math.max(0, Math.min(100, Number(vatRate) || 0));
  return roundToTwo(safeHt * (1 + safeVat / 100));
}

export function computeUnitHtFromTtc(unitPriceTtc: number, vatRate: number): number {
  const safeTtc = Math.max(0, Number(unitPriceTtc) || 0);
  const safeVat = Math.max(0, Math.min(100, Number(vatRate) || 0));
  if (safeVat === 0) return roundToTwo(safeTtc);
  return roundToTwo(safeTtc / (1 + safeVat / 100));
}

export function parseBillingDecimal(value: unknown): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? Math.max(0, value) : 0;
  }
  if (typeof value === 'string') {
    const normalized = value.trim().replace(/\s+/g, '').replace(/h$/i, '').replace(',', '.');
    if (!normalized) return 0;
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
  }
  return 0;
}

export function computeBillingLineAmounts(
  line: Omit<BillingDocumentLine, 'totalHt' | 'totalTtc'> &
    Partial<Pick<BillingDocumentLine, 'totalHt' | 'totalTtc'>>
): BillingDocumentLine {
  const parsedQty = parseBillingDecimal(line.qty);
  const safeQty =
    line.type === 'labor' &&
    parsedQty === 0 &&
    line.hours !== undefined &&
    line.hours !== null &&
    parseBillingDecimal(line.hours) > 0
      ? parseBillingDecimal(line.hours)
      : parsedQty;
  const safeUnitHt = parseBillingDecimal(line.unitPriceHt);
  const safeDiscount = Math.max(0, Math.min(100, parseBillingDecimal(line.discountPercent)));
  const effectiveVatRate =
    line.type === 'tax_siv' ? 0 : Math.max(0, Math.min(100, parseBillingDecimal(line.vatRate)));

  const grossHt = safeQty * safeUnitHt;
  const totalHt = roundToTwo(grossHt * (1 - safeDiscount / 100));
  const totalTtc = roundToTwo(totalHt * (1 + effectiveVatRate / 100));

  return {
    ...line,
    qty: safeQty,
    hours: undefined,
    unitPriceHt: roundToTwo(safeUnitHt),
    vatRate: effectiveVatRate,
    discountPercent: roundToTwo(safeDiscount),
    purchaseCostHt:
      line.purchaseCostHt !== undefined && line.purchaseCostHt !== null && !Number.isNaN(Number(line.purchaseCostHt))
        ? Math.max(0, roundToTwo(Number(line.purchaseCostHt)))
        : undefined,
    totalHt,
    totalTtc,
  };
}

export interface BillingTotalsSummary {
  partsHt: number;
  laborHt: number;
  forfaitsHt: number;
  sivTotal: number;
  totalHt: number;
  totalTva: number;
  totalTtc: number;
}

export function computeBillingDocumentTotals(lines: BillingDocumentLine[] = []): BillingTotalsSummary {
  let partsHt = 0;
  let laborHt = 0;
  let forfaitsHt = 0;
  let sivTotal = 0;
  let totalHt = 0;
  let totalTtc = 0;

  for (const rawLine of lines) {
    const line = computeBillingLineAmounts(rawLine);
    if (line.type === 'piece') partsHt += line.totalHt;
    else if (line.type === 'labor') laborHt += line.totalHt;
    else if (line.type === 'forfait') forfaitsHt += line.totalHt;
    else if (line.type === 'tax_siv') sivTotal += line.totalTtc;

    totalHt += line.totalHt;
    totalTtc += line.totalTtc;
  }

  const roundedHt = roundToTwo(totalHt);
  const roundedTtc = roundToTwo(totalTtc);
  const roundedTva = roundToTwo(Math.max(0, roundedTtc - roundedHt));

  return {
    partsHt: roundToTwo(partsHt),
    laborHt: roundToTwo(laborHt),
    forfaitsHt: roundToTwo(forfaitsHt),
    sivTotal: roundToTwo(sivTotal),
    totalHt: roundedHt,
    totalTva: roundedTva,
    totalTtc: roundedTtc,
  };
}

export function getAllowedStatusesForBillingType(type: BillingDocumentType): BillingDocumentStatus[] {
  if (type === 'devis') return ['draft', 'sent', 'accepted', 'refused', 'converted'];
  if (type === 'odr') return ['draft', 'signed', 'pending', 'converted'];
  return ['draft', 'issued', 'pending', 'paid'];
}

export function getDefaultStatusForBillingType(type: BillingDocumentType): BillingDocumentStatus {
  if (type === 'facture') return 'issued';
  return 'draft';
}

export function getBillingDocPrefix(type: BillingDocumentType): string {
  if (type === 'facture') return 'FAC';
  if (type === 'odr') return 'ODR';
  return 'DEV';
}

export function generateNextBillingNumber(
  _type: BillingDocumentType,
  existingDocs: Pick<BillingDocument, 'type' | 'docNumber' | 'issueDate'>[],
  issueDate: string
): string {
  const yearMatch = /^(\d{4})/.exec((issueDate || '').trim());
  const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  const numericYearPattern = new RegExp(`^${year}(\\d{4,})$`);
  const legacyPrefixPattern = new RegExp(`^(?:DEV|FAC|ODR)-${year}-(\\d+)$`, 'i');

  let maxSeq = 0;
  for (const doc of existingDocs) {
    if (!doc.docNumber) continue;
    const raw = doc.docNumber.trim();
    const numericMatch = numericYearPattern.exec(raw);
    if (numericMatch) {
      const seq = Number(numericMatch[1]);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
      continue;
    }
    const legacyMatch = legacyPrefixPattern.exec(raw);
    if (legacyMatch) {
      const seq = Number(legacyMatch[1]);
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }

  const nextSeq = String(maxSeq + 1).padStart(4, '0');
  return `${year}${nextSeq}`;
}

export function computeDueDate(issueDate: string, days: number = 30): string {
  const safeDays = Math.max(0, Math.round(Number(days) || 0));
  const parsed = /^\d{4}-\d{2}-\d{2}$/.test(issueDate)
    ? new Date(`${issueDate}T12:00:00Z`)
    : new Date();
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString().split('T')[0];
  }
  parsed.setUTCDate(parsed.getUTCDate() + safeDays);
  return parsed.toISOString().split('T')[0];
}

export function buildConvertedFactureDraft(
  sourceDoc: BillingDocument,
  existingDocs: BillingDocument[],
  defaultDueDays: number = 30
): Omit<BillingDocument, 'id' | 'createdAt' | 'updatedAt'> {
  const today = new Date().toISOString().split('T')[0];
  const totals = computeBillingDocumentTotals(sourceDoc.lines || []);
  const nextNumber = generateNextBillingNumber('facture', existingDocs, today);

  return {
    userId: sourceDoc.userId,
    garageId: sourceDoc.garageId || DEFAULT_GARAGE_ID,
    emitterGarageId: sourceDoc.emitterGarageId,
    emitterProfileId: sourceDoc.emitterProfileId,
    emitterSnapshot: sourceDoc.emitterSnapshot,
    docNumber: nextNumber,
    type: 'facture',
    status: 'issued',
    issueDate: today,
    dueDate: computeDueDate(today, defaultDueDays),
    vehicleId: sourceDoc.vehicleId,
    vehicleLabel: sourceDoc.vehicleLabel,
    vehicleMake: sourceDoc.vehicleMake,
    vehicleModel: sourceDoc.vehicleModel,
    vehiclePlate: sourceDoc.vehiclePlate,
    vehicleVin: sourceDoc.vehicleVin,
    vehicleMileage: sourceDoc.vehicleMileage,
    clientId: sourceDoc.clientId,
    clientType: sourceDoc.clientType,
    clientName: sourceDoc.clientName,
    clientLastName: sourceDoc.clientLastName,
    clientFirstName: sourceDoc.clientFirstName,
    clientCompanyName: sourceDoc.clientCompanyName,
    clientSiret: sourceDoc.clientSiret,
    clientPhone: sourceDoc.clientPhone,
    clientEmail: sourceDoc.clientEmail,
    clientAddress: sourceDoc.clientAddress,
    clientPostalCode: sourceDoc.clientPostalCode,
    clientCity: sourceDoc.clientCity,
    clientCountry: sourceDoc.clientCountry,
    selectedLaborTier: sourceDoc.selectedLaborTier,
    appliedLaborRateHt: sourceDoc.appliedLaborRateHt,
    lines: (sourceDoc.lines || []).map((l) => computeBillingLineAmounts(l)),
    partsHt: totals.partsHt,
    laborHt: totals.laborHt,
    forfaitsHt: totals.forfaitsHt,
    sivTotal: totals.sivTotal,
    totalHt: totals.totalHt,
    totalTva: totals.totalTva,
    totalTtc: totals.totalTtc,
    paymentMethod: sourceDoc.paymentMethod || '',
    paymentReference: sourceDoc.paymentReference || '',
    paymentStatus: 'unpaid',
    notes: sourceDoc.notes,
    convertedFromId: sourceDoc.id,
    convertedFromNumber: sourceDoc.docNumber || 'Brouillon',
    isDemo: sourceDoc.isDemo,
  };
}

export function filterBillingByGarage<T extends { garageId?: string }>(
  items: T[],
  activeGarageId: string | null
): T[] {
  if (!activeGarageId) return items;
  return items.filter((item) => !item.garageId || item.garageId === activeGarageId);
}

export interface BillingLedgerFilterOptions {
  year?: number | 'all';
  month?: number | 'all'; // 1-12
  typeFilter?: 'all' | BillingDocumentType;
  statusFilter?: 'all' | BillingDocumentStatus;
  searchQuery?: string;
}

export function extractYearMonthFromDate(dateStr?: string): { year: number; month: number } | null {
  if (!dateStr) return null;
  const match = /^(\d{4})-(\d{2})/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) return null;
  return { year, month };
}

export function filterBillingDocuments(
  docs: BillingDocument[],
  options: BillingLedgerFilterOptions
): BillingDocument[] {
  const query = (options.searchQuery || '').trim().toLowerCase();

  return docs.filter((doc) => {
    if (options.typeFilter && options.typeFilter !== 'all' && doc.type !== options.typeFilter) {
      return false;
    }
    if (options.statusFilter && options.statusFilter !== 'all' && doc.status !== options.statusFilter) {
      return false;
    }

    if ((options.year && options.year !== 'all') || (options.month && options.month !== 'all')) {
      const ym = extractYearMonthFromDate(doc.issueDate);
      if (!ym) return false;
      if (options.year && options.year !== 'all' && ym.year !== options.year) return false;
      if (options.month && options.month !== 'all' && ym.month !== options.month) return false;
    }

    if (query) {
      const haystack = [
        doc.docNumber,
        doc.clientName,
        doc.clientCompanyName,
        doc.clientPhone,
        doc.clientEmail,
        doc.vehicleLabel,
        doc.vehicleMake,
        doc.vehicleModel,
        doc.vehiclePlate,
        doc.vehicleVin,
        doc.notes,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });
}

export interface BillingLedgerKpis {
  totalDocuments: number;
  devisCount: number;
  facturesCount: number;
  odrCount: number;
  caNetTtc: number;
  caFactureTtc: number;
}

export function computeBillingLedgerKpis(docs: BillingDocument[]): BillingLedgerKpis {
  let devisCount = 0;
  let facturesCount = 0;
  let odrCount = 0;
  let caNetTtc = 0;
  let caFactureTtc = 0;

  for (const doc of docs) {
    if (doc.type === 'devis') devisCount += 1;
    else if (doc.type === 'odr') odrCount += 1;
    else if (doc.type === 'facture') {
      facturesCount += 1;
      if (doc.status !== 'draft') {
        const docTtc = Number(doc.totalTtc) || 0;
        const docSiv = Number(doc.sivTotal) || 0;
        caFactureTtc += docTtc;
        caNetTtc += Math.max(0, docTtc - docSiv);
      }
    }
  }

  return {
    totalDocuments: docs.length,
    devisCount,
    facturesCount,
    odrCount,
    caNetTtc: roundToTwo(caNetTtc),
    caFactureTtc: roundToTwo(caFactureTtc),
  };
}

export interface BillingStatsReport {
  caFactureTtc: number;
  caNetTtc: number;
  facturesCount: number;
  avgBasketTtc: number;
  devisCount: number;
  convertedDevisCount: number;
  conversionRatePercent: number;
  totalDocumentsCount: number;
  knownCostMargin: {
    revenueHt: number;
    costHt: number;
    marginHt: number;
    marginPercent: number;
    hasData: boolean;
    coveredLinesCount: number;
    totalInvoiceLinesCount: number;
  };
  revenueByCategory: {
    laborHt: number;
    partsHt: number;
    forfaitsHt: number;
    sivTotal: number;
    totalHt: number;
  };
  monthlySeries: {
    month: number;
    caTtc: number;
    caNetTtc: number;
    facturesCount: number;
  }[];
  byTypeSummary: {
    type: BillingDocumentType;
    count: number;
    totalHt: number;
    totalTtc: number;
  }[];
  topClients: {
    clientKey: string;
    clientName: string;
    clientType: BillingDocument['clientType'];
    facturesCount: number;
    totalTtc: number;
  }[];
  topParts: {
    key: string;
    designation: string;
    ref?: string;
    qty: number;
    totalHt: number;
    totalTtc: number;
  }[];
  topForfaits: {
    key: string;
    designation: string;
    ref?: string;
    qty: number;
    totalHt: number;
    totalTtc: number;
  }[];
}

export function computeBillingStatistics(
  allDocs: BillingDocument[],
  options: { mode: 'month' | 'year' | 'all'; year: number; month: number }
): BillingStatsReport {
  const scopedDocs = filterBillingDocuments(allDocs, {
    year: options.mode === 'all' ? 'all' : options.year,
    month: options.mode === 'month' ? options.month : 'all',
  });

  const nonDraftFactures = scopedDocs.filter((d) => d.type === 'facture' && d.status !== 'draft');
  const devisDocs = scopedDocs.filter((d) => d.type === 'devis');
  const odrDocs = scopedDocs.filter((d) => d.type === 'odr');

  let caFactureTtc = 0;
  let caNetTtc = 0;
  let laborHt = 0;
  let partsHt = 0;
  let forfaitsHt = 0;
  let sivTotal = 0;

  let knownRevenueHt = 0;
  let knownCostHt = 0;
  let coveredLinesCount = 0;
  let totalInvoiceLinesCount = 0;

  const clientMap = new Map<
    string,
    { clientKey: string; clientName: string; clientType: BillingDocument['clientType']; facturesCount: number; totalTtc: number }
  >();
  const partsMap = new Map<
    string,
    { key: string; designation: string; ref?: string; qty: number; totalHt: number; totalTtc: number }
  >();
  const forfaitsMap = new Map<
    string,
    { key: string; designation: string; ref?: string; qty: number; totalHt: number; totalTtc: number }
  >();

  for (const doc of nonDraftFactures) {
    const docTtc = Number(doc.totalTtc) || 0;
    const docSiv = Number(doc.sivTotal) || 0;
    caFactureTtc += docTtc;
    caNetTtc += Math.max(0, docTtc - docSiv);
    laborHt += Number(doc.laborHt) || 0;
    partsHt += Number(doc.partsHt) || 0;
    forfaitsHt += Number(doc.forfaitsHt) || 0;
    sivTotal += docSiv;

    const cName = (doc.clientName || 'Client').trim();
    const cKey = doc.clientId || cName.toLowerCase();
    const prevClient = clientMap.get(cKey) || {
      clientKey: cKey,
      clientName: cName,
      clientType: doc.clientType,
      facturesCount: 0,
      totalTtc: 0,
    };
    prevClient.facturesCount += 1;
    prevClient.totalTtc = roundToTwo(prevClient.totalTtc + docTtc);
    clientMap.set(cKey, prevClient);

    for (const line of doc.lines || []) {
      totalInvoiceLinesCount += 1;
      if (
        line.type !== 'tax_siv' &&
        line.purchaseCostHt !== undefined &&
        line.purchaseCostHt !== null &&
        Number.isFinite(Number(line.purchaseCostHt)) &&
        Number(line.purchaseCostHt) > 0
      ) {
        coveredLinesCount += 1;
        knownRevenueHt += Number(line.totalHt) || 0;
        knownCostHt += (Number(line.purchaseCostHt) || 0) * (Number(line.qty) || 0);
      }

      if (line.type === 'piece' && line.designation?.trim()) {
        const pKey = `${(line.ref || '').trim().toLowerCase()}::${line.designation.trim().toLowerCase()}`;
        const existing = partsMap.get(pKey) || {
          key: pKey,
          designation: line.designation.trim(),
          ref: line.ref?.trim() || undefined,
          qty: 0,
          totalHt: 0,
          totalTtc: 0,
        };
        existing.qty = roundToTwo(existing.qty + (Number(line.qty) || 0));
        existing.totalHt = roundToTwo(existing.totalHt + (Number(line.totalHt) || 0));
        existing.totalTtc = roundToTwo(existing.totalTtc + (Number(line.totalTtc) || 0));
        partsMap.set(pKey, existing);
      } else if (line.type === 'forfait' && line.designation?.trim()) {
        const fKey = `${(line.ref || '').trim().toLowerCase()}::${line.designation.trim().toLowerCase()}`;
        const existing = forfaitsMap.get(fKey) || {
          key: fKey,
          designation: line.designation.trim(),
          ref: line.ref?.trim() || undefined,
          qty: 0,
          totalHt: 0,
          totalTtc: 0,
        };
        existing.qty = roundToTwo(existing.qty + (Number(line.qty) || 0));
        existing.totalHt = roundToTwo(existing.totalHt + (Number(line.totalHt) || 0));
        existing.totalTtc = roundToTwo(existing.totalTtc + (Number(line.totalTtc) || 0));
        forfaitsMap.set(fKey, existing);
      }
    }
  }

  const facturesCount = nonDraftFactures.length;
  const avgBasketTtc = facturesCount > 0 ? roundToTwo(caFactureTtc / facturesCount) : 0;
  const convertedDevisCount = devisDocs.filter((d) => d.status === 'converted' || Boolean(d.convertedToId)).length;
  const conversionRatePercent =
    devisDocs.length > 0 ? roundToTwo((convertedDevisCount / devisDocs.length) * 100) : 0;

  const knownMarginHt = roundToTwo(knownRevenueHt - knownCostHt);
  const knownMarginPercent =
    knownRevenueHt > 0 ? roundToTwo((knownMarginHt / knownRevenueHt) * 100) : 0;

  // Monthly series for the selected year (12 months)
  const monthlySeries = Array.from({ length: 12 }, (_, idx) => ({
    month: idx + 1,
    caTtc: 0,
    caNetTtc: 0,
    facturesCount: 0,
  }));
  const yearFactures = allDocs.filter((d) => {
    if (d.type !== 'facture' || d.status === 'draft') return false;
    const ym = extractYearMonthFromDate(d.issueDate);
    return ym ? ym.year === options.year : false;
  });
  for (const f of yearFactures) {
    const ym = extractYearMonthFromDate(f.issueDate);
    if (!ym) continue;
    const slot = monthlySeries[ym.month - 1];
    if (!slot) continue;
    const ttc = Number(f.totalTtc) || 0;
    const siv = Number(f.sivTotal) || 0;
    slot.caTtc = roundToTwo(slot.caTtc + ttc);
    slot.caNetTtc = roundToTwo(slot.caNetTtc + Math.max(0, ttc - siv));
    slot.facturesCount += 1;
  }

  const summarizeType = (docs: BillingDocument[], type: BillingDocumentType) => ({
    type,
    count: docs.length,
    totalHt: roundToTwo(docs.reduce((acc, d) => acc + (Number(d.totalHt) || 0), 0)),
    totalTtc: roundToTwo(docs.reduce((acc, d) => acc + (Number(d.totalTtc) || 0), 0)),
  });

  const nonSivHt = roundToTwo(laborHt + partsHt + forfaitsHt);

  return {
    caFactureTtc: roundToTwo(caFactureTtc),
    caNetTtc: roundToTwo(caNetTtc),
    facturesCount,
    avgBasketTtc,
    devisCount: devisDocs.length,
    convertedDevisCount,
    conversionRatePercent,
    totalDocumentsCount: scopedDocs.length,
    knownCostMargin: {
      revenueHt: roundToTwo(knownRevenueHt),
      costHt: roundToTwo(knownCostHt),
      marginHt: knownMarginHt,
      marginPercent: knownMarginPercent,
      hasData: coveredLinesCount > 0,
      coveredLinesCount,
      totalInvoiceLinesCount,
    },
    revenueByCategory: {
      laborHt: roundToTwo(laborHt),
      partsHt: roundToTwo(partsHt),
      forfaitsHt: roundToTwo(forfaitsHt),
      sivTotal: roundToTwo(sivTotal),
      totalHt: nonSivHt,
    },
    monthlySeries,
    byTypeSummary: [
      summarizeType(devisDocs, 'devis'),
      summarizeType(scopedDocs.filter((d) => d.type === 'facture'), 'facture'),
      summarizeType(odrDocs, 'odr'),
    ],
    topClients: Array.from(clientMap.values())
      .sort((a, b) => b.totalTtc - a.totalTtc)
      .slice(0, 10),
    topParts: Array.from(partsMap.values())
      .sort((a, b) => b.totalHt - a.totalHt)
      .slice(0, 10),
    topForfaits: Array.from(forfaitsMap.values())
      .sort((a, b) => b.totalHt - a.totalHt)
      .slice(0, 10),
  };
}

export function filterCatalogItems(
  items: BillingCatalogItem[],
  options: { searchQuery?: string; typeFilter?: 'all' | BillingCatalogType }
): BillingCatalogItem[] {
  const q = (options.searchQuery || '').trim().toLowerCase();
  return items.filter((item) => {
    if (options.typeFilter && options.typeFilter !== 'all' && item.type !== options.typeFilter) {
      return false;
    }
    if (q) {
      const hay = `${item.name} ${item.ref || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

// --- Localized Labels & Status Styling Helpers ---

export function getBillingTypeLabel(type: BillingDocumentType, lang: Language): string {
  switch (type) {
    case 'devis':
      return pickLocalized(lang, {
        fr: 'Devis',
        ru: 'Смета (Devis)',
        hy: 'Նախահաշիվ (Devis)',
        ka: 'ხარჯთაღრიცხვა (Devis)',
      });
    case 'facture':
      return pickLocalized(lang, {
        fr: 'Facture',
        ru: 'Счёт (Facture)',
        hy: 'Հաշիվ-ապրանքագիր',
        ka: 'ინვოისი (Facture)',
      });
    case 'odr':
      return pickLocalized(lang, {
        fr: 'Ordre de réparation',
        ru: 'Заказ-наряд (ODR)',
        hy: 'Վերանորոգման պատվեր (ODR)',
        ka: 'შეკვეთა-განწესი (ODR)',
      });
  }
}

export function getBillingTypeShortLabel(type: BillingDocumentType, lang: Language): string {
  if (type === 'odr') return 'ODR';
  if (type === 'devis') {
    return pickLocalized(lang, { fr: 'Devis', ru: 'Смета', hy: 'Devis', ka: 'Devis' });
  }
  return pickLocalized(lang, { fr: 'Facture', ru: 'Счёт', hy: 'Facture', ka: 'Facture' });
}

export function getBillingStatusLabel(status: BillingDocumentStatus, lang: Language): string {
  switch (status) {
    case 'draft':
      return pickLocalized(lang, { fr: 'Brouillon', ru: 'Черновик', hy: 'Սևագիր', ka: 'შავი' });
    case 'sent':
      return pickLocalized(lang, { fr: 'Envoyé', ru: 'Отправлена', hy: 'Ուղարկված', ka: 'გაგზავნილი' });
    case 'accepted':
      return pickLocalized(lang, { fr: 'Accepté', ru: 'Принята', hy: 'Ընդունված', ka: 'დათანხმებული' });
    case 'refused':
      return pickLocalized(lang, { fr: 'Refusé', ru: 'Отклонена', hy: 'Մերժված', ka: 'უარყოფილი' });
    case 'converted':
      return pickLocalized(lang, { fr: 'Converti', ru: 'Конвертирован', hy: 'Փոխարկված', ka: 'კონვერტირებული' });
    case 'signed':
      return pickLocalized(lang, { fr: 'Signé', ru: 'Подписан', hy: 'Ստորագրված', ka: 'ხელმოწერილი' });
    case 'issued':
      return pickLocalized(lang, { fr: 'Émise', ru: 'Выставлен', hy: 'Թողարկված', ka: 'გამოწერილი' });
    case 'pending':
      return pickLocalized(lang, { fr: 'En attente', ru: 'Ожидание', hy: 'Սպասման մեջ', ka: 'მოლოდინში' });
    case 'paid':
      return pickLocalized(lang, { fr: 'Payée', ru: 'Оплачен', hy: 'Վճարված', ka: 'გადახდილი' });
  }
}

export function getBillingStatusBadgeClass(status: BillingDocumentStatus): string {
  switch (status) {
    case 'paid':
    case 'accepted':
    case 'signed':
      return 'bg-[var(--success)]/15 text-[var(--success)] border-[var(--success)]/30';
    case 'sent':
    case 'issued':
      return 'bg-[var(--ag-info-color)]/15 text-[var(--ag-info-color)] border-[var(--ag-info-color)]/30';
    case 'converted':
      return 'bg-[var(--primary)]/15 text-[var(--primary)] border-[var(--primary)]/30';
    case 'pending':
      return 'bg-[var(--warning)]/15 text-[var(--warning)] border-[var(--warning)]/30';
    case 'refused':
      return 'bg-[var(--ag-expense-color)]/15 text-[var(--ag-expense-color)] border-[var(--ag-expense-color)]/30';
    case 'draft':
    default:
      return 'bg-[var(--surface-muted)] text-[var(--muted-foreground)] border-[var(--border)]';
  }
}

export function getBillingTypeBadgeClass(type: BillingDocumentType): string {
  switch (type) {
    case 'devis':
      return 'bg-[var(--ag-info-color)]/15 text-[var(--ag-info-color)] border-[var(--ag-info-color)]/30';
    case 'facture':
      return 'bg-[var(--success)]/15 text-[var(--success)] border-[var(--success)]/30';
    case 'odr':
      return 'bg-[var(--warning)]/15 text-[var(--warning)] border-[var(--warning)]/30';
  }
}

export function getBillingLineTypeLabel(type: BillingLineType, lang: Language): string {
  switch (type) {
    case 'piece':
      return pickLocalized(lang, { fr: 'Pièce', ru: 'Запчасть', hy: 'Պահեստամաս', ka: 'ნაწილი' });
    case 'labor':
      return pickLocalized(lang, { fr: 'Main d’œuvre', ru: 'Работа (MO)', hy: 'Աշխատանք', ka: 'სამუშაო' });
    case 'forfait':
      return pickLocalized(lang, { fr: 'Forfait', ru: 'Пакет', hy: 'Փաթեթ', ka: 'პაკეტი' });
    case 'tax_siv':
      return pickLocalized(lang, { fr: 'Taxe SIV / CG', ru: 'Налог SIV / CG', hy: 'SIV տուրք', ka: 'SIV გადასახადი' });
  }
}

export function getBillingCatalogShortBadge(type: BillingCatalogType): string {
  if (type === 'piece') return 'P';
  if (type === 'labor') return 'MO';
  return 'F';
}

export function getBillingPaymentStatusLabel(
  status: BillingDocument['paymentStatus'] | undefined,
  lang: Language
): string {
  if (status === 'paid') {
    return pickLocalized(lang, { fr: 'Payé', ru: 'Оплачено', hy: 'Վճարված', ka: 'გადახდილი' });
  }
  if (status === 'partial') {
    return pickLocalized(lang, { fr: 'Acompte / Partiel', ru: 'Частично', hy: 'Մասնակի', ka: 'ნაწილობრივ' });
  }
  return pickLocalized(lang, { fr: 'Non payé', ru: 'Не оплачено', hy: 'Չվճարված', ka: 'გადაუხდელი' });
}

export function getBillingPaymentMethodLabel(
  method: PurchasePaymentMethod | '' | undefined,
  lang: Language
): string {
  switch (method) {
    case 'bank_transfer':
      return pickLocalized(lang, { fr: 'Virement bancaire', ru: 'Банковский перевод', hy: 'Բանկային փոխանցում', ka: 'საბანკო გადარიცხვა' });
    case 'card':
      return pickLocalized(lang, { fr: 'Carte bancaire', ru: 'Банковская карта', hy: 'Բանկային քարտ', ka: 'საბანკო ბარათი' });
    case 'cash':
      return pickLocalized(lang, { fr: 'Espèces', ru: 'Наличные', hy: 'Կանխիկ', ka: 'ნაღდი ანგარიშსწორება' });
    case 'check':
      return pickLocalized(lang, { fr: 'Chèque', ru: 'Чек', hy: 'Չեկ', ka: 'ჩეკი' });
    case 'financing':
      return pickLocalized(lang, { fr: 'Financement', ru: 'Кредит / Лизинг', hy: 'Ֆինանսավորում', ka: 'დაფინანსება' });
    case 'other':
      return pickLocalized(lang, { fr: 'Autre', ru: 'Другое', hy: 'Այլ', ka: 'სხვა' });
    default:
      return pickLocalized(lang, { fr: 'Non renseigné', ru: 'Не указано', hy: 'Նշված չէ', ka: 'მითითებული არ არის' });
  }
}

export function getMonthNames(lang: Language): string[] {
  if (lang === 'ru') {
    return [
      'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
      'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
    ];
  }
  if (lang === 'hy') {
    return [
      'Հունվար', 'Փետրվար', 'Մարտ', 'Ապրիլ', 'Մայիս', 'Հունիս',
      'Հուլիս', 'Օգոստոս', 'Սեպտեմբեր', 'Հոկտեմբեր', 'Նոյեմբեր', 'Դեկտեմբեր',
    ];
  }
  if (lang === 'ka') {
    return [
      'იანვარი', 'თებერვალი', 'მარტი', 'აპრილი', 'მაისი', 'ივნისი',
      'ივლისი', 'აგვისტო', 'სექტემბერი', 'ოქტომბერი', 'ნოემბერი', 'დეკემბერი',
    ];
  }
  return [
    'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
    'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre',
  ];
}

export interface BillingResolvedEmitter {
  garageId?: string;
  profileId?: string;
  name: string;
  street: string;
  postalCode: string;
  city: string;
  cityLine: string;
  country: string;
  phone: string;
  email: string;
  siret: string;
  vatNumber: string;
  tvaMention: string;
  logoDataUrl?: string;
  signatureDataUrl?: string;
}

export interface ResolveBillingEmitterOptions {
  garages?: GarageWorkspace[];
  settingsByGarageId?: Record<string, GarageSettings>;
  overrideGarageId?: string;
  overrideProfileId?: string;
}

function firstNonEmpty(...values: Array<string | undefined | null>): string {
  for (const val of values) {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed.length > 0) return trimmed;
    }
  }
  return '';
}

function buildStreetFromParts(
  source?: Partial<StatusProfileData> | Partial<GarageSettings> | null
): string {
  if (!source) return '';
  return [
    source.streetNumber,
    source.streetExtension,
    source.streetType,
    source.streetName,
  ]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean)
    .join(' ');
}

export function resolveBillingSettingsForDocument(
  billingDoc: Pick<BillingDocument, 'garageId' | 'emitterGarageId' | 'emitterSnapshot'> | null | undefined,
  fallbackSettings?: GarageSettings,
  options?: ResolveBillingEmitterOptions
): GarageSettings | undefined {
  const targetGarageId = firstNonEmpty(
    options?.overrideGarageId,
    billingDoc?.emitterGarageId,
    billingDoc?.garageId,
    fallbackSettings?.garageId
  );

  if (targetGarageId && options?.settingsByGarageId?.[targetGarageId]) {
    return options.settingsByGarageId[targetGarageId];
  }
  if (
    targetGarageId &&
    fallbackSettings?.garageId &&
    fallbackSettings.garageId === targetGarageId
  ) {
    return fallbackSettings;
  }

  const hasDedicatedGarageContext = Boolean(
    targetGarageId &&
      ((options?.garages && options.garages.some((g) => g.id === targetGarageId)) ||
        (billingDoc?.emitterSnapshot?.garageId &&
          billingDoc.emitterSnapshot.garageId === targetGarageId))
  );
  if (hasDedicatedGarageContext) {
    return undefined;
  }

  return fallbackSettings;
}

export function resolveBillingEmitter(
  billingDoc: Pick<
    BillingDocument,
    'garageId' | 'emitterGarageId' | 'emitterProfileId' | 'emitterSnapshot'
  > | null | undefined,
  fallbackSettings?: GarageSettings,
  options?: ResolveBillingEmitterOptions
): BillingResolvedEmitter {
  const targetGarageId = firstNonEmpty(
    options?.overrideGarageId,
    billingDoc?.emitterGarageId,
    billingDoc?.garageId,
    fallbackSettings?.garageId
  );
  const matchedSettings = resolveBillingSettingsForDocument(
    billingDoc,
    fallbackSettings,
    options
  );
  const matchedWorkspace = targetGarageId
    ? options?.garages?.find((g) => g.id === targetGarageId)
    : undefined;

  const businessPool =
    (matchedSettings?.businessProfiles && matchedSettings.businessProfiles.length > 0
      ? matchedSettings.businessProfiles
      : matchedWorkspace?.businessProfiles) || [];

  const requestedProfileId = firstNonEmpty(
    options?.overrideProfileId,
    billingDoc?.emitterProfileId
  );
  const selectedProfile =
    (requestedProfileId
      ? businessPool.find((p) => p.id === requestedProfileId)
      : undefined) ||
    businessPool.find((p) => p.isDefault) ||
    businessPool[0];

  // If a secondary (non-default) business profile defines its own company identity,
  // do not bleed flat primary GarageSettings fields (such as primary SIRET/TVA/contact) into it.
  const isolateSecondaryProfile = Boolean(
    selectedProfile &&
      !selectedProfile.isDefault &&
      businessPool.length > 1 &&
      firstNonEmpty(selectedProfile.name, selectedProfile.siret)
  );

  const proFallback = isolateSecondaryProfile
    ? undefined
    : matchedSettings?.proProfile || matchedWorkspace?.proProfile;
  const pub = isolateSecondaryProfile ? undefined : matchedSettings?.publicShowroom;
  const snap = billingDoc?.emitterSnapshot;
  const snapMatchesGarage =
    !targetGarageId || !snap?.garageId || snap.garageId === targetGarageId;
  const snapMatchesProfile =
    !selectedProfile?.id || !snap?.profileId || snap.profileId === selectedProfile.id;
  const usableSnap = snapMatchesGarage && snapMatchesProfile ? snap : undefined;

  const name = firstNonEmpty(
    selectedProfile?.name,
    usableSnap?.name,
    proFallback?.name,
    isolateSecondaryProfile ? undefined : matchedSettings?.name,
    isolateSecondaryProfile ? undefined : matchedWorkspace?.name,
    pub?.title
  );

  const street = firstNonEmpty(
    buildStreetFromParts(selectedProfile),
    usableSnap?.street,
    buildStreetFromParts(proFallback),
    isolateSecondaryProfile ? undefined : buildStreetFromParts(matchedSettings),
    pub?.streetAddress
  );

  const postalCode = firstNonEmpty(
    selectedProfile?.postalCode,
    usableSnap?.postalCode,
    proFallback?.postalCode,
    isolateSecondaryProfile ? undefined : matchedSettings?.postalCode,
    pub?.postalCode
  );

  const city = firstNonEmpty(
    selectedProfile?.city,
    usableSnap?.city,
    proFallback?.city,
    isolateSecondaryProfile ? undefined : matchedSettings?.city,
    isolateSecondaryProfile ? undefined : matchedWorkspace?.city,
    pub?.city
  );

  const country = firstNonEmpty(
    selectedProfile?.country,
    usableSnap?.country,
    proFallback?.country,
    isolateSecondaryProfile ? undefined : matchedSettings?.country
  );

  const phone = firstNonEmpty(
    selectedProfile?.phone,
    usableSnap?.phone,
    proFallback?.phone,
    isolateSecondaryProfile ? undefined : matchedSettings?.phone,
    pub?.phone
  );

  const email = firstNonEmpty(
    selectedProfile?.email,
    usableSnap?.email,
    proFallback?.email,
    isolateSecondaryProfile ? undefined : matchedSettings?.email,
    pub?.email
  );

  const siret = firstNonEmpty(
    selectedProfile?.siret,
    usableSnap?.siret,
    proFallback?.siret,
    isolateSecondaryProfile ? undefined : matchedSettings?.siret,
    isolateSecondaryProfile ? undefined : matchedWorkspace?.siret,
    pub?.siret
  );

  const vatNumber = firstNonEmpty(
    selectedProfile?.vatNumber,
    usableSnap?.vatNumber,
    proFallback?.vatNumber,
    isolateSecondaryProfile ? undefined : matchedSettings?.vatNumber
  );

  const tvaMention = firstNonEmpty(
    selectedProfile?.tvaMention,
    usableSnap?.tvaMention,
    proFallback?.tvaMention,
    isolateSecondaryProfile ? undefined : matchedSettings?.tvaMention
  );

  const logoDataUrl = firstNonEmpty(matchedSettings?.logoDataUrl) || undefined;
  const signatureDataUrl = firstNonEmpty(matchedSettings?.signatureDataUrl) || undefined;

  return {
    garageId: targetGarageId || undefined,
    profileId: selectedProfile?.id || requestedProfileId || undefined,
    name: name || 'Garage',
    street,
    postalCode,
    city,
    cityLine: [postalCode, city].filter(Boolean).join(' ').trim(),
    country,
    phone,
    email,
    siret,
    vatNumber,
    tvaMention,
    logoDataUrl,
    signatureDataUrl,
  };
}

export interface BillingCompanyProfileOption {
  key: string;
  garageId: string;
  profileId: string;
  name: string;
  label: string;
  isDefault: boolean;
  siret?: string;
  city?: string;
}

export function encodeBillingEmitterOptionKey(garageId: string, profileId: string): string {
  return `${garageId}::${profileId}`;
}

export function decodeBillingEmitterOptionKey(key: string): {
  garageId: string;
  profileId: string;
} {
  const idx = key.indexOf('::');
  if (idx === -1) {
    return { garageId: key, profileId: '' };
  }
  return {
    garageId: key.slice(0, idx),
    profileId: key.slice(idx + 2),
  };
}

function getBusinessPoolForGarage(
  garageId: string,
  options: {
    fallbackSettings?: GarageSettings;
    garages?: GarageWorkspace[];
    settingsByGarageId?: Record<string, GarageSettings>;
  }
) {
  const gs = options.settingsByGarageId?.[garageId];
  const ws = options.garages?.find((g) => g.id === garageId);
  if (gs?.businessProfiles && gs.businessProfiles.length > 0) {
    return gs.businessProfiles;
  }
  if (
    options.fallbackSettings &&
    (options.fallbackSettings.garageId === garageId || (options.garages?.length || 0) <= 1) &&
    options.fallbackSettings.businessProfiles &&
    options.fallbackSettings.businessProfiles.length > 0
  ) {
    return options.fallbackSettings.businessProfiles;
  }
  if (ws?.businessProfiles && ws.businessProfiles.length > 0) {
    return ws.businessProfiles;
  }
  return [];
}

export function buildBillingCompanyProfileOptions(options: {
  activeGarageId?: string | null;
  fallbackSettings?: GarageSettings;
  garages?: GarageWorkspace[];
  settingsByGarageId?: Record<string, GarageSettings>;
  defaultTag?: string;
}): BillingCompanyProfileOption[] {
  const orderedGarageIds: string[] = [];
  const pushId = (id?: string | null) => {
    const clean = id?.trim();
    if (clean && !orderedGarageIds.includes(clean)) {
      orderedGarageIds.push(clean);
    }
  };

  pushId(options.activeGarageId);
  pushId(options.fallbackSettings?.garageId);
  for (const g of options.garages || []) {
    pushId(g?.id);
  }
  if (orderedGarageIds.length === 0) {
    pushId(DEFAULT_GARAGE_ID);
  }

  const primaryGarageId = orderedGarageIds[0];
  const out: BillingCompanyProfileOption[] = [];

  for (const gId of orderedGarageIds) {
    const gs =
      options.settingsByGarageId?.[gId] ||
      (gId === options.fallbackSettings?.garageId || (options.garages?.length || 0) <= 1
        ? options.fallbackSettings
        : undefined);
    const ws = options.garages?.find((g) => g.id === gId);
    const pool = getBusinessPoolForGarage(gId, options);

    if (pool.length > 0) {
      for (const prof of pool) {
        const resolved = resolveBillingEmitter(
          { garageId: gId, emitterGarageId: gId, emitterProfileId: prof.id },
          gs || options.fallbackSettings,
          {
            garages: options.garages,
            settingsByGarageId: options.settingsByGarageId,
            overrideGarageId: gId,
            overrideProfileId: prof.id,
          }
        );
        const rawLabel = prof.label?.trim();
        const displayName = resolved.name || rawLabel || ws?.name || gId;
        const withAlias =
          rawLabel &&
          rawLabel.toLowerCase() !== displayName.toLowerCase() &&
          rawLabel.toLowerCase() !== 'entreprise'
            ? `${displayName} (${rawLabel})`
            : displayName;
        const isPrimaryDefault = Boolean(prof.isDefault && gId === primaryGarageId);
        out.push({
          key: encodeBillingEmitterOptionKey(gId, prof.id),
          garageId: gId,
          profileId: prof.id,
          name: displayName,
          label: withAlias,
          isDefault: isPrimaryDefault,
          siret: resolved.siret || undefined,
          city: resolved.city || undefined,
        });
      }
    } else {
      const resolved = resolveBillingEmitter(
        { garageId: gId, emitterGarageId: gId },
        gs || options.fallbackSettings,
        {
          garages: options.garages,
          settingsByGarageId: options.settingsByGarageId,
          overrideGarageId: gId,
        }
      );
      const displayName = resolved.name || ws?.name || gId;
      out.push({
        key: encodeBillingEmitterOptionKey(gId, ''),
        garageId: gId,
        profileId: '',
        name: displayName,
        label: displayName,
        isDefault: gId === primaryGarageId,
        siret: resolved.siret || undefined,
        city: resolved.city || undefined,
      });
    }
  }

  const totalCount = out.length;
  const defaultTag = options.defaultTag || 'Principal';
  return out.map((item) => {
    const meta = item.siret || item.city || '';
    const defaultSuffix = item.isDefault && totalCount > 1 ? ` (${defaultTag})` : '';
    const fullLabel = `${item.label}${defaultSuffix}${meta ? ` · ${meta}` : ''}`;
    return {
      ...item,
      label: fullLabel,
    };
  });
}

export function resolveBillingEmitterForVehicle(
  vehicle: Pick<Vehicle, 'garageId' | 'sellerProfileId' | 'buyerInfo'> | null | undefined,
  options: {
    activeGarageId?: string | null;
    fallbackSettings?: GarageSettings;
    garages?: GarageWorkspace[];
    settingsByGarageId?: Record<string, GarageSettings>;
  }
): { garageId: string; profileId: string } {
  const preferredGarageId = firstNonEmpty(
    vehicle?.garageId,
    options.activeGarageId,
    options.fallbackSettings?.garageId,
    options.garages?.[0]?.id,
    DEFAULT_GARAGE_ID
  );
  const candidateProfileId = firstNonEmpty(
    vehicle?.sellerProfileId,
    vehicle?.buyerInfo?.sellerProfileId
  );

  if (candidateProfileId) {
    const preferredPool = getBusinessPoolForGarage(preferredGarageId, options);
    if (preferredPool.some((p) => p.id === candidateProfileId)) {
      return { garageId: preferredGarageId, profileId: candidateProfileId };
    }
    for (const g of options.garages || []) {
      const pool = getBusinessPoolForGarage(g.id, options);
      if (pool.some((p) => p.id === candidateProfileId)) {
        return { garageId: g.id, profileId: candidateProfileId };
      }
    }
  }

  const fallbackPool = getBusinessPoolForGarage(preferredGarageId, options);
  const defaultProfile = fallbackPool.find((p) => p.isDefault) || fallbackPool[0];
  return {
    garageId: preferredGarageId,
    profileId: defaultProfile?.id || '',
  };
}

export function buildBillingEmitterSnapshot(
  emitter: BillingResolvedEmitter
): BillingEmitterSnapshot {
  const out: BillingEmitterSnapshot = {};
  if (emitter.garageId) out.garageId = emitter.garageId;
  if (emitter.profileId) out.profileId = emitter.profileId;
  if (emitter.name) out.name = emitter.name;
  if (emitter.street) out.street = emitter.street;
  if (emitter.postalCode) out.postalCode = emitter.postalCode;
  if (emitter.city) out.city = emitter.city;
  if (emitter.country) out.country = emitter.country;
  if (emitter.phone) out.phone = emitter.phone;
  if (emitter.email) out.email = emitter.email;
  if (emitter.siret) out.siret = emitter.siret;
  if (emitter.vatNumber) out.vatNumber = emitter.vatNumber;
  if (emitter.tvaMention) out.tvaMention = emitter.tvaMention;
  return out;
}

const AUTO_LABOR_DESIGNATION_RE =
  /^(?:Работы сервиса|Արհեստանոցային աշխատանք|სახელოსნო სამუშაო|Main d[’'](?:œ|oe)uvre atelier)\s*\((T[123])\)$/i;

export function normalizeBillingLineDesignation(designation?: string): string {
  const raw = (designation || '').trim();
  if (!raw) return 'Prestation';
  const match = AUTO_LABOR_DESIGNATION_RE.exec(raw);
  if (match) {
    return `Main d'oeuvre atelier (${match[1].toUpperCase()})`;
  }
  return raw;
}

const CYRILLIC_TO_LATIN: Record<string, string> = {
  А: 'A', а: 'a',
  Б: 'B', б: 'b',
  В: 'V', в: 'v',
  Г: 'G', г: 'g',
  Д: 'D', д: 'd',
  Е: 'E', е: 'e',
  Ё: 'Yo', ё: 'yo',
  Ж: 'Zh', ж: 'zh',
  З: 'Z', з: 'z',
  И: 'I', и: 'i',
  Й: 'Y', й: 'y',
  К: 'K', к: 'k',
  Л: 'L', л: 'l',
  М: 'M', м: 'm',
  Н: 'N', н: 'n',
  О: 'O', о: 'o',
  П: 'P', п: 'p',
  Р: 'R', р: 'r',
  С: 'S', с: 's',
  Т: 'T', т: 't',
  У: 'U', у: 'u',
  Ф: 'F', ф: 'f',
  Х: 'Kh', х: 'kh',
  Ц: 'Ts', ц: 'ts',
  Ч: 'Ch', ч: 'ch',
  Ш: 'Sh', ш: 'sh',
  Щ: 'Shch', щ: 'shch',
  Ъ: '', ъ: '',
  Ы: 'Y', ы: 'y',
  Ь: '', ь: '',
  Э: 'E', э: 'e',
  Ю: 'Yu', ю: 'yu',
  Я: 'Ya', я: 'ya',
};

export function toPdfSafeText(text: string): string {
  const normalized = (text || '')
    .replace(/[\u202f\u00a0]/g, ' ')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .replace(/[—–]/g, '-');
  let out = '';
  for (const ch of normalized) {
    if (ch in CYRILLIC_TO_LATIN) {
      out += CYRILLIC_TO_LATIN[ch];
    } else {
      out += ch;
    }
  }
  return out;
}

export function resolveDisplayedLaborRateHt(
  billingDoc: Pick<BillingDocument, 'lines' | 'laborHt' | 'appliedLaborRateHt'>
): number | null {
  if (!(Number(billingDoc.laborHt) > 0)) return null;

  const uniqueRates = new Set<number>();
  for (const line of billingDoc.lines || []) {
    if (line.type !== 'labor') continue;
    const rawQty = parseBillingDecimal(line.qty);
    const qty =
      rawQty === 0 && line.hours !== undefined && line.hours !== null
        ? parseBillingDecimal(line.hours)
        : rawQty;
    const unitRate = roundToTwo(parseBillingDecimal(line.unitPriceHt));
    if (qty > 0 && unitRate > 0) {
      uniqueRates.add(unitRate);
    }
  }

  if (uniqueRates.size === 1) {
    return Array.from(uniqueRates)[0];
  }
  if (uniqueRates.size > 1) {
    return null;
  }

  const fallback = roundToTwo(parseBillingDecimal(billingDoc.appliedLaborRateHt));
  return fallback > 0 ? fallback : null;
}

export function formatBillingNumber(value: number, decimals: number = 2): string {
  const safe = Number.isFinite(Number(value)) ? Number(value) : 0;
  return safe.toFixed(decimals).replace('.', ',');
}

export function formatBillingLaborTotalLabel(
  billingDoc: Pick<BillingDocument, 'lines' | 'laborHt' | 'appliedLaborRateHt'>
): string {
  const rate = resolveDisplayedLaborRateHt(billingDoc);
  if (rate === null) return 'Total MO HT';
  const formatted = Number.isInteger(rate)
    ? String(rate)
    : formatBillingNumber(rate, 2).replace(/0+$/, '').replace(/,$/, '');
  return `Total MO HT (${formatted}€/h)`;
}

