import {
  FrenchTaxConfiguration,
  GeneralExpense,
  Purchase,
  PurchaseCategory,
  PurchaseDocument,
  PurchasePaymentMethod,
  RepairTask,
  Supplier,
  SupplierCivility,
  SupplierMode,
  SupplierType,
  Vehicle,
  VehicleDocument,
} from '../types/garage';
import {
  calculateSaleTaxReport,
  getRealizedSalePrice,
  roundToTwo,
  TaxRegime,
} from './finance';
import { frenchDateToIso } from './frenchCompanyLookup';
import { DEFAULT_GARAGE_ID } from './garageUtils';
import { Language, pickLocalized } from './i18nUtils';

export interface SupplierTypeMeta {
  id: SupplierType;
  labelFr: string;
  labelRu: string;
  labelHy: string;
  labelKa: string;
  isVehicleSource: boolean;
}

export const SUPPLIER_TYPES: SupplierTypeMeta[] = [
  {
    id: 'private_seller',
    labelFr: 'Particuliers',
    labelRu: 'Частные продавцы',
    labelHy: 'Մասնավոր վաճառողներ',
    labelKa: 'კერძო გამყიდველები',
    isVehicleSource: true,
  },
  {
    id: 'dealership',
    labelFr: 'Concessions / Garages',
    labelRu: 'Автосалоны',
    labelHy: 'Ավտոսրահներ',
    labelKa: 'ავტოსალონები',
    isVehicleSource: true,
  },
  {
    id: 'auction',
    labelFr: 'Enchères / Ventes pro',
    labelRu: 'Аукционы',
    labelHy: 'Աճուրդներ',
    labelKa: 'აუქციონები',
    isVehicleSource: true,
  },
  {
    id: 'parts_supplier',
    labelFr: 'Fournisseurs de pièces',
    labelRu: 'Поставщики запчастей',
    labelHy: 'Պահեստամասերի մատակարարներ',
    labelKa: 'სათადარიგო ნაწილების მომწოდებლები',
    isVehicleSource: false,
  },
  {
    id: 'workshop',
    labelFr: 'Ateliers / Mécanique',
    labelRu: 'Автомастерские',
    labelHy: 'Ավտոարհեստանոցներ',
    labelKa: 'ავტოსახელოსნოები',
    isVehicleSource: false,
  },
  {
    id: 'transport_company',
    labelFr: 'Transporteurs / Logistique',
    labelRu: 'Транспортные компании',
    labelHy: 'Տրանսպորտային ընկերություններ',
    labelKa: 'სატრანსპორტო კომპანიები',
    isVehicleSource: false,
  },
];

export const PAYMENT_METHODS: {
  id: PurchasePaymentMethod;
  labelFr: string;
  labelRu: string;
  labelHy: string;
  labelKa: string;
}[] = [
  {
    id: 'bank_transfer',
    labelFr: 'Virement bancaire',
    labelRu: 'Банковский перевод',
    labelHy: 'Բանկային փոխանցում',
    labelKa: 'საბანკო გადარიცხვა',
  },
  {
    id: 'card',
    labelFr: 'Carte bancaire',
    labelRu: 'Банковская карта',
    labelHy: 'Բանկային քարտ',
    labelKa: 'საბანკო ბარათი',
  },
  {
    id: 'cash',
    labelFr: 'Espèces',
    labelRu: 'Наличные',
    labelHy: 'Կանխիկ',
    labelKa: 'ნაღდი ფული',
  },
  {
    id: 'check',
    labelFr: 'Chèque',
    labelRu: 'Чек',
    labelHy: 'Չեկ',
    labelKa: 'ჩეკი',
  },
  {
    id: 'financing',
    labelFr: 'Financement / Crédit',
    labelRu: 'Кредит / Лизинг',
    labelHy: 'Վարկ / Լիզինգ',
    labelKa: 'კრედიტი / ლიზინგი',
  },
  {
    id: 'other',
    labelFr: 'Autre',
    labelRu: 'Другое',
    labelHy: 'Այլ',
    labelKa: 'სხვა',
  },
];

