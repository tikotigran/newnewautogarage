import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { GarageDocument, WarrantyRecord, WarrantySourceMode } from '../types/garage';
import { generateId } from './garageService';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';
import {
  buildWarrantyPrintHtml,
  computeWarrantyEndDate,
  sanitizeWarrantyDocNumber,
} from '../utils/warranty';

export const LOCAL_WARRANTIES_KEY = 'autogarage_warranties_store';
const LOCAL_WARRANTIES_EVENT = 'autogarage_warranties_updated';
const GARAGE_DOCUMENTS_COLLECTION = 'garage_documents';
const WARRANTY_RECORD_KIND = 'warranty';

interface StoredWarrantyEnvelope extends Omit<GarageDocument, 'fileUrl'> {
  fileUrl: string;
  recordKind: 'warranty';
  warrantyData: WarrantyRecord;
}

function getLocalWarranties(): WarrantyRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_WARRANTIES_KEY);
    return raw ? (JSON.parse(raw) as WarrantyRecord[]) : [];
  } catch {
    return [];
  }
}

function setLocalWarranties(list: WarrantyRecord[]): void {
  try {
    localStorage.setItem(LOCAL_WARRANTIES_KEY, JSON.stringify(list));
    window.dispatchEvent(new Event(LOCAL_WARRANTIES_EVENT));
  } catch (e) {
    console.warn('localStorage warranties write error:', e);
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

function toFirestoreWarrantyEnvelope(record: WarrantyRecord): StoredWarrantyEnvelope {
  const html = buildWarrantyPrintHtml(record);
  const encodedHtml = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
  const vehicleLabel =
    [record.vehicleMake, record.vehicleModel, record.vehiclePlate].filter(Boolean).join(' ').trim() ||
    'Véhicule';
  const title = `Garantie N° ${record.docNumber} — ${vehicleLabel}`.slice(0, 160);
  const fileName = `Garantie_${sanitizeWarrantyDocNumber(record.docNumber) || record.id}.html`.slice(
    0,
    200
  );

  return stripUndefined({
    id: record.id,
    userId: record.userId,
    garageId: clampString(record.garageId, 128) || DEFAULT_GARAGE_ID,
    title,
    category: 'contrats',
    bindingType: record.vehicleId ? 'vehicle' : 'client',
    vehicleId: clampString(record.vehicleId, 128),
    vehicleLabel: vehicleLabel.slice(0, 160),
    clientName: clampString(record.buyerName, 140),
    clientEmail: clampString(record.buyerEmail, 160),
    clientPhone: clampString(record.buyerPhone, 40),
    fileName,
    mimeType: 'text/html',
    fileSize: Math.max(1, html.length),
    fileUrl: encodedHtml,
    documentDate: (record.startDate || new Date().toISOString().slice(0, 10)).slice(0, 30),
    notes: clampString(record.conditionsText, 1000),
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    recordKind: WARRANTY_RECORD_KIND,
    warrantyData: record,
  });
}

export function subscribeWarranties(
  userId: string,
  onData: (warranties: WarrantyRecord[]) => void,
  onError?: (err: unknown) => void
) {
  if (auth.currentUser) {
    const q = query(
      collection(db, GARAGE_DOCUMENTS_COLLECTION),
      where('userId', '==', userId),
      limit(300)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list: WarrantyRecord[] = [];
        snap.forEach((docSnap) => {
          const raw = docSnap.data() as Partial<StoredWarrantyEnvelope>;
          if (raw.recordKind === WARRANTY_RECORD_KIND && raw.warrantyData) {
            list.push({
              ...raw.warrantyData,
              id: docSnap.id,
            });
          }
        });
        list.sort((a, b) => (b.createdAt || b.startDate).localeCompare(a.createdAt || a.startDate));
        onData(list);
      },
      (error) => {
        console.warn('subscribeWarranties error:', error);
        if (onError) {
          onError(error);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, GARAGE_DOCUMENTS_COLLECTION);
      }
    );
  }

  const emitLocal = () => {
    const list = getLocalWarranties();
    list.sort((a, b) => (b.createdAt || b.startDate).localeCompare(a.createdAt || a.startDate));
    onData(list);
  };
  emitLocal();
  window.addEventListener(LOCAL_WARRANTIES_EVENT, emitLocal);
  return () => window.removeEventListener(LOCAL_WARRANTIES_EVENT, emitLocal);
}

export interface SaveWarrantyInput {
  id?: string;
  userId: string;
  garageId?: string;
  sourceMode: WarrantySourceMode;
  docNumber: string;
  vehicleId?: string;
  vehiclePlate?: string;
  vehicleMake: string;
  vehicleModel: string;
  vehicleMileage?: number;
  vehicleVin?: string;
  buyerName: string;
  buyerPhone?: string;
  buyerAddress?: string;
  buyerEmail?: string;
  startDate: string;
  durationMonths: number;
  endDate?: string;
  mileageLimitKm: number;
  coveredComponents: string[];
  conditionsText?: string;
}

export async function saveWarrantyRecord(
  input: SaveWarrantyInput
): Promise<WarrantyRecord> {
  const now = new Date().toISOString();
  const id = input.id || generateId('war');
  const durationMonths = Math.max(1, Math.min(120, Math.round(Number(input.durationMonths) || 6)));
  const startDate = (input.startDate || now.slice(0, 10)).trim().slice(0, 30);
  const endDate =
    (input.endDate && input.endDate.trim().slice(0, 30)) ||
    computeWarrantyEndDate(startDate, durationMonths) ||
    startDate;

  const cleanDocNumber = sanitizeWarrantyDocNumber(input.docNumber) || String(Date.now()).slice(-8);
  const mileageNum =
    input.vehicleMileage !== undefined &&
    input.vehicleMileage !== null &&
    Number.isFinite(Number(input.vehicleMileage))
      ? Math.max(0, Math.round(Number(input.vehicleMileage)))
      : undefined;

  const record: WarrantyRecord = stripUndefined({
    id,
    userId: input.userId,
    garageId: clampString(input.garageId, 128) || DEFAULT_GARAGE_ID,
    sourceMode: input.sourceMode === 'manual' ? 'manual' : 'from_vehicle',
    docNumber: cleanDocNumber.slice(0, 40),
    vehicleId: clampString(input.vehicleId, 128),
    vehiclePlate: clampString(input.vehiclePlate, 30),
    vehicleMake: (input.vehicleMake || '').trim().slice(0, 80),
    vehicleModel: (input.vehicleModel || '').trim().slice(0, 80),
    vehicleMileage: mileageNum,
    vehicleVin: clampString(input.vehicleVin, 40),
    buyerName: (input.buyerName || '').trim().slice(0, 160),
    buyerPhone: clampString(input.buyerPhone, 40),
    buyerAddress: clampString(input.buyerAddress, 240),
    buyerEmail: clampString(input.buyerEmail, 160),
    startDate,
    durationMonths,
    endDate,
    mileageLimitKm: Math.max(0, Math.round(Number(input.mileageLimitKm) || 0)),
    coveredComponents: (input.coveredComponents || [])
      .map((c) => String(c || '').trim().slice(0, 80))
      .filter(Boolean)
      .slice(0, 30),
    conditionsText: clampString(input.conditionsText, 4000) || '',
    createdAt: now.slice(0, 50),
    updatedAt: now.slice(0, 50),
  });

  if (auth.currentUser) {
    const docRef = doc(db, GARAGE_DOCUMENTS_COLLECTION, id);
    const envelope = toFirestoreWarrantyEnvelope(record);
    try {
      await setDoc(docRef, envelope);
      return record;
    } catch (error) {
      handleFirestoreError(
        error,
        input.id ? OperationType.UPDATE : OperationType.CREATE,
        `${GARAGE_DOCUMENTS_COLLECTION}/${id}`
      );
    }
  }

  const list = getLocalWarranties();
  const idx = list.findIndex((item) => item.id === id);
  if (idx >= 0) {
    list[idx] = { ...record, createdAt: list[idx].createdAt || record.createdAt };
  } else {
    list.unshift(record);
  }
  setLocalWarranties(list);
  return record;
}

export async function deleteWarrantyRecord(warrantyId: string): Promise<void> {
  if (auth.currentUser) {
    try {
      await deleteDoc(doc(db, GARAGE_DOCUMENTS_COLLECTION, warrantyId));
      return;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${GARAGE_DOCUMENTS_COLLECTION}/${warrantyId}`);
    }
  }

  const list = getLocalWarranties().filter((item) => item.id !== warrantyId);
  setLocalWarranties(list);
}
