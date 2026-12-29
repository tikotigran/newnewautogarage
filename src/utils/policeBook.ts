import {
  AppUserProfileType,
  Client,
  Purchase,
  PurchasePaymentMethod,
  Supplier,
  SupplierIdentityDocType,
  Vehicle,
  VehiclePurchaseBasis,
} from '../types/garage';
import {
  formatBuyerIdentitySummaryFromBuyerOrClient,
  formatClientDisplayName,
  formatClientFullAddress,
  resolveClientForBuyerInfo,
} from './clients';
import { Language, pickLocalized } from './i18nUtils';
import { getPaymentMethodLabel, getSupplierTypeLabel, inferSupplierMode } from './suppliers';
import { formatBuyerFullAddress, resolveVehiclePurchaseStatus } from './vehicleFormUtils';

export type PoliceBookOperationType = 'purchase' | 'consignment';

export type PoliceBookStatusFilter = 'all' | 'incomplete' | 'in_stock' | 'sold';

export type PoliceBookFixTarget = 'vehicle' | 'supplier' | 'sale';

export interface PoliceBookMissingField {
  key: string;
  label: string;
  target: PoliceBookFixTarget;
}

export interface PoliceBookEntry {
  orderNumber: number | null;
  vehicle: Vehicle;
  purchaseBasis: VehiclePurchaseBasis;
  supplier: Supplier | null;
  client: Client | null;
  linkedPurchase: Purchase | null;
  operationType: PoliceBookOperationType;
  operationLabel: string;
  operationLabelFr: string;
  entryDate: string;
  entryYear: string;
  // Vehicle designation
  vehicleDesignation: string;
  registrationNumber: string;
  vin: string;
  firstRegistrationDate: string;
  mileage: number;
  // Seller (Entrée)
  sellerMode: 'individual' | 'professional' | 'unknown';
  sellerDisplayName: string;
  sellerProfessionOrQuality: string;
  sellerSiretOrVat: string;
  sellerRepresentative: string;
  sellerAddressFull: string;
  sellerIdentityDocSummary: string;
  sellerIdentityDocTypeLabel: string;
  sellerIdentityDocNumber: string;
  sellerIdentityDocIssueDate: string;
  sellerIdentityDocIssuer: string;
  // Purchase financial
  purchasePrice: number;
  purchasePaymentMethod?: PurchasePaymentMethod;
  purchasePaymentLabel: string;
  purchasePaymentLabelFr: string;
  // Exit / Buyer (Sortie)
  isSold: boolean;
  saleDate: string;
  buyerName: string;
  buyerIsCompany: boolean;
  buyerSiret: string;
  buyerAddress: string;
  buyerIdentitySummary: string;
  salePrice: number | null;
  salePaymentMethod?: PurchasePaymentMethod;
  salePaymentLabel: string;
  salePaymentLabelFr: string;
  // Legal completeness (Art. R321-3)
  isComplete: boolean;
  missingFields: PoliceBookMissingField[];
}

export interface PoliceBookBuildResult {
  entries: PoliceBookEntry[];
  excludedPrivateEntries: PoliceBookEntry[];
  excludedPrivateCount: number;
  completeCount: number;
  incompleteCount: number;
  inStockCount: number;
  soldCount: number;
}

export function resolveVehiclePurchaseBasis(
  vehicle?: Pick<Vehicle, 'purchaseStatus' | 'buyerInfo' | 'purchaseBasis'> | null,
  fallbackProfileType: AppUserProfileType = 'micro_entrepreneur'
): VehiclePurchaseBasis {
  if (!vehicle) return 'company';
  const resolvedPurchaseStatus = resolveVehiclePurchaseStatus(vehicle, fallbackProfileType);
  if (resolvedPurchaseStatus === 'particulier') {
    return 'private';
  }
  if (
    !vehicle.purchaseStatus &&
    !vehicle.buyerInfo?.sellerProfileType &&
    vehicle.purchaseBasis === 'private'
  ) {
    return 'private';
  }
  return 'company';
}