export const PURCHASE_CATEGORIES: {
  id: PurchaseCategory;
  labelFr: string;
  labelRu: string;
  labelHy: string;
  labelKa: string;
}[] = [
  {
    id: 'vehicle',
    labelFr: 'Achat véhicule',
    labelRu: 'Покупка автомобиля',
    labelHy: 'Ավտոմեքենայի գնում',
    labelKa: 'ავტომობილის შესყიდვა',
  },
  {
    id: 'parts',
    labelFr: 'Pièces détachées',
    labelRu: 'Запчасти',
    labelHy: 'Պահեստամասեր',
    labelKa: 'სათადარიგო ნაწილები',
  },
  {
    id: 'repair',
    labelFr: 'Prestation atelier',
    labelRu: 'Услуги автомастерской',
    labelHy: 'Արհեստանոցի ծառայություններ',
    labelKa: 'ავტოსახელოსნოს მომსახურება',
  },
  {
    id: 'transport',
    labelFr: 'Transport / Convoyage',
    labelRu: 'Доставка / Эвакуатор',
    labelHy: 'Առաքում / Էվակուատոր',
    labelKa: 'ტრანსპორტირება / ევაკუატორი',
  },
  {
    id: 'other',
    labelFr: 'Autre achat',
    labelRu: 'Прочая закупка',
    labelHy: 'Այլ գնում',
    labelKa: 'სხვა შესყიდვა',
  },
];

export const OPERATIONAL_PURCHASE_CATEGORIES = PURCHASE_CATEGORIES.filter(
  (c) => c.id !== 'vehicle'
);

export function normalizeOperationalPurchaseCategory(
  category?: PurchaseCategory | null
): PurchaseCategory {
  if (!category) return 'parts';
  if (category === 'vehicle') return 'other';
  return OPERATIONAL_PURCHASE_CATEGORIES.some((c) => c.id === category) ? category : 'parts';
}

export function getSupplierTypeLabel(type: SupplierType, lang: Language): string {
  const found = SUPPLIER_TYPES.find((t) => t.id === type);
  if (!found) return type;
  return pickLocalized(lang, {
    fr: found.labelFr,
    ru: found.labelRu,
    hy: found.labelHy,
    ka: found.labelKa,
  });
}

export function getPaymentMethodLabel(method: PurchasePaymentMethod, lang: Language): string {
  const found = PAYMENT_METHODS.find((m) => m.id === method);
  if (!found) return method;
  return pickLocalized(lang, {
    fr: found.labelFr,
    ru: found.labelRu,
    hy: found.labelHy,
    ka: found.labelKa,
  });
}

export function getPurchaseCategoryLabel(category: PurchaseCategory, lang: Language): string {
  const found = PURCHASE_CATEGORIES.find((c) => c.id === category);
  if (!found) return category;
  return pickLocalized(lang, {
    fr: found.labelFr,
    ru: found.labelRu,
    hy: found.labelHy,
    ka: found.labelKa,
  });
}

export function inferSupplierMode(
  supplier: Pick<Supplier, 'supplierMode' | 'type'>
): SupplierMode {
  if (supplier.supplierMode === 'individual' || supplier.supplierMode === 'professional') {
    return supplier.supplierMode;
  }
  return supplier.type === 'private_seller' ? 'individual' : 'professional';
}

export function filterSuppliersByGarage(
  suppliers: Supplier[],
  activeGarageId: string | null
): Supplier[] {
  if (!activeGarageId) return suppliers;
  return suppliers.filter((s) =>
    s.garageId ? s.garageId === activeGarageId : activeGarageId === DEFAULT_GARAGE_ID
  );
}

export function filterPurchasesByGarage(
  purchases: Purchase[],
  activeGarageId: string | null
): Purchase[] {
  if (!activeGarageId) return purchases;
  return purchases.filter((p) =>
    p.garageId ? p.garageId === activeGarageId : activeGarageId === DEFAULT_GARAGE_ID
  );
}

