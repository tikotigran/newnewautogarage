import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { WarrantyRecord, WarrantySourceMode } from '../types/garage';
import { generateId } from './garageService';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';
import {
  computeWarrantyEndDate,
  sanitizeWarrantyDocNumber,
} from '../utils/warranty';

export const LOCAL_WARRANTIES_KEY = 'autogarage_warranties_store';
const LOCAL_WARRANTIES_EVENT = 'autogarage_warranties_updated';
const WARRANTIES_COLLECTION = 'warranties';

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

export function subscribeWarranties(
  userId: string,
  onData: (warranties: WarrantyRecord[]) => void,
  onError?: (err: unknown) => void
) {
  if (auth.currentUser) {
    const q = query(
      collection(db, WARRANTIES_COLLECTION),
      where('userId', '==', userId),
      limit(500)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list: WarrantyRecord[] = [];
        snap.forEach((docSnap) => {
          const raw = docSnap.data() as WarrantyRecord;
          list.push({
            ...raw,
            id: docSnap.id,
          });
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
        handleFirestoreError(error, OperationType.LIST, WARRANTIES_COLLECTION);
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
  createdByRole?: 'owner' | 'employee';
  createdByUserId?: string;
  createdByName?: string;
  createdByEmail?: string;
  createdAt?: string;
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

  let resolvedCreatedAt = input.createdAt ? input.createdAt.slice(0, 50) : now.slice(0, 50);
  let resolvedCreatorRole = input.createdByRole;
  let resolvedCreatorUserId = clampString(input.createdByUserId, 128);
  let resolvedCreatorName = clampString(input.createdByName, 120);
  let resolvedCreatorEmail = clampString(input.createdByEmail, 160);

  if (auth.currentUser && input.id) {
    try {
      const existingSnap = await getDoc(doc(db, WARRANTIES_COLLECTION, id));
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as Partial<WarrantyRecord>;
        if (existingData.createdAt) resolvedCreatedAt = existingData.createdAt;
        if (existingData.createdByRole) resolvedCreatorRole = existingData.createdByRole;
        if (existingData.createdByUserId) resolvedCreatorUserId = existingData.createdByUserId;
        if (existingData.createdByName) resolvedCreatorName = existingData.createdByName;
        if (existingData.createdByEmail) resolvedCreatorEmail = existingData.createdByEmail;
      }
    } catch {
      // Proceed with provided fields if pre-read is unavailable
    }
  }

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
    createdByRole: resolvedCreatorRole,
    createdByUserId: resolvedCreatorUserId,
    createdByName: resolvedCreatorName,
    createdByEmail: resolvedCreatorEmail,
    createdAt: resolvedCreatedAt,
    updatedAt: now.slice(0, 50),
  });

  if (auth.currentUser) {
    const docRef = doc(db, WARRANTIES_COLLECTION, id);
    try {
      await setDoc(docRef, record);
      return record;
    } catch (error) {
      handleFirestoreError(
        error,
        input.id ? OperationType.UPDATE : OperationType.CREATE,
        `${WARRANTIES_COLLECTION}/${id}`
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
      await deleteDoc(doc(db, WARRANTIES_COLLECTION, warrantyId));
      return;
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${WARRANTIES_COLLECTION}/${warrantyId}`);
    }
  }

  const list = getLocalWarranties().filter((item) => item.id !== warrantyId);
  setLocalWarranties(list);
}
