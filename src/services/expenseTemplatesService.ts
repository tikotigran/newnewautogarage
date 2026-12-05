import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  ExpenseTemplateItem,
  ExpenseTemplateLang,
  ExpenseTemplateTranslations,
} from '../types/garage';
import {
  DEFAULT_EXPENSE_TEMPLATE_IDS,
  MAX_EXPENSE_TEMPLATES,
  TEMPLATE_TRANSLATION_LANGS,
  mergeExpenseTemplatesWithDefaults,
  sanitizeTemplateCategory,
  sanitizeTemplateTranslations,
} from '../utils/expenseTemplatesUtils';
import { Language } from '../utils/i18nUtils';

export const LOCAL_EXPENSE_TEMPLATES_KEY = 'autogarage_expense_templates_store';
export const EXPENSE_TEMPLATES_UPDATED_EVENT = 'autogarage_expense_templates_updated';

function getLocalStoredRawTemplates(): ExpenseTemplateItem[] {
  try {
    const raw = localStorage.getItem(LOCAL_EXPENSE_TEMPLATES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function setLocalStoredRawTemplates(items: ExpenseTemplateItem[]): void {
  try {
    localStorage.setItem(LOCAL_EXPENSE_TEMPLATES_KEY, JSON.stringify(items));
    window.dispatchEvent(new Event(EXPENSE_TEMPLATES_UPDATED_EVENT));
  } catch (err) {
    console.warn('setLocalStoredRawTemplates warning:', err);
  }
}

function sanitizeDocIdSegment(raw: string): string {
  const cleaned = String(raw || '').replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  return cleaned || `tpl_${Date.now()}`;
}

export function getFirestoreTemplateDocId(userId: string, templateId: string): string {
  if (DEFAULT_EXPENSE_TEMPLATE_IDS.has(templateId)) {
    return sanitizeDocIdSegment(`${userId}__${templateId}`);
  }
  return sanitizeDocIdSegment(templateId);
}

function buildFirestoreTemplatePayload(
  userId: string,
  item: ExpenseTemplateItem
): Record<string, unknown> {
  const now = new Date().toISOString();
  const safeLabels: ExpenseTemplateTranslations | undefined = sanitizeTemplateTranslations(
    item.labels,
    ''
  );
  const safeCategory = sanitizeTemplateCategory(item.category, 'other');
  const safeLabel = String(item.label || '').trim().slice(0, 140) || 'Modèle';
  const payload: Record<string, unknown> = {
    id: sanitizeDocIdSegment(item.id),
    userId,
    label: safeLabel,
    category: safeCategory,
    updatedAt: item.updatedAt || now,
  };
  if (safeLabels && Object.keys(safeLabels).length > 0) {
    payload.labels = safeLabels;
  }
  if (item.sourceLang && TEMPLATE_TRANSLATION_LANGS.includes(item.sourceLang)) {
    payload.sourceLang = item.sourceLang;
  }
  if (item.isDefault) payload.isDefault = true;
  if (item.isDeleted) payload.isDeleted = true;
  if (item.createdAt) payload.createdAt = String(item.createdAt).slice(0, 50);
  else payload.createdAt = now;
  return payload;
}

export function getMergedLocalExpenseTemplates(lang: Language): ExpenseTemplateItem[] {
  return mergeExpenseTemplatesWithDefaults(getLocalStoredRawTemplates(), lang);
}

export function subscribeExpenseTemplates(
  userId: string | undefined,
  lang: Language,
  onData: (templates: ExpenseTemplateItem[]) => void,
  onError?: (err: unknown) => void
): () => void {
  if (auth.currentUser && userId) {
    const collectionPath = 'expense_templates';
    const q = query(
      collection(db, collectionPath),
      where('userId', '==', userId),
      limit(MAX_EXPENSE_TEMPLATES)
    );
    return onSnapshot(
      q,
      (snap) => {
        const remoteDocs: ExpenseTemplateItem[] = [];
        snap.forEach((docSnap) => {
          const raw = docSnap.data() as ExpenseTemplateItem;
          const logicalId =
            raw.id && DEFAULT_EXPENSE_TEMPLATE_IDS.has(raw.id) ? raw.id : docSnap.id;
          remoteDocs.push({
            ...raw,
            id: logicalId,
          });
        });
        onData(mergeExpenseTemplatesWithDefaults(remoteDocs, lang));
      },
      (error) => {
        if (onError) onError(error);
        handleFirestoreError(error, OperationType.LIST, collectionPath);
      }
    );
  }

  const emitLocal = () => {
    onData(getMergedLocalExpenseTemplates(lang));
  };
  emitLocal();
  window.addEventListener(EXPENSE_TEMPLATES_UPDATED_EVENT, emitLocal);
  return () => window.removeEventListener(EXPENSE_TEMPLATES_UPDATED_EVENT, emitLocal);
}

export async function saveExpenseTemplateToDb(
  userId: string | undefined,
  item: ExpenseTemplateItem
): Promise<void> {
  const effectiveUid = userId || auth.currentUser?.uid || 'demo_user';
  const now = new Date().toISOString();
  const normalizedItem: ExpenseTemplateItem = {
    ...item,
    userId: effectiveUid,
    createdAt: item.createdAt || now,
    updatedAt: now,
  };

  if (auth.currentUser && userId) {
    const docId = getFirestoreTemplateDocId(userId, normalizedItem.id);
    const path = `expense_templates/${docId}`;
    try {
      await setDoc(
        doc(db, 'expense_templates', docId),
        buildFirestoreTemplatePayload(userId, normalizedItem),
        { merge: true }
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
    return;
  }

  const existing = getLocalStoredRawTemplates().filter((t) => t.id !== normalizedItem.id);
  setLocalStoredRawTemplates([normalizedItem, ...existing]);
}

export async function bulkSaveExpenseTemplatesToDb(
  userId: string | undefined,
  items: ExpenseTemplateItem[]
): Promise<void> {
  if (items.length === 0) return;

  if (auth.currentUser && userId) {
    try {
      const BATCH_SIZE = 400;
      const capped = items.slice(0, MAX_EXPENSE_TEMPLATES);
      for (let i = 0; i < capped.length; i += BATCH_SIZE) {
        const chunk = capped.slice(i, i + BATCH_SIZE);
        const batch = writeBatch(db);
        for (const item of chunk) {
          const docId = getFirestoreTemplateDocId(userId, item.id);
          batch.set(
            doc(db, 'expense_templates', docId),
            buildFirestoreTemplatePayload(userId, item),
            { merge: true }
          );
        }
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'expense_templates');
    }
    return;
  }

  const existing = getLocalStoredRawTemplates();
  const incomingIds = new Set(items.map((i) => i.id));
  const merged = [...items, ...existing.filter((e) => !incomingIds.has(e.id))];
  setLocalStoredRawTemplates(merged);
}

export async function deleteExpenseTemplateFromDb(
  userId: string | undefined,
  item: ExpenseTemplateItem
): Promise<void> {
  const isDefaultSeed = DEFAULT_EXPENSE_TEMPLATE_IDS.has(item.id);

  if (auth.currentUser && userId) {
    const docId = getFirestoreTemplateDocId(userId, item.id);
    const path = `expense_templates/${docId}`;
    try {
      if (isDefaultSeed) {
        const tombstone: ExpenseTemplateItem = {
          ...item,
          isDefault: true,
          isDeleted: true,
          updatedAt: new Date().toISOString(),
        };
        await setDoc(
          doc(db, 'expense_templates', docId),
          buildFirestoreTemplatePayload(userId, tombstone),
          { merge: true }
        );
      } else {
        await deleteDoc(doc(db, 'expense_templates', docId));
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
    return;
  }

  if (isDefaultSeed) {
    const existing = getLocalStoredRawTemplates().filter((t) => t.id !== item.id);
    setLocalStoredRawTemplates([
      ...existing,
      {
        ...item,
        isDefault: true,
        isDeleted: true,
        updatedAt: new Date().toISOString(),
      },
    ]);
  } else {
    setLocalStoredRawTemplates(getLocalStoredRawTemplates().filter((t) => t.id !== item.id));
  }
}

export async function updateExpenseTemplateInDb(
  userId: string | undefined,
  item: ExpenseTemplateItem,
  patch: {
    labels: Partial<Record<ExpenseTemplateLang, string>>;
    category: string;
    activeLang: Language;
  }
): Promise<ExpenseTemplateItem> {
  const nextLabels: ExpenseTemplateTranslations = { ...(item.labels || {}) };
  for (const langKey of TEMPLATE_TRANSLATION_LANGS) {
    const val = patch.labels[langKey];
    if (val !== undefined) {
      const cleaned = val.trim().slice(0, 140);
      if (cleaned) nextLabels[langKey] = cleaned;
      else delete nextLabels[langKey];
    }
  }

  const nextPrimaryLabel =
    nextLabels[patch.activeLang] ||
    nextLabels[item.sourceLang || 'fr'] ||
    nextLabels.ru ||
    nextLabels.fr ||
    nextLabels.en ||
    item.label;

  const updated: ExpenseTemplateItem = {
    ...item,
    label: nextPrimaryLabel,
    labels: nextLabels,
    category: sanitizeTemplateCategory(patch.category, item.category),
    updatedAt: new Date().toISOString(),
  };

  await saveExpenseTemplateToDb(userId, updated);
  return updated;
}

export async function resetDefaultExpenseTemplatesInDb(
  userId: string | undefined
): Promise<void> {
  if (auth.currentUser && userId) {
    try {
      const q = query(
        collection(db, 'expense_templates'),
        where('userId', '==', userId),
        limit(MAX_EXPENSE_TEMPLATES)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const BATCH_SIZE = 400;
        const docs = snap.docs;
        for (let i = 0; i < docs.length; i += BATCH_SIZE) {
          const chunk = docs.slice(i, i + BATCH_SIZE);
          const batch = writeBatch(db);
          chunk.forEach((docSnap) => {
            batch.delete(docSnap.ref);
          });
          await batch.commit();
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, 'expense_templates');
    }
    return;
  }

  setLocalStoredRawTemplates([]);
}