export function validateSupplierInput(input: {
  name: string;
  type: SupplierType;
  supplierMode?: SupplierMode;
  civility?: SupplierCivility;
  firstName?: string;
  lastName?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  city?: string;
  postalCode?: string;
  address?: string;
  siret?: string;
  notes?: string;
  identityDocIssueDateRaw?: string;
  requireFullFormFields?: boolean;
}): string[] {
  const errors: string[] = [];
  const mode = input.supplierMode || (input.type === 'private_seller' ? 'individual' : 'professional');

  if (input.requireFullFormFields && mode === 'individual') {
    if (input.civility !== 'M' && input.civility !== 'Mme') {
      errors.push('civility_required');
    }
    if (!input.lastName?.trim()) {
      errors.push('lastname_required');
    }
    if (!input.firstName?.trim()) {
      errors.push('firstname_required');
    }
  }

  const name = input.name.trim();
  if (!name) {
    errors.push('name_required');
  } else if (name.length > 120) {
    errors.push('name_too_long');
  }
  if (!SUPPLIER_TYPES.some((t) => t.id === input.type)) {
    errors.push('invalid_type');
  }
  if (input.requireFullFormFields) {
    if (!input.address?.trim()) errors.push('address_required');
    if (!input.postalCode?.trim()) errors.push('postal_code_required');
    if (!input.city?.trim()) errors.push('city_required');
  }
  if (input.identityDocIssueDateRaw && input.identityDocIssueDateRaw.trim()) {
    if (frenchDateToIso(input.identityDocIssueDateRaw) === null) {
      errors.push('invalid_issue_date');
    }
  }
  if (input.email && input.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    errors.push('invalid_email');
  }
  return errors;
}

export function validatePurchaseInput(input: {
  supplierId: string;
  category: PurchaseCategory;
  description: string;
  amount: number;
  date: string;
  dateRaw?: string;
  paymentMethod: PurchasePaymentMethod;
}): string[] {
  const errors: string[] = [];
  if (!input.supplierId.trim()) errors.push('supplier_required');
  if (!input.description.trim()) errors.push('description_required');
  if (input.description.trim().length > 240) errors.push('description_too_long');
  if (Number.isNaN(Number(input.amount)) || Number(input.amount) < 0) {
    errors.push('invalid_amount');
  }
  if (input.dateRaw !== undefined && input.dateRaw.trim()) {
    if (frenchDateToIso(input.dateRaw) === null) {
      errors.push('invalid_date');
    }
  } else if (!input.date.trim()) {
    errors.push('date_required');
  }
  if (!PAYMENT_METHODS.some((m) => m.id === input.paymentMethod)) {
    errors.push('invalid_payment_method');
  }
  if (!PURCHASE_CATEGORIES.some((c) => c.id === input.category)) {
    errors.push('invalid_category');
  }
  return errors;
}

export interface SupplierSummary {
  supplier: Supplier;
  purchasesCount: number;
  totalSpent: number;
  lastPurchaseDate: string | null;
  linkedVehicleIds: string[];
  soldVehiclesCount: number;
  realizedNetProfit: number;
  realizedInvestedOnSold: number;
  roiPercent: number | null;
  deals: Purchase[];
}

export interface ChannelProfitabilityRow {
  type: SupplierType;
  labelFr: string;
  labelRu: string;
  labelHy: string;
  labelKa: string;
  isVehicleSource: boolean;
  suppliersCount: number;
  purchasesCount: number;
  vehiclePurchasesCount: number;
  totalSpent: number;
  linkedVehiclesCount: number;
  soldVehiclesCount: number;
  realizedRevenue: number;
  realizedGrossProfit: number;
  realizedNetProfit: number;
  averageNetProfitPerCar: number | null;
  roiPercent: number | null;
}

export interface ChannelAnalyticsResult {
  channels: ChannelProfitabilityRow[];
  bestVehicleChannel: ChannelProfitabilityRow | null;
  totalPurchasesCount: number;
  totalPurchasesSpend: number;
  totalVehiclesSourced: number;
}

function getVehicleProfitForReport(
  v: Vehicle,
  taxRegime: TaxRegime,
  taxRatePercent?: number,
  frenchTaxConfig?: FrenchTaxConfiguration
) {
  const salePrice = getRealizedSalePrice(v);
  const purchasePrice = Number(v.purchasePrice) || 0;
  const repairCostTotal = Number(v.repairCostTotal) || 0;
  const generalExpensesTotal = Number(v.generalExpensesTotal) || 0;
  const totalInvested = roundToTwo(purchasePrice + repairCostTotal + generalExpensesTotal);
  if (salePrice <= 0) {
    return {
      isSold: false,
      revenue: 0,
      grossProfit: 0,
      netProfit: 0,
      totalInvested,
    };
  }
  const report = calculateSaleTaxReport({
    salePrice,
    purchasePrice,
    repairCostTotal,
    generalExpensesTotal,
    taxRegime,
    taxRatePercent,
    frenchTaxConfig,
    vatRegime: v.buyerInfo?.vatRegime,
    vatRatePercent: v.buyerInfo?.vatRatePercent,
    taxSnapshot: v.buyerInfo?.taxSnapshot,
  });
  return {
    isSold: true,
    revenue: report.salePrice,
    grossProfit: report.grossMargin,
    netProfit: report.netProfitAfterTax,
    totalInvested,
  };
}