export function getIdentityDocTypeLabel(
  docType?: SupplierIdentityDocType | string | null,
  lang: Language = 'fr'
): string {
  switch (docType) {
    case 'cni':
      return pickLocalized(lang, {
        fr: 'Carte nationale d’identité (CNI)',
        ru: 'Удостоверение личности (CNI)',
        hy: 'Անձնագիր / Ինքնության քարտ (CNI)',
        ka: 'პირადობის მოწმობა (CNI)',
      });
    case 'passport':
      return pickLocalized(lang, {
        fr: 'Passeport',
        ru: 'Паспорт',
        hy: 'Անձնագիր',
        ka: 'პასპორტი',
      });
    case 'driving_license':
      return pickLocalized(lang, {
        fr: 'Permis de conduire',
        ru: 'Водительское удостоверение',
        hy: 'Վարորդական իրավունք',
        ka: 'მართვის მოწმობა',
      });
    case 'residence_permit':
      return pickLocalized(lang, {
        fr: 'Titre de séjour',
        ru: 'Вид на жительство (Titre de séjour)',
        hy: 'Կացության քարտ (Titre de séjour)',
        ka: 'ბინადრობის ნებართვა (Titre de séjour)',
      });
    case 'other':
      return pickLocalized(lang, {
        fr: 'Autre pièce officielle',
        ru: 'Иной официальный документ',
        hy: 'Այլ պաշտոնական փաստաթուղթ',
        ka: 'სხვა ოფიციალური დოკუმენტი',
      });
    default:
      return docType ? String(docType).trim() : '';
  }
}

export function formatSupplierFullAddress(
  supplier?: Pick<Supplier, 'address' | 'postalCode' | 'city' | 'country'> | null
): string {
  if (!supplier) return '';
  const locality = [supplier.postalCode?.trim(), supplier.city?.trim()].filter(Boolean).join(' ');
  const parts = [supplier.address?.trim(), locality, supplier.country?.trim()].filter(Boolean);
  return parts.join(', ');
}

export function formatSupplierDisplayIdentity(
  supplier: Supplier | null,
  vehicle: Vehicle
): string {
  if (!supplier) {
    return (vehicle.supplierName || '').trim();
  }
  const mode = inferSupplierMode(supplier);
  if (mode === 'individual') {
    const civ =
      supplier.civility === 'M' ? 'M.' : supplier.civility === 'Mme' ? 'Mme' : '';
    const last = (supplier.lastName || '').trim().toUpperCase();
    const first = (supplier.firstName || '').trim();
    const personParts = [civ, last, first].filter(Boolean).join(' ').trim();
    return personParts || supplier.name.trim();
  }
  return supplier.name.trim();
}

export function formatSupplierIdentityDocumentSummary(
  supplier: Pick<
    Supplier,
    'identityDocType' | 'identityDocNumber' | 'identityDocIssueDate' | 'identityDocIssuer'
  > | null,
  lang: Language = 'fr'
): string {
  if (!supplier) return '';
  const typeLabel = getIdentityDocTypeLabel(supplier.identityDocType, lang);
  const number = (supplier.identityDocNumber || '').trim();
  const issueDate = (supplier.identityDocIssueDate || '').trim();
  const issuer = (supplier.identityDocIssuer || '').trim();

  const segments: string[] = [];
  if (typeLabel) segments.push(typeLabel);
  if (number) segments.push(`N° ${number}`);
  if (issueDate) {
    segments.push(
      pickLocalized(lang, {
        fr: `délivré le ${issueDate}`,
        ru: `выдан ${issueDate}`,
        hy: `տրված՝ ${issueDate}`,
        ka: `გაცემულია ${issueDate}`,
      })
    );
  }
  if (issuer) {
    segments.push(
      pickLocalized(lang, {
        fr: `par ${issuer}`,
        ru: `кем: ${issuer}`,
        hy: `ում կողմից՝ ${issuer}`,
        ka: `გამცემი: ${issuer}`,
      })
    );
  }
  return segments.join(' — ');
}

export function resolveLinkedVehiclePurchase(
  vehicle: Vehicle,
  purchases: readonly Purchase[]
): Purchase | null {
  const candidates = purchases.filter(
    (p) => p.vehicleId === vehicle.id && p.category === 'vehicle'
  );
  if (candidates.length === 0) {
    const anyForVehicle = purchases.filter((p) => p.vehicleId === vehicle.id);
    if (anyForVehicle.length === 0) return null;
    return anyForVehicle[0];
  }
  const sorted = [...candidates].sort((a, b) =>
    (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || '')
  );
  return sorted[0];
}

