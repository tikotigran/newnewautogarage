import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from './firebase';
import {
  BillingCatalogItem,
  BillingCatalogType,
  BillingDocument,
  BillingDocumentLine,
  BillingDocumentStatus,
  BillingDocumentType,
  BillingEmitterSnapshot,
  BillingLaborRateTier,
  Client,
  ClientType,
  PurchasePaymentMethod,
  Vehicle,
} from '../types/garage';
import { generateId } from './garageService';
import { logEntityChange, logUserActivity } from './auditAndBackupService';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';
import {
  buildConvertedFactureDraft,
  computeBillingDocumentTotals,
  computeBillingLineAmounts,
  generateNextBillingNumber,
  parseBillingDecimal,
} from '../utils/billing';

export const LOCAL_BILLING_DOCS_KEY = 'autogarage_billing_docs_store';
export const LOCAL_BILLING_CATALOG_KEY = 'autogarage_billing_catalog_store';

function getLocalList<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

function setLocalList<T>(key: string, data: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
    window.dispatchEvent(new Event('autogarage_billing_updated'));
  } catch (e) {
    console.warn('localStorage billing write error:', e);
  }
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function clampString(val: string | undefined, maxLen: number): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

function sanitizeBillingLines(lines: BillingDocumentLine[]): BillingDocumentLine[] {
  return (lines || []).slice(0, 100).map((line) => {
    const rawQty = parseBillingDecimal(line.qty);
    const qtyVal =
      line.type === 'labor' && rawQty === 0 && line.hours !== undefined && line.hours !== null
        ? parseBillingDecimal(line.hours)
        : rawQty;
    return stripUndefined(
      computeBillingLineAmounts({
        id: line.id || generateId('bln'),
        type: line.type,
        ref: clampString(line.ref, 60),
        designation: (line.designation || '').trim().slice(0, 160),
        qty: qtyVal,
        unitPriceHt: parseBillingDecimal(line.unitPriceHt),
        vatRate: parseBillingDecimal(line.vatRate),
        discountPercent: parseBillingDecimal(line.discountPercent),
        purchaseCostHt: line.purchaseCostHt,
        catalogItemId: clampString(line.catalogItemId, 128),
        laborTier: line.laborTier,
      })
    );
  });
}