export function computeSupplierSummaries(params: {
  suppliers: Supplier[];
  purchases: Purchase[];
  vehicles: Vehicle[];
  taxRegime?: TaxRegime;
  taxRatePercent?: number;
  frenchTaxConfig?: FrenchTaxConfiguration;
}): SupplierSummary[] {
  const {
    suppliers,
    purchases,
    vehicles,
    taxRegime = 'micro',
    taxRatePercent,
    frenchTaxConfig,
  } = params;
  const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));

  return suppliers
    .map((supplier) => {
      const deals = purchases
        .filter((p) => p.supplierId === supplier.id)
        .sort((a, b) => (b.date || b.createdAt).localeCompare(a.date || a.createdAt));

      const totalSpent = roundToTwo(
        deals.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
      );
      const lastPurchaseDate = deals[0]?.date || null;

      const linkedVehicleIdSet = new Set<string>();
      for (const d of deals) {
        if (d.vehicleId && (d.category === 'vehicle' || vehicleMap.has(d.vehicleId))) {
          linkedVehicleIdSet.add(d.vehicleId);
        }
      }
      for (const v of vehicles) {
        if (v.supplierId === supplier.id) {
          linkedVehicleIdSet.add(v.id);
        }
      }

      // Focus realized profit ROI on vehicles sourced from this supplier (legacy 'vehicle' purchase or direct vehicle.supplierId)
      const sourcedVehicleIdSet = new Set<string>();
      for (const d of deals) {
        if (d.vehicleId && d.category === 'vehicle') {
          sourcedVehicleIdSet.add(d.vehicleId);
        }
      }
      for (const v of vehicles) {
        if (v.supplierId === supplier.id) {
          sourcedVehicleIdSet.add(v.id);
        }
      }

      let soldVehiclesCount = 0;
      let realizedNetProfit = 0;
      let realizedInvestedOnSold = 0;

      for (const vId of sourcedVehicleIdSet) {
        const veh = vehicleMap.get(vId);
        if (!veh) continue;
        const prof = getVehicleProfitForReport(veh, taxRegime, taxRatePercent, frenchTaxConfig);
        if (prof.isSold) {
          soldVehiclesCount += 1;
          realizedNetProfit = roundToTwo(realizedNetProfit + prof.netProfit);
          realizedInvestedOnSold = roundToTwo(realizedInvestedOnSold + prof.totalInvested);
        }
      }

      const roiPercent =
        soldVehiclesCount > 0 && realizedInvestedOnSold > 0
          ? roundToTwo((realizedNetProfit / realizedInvestedOnSold) * 100)
          : null;

      return {
        supplier,
        purchasesCount: deals.length,
        totalSpent,
        lastPurchaseDate,
        linkedVehicleIds: Array.from(linkedVehicleIdSet),
        soldVehiclesCount,
        realizedNetProfit,
        realizedInvestedOnSold,
        roiPercent,
        deals,
      };
    })
    .sort((a, b) => b.totalSpent - a.totalSpent);
}