export function resolveLinkedVehicleSupplier(
  vehicle: Vehicle,
  suppliers: readonly Supplier[],
  linkedPurchase: Purchase | null
): Supplier | null {
  if (vehicle.supplierId) {
    const byId = suppliers.find((s) => s.id === vehicle.supplierId);
    if (byId) return byId;
  }
  if (linkedPurchase?.supplierId) {
    const byPurchaseId = suppliers.find((s) => s.id === linkedPurchase.supplierId);
    if (byPurchaseId) return byPurchaseId;
  }
  const rawName = (vehicle.supplierName || linkedPurchase?.supplierName || '').trim().toLowerCase();
  if (rawName) {
    const byName = suppliers.find((s) => s.name.trim().toLowerCase() === rawName);
    if (byName) return byName;
  }
  return null;
}

function compareVehiclesChronologically(a: Vehicle, b: Vehicle): number {
  const dateA = (a.purchaseDate || a.createdAt || '').trim();
  const dateB = (b.purchaseDate || b.createdAt || '').trim();
  const cmpDate = dateA.localeCompare(dateB);
  if (cmpDate !== 0) return cmpDate;
  const createdA = (a.createdAt || '').trim();
  const createdB = (b.createdAt || '').trim();
  const cmpCreated = createdA.localeCompare(createdB);
  if (cmpCreated !== 0) return cmpCreated;
  return a.id.localeCompare(b.id);
}

