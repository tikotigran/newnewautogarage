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
import { ReminderRecord } from '../types/garage';
import { generateId } from './garageService';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';
import { getTodayIsoDate, sortRemindersByDateTime } from '../utils/reminders';

export const LOCAL_REMINDERS_KEY = 'autogarage_reminders_store';
const LOCAL_REMINDERS_EVENT = 'autogarage_reminders_updated';
const REMINDERS_COLLECTION = 'reminders';

function getLocalReminders(): ReminderRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_REMINDERS_KEY);
    const parsed = raw ? (JSON.parse(raw) as ReminderRecord[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function setLocalReminders(list: ReminderRecord[]): void {
  try {
    localStorage.setItem(LOCAL_REMINDERS_KEY, JSON.stringify(list));
    window.dispatchEvent(new Event(LOCAL_REMINDERS_EVENT));
  } catch (e) {
    console.warn('localStorage reminders write error:', e);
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

export function subscribeReminders(
  userId: string,
  onData: (reminders: ReminderRecord[]) => void,
  onError?: (err: unknown) => void
) {
  if (auth.currentUser) {
    const q = query(
      collection(db, REMINDERS_COLLECTION),
      where('userId', '==', userId),
      limit(500)
    );
    return onSnapshot(
      q,
      (snap) => {
        const list: ReminderRecord[] = [];
        snap.forEach((docSnap) => {
          const raw = docSnap.data() as ReminderRecord;
          list.push({
            ...raw,
            id: docSnap.id,
          });
        });
        onData(sortRemindersByDateTime(list));
      },
      (error) => {
        console.warn('subscribeReminders error:', error);
        if (onError) {
          onError(error);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, REMINDERS_COLLECTION);
      }
    );
  }

  const emitLocal = () => {
    onData(sortRemindersByDateTime(getLocalReminders()));
  };
  emitLocal();
  window.addEventListener(LOCAL_REMINDERS_EVENT, emitLocal);
  return () => window.removeEventListener(LOCAL_REMINDERS_EVENT, emitLocal);
}

export interface SaveReminderInput {
  id?: string;
  userId: string;
  garageId?: string;
  text: string;
  date: string;
  time?: string;
  vehicleId?: string;
  vehicleLabel?: string;
  completed?: boolean;
  createdAt?: string;
}

export async function saveReminderRecord(input: SaveReminderInput): Promise<ReminderRecord> {
  const now = new Date().toISOString();
  const id = input.id || generateId('rem');
  const completed = Boolean(input.completed);
  const cleanText = (input.text || '').trim().slice(0, 500);
  if (!cleanText) {
    throw new Error('Reminder text is required');
  }
  const cleanDate = (input.date || getTodayIsoDate()).trim().slice(0, 30);
  const cleanTime = clampString(input.time, 10);

  let resolvedCreatedAt = (input.createdAt || now).slice(0, 50);
  if (auth.currentUser && input.id && !input.createdAt) {
    try {
      const existingSnap = await getDoc(doc(db, REMINDERS_COLLECTION, id));
      if (existingSnap.exists()) {
        const existingData = existingSnap.data() as Partial<ReminderRecord>;
        if (existingData.createdAt) {
          resolvedCreatedAt = existingData.createdAt;
        }
      }
    } catch {
      // Proceed with fallback createdAt
    }
  }

  const record: ReminderRecord = stripUndefined({
    id,
    userId: input.userId,
    garageId: clampString(input.garageId, 128) || DEFAULT_GARAGE_ID,
    text: cleanText,
    date: cleanDate,
    time: cleanTime,
    vehicleId: clampString(input.vehicleId, 128),
    vehicleLabel: clampString(input.vehicleLabel, 160),
    completed,
    completedAt: completed ? now.slice(0, 50) : undefined,
    createdAt: resolvedCreatedAt,
    updatedAt: now.slice(0, 50),
  });

  if (auth.currentUser) {
    const docRef = doc(db, REMINDERS_COLLECTION, id);
    try {
      await setDoc(docRef, record);
      return record;
    } catch (error) {
      handleFirestoreError(
        error,
        input.id ? OperationType.UPDATE : OperationType.CREATE,
        `${REMINDERS_COLLECTION}/${id}`
      );
    }
  }

  const list = getLocalReminders();
  const idx = list.findIndex((item) => item.id === id);
  if (idx >= 0) {
    list[idx] = { ...record, createdAt: list[idx].createdAt || record.createdAt };
  } else {
    list.unshift(record);
  }
  setLocalReminders(list);
  return record;
}

export async function toggleReminderCompleted(
  reminder: ReminderRecord,
  completed: boolean
): Promise<ReminderRecord> {
  return saveReminderRecord({
    id: reminder.id,
    userId: reminder.userId,
    garageId: reminder.garageId,
    text: reminder.text,
    date: reminder.date,
    time: reminder.time,
    vehicleId: reminder.vehicleId,
    vehicleLabel: reminder.vehicleLabel,
    completed,
    createdAt: reminder.createdAt,
  });
}

export async function deleteReminderRecord(reminderId: string): Promise<void> {
  if (auth.currentUser) {
    try {
      await deleteDoc(doc(db, REMINDERS_COLLECTION, reminderId));
      return;
    } catch (error) {
      handleFirestoreError(
        error,
        OperationType.DELETE,
        `${REMINDERS_COLLECTION}/${reminderId}`
      );
    }
  }

  const list = getLocalReminders().filter((item) => item.id !== reminderId);
  setLocalReminders(list);
}