export function computeChannelProfitability(params: {
  suppliers: Supplier[];
  purchases: Purchase[];
  vehicles: Vehicle[];
  taxRegime?: TaxRegime;
  taxRatePercent?: number;
  frenchTaxConfig?: FrenchTaxConfiguration;
}): ChannelAnalyticsResult {
  const {
    suppliers,
    purchases,
    vehicles,
    taxRegime = 'micro',
    taxRatePercent,
    frenchTaxConfig,
  } = params;
  const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));
  const supplierMap = new Map(suppliers.map((s) => [s.id, s]));

  const channels: ChannelProfitabilityRow[] = SUPPLIER_TYPES.map((meta) => {
    const channelSuppliers = suppliers.filter((s) => s.type === meta.id);
    const channelPurchases = purchases.filter((p) => {
      const effectiveType = supplierMap.get(p.supplierId)?.type || p.supplierType;
      return effectiveType === meta.id;
    });

    const totalSpent = roundToTwo(
      channelPurchases.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
    );

    const vehiclePurchases = channelPurchases.filter((p) => p.category === 'vehicle');
    const sourcedVehicleIds = new Set<string>();
    for (const vp of vehiclePurchases) {
      if (vp.vehicleId) sourcedVehicleIds.add(vp.vehicleId);
    }
    for (const v of vehicles) {
      if (v.supplierId && supplierMap.get(v.supplierId)?.type === meta.id) {
        sourcedVehicleIds.add(v.id);
      }
    }

    let soldVehiclesCount = 0;
    let realizedRevenue = 0;
    let realizedGrossProfit = 0;
    let realizedNetProfit = 0;
    let totalSoldInvested = 0;

    for (const vId of sourcedVehicleIds) {
      const veh = vehicleMap.get(vId);
      if (!veh) continue;
      const prof = getVehicleProfitForReport(veh, taxRegime, taxRatePercent, frenchTaxConfig);
      if (prof.isSold) {
        soldVehiclesCount += 1;
        realizedRevenue = roundToTwo(realizedRevenue + prof.revenue);
        realizedGrossProfit = roundToTwo(realizedGrossProfit + prof.grossProfit);
        realizedNetProfit = roundToTwo(realizedNetProfit + prof.netProfit);
        totalSoldInvested = roundToTwo(totalSoldInvested + prof.totalInvested);
      }
    }

    const averageNetProfitPerCar =
      soldVehiclesCount > 0 ? roundToTwo(realizedNetProfit / soldVehiclesCount) : null;
    const roiPercent =
      soldVehiclesCount > 0 && totalSoldInvested > 0
        ? roundToTwo((realizedNetProfit / totalSoldInvested) * 100)
        : null;

    return {
      type: meta.id,
      labelFr: meta.labelFr,
      labelRu: meta.labelRu,
      labelHy: meta.labelHy,
      labelKa: meta.labelKa,
      isVehicleSource: meta.isVehicleSource,
      suppliersCount: channelSuppliers.length,
      purchasesCount: channelPurchases.length,
      vehiclePurchasesCount: vehiclePurchases.length,
      totalSpent,
      linkedVehiclesCount: sourcedVehicleIds.size,
      soldVehiclesCount,
      realizedRevenue,
      realizedGrossProfit,
      realizedNetProfit,
      averageNetProfitPerCar,
      roiPercent,
    };
  });

  const soldVehicleChannels = channels
    .filter((c) => c.soldVehiclesCount > 0)
    .sort((a, b) => b.realizedNetProfit - a.realizedNetProfit);

  const totalPurchasesCount = purchases.length;
  const totalPurchasesSpend = roundToTwo(
    purchases.reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
  );
  const totalVehiclesSourced = new Set(
    purchases.filter((p) => p.category === 'vehicle' && p.vehicleId).map((p) => p.vehicleId!)
  ).size;

  return {
    channels,
    bestVehicleChannel: soldVehicleChannels[0] || null,
    totalPurchasesCount,
    totalPurchasesSpend,
    totalVehiclesSourced,
  };
}

export function shouldCreateVehicleForPurchase(
  category: PurchaseCategory,
  vehicleId?: string
): boolean {
  return category === 'vehicle' && !vehicleId?.trim();
}

export function shouldSyncExpenseForPurchase(
  category: PurchaseCategory,
  vehicleId?: string
): boolean {
  return (
    Boolean(vehicleId?.trim()) &&
    (category === 'parts' ||
      category === 'repair' ||
      category === 'transport' ||
      category === 'other')
  );
}

/** @deprecated Use shouldSyncExpenseForPurchase (repairs checklist stays price-free). */
export function shouldSyncRepairForPurchase(
  category: PurchaseCategory,
  vehicleId?: string
): boolean {
  return shouldSyncExpenseForPurchase(category, vehicleId);
}

export function shouldShowVehicleDocumentsForPurchase(
  category: PurchaseCategory,
  vehicleId?: string
): boolean {
  return category === 'vehicle' || Boolean(vehicleId?.trim());
}