function buildSinglePoliceBookEntry(params: {
  vehicle: Vehicle;
  orderNumber: number | null;
  suppliers: readonly Supplier[];
  purchases: readonly Purchase[];
  clients: readonly Client[];
  profileType: AppUserProfileType;
  lang: Language;
}): PoliceBookEntry {
  const { vehicle, orderNumber, suppliers, purchases, clients, profileType, lang } = params;
  const purchaseBasis = resolveVehiclePurchaseBasis(vehicle, profileType);
  const linkedPurchase = resolveLinkedVehiclePurchase(vehicle, purchases);
  const supplier = resolveLinkedVehicleSupplier(vehicle, suppliers, linkedPurchase);

  const operationType: PoliceBookOperationType = supplier?.isConsignor ? 'consignment' : 'purchase';
  const operationLabel =
    operationType === 'consignment'
      ? pickLocalized(lang, {
          fr: 'Dépôt-vente',
          ru: 'Комиссия (Dépôt-vente)',
          hy: 'Կոմիսիա (Dépôt-vente)',
          ka: 'კომისია (Dépôt-vente)',
        })
      : pickLocalized(lang, {
          fr: 'Achat',
          ru: 'Покупка (Achat)',
          hy: 'Գնում (Achat)',
          ka: 'შესყიდვა (Achat)',
        });
  const operationLabelFr = operationType === 'consignment' ? 'Dépôt-vente' : 'Achat';

  const entryDate = (vehicle.purchaseDate || linkedPurchase?.date || '').trim();
  const entryYear = /^\d{4}/.test(entryDate) ? entryDate.slice(0, 4) : '';

  const vehicleDesignation = [
    vehicle.make?.trim(),
    (vehicle.commercialDesignation || vehicle.model || '').trim(),
  ]
    .filter(Boolean)
    .join(' ');
  const registrationNumber = (vehicle.registrationNumber || '').trim().toUpperCase();
  const vin = (vehicle.vin || '').trim().toUpperCase();
  const firstRegistrationDate = (vehicle.firstRegistrationDate || '').trim();
  const mileage = Math.max(0, Number(vehicle.mileage) || 0);

  const sellerMode: 'individual' | 'professional' | 'unknown' = supplier
    ? inferSupplierMode(supplier)
    : linkedPurchase?.supplierType === 'private_seller'
    ? 'individual'
    : linkedPurchase?.supplierType
    ? 'professional'
    : 'unknown';

  const sellerDisplayName = formatSupplierDisplayIdentity(supplier, vehicle);
  const sellerProfessionOrQuality = (supplier?.professionOrQuality || '').trim();
  const sellerSiretOrVat = [supplier?.siret?.trim(), supplier?.vatNumber?.trim()]
    .filter(Boolean)
    .join(' / ');
  const repName = [supplier?.repFirstName?.trim(), supplier?.repLastName?.trim()]
    .filter(Boolean)
    .join(' ');
  const sellerRepresentative = [repName, supplier?.repAddress?.trim()].filter(Boolean).join(' — ');
  const sellerAddressFull = formatSupplierFullAddress(supplier);
  const sellerIdentityDocTypeLabel = getIdentityDocTypeLabel(supplier?.identityDocType, lang);
  const sellerIdentityDocNumber = (supplier?.identityDocNumber || '').trim();
  const sellerIdentityDocIssueDate = (supplier?.identityDocIssueDate || '').trim();
  const sellerIdentityDocIssuer = (supplier?.identityDocIssuer || '').trim();
  const sellerIdentityDocSummary = formatSupplierIdentityDocumentSummary(supplier, lang);

  const purchasePrice = Number.isFinite(Number(vehicle.purchasePrice))
    ? Number(vehicle.purchasePrice)
    : 0;
  const purchasePaymentMethod =
    vehicle.purchasePaymentMethod || linkedPurchase?.paymentMethod || undefined;
  const purchasePaymentLabel = purchasePaymentMethod
    ? getPaymentMethodLabel(purchasePaymentMethod, lang)
    : '';
  const purchasePaymentLabelFr = purchasePaymentMethod
    ? getPaymentMethodLabel(purchasePaymentMethod, 'fr')
    : '';

  const isSold = vehicle.status === 'sold' && Boolean(vehicle.buyerInfo);
  const buyer = isSold ? vehicle.buyerInfo : undefined;
  const linkedClient = isSold ? resolveClientForBuyerInfo(vehicle, clients) : null;
  const saleDate = (buyer?.saleDate || '').trim();
  const buyerName = (
    buyer?.fullName ||
    (linkedClient ? formatClientDisplayName(linkedClient) : '')
  ).trim();
  const buyerIsCompany = Boolean(
    buyer?.isCompany ?? (linkedClient ? linkedClient.type === 'company' : false)
  );
  const buyerSiret = buyerIsCompany
    ? (buyer?.siret || linkedClient?.siret || '').trim()
    : '';
  const rawBuyerAddress = buyer
    ? (
        buyer.address ||
        formatBuyerFullAddress({
          streetNumber: buyer.streetNumber,
          streetExtension: buyer.streetExtension,
          streetType: buyer.streetType,
          streetName: buyer.streetName,
          postalCode: buyer.postalCode,
          city: buyer.city,
        })
      ).trim()
    : '';
  const buyerAddress = rawBuyerAddress || (linkedClient ? formatClientFullAddress(linkedClient) : '');
  const resolvedIdFields = formatBuyerIdentitySummaryFromBuyerOrClient(buyer, linkedClient);
  const buyerIdentitySummary = isSold
    ? [
        getIdentityDocTypeLabel(resolvedIdFields.docType, lang),
        resolvedIdFields.docNumber ? `N° ${resolvedIdFields.docNumber}` : '',
        resolvedIdFields.docIssueDate || '',
        resolvedIdFields.docIssuer || '',
      ]
        .filter(Boolean)
        .join(' — ')
    : '';
  const salePrice =
    isSold && buyer && typeof buyer.salePrice === 'number' && !Number.isNaN(buyer.salePrice)
      ? buyer.salePrice
      : null;
  const salePaymentMethod = isSold ? buyer?.paymentMethod : undefined;
  const salePaymentLabel = salePaymentMethod
    ? getPaymentMethodLabel(salePaymentMethod, lang)
    : '';
  const salePaymentLabelFr = salePaymentMethod
    ? getPaymentMethodLabel(salePaymentMethod, 'fr')
    : '';

  // Art. R321-3 legal completeness verification (only meaningful for commercial vehicles,
  // computed cleanly on all entries for clarity).
  const missingFields: PoliceBookMissingField[] = [];

  if (!entryDate) {
    missingFields.push({
      key: 'purchaseDate',
      target: 'vehicle',
      label: pickLocalized(lang, {
        fr: "Date d'entrée (achat)",
        ru: 'Дата поступления (покупки)',
        hy: 'Մուտքի (գնման) ամսաթիվ',
        ka: 'შემოსვლის (შესყიდვის) თარიღი',
      }),
    });
  }
  if (!vehicle.make?.trim() || !(vehicle.commercialDesignation || vehicle.model)?.trim()) {
    missingFields.push({
      key: 'makeModel',
      target: 'vehicle',
      label: pickLocalized(lang, {
        fr: 'Marque et modèle',
        ru: 'Марка и модель',
        hy: 'Մակնիշ և մոդել',
        ka: 'მარკა და მოდელი',
      }),
    });
  }
  if (!registrationNumber) {
    missingFields.push({
      key: 'registrationNumber',
      target: 'vehicle',
      label: pickLocalized(lang, {
        fr: "Numéro d'immatriculation",
        ru: 'Госномер',
        hy: 'Պետհամարանիշ',
        ka: 'სახელმწიფო ნომერი',
      }),
    });
  }
  if (!vin) {
    missingFields.push({
      key: 'vin',
      target: 'vehicle',
      label: 'VIN (E)',
    });
  }
  if (
    vehicle.purchasePrice === undefined ||
    vehicle.purchasePrice === null ||
    Number.isNaN(Number(vehicle.purchasePrice)) ||
    Number(vehicle.purchasePrice) < 0
  ) {
    missingFields.push({
      key: 'purchasePrice',
      target: 'vehicle',
      label: pickLocalized(lang, {
        fr: "Prix d'achat",
        ru: 'Цена покупки',
        hy: 'Գնման գին',
        ka: 'შესყიდვის ფასი',
      }),
    });
  }
  if (!purchasePaymentMethod) {
    missingFields.push({
      key: 'purchasePaymentMethod',
      target: 'vehicle',
      label: pickLocalized(lang, {
        fr: 'Mode de règlement (achat)',
        ru: 'Способ оплаты (покупка)',
        hy: 'Վճարման եղանակ (գնում)',
        ka: 'გადახდის მეთოდი (შესყიდვა)',
      }),
    });
  }

  // Seller checks (Art. R321-3)
  if (!sellerDisplayName) {
    missingFields.push({
      key: 'sellerName',
      target: 'supplier',
      label: pickLocalized(lang, {
        fr: 'Identité / raison sociale du vendeur',
        ru: 'ФИО / название продавца',
        hy: 'Վաճառողի անուն / կազմակերպություն',
        ka: 'გამყიდველის სახელი / კომპანია',
      }),
    });
  }
  if (!sellerAddressFull) {
    missingFields.push({
      key: 'sellerAddress',
      target: 'supplier',
      label: pickLocalized(lang, {
        fr: 'Adresse complète du vendeur',
        ru: 'Полный адрес продавца',
        hy: 'Վաճառողի ամբողջական հասցե',
        ka: 'გამყიდველის სრული მისამართი',
      }),
    });
  }

  if (sellerMode === 'individual') {
    if (!supplier?.identityDocType) {
      missingFields.push({
        key: 'sellerIdentityDocType',
        target: 'supplier',
        label: pickLocalized(lang, {
          fr: 'Nature de la pièce d’identité du vendeur',
          ru: 'Тип документа продавца (CNI/паспорт)',
          hy: 'Վաճառողի փաստաթղթի տեսակ',
          ka: 'გამყიდველის პირადობის დოკუმენტის ტიპი',
        }),
      });
    }
    if (!sellerIdentityDocNumber) {
      missingFields.push({
        key: 'sellerIdentityDocNumber',
        target: 'supplier',
        label: pickLocalized(lang, {
          fr: 'N° de pièce d’identité du vendeur',
          ru: 'Номер документа продавца',
          hy: 'Վաճառողի փաստաթղթի համար',
          ka: 'გამყიდველის დოკუმენტის ნომერი',
        }),
      });
    }
    if (!sellerIdentityDocIssueDate) {
      missingFields.push({
        key: 'sellerIdentityDocIssueDate',
        target: 'supplier',
        label: pickLocalized(lang, {
          fr: 'Date de délivrance de la pièce d’identité',
          ru: 'Дата выдачи документа продавца',
          hy: 'Փաստաթղթի տրման ամսաթիվ',
          ka: 'დოკუმენტის გაცემის თარიღი',
        }),
      });
    }
    if (!sellerIdentityDocIssuer) {
      missingFields.push({
        key: 'sellerIdentityDocIssuer',
        target: 'supplier',
        label: pickLocalized(lang, {
          fr: 'Autorité de délivrance (Préfecture...)',
          ru: 'Орган выдачи документа продавца',
          hy: 'Տրամադրող մարմին',
          ka: 'დოკუმენტის გამცემი ორგანო',
        }),
      });
    }
  } else if (sellerMode === 'professional') {
    if (!sellerSiretOrVat) {
      missingFields.push({
        key: 'sellerSiretOrVat',
        target: 'supplier',
        label: pickLocalized(lang, {
          fr: 'SIRET ou N° TVA du vendeur pro',
          ru: 'SIRET или НДС продавца-юрлица',
          hy: 'Վաճառող ընկերության SIRET / ԱԱՀ',
          ka: 'გამყიდველი კომპანიის SIRET / დღგ',
        }),
      });
    }
  } else if (!supplier) {
    // No linked supplier record at all: prompt to attach supplier card for full Art. R321-3 details
    missingFields.push({
      key: 'linkedSupplier',
      target: 'supplier',
      label: pickLocalized(lang, {
        fr: 'Fiche fournisseur / vendeur liée',
        ru: 'Привязанная карточка продавца (поставщика)',
        hy: 'Կցված մատակարարի քարտ',
        ka: 'მიბმული გამყიდველის ბარათი',
      }),
    });
  }

  // Buyer / Exit checks when sold
  if (isSold) {
    if (!saleDate) {
      missingFields.push({
        key: 'saleDate',
        target: 'sale',
        label: pickLocalized(lang, {
          fr: 'Date de sortie (vente)',
          ru: 'Дата выбытия (продажи)',
          hy: 'Դուրսգրման (վաճառքի) ամսաթիվ',
          ka: 'გასვლის (გაყიდვის) თარიღი',
        }),
      });
    }
    if (!buyerName) {
      missingFields.push({
        key: 'buyerName',
        target: 'sale',
        label: pickLocalized(lang, {
          fr: "Identité de l'acquéreur",
          ru: 'ФИО / название покупателя',
          hy: 'Գնորդի անուն / կազմակերպություն',
          ka: 'მყიდველის სახელი / კომპანია',
        }),
      });
    }
    if (!buyerAddress) {
      missingFields.push({
        key: 'buyerAddress',
        target: 'sale',
        label: pickLocalized(lang, {
          fr: "Adresse de l'acquéreur",
          ru: 'Адрес покупателя',
          hy: 'Գնորդի հասցե',
          ka: 'მყიდველის მისამართი',
        }),
      });
    }
    if (salePrice === null || salePrice < 0) {
      missingFields.push({
        key: 'salePrice',
        target: 'sale',
        label: pickLocalized(lang, {
          fr: 'Prix de vente',
          ru: 'Цена продажи',
          hy: 'Վաճառքի գին',
          ka: 'გაყიდვის ფასი',
        }),
      });
    }
  }

  return {
    orderNumber,
    vehicle,
    purchaseBasis,
    supplier,
    client: linkedClient,
    linkedPurchase,
    operationType,
    operationLabel,
    operationLabelFr,
    entryDate,
    entryYear,
    vehicleDesignation,
    registrationNumber,
    vin,
    firstRegistrationDate,
    mileage,
    sellerMode,
    sellerDisplayName,
    sellerProfessionOrQuality,
    sellerSiretOrVat,
    sellerRepresentative,
    sellerAddressFull,
    sellerIdentityDocSummary,
    sellerIdentityDocTypeLabel,
    sellerIdentityDocNumber,
    sellerIdentityDocIssueDate,
    sellerIdentityDocIssuer,
    purchasePrice,
    purchasePaymentMethod,
    purchasePaymentLabel,
    purchasePaymentLabelFr,
    isSold,
    saleDate,
    buyerName,
    buyerIsCompany,
    buyerSiret,
    buyerAddress,
    buyerIdentitySummary,
    salePrice,
    salePaymentMethod,
    salePaymentLabel,
    salePaymentLabelFr,
    isComplete: missingFields.length === 0,
    missingFields,
  };
}