export function subscribeBillingDocuments(
  userId: string,
  onData: (docs: BillingDocument[]) => void,
  onError?: (err: unknown) => void
) {
  if (auth.currentUser) {
    const collectionPath = 'billing_documents';
    const q = query(collection(db, collectionPath), where('userId', '==', userId), limit(500));
    return onSnapshot(
      q,
      (snap) => {
        const list: BillingDocument[] = [];
        snap.forEach((docSnap) => {
          list.push({ ...(docSnap.data() as BillingDocument), id: docSnap.id });
        });
        list.sort((a, b) => (b.issueDate || b.createdAt).localeCompare(a.issueDate || a.createdAt));
        onData(list);
      },
      (error) => {
        console.warn('subscribeBillingDocuments error:', error);
        if (onError) {
          onError(error);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      }
    );
  }

  const emitLocal = () => {
    const list = getLocalList<BillingDocument>(LOCAL_BILLING_DOCS_KEY);
    list.sort((a, b) => (b.issueDate || b.createdAt).localeCompare(a.issueDate || a.createdAt));
    onData(list);
  };
  emitLocal();
  window.addEventListener('autogarage_billing_updated', emitLocal);
  return () => window.removeEventListener('autogarage_billing_updated', emitLocal);
}

export function subscribeBillingCatalog(
  userId: string,
  onData: (items: BillingCatalogItem[]) => void,
  onError?: (err: unknown) => void
) {
  if (auth.currentUser) {
    const collectionPath = 'billing_catalog';
    const q = query(collection(db, collectionPath), where('userId', '==', userId), limit(300));
    return onSnapshot(
      q,
      (snap) => {
        const list: BillingCatalogItem[] = [];
        snap.forEach((docSnap) => {
          list.push({ ...(docSnap.data() as BillingCatalogItem), id: docSnap.id });
        });
        list.sort((a, b) => a.name.localeCompare(b.name));
        onData(list);
      },
      (error) => {
        console.warn('subscribeBillingCatalog error:', error);
        if (onError) {
          onError(error);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      }
    );
  }

  const emitLocal = () => {
    const list = getLocalList<BillingCatalogItem>(LOCAL_BILLING_CATALOG_KEY);
    list.sort((a, b) => a.name.localeCompare(b.name));
    onData(list);
  };
  emitLocal();
  window.addEventListener('autogarage_billing_updated', emitLocal);
  return () => window.removeEventListener('autogarage_billing_updated', emitLocal);
}

export interface SaveBillingDocumentInput {
  id?: string;
  userId: string;
  garageId?: string;
  emitterGarageId?: string;
  emitterProfileId?: string;
  emitterSnapshot?: BillingEmitterSnapshot;
  docNumber?: string;
  type: BillingDocumentType;
  status: BillingDocumentStatus;
  issueDate: string;
  dueDate?: string;
  vehicleId?: string;
  vehicleLabel?: string;
  vehicleMake?: string;
  vehicleModel?: string;
  vehiclePlate?: string;
  vehicleVin?: string;
  vehicleMileage?: number;
  clientId?: string;
  clientType: ClientType;
  clientName: string;
  clientLastName?: string;
  clientFirstName?: string;
  clientCompanyName?: string;
  clientSiret?: string;
  clientPhone?: string;
  clientEmail?: string;
  clientAddress?: string;
  clientPostalCode?: string;
  clientCity?: string;
  clientCountry?: string;
  selectedLaborTier?: BillingLaborRateTier;
  appliedLaborRateHt?: number;
  lines: BillingDocumentLine[];
  paymentMethod?: PurchasePaymentMethod | '';
  paymentReference?: string;
  paymentStatus?: 'unpaid' | 'partial' | 'paid';
  notes?: string;
  convertedFromId?: string;
  convertedFromNumber?: string;
  convertedToId?: string;
  convertedToNumber?: string;
  isDemo?: boolean;
  existingDocs?: BillingDocument[];
}

export async function saveBillingDocument(
  input: SaveBillingDocumentInput,
  actorEmail?: string | null
): Promise<BillingDocument> {
  const isUpdate = Boolean(input.id);
  const id = input.id || generateId('bdoc');
  const now = new Date().toISOString();

  const sanitizedLines = sanitizeBillingLines(input.lines || []);
  const totals = computeBillingDocumentTotals(sanitizedLines);

  let resolvedDocNumber = (input.docNumber || '').trim();
  if (
    !resolvedDocNumber ||
    resolvedDocNumber.toLowerCase() === 'brouillon' ||
    resolvedDocNumber.toUpperCase() === 'APERÇU'
  ) {
    resolvedDocNumber = generateNextBillingNumber(
      input.type,
      input.existingDocs || [],
      input.issueDate
    );
  }

  const existingLocal = isUpdate
    ? getLocalList<BillingDocument>(LOCAL_BILLING_DOCS_KEY).find((d) => d.id === id)
    : undefined;

  const cleanEmitterSnapshot = input.emitterSnapshot
    ? stripUndefined({
        garageId: clampString(input.emitterSnapshot.garageId, 128),
        profileId: clampString(input.emitterSnapshot.profileId, 128),
        name: clampString(input.emitterSnapshot.name, 160),
        street: clampString(input.emitterSnapshot.street, 240),
        postalCode: clampString(input.emitterSnapshot.postalCode, 20),
        city: clampString(input.emitterSnapshot.city, 100),
        country: clampString(input.emitterSnapshot.country, 80),
        phone: clampString(input.emitterSnapshot.phone, 40),
        email: clampString(input.emitterSnapshot.email, 160),
        siret: clampString(input.emitterSnapshot.siret, 40),
        vatNumber: clampString(input.emitterSnapshot.vatNumber, 60),
        tvaMention: clampString(input.emitterSnapshot.tvaMention, 200),
      })
    : undefined;

  const safeIssueDate = (input.issueDate || '').trim().slice(0, 30) || now.split('T')[0];
  const safeClientType: ClientType = input.clientType === 'company' ? 'company' : 'individual';
  const safeLaborTier: BillingLaborRateTier | undefined =
    input.selectedLaborTier === 'T1' ||
    input.selectedLaborTier === 'T2' ||
    input.selectedLaborTier === 'T3'
      ? input.selectedLaborTier
      : undefined;
  const safePaymentMethod: PurchasePaymentMethod | '' | undefined =
    input.paymentMethod === undefined
      ? undefined
      : input.paymentMethod === '' ||
          input.paymentMethod === 'bank_transfer' ||
          input.paymentMethod === 'card' ||
          input.paymentMethod === 'cash' ||
          input.paymentMethod === 'check' ||
          input.paymentMethod === 'financing' ||
          input.paymentMethod === 'other'
        ? input.paymentMethod
        : '';
  const safePaymentStatus: 'unpaid' | 'partial' | 'paid' | undefined =
    input.paymentStatus === 'unpaid' ||
    input.paymentStatus === 'partial' ||
    input.paymentStatus === 'paid'
      ? input.paymentStatus
      : undefined;

  const safeUserId =
    auth.currentUser && (!input.userId || input.userId === 'garage_pro_dealer')
      ? auth.currentUser.uid
      : (input.userId || '').trim();

  const docRecord: BillingDocument = stripUndefined({
    id,
    userId: safeUserId,
    garageId: clampString(input.garageId, 128) || DEFAULT_GARAGE_ID,
    emitterGarageId: clampString(input.emitterGarageId, 128),
    emitterProfileId: clampString(input.emitterProfileId, 128),
    emitterSnapshot:
      cleanEmitterSnapshot && Object.keys(cleanEmitterSnapshot).length > 0
        ? cleanEmitterSnapshot
        : undefined,
    docNumber: resolvedDocNumber.slice(0, 40),
    type: input.type,
    status: input.status,
    issueDate: safeIssueDate,
    dueDate: clampString(input.dueDate, 30),
    vehicleId: clampString(input.vehicleId, 128),
    vehicleLabel: clampString(input.vehicleLabel, 160),
    vehicleMake: clampString(input.vehicleMake, 80),
    vehicleModel: clampString(input.vehicleModel, 80),
    vehiclePlate: clampString(input.vehiclePlate, 30),
    vehicleVin: clampString(input.vehicleVin, 40),
    vehicleMileage:
      input.vehicleMileage !== undefined && Number.isFinite(Number(input.vehicleMileage))
        ? Math.max(0, Math.round(Number(input.vehicleMileage)))
        : undefined,
    clientId: clampString(input.clientId, 128),
    clientType: safeClientType,
    clientName: (input.clientName || 'Client').trim().slice(0, 160),
    clientLastName: clampString(input.clientLastName, 80),
    clientFirstName: clampString(input.clientFirstName, 80),
    clientCompanyName: clampString(input.clientCompanyName, 140),
    clientSiret: clampString(input.clientSiret, 30),
    clientPhone: clampString(input.clientPhone, 40),
    clientEmail: clampString(input.clientEmail, 160),
    clientAddress: clampString(input.clientAddress, 240),
    clientPostalCode: clampString(input.clientPostalCode, 20),
    clientCity: clampString(input.clientCity, 100),
    clientCountry: clampString(input.clientCountry, 80),
    selectedLaborTier: safeLaborTier,
    appliedLaborRateHt:
      input.appliedLaborRateHt !== undefined
        ? Math.max(0, Number(input.appliedLaborRateHt) || 0)
        : undefined,
    lines: sanitizedLines,
    partsHt: totals.partsHt,
    laborHt: totals.laborHt,
    forfaitsHt: totals.forfaitsHt,
    sivTotal: totals.sivTotal,
    totalHt: totals.totalHt,
    totalTva: totals.totalTva,
    totalTtc: totals.totalTtc,
    paymentMethod: safePaymentMethod,
    paymentReference: clampString(input.paymentReference, 120),
    paymentStatus: safePaymentStatus,
    notes: clampString(input.notes, 2000),
    convertedFromId: clampString(input.convertedFromId, 128),
    convertedFromNumber: clampString(input.convertedFromNumber, 40),
    convertedToId: clampString(input.convertedToId, 128),
    convertedToNumber: clampString(input.convertedToNumber, 40),
    isDemo: input.isDemo ? true : undefined,
    createdAt: existingLocal?.createdAt || now,
    updatedAt: now,
  });

  if (!auth.currentUser) {
    const list = getLocalList<BillingDocument>(LOCAL_BILLING_DOCS_KEY);
    if (isUpdate && list.some((d) => d.id === id)) {
      setLocalList(
        LOCAL_BILLING_DOCS_KEY,
        list.map((d) => (d.id === id ? { ...d, ...docRecord, createdAt: d.createdAt } : d))
      );
    } else {
      setLocalList(LOCAL_BILLING_DOCS_KEY, [docRecord, ...list]);
    }
  } else {
    try {
      await setDoc(doc(db, 'billing_documents', id), docRecord, { merge: isUpdate });
    } catch (err) {
      handleFirestoreError(
        err,
        isUpdate ? OperationType.UPDATE : OperationType.CREATE,
        `billing_documents/${id}`
      );
    }
  }

  void logUserActivity({
    userId: docRecord.userId,
    garageId: docRecord.garageId,
    actorEmail: actorEmail || undefined,
    action: isUpdate ? 'billing_doc_updated' : 'billing_doc_created',
    entityType: 'billing_document',
    entityId: docRecord.id,
    targetLabel: `${docRecord.docNumber} · ${docRecord.clientName}`,
    details: `${docRecord.type.toUpperCase()} · ${docRecord.totalTtc.toFixed(2)} €`,
  });
  void logEntityChange({
    userId: docRecord.userId,
    garageId: docRecord.garageId,
    actorEmail: actorEmail || undefined,
    operation: isUpdate ? 'update' : 'create',
    entityType: 'billing_document',
    entityId: docRecord.id,
    entityLabel: `${docRecord.docNumber} (${docRecord.clientName})`,
    changes: [
      { field: 'status', oldValue: isUpdate ? existingLocal?.status || '—' : '—', newValue: docRecord.status },
      { field: 'totalTtc', oldValue: isUpdate ? `${existingLocal?.totalTtc ?? 0} €` : '—', newValue: `${docRecord.totalTtc} €` },
    ],
  });

  return docRecord;
}

export async function deleteBillingDocument(docId: string): Promise<void> {
  if (!auth.currentUser) {
    const list = getLocalList<BillingDocument>(LOCAL_BILLING_DOCS_KEY).filter((d) => d.id !== docId);
    setLocalList(LOCAL_BILLING_DOCS_KEY, list);
    return;
  }
  try {
    await deleteDoc(doc(db, 'billing_documents', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `billing_documents/${docId}`);
  }
}

export async function convertBillingDocumentToFacture(
  sourceDoc: BillingDocument,
  existingDocs: BillingDocument[],
  defaultDueDays: number = 30,
  actorEmail?: string | null
): Promise<BillingDocument> {
  const draft = buildConvertedFactureDraft(sourceDoc, existingDocs, defaultDueDays);
  const createdFacture = await saveBillingDocument(
    {
      ...draft,
      existingDocs,
    },
    actorEmail
  );

  // Mark source document as converted
  const now = new Date().toISOString();
  const sourceUpdates = {
    status: 'converted' as const,
    convertedToId: createdFacture.id,
    convertedToNumber: createdFacture.docNumber,
    updatedAt: now,
  };

  if (!auth.currentUser) {
    const list = getLocalList<BillingDocument>(LOCAL_BILLING_DOCS_KEY);
    setLocalList(
      LOCAL_BILLING_DOCS_KEY,
      list.map((d) => (d.id === sourceDoc.id ? { ...d, ...sourceUpdates } : d))
    );
  } else {
    try {
      await updateDoc(doc(db, 'billing_documents', sourceDoc.id), sourceUpdates);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `billing_documents/${sourceDoc.id}`);
    }
  }

  return createdFacture;
}

export interface SaveCatalogItemInput {
  id?: string;
  userId: string;
  garageId?: string;
  type: BillingCatalogType;
  ref?: string;
  name: string;
  purchasePriceHt?: number;
  salePriceHt: number;
  vatRate: number;
  isDemo?: boolean;
}

export async function saveCatalogItem(input: SaveCatalogItemInput): Promise<BillingCatalogItem> {
  const isUpdate = Boolean(input.id);
  const id = input.id || generateId('bcat');
  const now = new Date().toISOString();

  const existingLocal = isUpdate
    ? getLocalList<BillingCatalogItem>(LOCAL_BILLING_CATALOG_KEY).find((c) => c.id === id)
    : undefined;

  const item: BillingCatalogItem = stripUndefined({
    id,
    userId: input.userId,
    garageId: clampString(input.garageId, 128) || DEFAULT_GARAGE_ID,
    type: input.type,
    ref: clampString(input.ref, 60),
    name: input.name.trim().slice(0, 160),
    purchasePriceHt:
      input.purchasePriceHt !== undefined && Number.isFinite(Number(input.purchasePriceHt))
        ? Math.max(0, Number(input.purchasePriceHt))
        : undefined,
    salePriceHt: Math.max(0, Number(input.salePriceHt) || 0),
    vatRate: Math.max(0, Math.min(100, Number(input.vatRate) || 0)),
    isDemo: input.isDemo ? true : undefined,
    createdAt: existingLocal?.createdAt || now,
    updatedAt: now,
  });

  if (!auth.currentUser) {
    const list = getLocalList<BillingCatalogItem>(LOCAL_BILLING_CATALOG_KEY);
    if (isUpdate && list.some((c) => c.id === id)) {
      setLocalList(
        LOCAL_BILLING_CATALOG_KEY,
        list.map((c) => (c.id === id ? { ...c, ...item, createdAt: c.createdAt } : c))
      );
    } else {
      setLocalList(LOCAL_BILLING_CATALOG_KEY, [item, ...list]);
    }
  } else {
    try {
      await setDoc(doc(db, 'billing_catalog', id), item, { merge: isUpdate });
    } catch (err) {
      handleFirestoreError(
        err,
        isUpdate ? OperationType.UPDATE : OperationType.CREATE,
        `billing_catalog/${id}`
      );
    }
  }

  return item;
}

export async function deleteCatalogItem(itemId: string): Promise<void> {
  if (!auth.currentUser) {
    const list = getLocalList<BillingCatalogItem>(LOCAL_BILLING_CATALOG_KEY).filter((c) => c.id !== itemId);
    setLocalList(LOCAL_BILLING_CATALOG_KEY, list);
    return;
  }
  try {
    await deleteDoc(doc(db, 'billing_catalog', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `billing_catalog/${itemId}`);
  }
}

export const DEFAULT_CATALOG_PRESETS: Array<Omit<SaveCatalogItemInput, 'userId' | 'garageId'>> = [
  { type: 'piece', ref: 'LDR-5L', name: 'Liquide de refroidissement', purchasePriceHt: 4.5, salePriceHt: 10, vatRate: 20, isDemo: true },
  { type: 'forfait', ref: 'DIAG-OBD', name: 'Diagnostic électronique complet', purchasePriceHt: 0, salePriceHt: 45, vatRate: 20, isDemo: true },
  { type: 'forfait', ref: 'FOR-VID', name: 'Vidange moteur + Filtre à huile', purchasePriceHt: 32, salePriceHt: 89, vatRate: 20, isDemo: true },
  { type: 'forfait', ref: 'FOR-DEM', name: 'Remplacement démarreur', purchasePriceHt: 65, salePriceHt: 120, vatRate: 20, isDemo: true },
  { type: 'forfait', ref: 'FOR-BOU', name: 'Remplacement bougies de préchauffage', purchasePriceHt: 14, salePriceHt: 30, vatRate: 20, isDemo: true },
  { type: 'forfait', ref: 'FOR-ALT', name: 'Remplacement alternateur', purchasePriceHt: 85, salePriceHt: 150, vatRate: 20, isDemo: true },
  { type: 'piece', ref: 'PLQ-AV', name: 'Jeu de plaquettes de frein avant', purchasePriceHt: 28, salePriceHt: 68, vatRate: 20, isDemo: true },
  { type: 'forfait', ref: 'FOR-RAD', name: 'Remplacement radiateur', purchasePriceHt: 58, salePriceHt: 120, vatRate: 20, isDemo: true },
];

export async function seedDefaultBillingCatalog(
  userId: string,
  garageId: string = DEFAULT_GARAGE_ID
): Promise<BillingCatalogItem[]> {
  const created: BillingCatalogItem[] = [];
  for (const preset of DEFAULT_CATALOG_PRESETS) {
    const item = await saveCatalogItem({
      ...preset,
      userId,
      garageId,
    });
    created.push(item);
  }
  return created;
}

export async function seedDemoBillingData(
  userId: string,
  garageId: string = DEFAULT_GARAGE_ID,
  vehicles: Vehicle[] = [],
  clients: Client[] = []
): Promise<void> {
  await seedDefaultBillingCatalog(userId, garageId);

  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const today = now.toISOString().split('T')[0];
  const day02 = `${yyyy}-${mm}-02`;
  const day03 = `${yyyy}-${mm}-03`;

  const v1 = vehicles[0];
  const v2 = vehicles[1] || vehicles[0];
  const c1 = clients[0];

  const createdDocs: BillingDocument[] = [];

  const d1 = await saveBillingDocument({
    userId,
    garageId,
    docNumber: `${yyyy}0001`,
    type: 'facture',
    status: 'paid',
    issueDate: day02,
    dueDate: today,
    vehicleId: v1?.id,
    vehicleLabel: v1 ? `${v1.make} ${v1.model}` : 'Citroën C4',
    vehicleMake: v1?.make || 'Citroën',
    vehicleModel: v1?.model || 'C4',
    vehiclePlate: v1?.registrationNumber || 'FS-624-VV',
    vehicleVin: v1?.vin || 'VF7NC9HR8CY123456',
    vehicleMileage: v1?.mileage || 84500,
    clientId: c1?.id,
    clientType: c1?.type || 'individual',
    clientName: c1?.name || 'Thomas Beaumont',
    clientPhone: c1?.phone || '06 42 19 88 34',
    clientEmail: c1?.email || 'thomas.beaumont@gmail.com',
    clientAddress: c1?.address || '14 Rue des Lilas',
    clientPostalCode: c1?.postalCode || '69003',
    clientCity: c1?.city || 'Lyon',
    clientCountry: 'France',
    selectedLaborTier: 'T2',
    appliedLaborRateHt: 65,
    lines: [
      computeBillingLineAmounts({
        id: generateId('bln'),
        type: 'piece',
        ref: 'PLQ-AV',
        designation: 'Jeu de plaquettes de frein avant',
        qty: 1,
        unitPriceHt: 68,
        vatRate: 20,
        discountPercent: 0,
        purchaseCostHt: 28,
      }),
      computeBillingLineAmounts({
        id: generateId('bln'),
        type: 'labor',
        ref: 'MO-T2',
        designation: 'Main d’œuvre atelier (T2)',
        qty: 2,
        unitPriceHt: 65,
        vatRate: 20,
        discountPercent: 0,
        laborTier: 'T2',
      }),
      computeBillingLineAmounts({
        id: generateId('bln'),
        type: 'tax_siv',
        ref: 'SIV',
        designation: 'Taxe carte grise / SIV',
        qty: 1,
        unitPriceHt: 164.4,
        vatRate: 0,
        discountPercent: 0,
      }),
    ],
    paymentMethod: 'card',
    paymentReference: 'CB-8842',
    paymentStatus: 'paid',
    notes: 'Révision freinage avant + démarche carte grise.',
    isDemo: true,
    existingDocs: createdDocs,
  });
  createdDocs.push(d1);

  const d2 = await saveBillingDocument({
    userId,
    garageId,
    docNumber: `${yyyy}0002`,
    type: 'devis',
    status: 'sent',
    issueDate: day03,
    vehicleId: v2?.id,
    vehicleLabel: v2 ? `${v2.make} ${v2.model}` : 'Renault Clio V',
    vehicleMake: v2?.make || 'Renault',
    vehicleModel: v2?.model || 'Clio V',
    vehiclePlate: v2?.registrationNumber || 'FW-415-CL',
    vehicleVin: v2?.vin || 'VF1RJA00365891234',
    vehicleMileage: v2?.mileage || 62000,
    clientType: 'company',
    clientName: 'Transport Rhône Express',
    clientCompanyName: 'Transport Rhône Express',
    clientSiret: '84291045200018',
    clientPhone: '04 78 55 12 90',
    clientEmail: 'atelier@rhone-express.fr',
    clientAddress: '28 Avenue Jean Jaurès',
    clientPostalCode: '69007',
    clientCity: 'Lyon',
    clientCountry: 'France',
    selectedLaborTier: 'T1',
    appliedLaborRateHt: 55,
    lines: [
      computeBillingLineAmounts({
        id: generateId('bln'),
        type: 'forfait',
        ref: 'FOR-VID',
        designation: 'Vidange moteur + Filtre à huile',
        qty: 1,
        unitPriceHt: 89,
        vatRate: 20,
        discountPercent: 0,
        purchaseCostHt: 32,
      }),
      computeBillingLineAmounts({
        id: generateId('bln'),
        type: 'forfait',
        ref: 'DIAG-OBD',
        designation: 'Diagnostic électronique complet',
        qty: 1,
        unitPriceHt: 45,
        vatRate: 20,
        discountPercent: 0,
        purchaseCostHt: 0,
      }),
    ],
    notes: 'Devis valable 30 jours.',
    isDemo: true,
    existingDocs: createdDocs,
  });
  createdDocs.push(d2);

  await saveBillingDocument({
    userId,
    garageId,
    docNumber: `${yyyy}0003`,
    type: 'odr',
    status: 'signed',
    issueDate: today,
    vehicleId: v1?.id,
    vehicleLabel: v1 ? `${v1.make} ${v1.model}` : 'Peugeot 208',
    vehicleMake: v1?.make || 'Peugeot',
    vehicleModel: v1?.model || '208',
    vehiclePlate: v1?.registrationNumber || 'GH-208-AB',
    vehicleVin: v1?.vin || 'VF3UPHNK0MT129841',
    vehicleMileage: v1?.mileage || 48500,
    clientType: 'individual',
    clientName: 'Claire Moreau',
    clientPhone: '06 18 44 21 09',
    clientEmail: 'claire.moreau@orange.fr',
    clientAddress: '7 Rue Garibaldi',
    clientPostalCode: '69006',
    clientCity: 'Lyon',
    clientCountry: 'France',
    selectedLaborTier: 'T3',
    appliedLaborRateHt: 85,
    lines: [
      computeBillingLineAmounts({
        id: generateId('bln'),
        type: 'labor',
        ref: 'MO-T3',
        designation: 'Intervention mécanique spécialisée (T3)',
        qty: 1.5,
        unitPriceHt: 85,
        vatRate: 20,
        discountPercent: 0,
        laborTier: 'T3',
      }),
      computeBillingLineAmounts({
        id: generateId('bln'),
        type: 'piece',
        ref: 'LDR-5L',
        designation: 'Liquide de refroidissement',
        qty: 2,
        unitPriceHt: 10,
        vatRate: 20,
        discountPercent: 0,
        purchaseCostHt: 4.5,
      }),
    ],
    notes: 'Ordre de réparation signé par le client avant intervention.',
    isDemo: true,
    existingDocs: createdDocs,
  });
}