export function parseMakeModelFromPurchaseDescription(description: string): {
  make: string;
  model: string;
} {
  const beforeNote = description.split(/[—–|]/)[0]?.trim() || '';
  const cleaned = (beforeNote || description).trim();
  if (!cleaned) {
    return { make: 'Véhicule', model: 'Lot' };
  }
  const tokens = cleaned.split(/\s+/).filter(Boolean);
  const make = tokens[0] || 'Véhicule';
  const rest = tokens.slice(1).join(' ').trim();
  return {
    make: make.slice(0, 80),
    model: (rest || 'Lot').slice(0, 100),
  };
}

export function mapPurchaseDocsToVehicleDocuments(
  docs: PurchaseDocument[] = [],
  invoiceProofName?: string,
  invoiceProofUrl?: string,
  purchaseDate?: string
): VehicleDocument[] {
  const out: VehicleDocument[] = docs.map((d) => ({
    id: d.id,
    name: d.name,
    url: d.url || '#',
    date: d.date || purchaseDate || new Date().toISOString().split('T')[0],
    type: d.kind === 'invoice' ? 'INVOICE' : 'DOC',
  }));
  const cleanInvoiceName = invoiceProofName?.trim();
  if (cleanInvoiceName) {
    const alreadyExists = out.some(
      (docItem) => docItem.name.toLowerCase() === cleanInvoiceName.toLowerCase()
    );
    if (!alreadyExists) {
      out.push({
        id: `inv_${Date.now()}`,
        name: cleanInvoiceName,
        url: invoiceProofUrl || '#',
        date: purchaseDate || new Date().toISOString().split('T')[0],
        type: 'INVOICE',
      });
    }
  }
  return out;
}

export function buildVehiclePayloadFromPurchase(params: {
  userId: string;
  garageId?: string;
  supplier: Pick<Supplier, 'id' | 'name'>;
  description: string;
  amount: number;
  date: string;
  vehicleDocuments?: PurchaseDocument[];
  invoiceProofName?: string;
  invoiceProofUrl?: string;
}): Omit<Vehicle, 'id' | 'createdAt' | 'updatedAt'> {
  const { make, model } = parseMakeModelFromPurchaseDescription(params.description);
  const price = roundToTwo(Math.max(0, Number(params.amount) || 0));
  const cleanDate = params.date?.trim() || new Date().toISOString().split('T')[0];
  const parsedYear = Number(cleanDate.slice(0, 4));
  const year =
    Number.isInteger(parsedYear) && parsedYear >= 1950 && parsedYear <= 2100
      ? parsedYear
      : new Date().getFullYear();

  return {
    userId: params.userId,
    ...(params.garageId ? { garageId: params.garageId } : {}),
    make,
    model,
    trim: '',
    year,
    mileage: 0,
    vin: '',
    purchaseDate: cleanDate,
    purchasePrice: price,
    targetSalePrice: 0,
    supplierId: params.supplier.id,
    supplierName: params.supplier.name,
    status: 'preparation',
    purchaseStatus: 'micro',
    photos: [],
    documents: mapPurchaseDocsToVehicleDocuments(
      params.vehicleDocuments || [],
      params.invoiceProofName,
      params.invoiceProofUrl,
      cleanDate
    ),
    repairCostTotal: 0,
    generalExpensesTotal: 0,
    totalExpenses: 0,
    totalInvested: price,
    netProfit: 0,
    marginPercentage: 0,
  };
}

export function buildSyncedExpenseFromPurchase(params: {
  purchaseId: string;
  garageId?: string;
  supplierName: string;
  category: PurchaseCategory;
  description: string;
  amount: number;
  date: string;
  invoiceNumber?: string;
  invoiceProofUrl?: string;
}): Omit<GeneralExpense, 'id' | 'vehicleId' | 'userId' | 'createdAt' | 'updatedAt'> {
  const amount = roundToTwo(Math.max(0, Number(params.amount) || 0));
  const baseDesc = params.description.trim() || params.supplierName.trim() || 'Fournisseur';
  const invoiceTag = params.invoiceNumber?.trim() ? ` · ${params.invoiceNumber.trim()}` : '';
  const supplierName = params.supplierName.trim();
  const supplierTag =
    supplierName && !baseDesc.toLowerCase().includes(supplierName.toLowerCase())
      ? ` (${supplierName})`
      : '';
  const description = `${baseDesc}${invoiceTag}${supplierTag}`.slice(0, 220);

  const mappedCategory =
    params.category === 'transport'
      ? 'transport'
      : params.category === 'parts' || params.category === 'repair'
      ? 'parts_labor'
      : 'other';

  return {
    ...(params.garageId ? { garageId: params.garageId } : {}),
    category: mappedCategory,
    description,
    amount,
    date: params.date?.trim() || new Date().toISOString().split('T')[0],
    receiptUrl: params.invoiceProofUrl?.trim() || undefined,
    supplierPurchaseId: params.purchaseId,
  };
}