export function buildPoliceBookEntries(params: {
  vehicles: readonly Vehicle[];
  suppliers: readonly Supplier[];
  purchases: readonly Purchase[];
  clients?: readonly Client[];
  profileType?: AppUserProfileType;
  lang?: Language;
}): PoliceBookBuildResult {
  const {
    vehicles,
    suppliers,
    purchases,
    clients = [],
    profileType = 'micro_entrepreneur',
    lang = 'fr',
  } = params;

  const companyVehicles: Vehicle[] = [];
  const privateVehicles: Vehicle[] = [];

  for (const v of vehicles) {
    if (resolveVehiclePurchaseBasis(v, profileType) === 'private') {
      privateVehicles.push(v);
    } else if (v.excludedFromPoliceBook !== true) {
      companyVehicles.push(v);
    }
  }

  const sortedCompany = [...companyVehicles].sort(compareVehiclesChronologically);
  const sortedPrivate = [...privateVehicles].sort(compareVehiclesChronologically);

  const entries = sortedCompany.map((vehicle, index) =>
    buildSinglePoliceBookEntry({
      vehicle,
      orderNumber: index + 1,
      suppliers,
      purchases,
      clients,
      profileType,
      lang,
    })
  );

  const excludedPrivateEntries = sortedPrivate.map((vehicle) =>
    buildSinglePoliceBookEntry({
      vehicle,
      orderNumber: null,
      suppliers,
      purchases,
      clients,
      profileType,
      lang,
    })
  );

  let completeCount = 0;
  let incompleteCount = 0;
  let inStockCount = 0;
  let soldCount = 0;

  for (const entry of entries) {
    if (entry.isComplete) completeCount += 1;
    else incompleteCount += 1;
    if (entry.isSold) soldCount += 1;
    else inStockCount += 1;
  }

  return {
    entries,
    excludedPrivateEntries,
    excludedPrivateCount: excludedPrivateEntries.length,
    completeCount,
    incompleteCount,
    inStockCount,
    soldCount,
  };
}