export function buildSyncedRepairTaskFromPurchase(params: {
  purchaseId: string;
  garageId?: string;
  supplierName: string;
  category: PurchaseCategory;
  description: string;
  amount: number;
  date: string;
  invoiceNumber?: string;
  notes?: string;
}): Omit<RepairTask, 'id' | 'vehicleId' | 'userId' | 'createdAt' | 'updatedAt' | 'totalCost'> {
  const amount = roundToTwo(Math.max(0, Number(params.amount) || 0));
  const baseTitle = params.description.trim() || params.supplierName.trim() || 'Fournisseur';
  const invoiceTag = params.invoiceNumber?.trim() ? ` · ${params.invoiceNumber.trim()}` : '';
  const title = `${baseTitle}${invoiceTag}`.slice(0, 160);
  const isParts = params.category === 'parts';

  const noteParts = [
    params.supplierName.trim() ? `Fournisseur: ${params.supplierName.trim()}` : '',
    params.invoiceNumber?.trim() ? `Facture: ${params.invoiceNumber.trim()}` : '',
    params.notes?.trim() || '',
  ].filter(Boolean);

  return {
    ...(params.garageId ? { garageId: params.garageId } : {}),
    title,
    status: 'done',
    partsCost: isParts ? amount : 0,
    laborCost: isParts ? 0 : amount,
    date: params.date?.trim() || new Date().toISOString().split('T')[0],
    categoryPreset: params.category,
    notes: noteParts.length > 0 ? noteParts.join(' | ').slice(0, 400) : undefined,
    supplierPurchaseId: params.purchaseId,
    supplierName: params.supplierName.trim() || undefined,
  };
}

export const IDENTITY_DOC_TYPES: {
  id: 'passport' | 'cni' | 'driving_license' | 'residence_permit' | 'other';
  labelFr: string;
  labelRu: string;
  labelHy: string;
  labelKa: string;
}[] = [
  {
    id: 'passport',
    labelFr: 'Passeport',
    labelRu: 'Паспорт (Passeport)',
    labelHy: 'Անձնագիր',
    labelKa: 'პასპორტი',
  },
  {
    id: 'cni',
    labelFr: "Carte nationale d'identité",
    labelRu: "Удостоверение личности (Carte nationale d'identité)",
    labelHy: 'Նույնականացման քարտ (CNI)',
    labelKa: 'პირადობის მოწმობა (CNI)',
  },
  {
    id: 'driving_license',
    labelFr: 'Permis de conduire',
    labelRu: 'Водительское удостоверение (Permis de conduire)',
    labelHy: 'Վարորդական իրավունք',
    labelKa: 'მართვის მოწმობა',
  },
  {
    id: 'residence_permit',
    labelFr: 'Titre de séjour',
    labelRu: 'Вид на жительство (Titre de séjour)',
    labelHy: 'Կացության քարտ',
    labelKa: 'ბინადრობის ნებართვა',
  },
  {
    id: 'other',
    labelFr: 'Autre justificatif',
    labelRu: 'Другой документ',
    labelHy: 'Այլ փաստաթուղթ',
    labelKa: 'სხვა დოკუმენტი',
  },
];

export function getIdentityDocTypeLabel(docType: string | undefined, lang: Language): string {
  if (!docType) return '—';
  const found = IDENTITY_DOC_TYPES.find((item) => item.id === docType);
  if (!found) return docType;
  return pickLocalized(lang, {
    fr: found.labelFr,
    ru: found.labelRu,
    hy: found.labelHy,
    ka: found.labelKa,
  });
}

export function getSupplierCivilityLabel(
  civility: Supplier['civility'],
  lang: Language
): string {
  if (civility === 'M') {
    return pickLocalized(lang, { fr: 'M.', ru: 'Г-н (M.)', hy: 'Պրն.', ka: 'ბ-ნი' });
  }
  if (civility === 'Mme') {
    return pickLocalized(lang, { fr: 'Mme', ru: 'Г-жа (Mme)', hy: 'Տկն.', ka: 'ქ-ნი' });
  }
  return '';
}

export function getSupplierInitials(
  supplier: Pick<Supplier, 'name' | 'firstName' | 'lastName'>
): string {
  const fn = (supplier.firstName || '').trim();
  const ln = (supplier.lastName || '').trim();
  if (fn && ln) {
    return `${fn[0]}${ln[0]}`.toUpperCase();
  }
  const cleanName = (supplier.name || '').trim();
  if (!cleanName) return 'FR';
  const words = cleanName.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return cleanName.slice(0, 2).toUpperCase();
}

export function hasSupplierIdentityDetails(supplier: Supplier): boolean {
  return Boolean(
    supplier.civility ||
      supplier.lastName?.trim() ||
      supplier.firstName?.trim() ||
      supplier.professionOrQuality?.trim() ||
      supplier.identityDocType?.trim() ||
      supplier.identityDocNumber?.trim() ||
      supplier.identityDocIssueDate?.trim() ||
      supplier.identityDocIssuer?.trim() ||
      supplier.repLastName?.trim() ||
      supplier.repFirstName?.trim() ||
      supplier.repAddress?.trim()
  );
}

export interface SupplierLinkedVehiclesResult {
  vehicles: Vehicle[];
  counts: {
    total: number;
    forSale: number;
    sold: number;
    otherActive: number;
  };
}

export function getSupplierLinkedVehiclesData(params: {
  supplierId: string;
  purchases: Purchase[];
  vehicles: Vehicle[];
}): SupplierLinkedVehiclesResult {
  const { supplierId, purchases, vehicles } = params;
  const linkedIds = new Set<string>();

  for (const p of purchases) {
    if (p.supplierId === supplierId && p.vehicleId) {
      linkedIds.add(p.vehicleId);
    }
  }

  const matched: Vehicle[] = [];
  const seen = new Set<string>();
  for (const v of vehicles) {
    if (v.supplierId === supplierId || linkedIds.has(v.id)) {
      if (!seen.has(v.id)) {
        seen.add(v.id);
        matched.push(v);
      }
    }
  }

  matched.sort((a, b) =>
    (b.purchaseDate || b.createdAt).localeCompare(a.purchaseDate || a.createdAt)
  );

  let forSale = 0;
  let sold = 0;
  let otherActive = 0;
  for (const v of matched) {
    if (v.status === 'sold') {
      sold += 1;
    } else if (v.status === 'for_sale') {
      forSale += 1;
    } else {
      otherActive += 1;
    }
  }

  return {
    vehicles: matched,
    counts: {
      total: matched.length,
      forSale,
      sold,
      otherActive,
    },
  };
}

export function formatSupplierFullAddress(
  supplier?: Pick<Supplier, 'address' | 'postalCode' | 'city' | 'country'> | null
): string {
  if (!supplier) return '';
  const street = (supplier.address || '').trim();
  const locality = [supplier.postalCode?.trim(), supplier.city?.trim()].filter(Boolean).join(' ');
  return [street, locality, supplier.country?.trim()].filter(Boolean).join(', ');
}

export function buildSupplierGoogleMapsUrl(
  supplier?: Pick<Supplier, 'address' | 'postalCode' | 'city' | 'country'> | null
): string {
  if (!supplier) return '';
  const hasLocationDetails = Boolean(
    supplier.address?.trim() || supplier.postalCode?.trim() || supplier.city?.trim()
  );
  if (!hasLocationDetails) return '';
  const query = formatSupplierFullAddress(supplier);
  if (!query) return '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function resolveRetainedSupplierSelection(
  currentSelectedId: string | null,
  summaries: ReadonlyArray<Pick<SupplierSummary, 'supplier'>>
): string | null {
  if (!currentSelectedId) return null;
  return summaries.some((s) => s.supplier.id === currentSelectedId)
    ? currentSelectedId
    : null;
}

export function resolveInitialPurchaseSupplierId(params: {
  initialDraftSupplierId?: string;
  editingSupplierId?: string;
  presetSupplierId?: string;
}): string {
  if (params.initialDraftSupplierId) return params.initialDraftSupplierId;
  if (params.editingSupplierId) return params.editingSupplierId;
  if (params.presetSupplierId) return params.presetSupplierId;
  return '';
}