export function getPoliceBookAvailableYears(entries: readonly PoliceBookEntry[]): string[] {
  const years = new Set<string>();
  for (const entry of entries) {
    if (entry.entryYear) years.add(entry.entryYear);
  }
  return Array.from(years).sort((a, b) => b.localeCompare(a));
}

export function filterPoliceBookEntries(
  entries: readonly PoliceBookEntry[],
  options: {
    statusFilter: PoliceBookStatusFilter;
    yearFilter: string;
    searchQuery: string;
  }
): PoliceBookEntry[] {
  const { statusFilter, yearFilter, searchQuery } = options;
  const q = searchQuery.trim().toLowerCase();

  return entries.filter((entry) => {
    if (statusFilter === 'incomplete' && entry.isComplete) return false;
    if (statusFilter === 'in_stock' && entry.isSold) return false;
    if (statusFilter === 'sold' && !entry.isSold) return false;

    if (yearFilter && yearFilter !== 'all' && entry.entryYear !== yearFilter) {
      return false;
    }

    if (q) {
      const orderStr = entry.orderNumber !== null ? String(entry.orderNumber) : '';
      const haystack = [
        orderStr,
        `n°${orderStr}`,
        `№${orderStr}`,
        entry.vehicleDesignation,
        entry.registrationNumber,
        entry.vin,
        entry.sellerDisplayName,
        entry.buyerName,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}

export function filterSuppliersForPicker(
  suppliers: readonly Supplier[],
  query: string,
  lang: Language = 'fr'
): Supplier[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...suppliers];
  const compactQ = q.replace(/\s+/g, '');

  return suppliers.filter((s) => {
    const typeLabels = [
      s.type,
      getSupplierTypeLabel(s.type, lang),
      getSupplierTypeLabel(s.type, 'fr'),
      getSupplierTypeLabel(s.type, 'ru'),
    ];
    const siret = (s.siret || '').trim();
    const vat = (s.vatNumber || '').trim();
    const haystack = [
      s.name,
      s.firstName,
      s.lastName,
      s.contactPerson,
      ...typeLabels,
      s.city,
      s.postalCode,
      s.address,
      s.country,
      siret,
      siret.replace(/\s+/g, ''),
      vat,
      vat.replace(/\s+/g, ''),
      s.phone,
      s.email,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return haystack.includes(q) || (compactQ.length >= 3 && haystack.replace(/\s+/g, '').includes(compactQ));
  });
}
