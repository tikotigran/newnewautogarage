import { initializeApp, deleteApp } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  ActiveTeamSession,
  BillingCatalogItem,
  BillingDocument,
  Client,
  GarageDocument,
  GarageSettings,
  GarageWorkspace,
  GeneralExpense,
  Purchase,
  ReminderRecord,
  RepairTask,
  Supplier,
  TeamActionNotification,
  TeamActionNotificationType,
  TeamMemberRecord,
  TeamPermissions,
  Vehicle,
  WarrantyRecord,
} from '../types/garage';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';
import {
  DEFAULT_TEAM_PERMISSIONS,
  hashTeamPassword,
  isFirestorePermissionDeniedError,
  isValidEmployeeEmail,
  isValidEmployeePassword,
  normalizeEmail,
  normalizeTeamPermissions,
  verifyTeamPassword,
} from '../utils/teamAccess';

const GARAGE_DOCUMENTS_COLLECTION = 'garage_documents';
const TEAM_ACCESS_COLLECTION = 'team_access';
const TEAM_MEMBERS_COLLECTION = 'team_members';
const TEAM_NOTIFICATIONS_COLLECTION = 'team_notifications';

export const TEAM_DIRECTORY_KEY = 'autogarage_team_directory_v1';
export const ACTIVE_TEAM_SESSION_KEY = 'autogarage_active_team_session_v1';
export const TEAM_WORKSPACE_MIRROR_PREFIX = 'autogarage_team_workspace_mirror_v1_';
export const TEAM_PENDING_SYNC_PREFIX = 'autogarage_team_pending_sync_v1_';
export const TEAM_NOTIFICATIONS_PREFIX = 'autogarage_team_notifications_v1_';
export const TEAM_UPDATED_EVENT = 'autogarage_team_updated';

interface StoredTeamAccessDoc {
  employeeFirebaseUid: string;
  memberId: string;
  ownerUid?: string;
  ownerUserId?: string;
  ownerEmail?: string;
  garageId: string;
  garageName?: string;
  employeeEmail?: string;
  email?: string;
  displayName: string;
  blocked?: boolean;
  status?: 'active' | 'blocked' | string;
  permissions: TeamPermissions;
  passwordHash?: string;
  createdAt: string;
  updatedAt: string;
}

function resolveRecordOwnerUid(data?: { ownerUid?: string; ownerUserId?: string } | null): string {
  return String(data?.ownerUid || data?.ownerUserId || '').trim();
}

function isTeamAccessRecordActive(
  data?: { blocked?: boolean; status?: string } | null
): boolean {
  if (!data) return false;
  if (data.blocked === true) return false;
  if (typeof data.status === 'string' && data.status.trim().length > 0) {
    return data.status.trim().toLowerCase() === 'active';
  }
  return true;
}

function resolveTeamRecordEmail(
  data?: { employeeEmail?: string; email?: string } | null
): string {
  return normalizeEmail(data?.employeeEmail || data?.email || '');
}

function createTeamAccessError(code: string, message: string): Error & { code: string } {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

export interface TeamWorkspaceMirrorSnapshot {
  ownerUid: string;
  updatedAt: string;
  activeGarageId?: string | null;
  vehicles: Vehicle[];
  repairs: RepairTask[];
  expenses: GeneralExpense[];
  garages: GarageWorkspace[];
  suppliers: Supplier[];
  purchases: Purchase[];
  clients: Client[];
  billingDocuments: BillingDocument[];
  billingCatalog: BillingCatalogItem[];
  warranties: WarrantyRecord[];
  reminders: ReminderRecord[];
  documents: GarageDocument[];
  settingsByGarageId: Record<string, GarageSettings>;
}

export type TeamPendingSyncOp =
  | { kind: 'vehicle_upsert'; id: string; payload: Vehicle; timestamp: string }
  | { kind: 'vehicle_delete'; id: string; timestamp: string }
  | { kind: 'expense_upsert'; id: string; vehicleId: string; payload: GeneralExpense; timestamp: string }
  | { kind: 'expense_delete'; id: string; vehicleId: string; timestamp: string }
  | { kind: 'repair_upsert'; id: string; vehicleId: string; payload: RepairTask; timestamp: string }
  | { kind: 'billing_upsert'; id: string; payload: BillingDocument; timestamp: string }
  | { kind: 'warranty_upsert'; id: string; payload: WarrantyRecord; timestamp: string }
  | { kind: 'reminder_upsert'; id: string; payload: ReminderRecord; timestamp: string }
  | { kind: 'reminder_delete'; id: string; timestamp: string }
  | { kind: 'notification_create'; id: string; payload: TeamActionNotification; timestamp: string };

function generateTeamId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined && v !== null) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    if (typeof localStorage === 'undefined') return fallback;
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T, eventName?: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(key, JSON.stringify(value));
    if (eventName && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(eventName));
    }
  } catch (err) {
    console.warn(`localStorage write warning (${key}):`, err);
  }
}

function dispatchTeamUpdated(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(TEAM_UPDATED_EVENT));
  }
}

// --- Team Directory (Local + Firestore team_members & team_access) ---

export function getLocalTeamDirectory(): TeamMemberRecord[] {
  const list = safeReadJson<TeamMemberRecord[]>(TEAM_DIRECTORY_KEY, []);
  return Array.isArray(list) ? list : [];
}

function setLocalTeamDirectory(list: TeamMemberRecord[]): void {
  safeWriteJson(TEAM_DIRECTORY_KEY, list, TEAM_UPDATED_EVENT);
}

function toFirestoreTeamMemberDoc(member: TeamMemberRecord): TeamMemberRecord & {
  ownerUserId: string;
  status: 'active' | 'blocked';
} {
  const cleanEmail = normalizeEmail(member.email).slice(0, 160);
  const cleanOwnerUid = resolveRecordOwnerUid(member as TeamMemberRecord & { ownerUserId?: string }).slice(0, 128);
  const cleanDisplayName = (
    (member.displayName || '').trim() ||
    cleanEmail.split('@')[0] ||
    'Employé'
  ).slice(0, 120);
  const cleanFirebaseUid = member.employeeFirebaseUid?.trim().slice(0, 128) || undefined;
  const cleanGarageId = (member.garageId || DEFAULT_GARAGE_ID).slice(0, 128);
  const blocked = Boolean(member.blocked);
  return stripUndefined({
    ...member,
    id: member.id.slice(0, 128),
    ownerUid: cleanOwnerUid,
    ownerUserId: cleanOwnerUid,
    email: cleanEmail,
    displayName: cleanDisplayName,
    role: 'employee' as const,
    garageId: cleanGarageId,
    blocked,
    status: blocked ? ('blocked' as const) : ('active' as const),
    employeeFirebaseUid: cleanFirebaseUid,
    permissions: normalizeTeamPermissions(member.permissions),
  });
}

function toFirestoreTeamAccessDoc(member: TeamMemberRecord): StoredTeamAccessDoc | null {
  const cleanFirebaseUid = member.employeeFirebaseUid?.trim().slice(0, 128);
  if (!cleanFirebaseUid) return null;
  const cleanEmail = normalizeEmail(member.email).slice(0, 160);
  const cleanOwnerUid = resolveRecordOwnerUid(member as TeamMemberRecord & { ownerUserId?: string }).slice(0, 128);
  const cleanDisplayName = (
    (member.displayName || '').trim() ||
    cleanEmail.split('@')[0] ||
    'Employé'
  ).slice(0, 120);
  const cleanGarageId = (member.garageId || DEFAULT_GARAGE_ID).slice(0, 128);
  const blocked = Boolean(member.blocked);
  return stripUndefined({
    employeeFirebaseUid: cleanFirebaseUid,
    memberId: member.id.slice(0, 128),
    ownerUid: cleanOwnerUid,
    ownerUserId: cleanOwnerUid,
    ownerEmail: member.ownerEmail ? normalizeEmail(member.ownerEmail).slice(0, 160) : undefined,
    garageId: cleanGarageId,
    garageName: member.garageName?.trim().slice(0, 120) || undefined,
    employeeEmail: cleanEmail,
    displayName: cleanDisplayName,
    blocked,
    status: blocked ? ('blocked' as const) : ('active' as const),
    permissions: normalizeTeamPermissions(member.permissions),
    createdAt: member.createdAt,
    updatedAt: member.updatedAt,
  });
}

async function provisionSecondaryFirebaseAuthUser(
  email: string,
  password: string
): Promise<string | undefined> {
  if (!auth.currentUser) return undefined;
  const tempAppName = `team_provision_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  let secondaryApp: ReturnType<typeof initializeApp> | null = null;
  try {
    secondaryApp = initializeApp(firebaseConfig, tempAppName);
    const secondaryAuth = getAuth(secondaryApp);
    const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
    const uid = cred.user?.uid;
    await firebaseSignOut(secondaryAuth).catch(() => {});
    return uid;
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : '';
    if (!code.includes('email-already-in-use')) {
      console.warn('Secondary Firebase Auth provision warning:', err);
    }
    return undefined;
  } finally {
    if (secondaryApp) {
      await deleteApp(secondaryApp).catch(() => {});
    }
  }
}

export function subscribeTeamMembers(
  ownerUid: string,
  onData: (members: TeamMemberRecord[]) => void
): () => void {
  const emitMerged = (cloudList?: TeamMemberRecord[]) => {
    const localForOwner = getLocalTeamDirectory().filter((m) => m.ownerUid === ownerUid);
    if (!cloudList) {
      onData(localForOwner);
      return;
    }
    const map = new Map<string, TeamMemberRecord>();
    for (const m of localForOwner) map.set(m.id, m);
    for (const m of cloudList) {
      const existing = map.get(m.id);
      if (!existing || (m.updatedAt || '') >= (existing.updatedAt || '')) {
        map.set(m.id, m);
      }
    }
    const merged = Array.from(map.values()).sort((a, b) =>
      (b.updatedAt || '').localeCompare(a.updatedAt || '')
    );
    const otherOwners = getLocalTeamDirectory().filter((m) => m.ownerUid !== ownerUid);
    safeWriteJson(TEAM_DIRECTORY_KEY, [...otherOwners, ...merged]);
    onData(merged);
  };

  if (auth.currentUser && auth.currentUser.uid === ownerUid) {
    const q = query(
      collection(db, TEAM_MEMBERS_COLLECTION),
      where('ownerUid', '==', ownerUid),
      limit(20)
    );
    const unsubSnap = onSnapshot(
      q,
      (snap) => {
        const cloudList: TeamMemberRecord[] = [];
        snap.forEach((docSnap) => {
          const raw = docSnap.data() as Partial<TeamMemberRecord>;
          if (raw && raw.role === 'employee' && raw.email) {
            cloudList.push({
              ...(raw as TeamMemberRecord),
              id: docSnap.id,
              permissions: normalizeTeamPermissions(raw.permissions),
            });
          }
        });
        emitMerged(cloudList);
      },
      (error) => {
        console.warn('subscribeTeamMembers fallback to local:', error);
        emitMerged();
      }
    );
    const localHandler = () => emitMerged();
    window.addEventListener(TEAM_UPDATED_EVENT, localHandler);
    return () => {
      unsubSnap();
      window.removeEventListener(TEAM_UPDATED_EVENT, localHandler);
    };
  }

  emitMerged();
  const listener = () => emitMerged();
  window.addEventListener(TEAM_UPDATED_EVENT, listener);
  return () => window.removeEventListener(TEAM_UPDATED_EVENT, listener);
}

export interface CreateEmployeeInput {
  ownerUid: string;
  ownerEmail?: string;
  ownerDisplayName?: string;
  garageId: string;
  garageName?: string;
  email: string;
  displayName: string;
  password: string;
  permissions?: Partial<TeamPermissions>;
}

export async function createTeamEmployee(input: CreateEmployeeInput): Promise<TeamMemberRecord> {
  const cleanEmail = normalizeEmail(input.email);
  if (!isValidEmployeeEmail(cleanEmail)) {
    throw new Error('INVALID_EMPLOYEE_EMAIL');
  }
  if (!isValidEmployeePassword(input.password)) {
    throw new Error('INVALID_EMPLOYEE_PASSWORD');
  }
  if (input.ownerEmail && normalizeEmail(input.ownerEmail) === cleanEmail) {
    throw new Error('EMPLOYEE_EMAIL_MATCHES_OWNER');
  }

  const directory = getLocalTeamDirectory();
  const existingForOwner = directory.find((m) => m.ownerUid === input.ownerUid);
  if (existingForOwner) {
    throw new Error('EMPLOYEE_ALREADY_EXISTS');
  }
  const emailTakenByOther = directory.find(
    (m) => normalizeEmail(m.email) === cleanEmail && m.ownerUid !== input.ownerUid
  );
  if (emailTakenByOther) {
    throw new Error('EMPLOYEE_EMAIL_IN_USE');
  }

  const now = new Date().toISOString();
  const id = generateTeamId('emp');
  const passwordHash = await hashTeamPassword(input.password);
  const employeeFirebaseUid = await provisionSecondaryFirebaseAuthUser(cleanEmail, input.password);

  const member: TeamMemberRecord = stripUndefined({
    id,
    ownerUid: input.ownerUid,
    ownerEmail: input.ownerEmail?.trim() || undefined,
    ownerDisplayName: input.ownerDisplayName?.trim() || undefined,
    garageId: input.garageId || DEFAULT_GARAGE_ID,
    garageName: input.garageName?.trim() || undefined,
    email: cleanEmail,
    displayName: input.displayName.trim() || cleanEmail.split('@')[0],
    role: 'employee',
    passwordHash,
    employeeFirebaseUid,
    blocked: false,
    permissions: normalizeTeamPermissions(input.permissions || DEFAULT_TEAM_PERMISSIONS),
    createdAt: now,
    updatedAt: now,
  });

  if (auth.currentUser && auth.currentUser.uid === input.ownerUid) {
    try {
      await setDoc(
        doc(db, TEAM_MEMBERS_COLLECTION, id),
        toFirestoreTeamMemberDoc(member)
      );
    } catch (err) {
      setLocalTeamDirectory(directory);
      handleFirestoreError(err, OperationType.CREATE, `${TEAM_MEMBERS_COLLECTION}/${id}`);
    }
    const accessDoc = toFirestoreTeamAccessDoc(member);
    if (accessDoc) {
      try {
        await setDoc(
          doc(db, TEAM_ACCESS_COLLECTION, accessDoc.employeeFirebaseUid),
          accessDoc
        );
      } catch (err) {
        await deleteDoc(doc(db, TEAM_MEMBERS_COLLECTION, id)).catch(() => {});
        setLocalTeamDirectory(directory);
        handleFirestoreError(
          err,
          OperationType.CREATE,
          `${TEAM_ACCESS_COLLECTION}/${accessDoc.employeeFirebaseUid}`
        );
      }
    }
  }

  setLocalTeamDirectory([member, ...directory]);

  return member;
}

export async function updateTeamEmployee(
  ownerUid: string,
  memberId: string,
  updates: {
    displayName?: string;
    blocked?: boolean;
    permissions?: Partial<TeamPermissions>;
    newPassword?: string;
  }
): Promise<TeamMemberRecord | null> {
  const directory = getLocalTeamDirectory();
  let existing = directory.find((m) => m.id === memberId && m.ownerUid === ownerUid);

  if (!existing && auth.currentUser && auth.currentUser.uid === ownerUid) {
    try {
      const snap = await getDoc(doc(db, TEAM_MEMBERS_COLLECTION, memberId));
      if (snap.exists()) {
        const cloud = snap.data() as TeamMemberRecord & { ownerUserId?: string };
        const cloudOwnerUid = resolveRecordOwnerUid(cloud);
        if (cloudOwnerUid === ownerUid) {
          existing = {
            ...cloud,
            id: snap.id,
            ownerUid: cloudOwnerUid,
          };
        }
      }
    } catch {
      // ignore
    }
  }

  if (!existing) return null;

  let nextPasswordHash = existing.passwordHash;
  if (updates.newPassword !== undefined) {
    if (!isValidEmployeePassword(updates.newPassword)) {
      throw new Error('INVALID_EMPLOYEE_PASSWORD');
    }
    nextPasswordHash = await hashTeamPassword(updates.newPassword);
  }

  const updated: TeamMemberRecord = stripUndefined({
    ...existing,
    id: memberId,
    ownerUid: resolveRecordOwnerUid(existing as TeamMemberRecord & { ownerUserId?: string }) || ownerUid,
    displayName:
      updates.displayName !== undefined
        ? updates.displayName.trim() || existing.displayName
        : existing.displayName,
    blocked: updates.blocked !== undefined ? Boolean(updates.blocked) : Boolean(existing.blocked),
    permissions:
      updates.permissions !== undefined
        ? normalizeTeamPermissions({ ...existing.permissions, ...updates.permissions })
        : normalizeTeamPermissions(existing.permissions),
    passwordHash: nextPasswordHash,
    updatedAt: new Date().toISOString(),
  });

  const nextDir = directory.some((m) => m.id === memberId)
    ? directory.map((m) => (m.id === memberId ? updated : m))
    : [updated, ...directory];
  setLocalTeamDirectory(nextDir);

  if (auth.currentUser && auth.currentUser.uid === ownerUid) {
    try {
      await setDoc(
        doc(db, TEAM_MEMBERS_COLLECTION, memberId),
        toFirestoreTeamMemberDoc(updated)
      );
    } catch (err) {
      setLocalTeamDirectory(directory);
      handleFirestoreError(err, OperationType.UPDATE, `${TEAM_MEMBERS_COLLECTION}/${memberId}`);
    }
    const accessDoc = toFirestoreTeamAccessDoc(updated);
    if (accessDoc) {
      try {
        await setDoc(
          doc(db, TEAM_ACCESS_COLLECTION, accessDoc.employeeFirebaseUid),
          accessDoc
        );
      } catch (err) {
        setLocalTeamDirectory(directory);
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `${TEAM_ACCESS_COLLECTION}/${accessDoc.employeeFirebaseUid}`
        );
      }
    }
  }

  return updated;
}

export async function deleteTeamEmployee(ownerUid: string, memberId: string): Promise<void> {
  const directory = getLocalTeamDirectory();
  const target = directory.find((m) => m.id === memberId && m.ownerUid === ownerUid);

  if (auth.currentUser && auth.currentUser.uid === ownerUid) {
    let employeeFirebaseUid = target?.employeeFirebaseUid;
    let memberExistsInCloud = true;

    try {
      const snap = await getDoc(doc(db, TEAM_MEMBERS_COLLECTION, memberId));
      memberExistsInCloud = snap.exists();
      if (snap.exists() && !employeeFirebaseUid) {
        employeeFirebaseUid = (snap.data() as TeamMemberRecord).employeeFirebaseUid;
      }
    } catch (err) {
      try {
        const ownerSnap = await getDocs(
          query(collection(db, TEAM_MEMBERS_COLLECTION), where('ownerUid', '==', ownerUid))
        );
        const found = ownerSnap.docs.find((d) => d.id === memberId);
        memberExistsInCloud = Boolean(found);
        if (found && !employeeFirebaseUid) {
          employeeFirebaseUid = (found.data() as TeamMemberRecord).employeeFirebaseUid;
        }
      } catch {
        handleFirestoreError(err, OperationType.GET, `${TEAM_MEMBERS_COLLECTION}/${memberId}`);
      }
    }

    if (memberExistsInCloud) {
      try {
        await deleteDoc(doc(db, TEAM_MEMBERS_COLLECTION, memberId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `${TEAM_MEMBERS_COLLECTION}/${memberId}`);
      }
    }

    if (employeeFirebaseUid) {
      try {
        const accessSnap = await getDoc(doc(db, TEAM_ACCESS_COLLECTION, employeeFirebaseUid));
        if (accessSnap.exists()) {
          await deleteDoc(doc(db, TEAM_ACCESS_COLLECTION, employeeFirebaseUid)).catch(() => {});
        }
      } catch {
        // Ignore non-fatal team_access cleanup error
      }
    }
  }

  setLocalTeamDirectory(
    directory.filter((m) => !(m.id === memberId && m.ownerUid === ownerUid))
  );

  const active = getActiveTeamSession();
  if (active && active.memberId === memberId) {
    clearActiveTeamSession();
  }
}

// --- Active Employee Session & Firebase Auth Employee Resolution ---

export function getActiveTeamSession(): ActiveTeamSession | null {
  const raw = safeReadJson<ActiveTeamSession | null>(ACTIVE_TEAM_SESSION_KEY, null);
  if (!raw || raw.role !== 'employee' || !raw.memberId || !raw.ownerUid) return null;
  return {
    ...raw,
    permissions: normalizeTeamPermissions(raw.permissions),
  };
}

export function saveActiveTeamSession(session: ActiveTeamSession): void {
  safeWriteJson(ACTIVE_TEAM_SESSION_KEY, session, TEAM_UPDATED_EVENT);
}

export function clearActiveTeamSession(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(ACTIVE_TEAM_SESSION_KEY);
    }
    dispatchTeamUpdated();
  } catch {
    // ignore
  }
}

export function findLocalTeamMemberByEmail(email?: string | null): TeamMemberRecord | null {
  const clean = normalizeEmail(email || '');
  if (!clean) return null;
  return getLocalTeamDirectory().find((m) => normalizeEmail(m.email) === clean) || null;
}

export async function verifyLocalEmployeeCredentials(
  email: string,
  password: string
): Promise<'not_found' | 'blocked' | 'invalid_password' | 'ok'> {
  const member = findLocalTeamMemberByEmail(email);
  if (!member) return 'not_found';
  if (member.blocked) return 'blocked';
  const valid = await verifyTeamPassword(password, member.passwordHash);
  return valid ? 'ok' : 'invalid_password';
}

async function hasExistingOwnerProfileDoc(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

async function ensureSelfLinkedTeamAccessDoc(
  firebaseUid: string,
  member: TeamMemberRecord & { ownerUserId?: string }
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== firebaseUid) return;
  const ownerUid = resolveRecordOwnerUid(member);
  if (!ownerUid || !member.id) return;
  try {
    const now = new Date().toISOString();
    const payload = toFirestoreTeamAccessDoc({
      ...member,
      ownerUid,
      employeeFirebaseUid: firebaseUid,
      createdAt: member.createdAt || now,
      updatedAt: member.updatedAt || now,
    });
    if (payload) {
      await setDoc(doc(db, TEAM_ACCESS_COLLECTION, firebaseUid), payload);
    }
  } catch {
    // Non-fatal: Firestore rules or offline cache will determine access
  }
}

async function findTeamAccessRecordByEmail(cleanEmail: string): Promise<{
  docs: Array<{ id: string; data: StoredTeamAccessDoc }>;
}> {
  const results: Array<{ id: string; data: StoredTeamAccessDoc }> = [];
  const seenIds = new Set<string>();

  try {
    const byIdSnap = await getDoc(doc(db, TEAM_ACCESS_COLLECTION, cleanEmail));
    if (byIdSnap.exists()) {
      seenIds.add(byIdSnap.id);
      results.push({
        id: byIdSnap.id,
        data: byIdSnap.data() as StoredTeamAccessDoc,
      });
      return { docs: results };
    }
  } catch {
    // Ignore if doc ID lookup by email is not allowed or missing
  }

  const primarySnap = await getDocs(
    query(collection(db, TEAM_ACCESS_COLLECTION), where('employeeEmail', '==', cleanEmail), limit(1))
  );
  primarySnap.forEach((docSnap) => {
    seenIds.add(docSnap.id);
    results.push({ id: docSnap.id, data: docSnap.data() as StoredTeamAccessDoc });
  });

  if (results.length === 0) {
    try {
      const altSnap = await getDocs(
        query(collection(db, TEAM_ACCESS_COLLECTION), where('email', '==', cleanEmail), limit(1))
      );
      altSnap.forEach((docSnap) => {
        if (!seenIds.has(docSnap.id)) {
          seenIds.add(docSnap.id);
          results.push({ id: docSnap.id, data: docSnap.data() as StoredTeamAccessDoc });
        }
      });
    } catch {
      // Rules may restrict querying by `email` if only `employeeEmail` is indexed/allowed
    }
  }

  return { docs: results };
}

export async function resolveEmployeeSessionFromFirebaseUser(firebaseUser: {
  uid: string;
  email?: string | null;
}): Promise<ActiveTeamSession | null> {
  if (!firebaseUser?.uid) return null;
  const now = new Date().toISOString();
  const cleanEmail = normalizeEmail(firebaseUser.email || '');

  let emailLookupPermissionDenied: unknown = null;

  try {
    // 1. Targeted point-read by Firebase UID when team_access/{uid} already exists and matches email
    try {
      const directAccessSnap = await getDoc(doc(db, TEAM_ACCESS_COLLECTION, firebaseUser.uid));
      if (directAccessSnap.exists()) {
        const directData = directAccessSnap.data() as StoredTeamAccessDoc;
        const directEmail = resolveTeamRecordEmail(directData);
        if (!cleanEmail || !directEmail || directEmail === cleanEmail) {
          if (!isTeamAccessRecordActive(directData)) {
            clearActiveTeamSession();
            throw createTeamAccessError('employee-access-blocked', 'EMPLOYEE_ACCESS_BLOCKED');
          }
          const resolvedOwnerUid = resolveRecordOwnerUid(directData);
          if (resolvedOwnerUid) {
            const session: ActiveTeamSession = {
              role: 'employee',
              memberId: String(directData.memberId || directAccessSnap.id).trim(),
              ownerUid: resolvedOwnerUid,
              ownerEmail: directData.ownerEmail,
              garageId: directData.garageId || DEFAULT_GARAGE_ID,
              garageName: directData.garageName,
              employeeEmail: directEmail || cleanEmail,
              employeeName: directData.displayName || cleanEmail || 'Employé',
              permissions: normalizeTeamPermissions(directData.permissions),
              loggedInAt: now,
            };
            restoreTeamWorkspaceMirror(session.ownerUid, session.garageId);
            saveActiveTeamSession(session);
            return session;
          }
        }
      }
    } catch (directErr) {
      if (directErr instanceof Error && directErr.message === 'EMPLOYEE_ACCESS_BLOCKED') {
        throw directErr;
      }
      if (!isFirestorePermissionDeniedError(directErr)) {
        throw directErr;
      }
    }

    // 2. Check team_access by normalized email (even if user exists independently in Firebase Auth)
    if (cleanEmail) {
      try {
        const { docs: emailDocs } = await findTeamAccessRecordByEmail(cleanEmail);
        if (emailDocs.length > 0) {
          const activeEntry = emailDocs.find(
            (entry) => isTeamAccessRecordActive(entry.data) && Boolean(resolveRecordOwnerUid(entry.data))
          );
          if (!activeEntry) {
            const hasBlockedMatch = emailDocs.some((entry) => !isTeamAccessRecordActive(entry.data));
            if (hasBlockedMatch) {
              clearActiveTeamSession();
              throw createTeamAccessError('employee-access-blocked', 'EMPLOYEE_ACCESS_BLOCKED');
            }
          } else {
            const { id: docId, data } = activeEntry;
            const resolvedOwnerUid = resolveRecordOwnerUid(data);
            const resolvedMemberId = String(data.memberId || docId).trim();
            if (docId !== firebaseUser.uid && data.memberId) {
              await ensureSelfLinkedTeamAccessDoc(firebaseUser.uid, {
                id: resolvedMemberId,
                ownerUid: resolvedOwnerUid,
                ownerEmail: data.ownerEmail,
                garageId: data.garageId || DEFAULT_GARAGE_ID,
                garageName: data.garageName,
                email: resolveTeamRecordEmail(data) || cleanEmail,
                displayName: data.displayName || cleanEmail || 'Employé',
                role: 'employee',
                passwordHash: data.passwordHash || '',
                employeeFirebaseUid: firebaseUser.uid,
                blocked: false,
                permissions: normalizeTeamPermissions(data.permissions),
                createdAt: data.createdAt || now,
                updatedAt: data.updatedAt || now,
              });
            }
            const session: ActiveTeamSession = {
              role: 'employee',
              memberId: resolvedMemberId,
              ownerUid: resolvedOwnerUid,
              ownerEmail: data.ownerEmail,
              garageId: data.garageId || DEFAULT_GARAGE_ID,
              garageName: data.garageName,
              employeeEmail: resolveTeamRecordEmail(data) || cleanEmail,
              employeeName: data.displayName || cleanEmail || 'Employé',
              permissions: normalizeTeamPermissions(data.permissions),
              loggedInAt: now,
            };
            restoreTeamWorkspaceMirror(session.ownerUid, session.garageId);
            saveActiveTeamSession(session);
            return session;
          }
        }
      } catch (emailErr) {
        if (emailErr instanceof Error && emailErr.message === 'EMPLOYEE_ACCESS_BLOCKED') {
          throw emailErr;
        }
        if (isFirestorePermissionDeniedError(emailErr)) {
          emailLookupPermissionDenied = emailErr;
        } else {
          throw emailErr;
        }
      }
    }

    // 3. Check team_members by normalized email first, then by employeeFirebaseUid
    if (cleanEmail) {
      const memberEmailQuery = query(
        collection(db, TEAM_MEMBERS_COLLECTION),
        where('email', '==', cleanEmail),
        limit(1)
      );
      const memberEmailSnap = await getDocs(memberEmailQuery);
      if (!memberEmailSnap.empty) {
        const docSnap = memberEmailSnap.docs[0];
        const member = {
          ...(docSnap.data() as TeamMemberRecord & { ownerUserId?: string; status?: string }),
          id: docSnap.id,
        };
        if (!isTeamAccessRecordActive(member)) {
          clearActiveTeamSession();
          throw createTeamAccessError('employee-access-blocked', 'EMPLOYEE_ACCESS_BLOCKED');
        }
        const resolvedOwnerUid = resolveRecordOwnerUid(member);
        if (resolvedOwnerUid) {
          await ensureSelfLinkedTeamAccessDoc(firebaseUser.uid, {
            ...member,
            ownerUid: resolvedOwnerUid,
          });
          const session: ActiveTeamSession = {
            role: 'employee',
            memberId: docSnap.id,
            ownerUid: resolvedOwnerUid,
            ownerEmail: member.ownerEmail,
            ownerDisplayName: member.ownerDisplayName,
            garageId: member.garageId || DEFAULT_GARAGE_ID,
            garageName: member.garageName,
            employeeEmail: normalizeEmail(member.email || cleanEmail),
            employeeName: member.displayName || cleanEmail || 'Employé',
            permissions: normalizeTeamPermissions(member.permissions),
            loggedInAt: now,
          };
          restoreTeamWorkspaceMirror(session.ownerUid, session.garageId);
          saveActiveTeamSession(session);
          return session;
        }
      }
    }

    const q = query(
      collection(db, TEAM_MEMBERS_COLLECTION),
      where('employeeFirebaseUid', '==', firebaseUser.uid),
      limit(1)
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const docSnap = snap.docs[0];
      const member = {
        ...(docSnap.data() as TeamMemberRecord & { ownerUserId?: string; status?: string }),
        id: docSnap.id,
      };
      if (!isTeamAccessRecordActive(member)) {
        clearActiveTeamSession();
        throw createTeamAccessError('employee-access-blocked', 'EMPLOYEE_ACCESS_BLOCKED');
      }
      const resolvedOwnerUid = resolveRecordOwnerUid(member);
      if (resolvedOwnerUid) {
        await ensureSelfLinkedTeamAccessDoc(firebaseUser.uid, {
          ...member,
          ownerUid: resolvedOwnerUid,
        });
        const session: ActiveTeamSession = {
          role: 'employee',
          memberId: docSnap.id,
          ownerUid: resolvedOwnerUid,
          ownerEmail: member.ownerEmail,
          ownerDisplayName: member.ownerDisplayName,
          garageId: member.garageId || DEFAULT_GARAGE_ID,
          garageName: member.garageName,
          employeeEmail: normalizeEmail(member.email || cleanEmail),
          employeeName: member.displayName || cleanEmail || 'Employé',
          permissions: normalizeTeamPermissions(member.permissions),
          loggedInAt: now,
        };
        restoreTeamWorkspaceMirror(session.ownerUid, session.garageId);
        saveActiveTeamSession(session);
        return session;
      }
    }

    // 4. Fallback check against local directory when employee Firebase UID wasn't persisted to Firestore
    const localMatch = findLocalTeamMemberByEmail(cleanEmail);
    if (localMatch && localMatch.ownerUid !== firebaseUser.uid) {
      if (localMatch.blocked) {
        clearActiveTeamSession();
        throw createTeamAccessError('employee-access-blocked', 'EMPLOYEE_ACCESS_BLOCKED');
      }
      const session: ActiveTeamSession = {
        role: 'employee',
        memberId: localMatch.id,
        ownerUid: localMatch.ownerUid,
        ownerEmail: localMatch.ownerEmail,
        ownerDisplayName: localMatch.ownerDisplayName,
        garageId: localMatch.garageId || DEFAULT_GARAGE_ID,
        garageName: localMatch.garageName,
        employeeEmail: normalizeEmail(localMatch.email),
        employeeName: localMatch.displayName || cleanEmail || 'Employé',
        permissions: normalizeTeamPermissions(localMatch.permissions),
        loggedInAt: now,
      };
      restoreTeamWorkspaceMirror(session.ownerUid, session.garageId);
      saveActiveTeamSession(session);
      return session;
    }

    if (emailLookupPermissionDenied) {
      throw emailLookupPermissionDenied;
    }
  } catch (err) {
    if (err instanceof Error && err.message === 'EMPLOYEE_ACCESS_BLOCKED') {
      throw err;
    }
    if (isFirestorePermissionDeniedError(err)) {
      const localMatch = findLocalTeamMemberByEmail(cleanEmail);
      const isKnownOwner = !localMatch && (await hasExistingOwnerProfileDoc(firebaseUser.uid));
      if (isKnownOwner) {
        return null;
      }
      throw createTeamAccessError(
        'permission-denied',
        'TEAM_ACCESS_PERMISSION_DENIED: Firestore permission-denied while checking team_access.'
      );
    }
    throw err;
  }

  return null;
}

export function subscribeEmployeeAccessForSession(
  session: ActiveTeamSession,
  firebaseUid: string | null | undefined,
  onUpdate: (nextSession: ActiveTeamSession) => void,
  onRevoked: (reason: 'blocked' | 'deleted') => void
): () => void {
  const unsubs: Array<() => void> = [];
  let currentSession = session;

  const hasSessionDiff = (next: ActiveTeamSession): boolean =>
    JSON.stringify(next.permissions) !== JSON.stringify(currentSession.permissions) ||
    next.employeeName !== currentSession.employeeName ||
    next.ownerUid !== currentSession.ownerUid ||
    next.garageId !== currentSession.garageId;

  const applyUpdatedSession = (refreshed: ActiveTeamSession) => {
    if (!hasSessionDiff(refreshed)) return;
    currentSession = refreshed;
    saveActiveTeamSession(refreshed);
    onUpdate(refreshed);
  };

  // 1. Live Firestore listener when Employee is authenticated with Firebase Auth
  if (firebaseUid && firebaseUid !== currentSession.ownerUid) {
    let hadAccessDoc = false;
    const unsubDoc = onSnapshot(
      doc(db, TEAM_ACCESS_COLLECTION, firebaseUid),
      (snap) => {
        if (!snap.exists()) {
          // Only revoke if a previously existing team_access/{uid} doc was actually deleted;
          // sessions resolved via team_members or local fallback may not have a team_access/{uid} doc.
          if (hadAccessDoc) {
            clearActiveTeamSession();
            onRevoked('deleted');
          }
          return;
        }
        hadAccessDoc = true;
        const data = snap.data() as StoredTeamAccessDoc;
        if (!isTeamAccessRecordActive(data)) {
          clearActiveTeamSession();
          onRevoked('blocked');
          return;
        }
        const nextOwnerUid = resolveRecordOwnerUid(data) || currentSession.ownerUid;
        const nextPermissions = normalizeTeamPermissions(data.permissions);
        const nextName = data.displayName || currentSession.employeeName;
        const nextGarageId = data.garageId || currentSession.garageId;
        applyUpdatedSession({
          ...currentSession,
          ownerUid: nextOwnerUid,
          garageId: nextGarageId,
          employeeName: nextName,
          permissions: nextPermissions,
        });
      },
      (err) => {
        console.warn('subscribeEmployeeAccessForSession warning:', err);
      }
    );
    unsubs.push(unsubDoc);

    if (currentSession.memberId) {
      let hadMemberDoc = false;
      const unsubMemberDoc = onSnapshot(
        doc(db, TEAM_MEMBERS_COLLECTION, currentSession.memberId),
        (snap) => {
          if (!snap.exists()) {
            if (hadMemberDoc) {
              clearActiveTeamSession();
              onRevoked('deleted');
            }
            return;
          }
          hadMemberDoc = true;
          const member = snap.data() as TeamMemberRecord & { ownerUserId?: string };
          if (member.blocked) {
            clearActiveTeamSession();
            onRevoked('blocked');
            return;
          }
          const nextOwnerUid = resolveRecordOwnerUid(member) || currentSession.ownerUid;
          const nextPermissions = normalizeTeamPermissions(member.permissions);
          const nextName = member.displayName || currentSession.employeeName;
          const nextGarageId = member.garageId || currentSession.garageId;
          applyUpdatedSession({
            ...currentSession,
            ownerUid: nextOwnerUid,
            garageId: nextGarageId,
            employeeName: nextName,
            permissions: nextPermissions,
          });
        },
        (err) => {
          console.warn('subscribeEmployeeAccessForSession member listener warning:', err);
        }
      );
      unsubs.push(unsubMemberDoc);
    }
  }

  // 2. Local directory sync listener (same-browser fallback)
  const localHandler = () => {
    const res = syncActiveSessionWithDirectory();
    if (res.revokedReason) {
      onRevoked(res.revokedReason);
    } else if (res.session && hasSessionDiff(res.session)) {
      currentSession = res.session;
      onUpdate(res.session);
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener(TEAM_UPDATED_EVENT, localHandler);
    unsubs.push(() => window.removeEventListener(TEAM_UPDATED_EVENT, localHandler));
  }

  return () => {
    unsubs.forEach((fn) => fn());
  };
}

export function syncActiveSessionWithDirectory(): {
  session: ActiveTeamSession | null;
  revokedReason?: 'blocked' | 'deleted';
} {
  const session = getActiveTeamSession();
  if (!session) return { session: null };
  const directory = getLocalTeamDirectory();
  if (directory.length === 0) {
    return { session };
  }
  const match = directory.find(
    (m) => m.id === session.memberId && m.ownerUid === session.ownerUid
  );
  if (!match) {
    // Only revoke via local directory if the directory actually belongs to this owner
    const hasOwnerMembers = directory.some((m) => m.ownerUid === session.ownerUid);
    if (!hasOwnerMembers) {
      return { session };
    }
    clearActiveTeamSession();
    return { session: null, revokedReason: 'deleted' };
  }
  if (match.blocked) {
    clearActiveTeamSession();
    return { session: null, revokedReason: 'blocked' };
  }
  const nextPermissions = normalizeTeamPermissions(match.permissions);
  const changed =
    JSON.stringify(nextPermissions) !== JSON.stringify(session.permissions) ||
    match.displayName !== session.employeeName;
  if (changed) {
    const refreshed: ActiveTeamSession = {
      ...session,
      employeeName: match.displayName,
      permissions: nextPermissions,
    };
    saveActiveTeamSession(refreshed);
    return { session: refreshed };
  }
  return { session };
}

export type EmployeeLoginResult =
  | { status: 'not_found' }
  | { status: 'blocked'; member?: TeamMemberRecord }
  | { status: 'invalid_password'; member?: TeamMemberRecord }
  | { status: 'permission_denied'; errorMessage: string }
  | { status: 'error'; errorMessage: string }
  | { status: 'ok'; session: ActiveTeamSession; member?: TeamMemberRecord };

export async function authenticateTeamEmployee(
  email: string,
  password: string
): Promise<EmployeeLoginResult> {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail) return { status: 'not_found' };

  const tryLocalEmployeeFallback = async (): Promise<EmployeeLoginResult | null> => {
    const directory = getLocalTeamDirectory();
    const member = directory.find((m) => normalizeEmail(m.email) === cleanEmail);
    if (!member) return null;
    if (member.blocked) {
      return { status: 'blocked', member };
    }
    const valid = await verifyTeamPassword(password, member.passwordHash);
    if (!valid) {
      return { status: 'invalid_password', member };
    }

    const now = new Date().toISOString();
    const updatedMember: TeamMemberRecord = { ...member, email: cleanEmail, lastLoginAt: now };
    setLocalTeamDirectory(
      directory.map((m) => (m.id === member.id ? updatedMember : m))
    );

    restoreTeamWorkspaceMirror(member.ownerUid, member.garageId);

    const session: ActiveTeamSession = {
      role: 'employee',
      memberId: member.id,
      ownerUid: member.ownerUid,
      ownerEmail: member.ownerEmail,
      ownerDisplayName: member.ownerDisplayName,
      garageId: member.garageId || DEFAULT_GARAGE_ID,
      garageName: member.garageName,
      employeeEmail: cleanEmail,
      employeeName: member.displayName,
      permissions: normalizeTeamPermissions(member.permissions),
      loggedInAt: now,
    };
    saveActiveTeamSession(session);
    return { status: 'ok', session, member: updatedMember };
  };

  // 1. ALWAYS check Firestore `team_access` FIRST by normalized lowercase email
  try {
    const { docs: accessDocs } = await findTeamAccessRecordByEmail(cleanEmail);
    if (accessDocs.length > 0) {
      const activeEntry = accessDocs.find(
        (entry) => isTeamAccessRecordActive(entry.data) && Boolean(resolveRecordOwnerUid(entry.data))
      );
      if (!activeEntry) {
        return { status: 'blocked' };
      }

      const { id: accessDocId, data } = activeEntry;
      let passwordHash = data.passwordHash;
      let resolvedMember: TeamMemberRecord | undefined;
      if (!passwordHash && data.memberId) {
        try {
          const memberSnap = await getDoc(doc(db, TEAM_MEMBERS_COLLECTION, data.memberId));
          if (memberSnap.exists()) {
            resolvedMember = {
              ...(memberSnap.data() as TeamMemberRecord),
              id: memberSnap.id,
            };
            passwordHash = resolvedMember.passwordHash;
          }
        } catch (memberErr) {
          if (isFirestorePermissionDeniedError(memberErr)) {
            const localRes = await tryLocalEmployeeFallback();
            if (localRes) return localRes;
            return {
              status: 'permission_denied',
              errorMessage:
                memberErr instanceof Error ? memberErr.message : 'permission-denied',
            };
          }
          throw memberErr;
        }
      }

      if (!passwordHash) {
        const localRes = await tryLocalEmployeeFallback();
        if (localRes) return localRes;
        return {
          status: 'permission_denied',
          errorMessage: 'permission-denied',
        };
      }

      const valid = await verifyTeamPassword(password, passwordHash);
      if (!valid) {
        return { status: 'invalid_password', member: resolvedMember };
      }

      const resolvedOwnerUid = resolveRecordOwnerUid(data);
      if (!resolvedOwnerUid) {
        return { status: 'not_found' };
      }
      const now = new Date().toISOString();
      restoreTeamWorkspaceMirror(resolvedOwnerUid, data.garageId);
      const session: ActiveTeamSession = {
        role: 'employee',
        memberId: String(data.memberId || accessDocId).trim(),
        ownerUid: resolvedOwnerUid,
        ownerEmail: data.ownerEmail,
        ownerDisplayName: resolvedMember?.ownerDisplayName,
        garageId: data.garageId || DEFAULT_GARAGE_ID,
        garageName: data.garageName,
        employeeEmail: resolveTeamRecordEmail(data) || cleanEmail,
        employeeName: data.displayName || cleanEmail,
        permissions: normalizeTeamPermissions(data.permissions),
        loggedInAt: now,
      };
      saveActiveTeamSession(session);
      return { status: 'ok', session, member: resolvedMember };
    }

    const memberQuery = query(
      collection(db, TEAM_MEMBERS_COLLECTION),
      where('email', '==', cleanEmail),
      limit(1)
    );
    const memberSnap = await getDocs(memberQuery);
    if (!memberSnap.empty) {
      const docSnap = memberSnap.docs[0];
      const cloudMember = {
        ...(docSnap.data() as TeamMemberRecord & { ownerUserId?: string; status?: string }),
        id: docSnap.id,
      };
      if (!isTeamAccessRecordActive(cloudMember)) {
        return { status: 'blocked', member: cloudMember };
      }
      const valid = await verifyTeamPassword(password, cloudMember.passwordHash);
      if (!valid) {
        return { status: 'invalid_password', member: cloudMember };
      }

      const resolvedOwnerUid = resolveRecordOwnerUid(cloudMember);
      if (!resolvedOwnerUid) {
        return { status: 'not_found' };
      }
      const now = new Date().toISOString();
      restoreTeamWorkspaceMirror(resolvedOwnerUid, cloudMember.garageId);
      const session: ActiveTeamSession = {
        role: 'employee',
        memberId: cloudMember.id,
        ownerUid: resolvedOwnerUid,
        ownerEmail: cloudMember.ownerEmail,
        ownerDisplayName: cloudMember.ownerDisplayName,
        garageId: cloudMember.garageId || DEFAULT_GARAGE_ID,
        garageName: cloudMember.garageName,
        employeeEmail: normalizeEmail(cloudMember.email || cleanEmail),
        employeeName: cloudMember.displayName || cleanEmail,
        permissions: normalizeTeamPermissions(cloudMember.permissions),
        loggedInAt: now,
      };
      saveActiveTeamSession(session);
      return { status: 'ok', session, member: cloudMember };
    }

    const localRes = await tryLocalEmployeeFallback();
    if (localRes) return localRes;

    return { status: 'not_found' };
  } catch (err) {
    const localRes = await tryLocalEmployeeFallback();
    if (localRes) return localRes;

    if (isFirestorePermissionDeniedError(err)) {
      return {
        status: 'permission_denied',
        errorMessage: err instanceof Error ? err.message : String(err),
      };
    }
    return {
      status: 'error',
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

// --- Workspace Mirror & Pending Cloud Sync (Same-browser 2-login + Cloud Sync on Owner return) ---

export function persistTeamWorkspaceMirror(snapshot: TeamWorkspaceMirrorSnapshot): void {
  if (!snapshot.ownerUid) return;
  safeWriteJson(`${TEAM_WORKSPACE_MIRROR_PREFIX}${snapshot.ownerUid}`, snapshot);
}

export function getTeamWorkspaceMirror(ownerUid: string): TeamWorkspaceMirrorSnapshot | null {
  return safeReadJson<TeamWorkspaceMirrorSnapshot | null>(
    `${TEAM_WORKSPACE_MIRROR_PREFIX}${ownerUid}`,
    null
  );
}

export function restoreTeamWorkspaceMirror(ownerUid: string, preferredGarageId?: string): void {
  const mirror = getTeamWorkspaceMirror(ownerUid);
  if (mirror) {
    safeWriteJson('autogarage_vehicles_store', mirror.vehicles || []);
    safeWriteJson('autogarage_repairs_store', mirror.repairs || []);
    safeWriteJson('autogarage_expenses_store', mirror.expenses || []);
    safeWriteJson('autogarage_garages_store', mirror.garages || []);
    safeWriteJson('autogarage_suppliers_store', mirror.suppliers || []);
    safeWriteJson('autogarage_purchases_store', mirror.purchases || []);
    safeWriteJson('autogarage_clients_store', mirror.clients || []);
    safeWriteJson('autogarage_billing_docs_store', mirror.billingDocuments || []);
    safeWriteJson('autogarage_billing_catalog_store', mirror.billingCatalog || []);
    safeWriteJson('autogarage_warranties_store', mirror.warranties || []);
    safeWriteJson('autogarage_reminders_store', mirror.reminders || []);
    safeWriteJson('autogarage_documents_store', mirror.documents || []);

    if (mirror.settingsByGarageId) {
      for (const [gId, s] of Object.entries(mirror.settingsByGarageId)) {
        safeWriteJson(`autogarage_settings_store_${gId}`, s);
        if (gId === DEFAULT_GARAGE_ID) {
          safeWriteJson('autogarage_settings_store', s);
        }
      }
    }
  }

  const pending = getPendingSyncOps(ownerUid);
  if (pending.length > 0) {
    applyPendingOpsToLocalStores(pending);
  }

  const targetGarageId = preferredGarageId || mirror?.activeGarageId || DEFAULT_GARAGE_ID;
  try {
    if (typeof localStorage !== 'undefined' && targetGarageId) {
      localStorage.setItem('autogarage_active_garage_id', targetGarageId);
    }
  } catch {
    // ignore
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('autogarage_store_updated'));
    window.dispatchEvent(new Event('autogarage_settings_updated'));
    window.dispatchEvent(new Event('autogarage_billing_updated'));
    window.dispatchEvent(new Event('autogarage_warranties_updated'));
    window.dispatchEvent(new Event('autogarage_reminders_updated'));
    window.dispatchEvent(new Event('autogarage_documents_updated'));
  }
}

function applyPendingOpsToLocalStores(ops: TeamPendingSyncOp[]): void {
  const vehicles = safeReadJson<Vehicle[]>('autogarage_vehicles_store', []);
  const expenses = safeReadJson<GeneralExpense[]>('autogarage_expenses_store', []);
  const billing = safeReadJson<BillingDocument[]>('autogarage_billing_docs_store', []);
  const warranties = safeReadJson<WarrantyRecord[]>('autogarage_warranties_store', []);
  const reminders = safeReadJson<ReminderRecord[]>('autogarage_reminders_store', []);

  const vMap = new Map(vehicles.map((v) => [v.id, v]));
  const eMap = new Map(expenses.map((e) => [e.id, e]));
  const bMap = new Map(billing.map((b) => [b.id, b]));
  const wMap = new Map(warranties.map((w) => [w.id, w]));
  const rMap = new Map(reminders.map((r) => [r.id, r]));

  for (const op of ops) {
    if (op.kind === 'vehicle_upsert') vMap.set(op.id, op.payload);
    else if (op.kind === 'vehicle_delete') vMap.delete(op.id);
    else if (op.kind === 'expense_upsert') eMap.set(op.id, op.payload);
    else if (op.kind === 'expense_delete') eMap.delete(op.id);
    else if (op.kind === 'billing_upsert') bMap.set(op.id, op.payload);
    else if (op.kind === 'warranty_upsert') wMap.set(op.id, op.payload);
    else if (op.kind === 'reminder_upsert') rMap.set(op.id, op.payload);
    else if (op.kind === 'reminder_delete') rMap.delete(op.id);
  }

  safeWriteJson('autogarage_vehicles_store', Array.from(vMap.values()));
  safeWriteJson('autogarage_expenses_store', Array.from(eMap.values()));
  safeWriteJson('autogarage_billing_docs_store', Array.from(bMap.values()));
  safeWriteJson('autogarage_warranties_store', Array.from(wMap.values()));
  safeWriteJson('autogarage_reminders_store', Array.from(rMap.values()));
}

export function getPendingSyncOps(ownerUid: string): TeamPendingSyncOp[] {
  const list = safeReadJson<TeamPendingSyncOp[]>(`${TEAM_PENDING_SYNC_PREFIX}${ownerUid}`, []);
  return Array.isArray(list) ? list : [];
}

export function recordEmployeePendingOp(ownerUid: string, op: TeamPendingSyncOp): void {
  const current = getPendingSyncOps(ownerUid);
  safeWriteJson(`${TEAM_PENDING_SYNC_PREFIX}${ownerUid}`, [...current, op]);
}

export async function syncPendingEmployeeChangesToCloud(ownerUid: string): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== ownerUid) return;
  const ops = getPendingSyncOps(ownerUid);
  if (ops.length === 0) return;

  for (const op of ops) {
    try {
      if (op.kind === 'vehicle_upsert') {
        await setDoc(doc(db, 'vehicles', op.id), stripUndefined({ ...op.payload, userId: ownerUid }), {
          merge: true,
        });
      } else if (op.kind === 'vehicle_delete') {
        await deleteDoc(doc(db, 'vehicles', op.id));
      } else if (op.kind === 'expense_upsert') {
        await setDoc(
          doc(db, 'vehicles', op.vehicleId, 'expenses', op.id),
          stripUndefined({ ...op.payload, userId: ownerUid }),
          { merge: true }
        );
      } else if (op.kind === 'expense_delete') {
        await deleteDoc(doc(db, 'vehicles', op.vehicleId, 'expenses', op.id));
      } else if (op.kind === 'repair_upsert') {
        await setDoc(
          doc(db, 'vehicles', op.vehicleId, 'repairs', op.id),
          stripUndefined({ ...op.payload, userId: ownerUid }),
          { merge: true }
        );
      } else if (op.kind === 'billing_upsert') {
        await setDoc(
          doc(db, 'billing_documents', op.id),
          stripUndefined({ ...op.payload, userId: ownerUid }),
          { merge: true }
        );
      } else if (op.kind === 'warranty_upsert') {
        const w = { ...op.payload, userId: ownerUid };
        await setDoc(
          doc(db, GARAGE_DOCUMENTS_COLLECTION, op.id),
          stripUndefined({
            id: w.id,
            userId: ownerUid,
            garageId: w.garageId || DEFAULT_GARAGE_ID,
            title: `Garantie N° ${w.docNumber}`.slice(0, 160),
            category: 'contrats',
            bindingType: w.vehicleId ? 'vehicle' : 'client',
            vehicleId: w.vehicleId,
            clientName: w.buyerName || 'Client',
            fileName: `Garantie_${w.docNumber}.html`,
            mimeType: 'text/html',
            fileSize: 120,
            fileUrl: `data:text/html;charset=utf-8,${encodeURIComponent(w.docNumber)}`,
            documentDate: w.startDate,
            createdAt: w.createdAt,
            updatedAt: w.updatedAt,
            recordKind: 'warranty',
            warrantyData: w,
          }),
          { merge: true }
        );
      } else if (op.kind === 'reminder_upsert') {
        const r = { ...op.payload, userId: ownerUid };
        await setDoc(
          doc(db, GARAGE_DOCUMENTS_COLLECTION, op.id),
          stripUndefined({
            id: r.id,
            userId: ownerUid,
            garageId: r.garageId || DEFAULT_GARAGE_ID,
            title: r.text.slice(0, 160),
            category: 'documents_administratifs',
            bindingType: r.vehicleId ? 'vehicle' : 'client',
            vehicleId: r.vehicleId,
            vehicleLabel: r.vehicleLabel,
            clientName: r.vehicleId ? undefined : 'Rappel général',
            fileName: `Rappel_${r.id}.txt`,
            mimeType: 'text/plain',
            fileSize: Math.max(1, r.text.length),
            fileUrl: `data:text/plain;charset=utf-8,${encodeURIComponent(r.text)}`,
            documentDate: r.date,
            createdAt: r.createdAt,
            updatedAt: r.updatedAt,
            recordKind: 'reminder',
            reminderData: r,
          }),
          { merge: true }
        );
      } else if (op.kind === 'reminder_delete') {
        await deleteDoc(doc(db, GARAGE_DOCUMENTS_COLLECTION, op.id));
      } else if (op.kind === 'notification_create') {
        await setDoc(
          doc(db, TEAM_NOTIFICATIONS_COLLECTION, op.id),
          stripUndefined({ ...op.payload, ownerUid, ownerUserId: ownerUid, read: Boolean(op.payload.read) }),
          { merge: true }
        );
      }
    } catch (err) {
      console.warn('syncPendingEmployeeChangesToCloud item warning:', op.kind, err);
    }
  }

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(`${TEAM_PENDING_SYNC_PREFIX}${ownerUid}`);
    }
  } catch {
    // ignore
  }
}

// --- Team Action Notifications (Emitted ONLY by Employee -> Visible ONLY to Owner) ---

export function getLocalTeamNotifications(ownerUid: string): TeamActionNotification[] {
  const list = safeReadJson<TeamActionNotification[]>(
    `${TEAM_NOTIFICATIONS_PREFIX}${ownerUid}`,
    []
  );
  return Array.isArray(list) ? list : [];
}

export async function emitTeamActionNotification(input: {
  session: ActiveTeamSession | null | undefined;
  actionType: TeamActionNotificationType;
  garageId?: string;
  vehicleId?: string;
  vehicleLabel?: string;
  billingDocId?: string;
  warrantyId?: string;
  docNumber?: string;
  amount?: number;
  statusLabel?: string;
  details?: string;
}): Promise<TeamActionNotification | null> {
  // CRITICAL: Owner's own actions NEVER generate employee notifications
  if (!input.session || input.session.role !== 'employee') {
    return null;
  }

  const now = new Date().toISOString();
  const id = generateTeamId('tnotif');
  const notif: TeamActionNotification = stripUndefined({
    id,
    ownerUid: input.session.ownerUid,
    ownerUserId: input.session.ownerUid,
    garageId: input.garageId || input.session.garageId || DEFAULT_GARAGE_ID,
    actorRole: 'employee',
    actorMemberId: input.session.memberId,
    actorName: input.session.employeeName,
    actorEmail: input.session.employeeEmail,
    actionType: input.actionType,
    vehicleId: input.vehicleId,
    vehicleLabel: input.vehicleLabel?.slice(0, 160),
    billingDocId: input.billingDocId,
    warrantyId: input.warrantyId,
    docNumber: input.docNumber?.slice(0, 60),
    amount: typeof input.amount === 'number' && Number.isFinite(input.amount) ? Math.max(0, input.amount) : undefined,
    statusLabel: input.statusLabel?.slice(0, 80),
    details: input.details?.slice(0, 300),
    read: false,
    createdAt: now,
  });

  const existing = getLocalTeamNotifications(input.session.ownerUid);
  safeWriteJson(
    `${TEAM_NOTIFICATIONS_PREFIX}${input.session.ownerUid}`,
    [notif, ...existing].slice(0, 150),
    TEAM_UPDATED_EVENT
  );

  if (auth.currentUser) {
    try {
      await setDoc(doc(db, TEAM_NOTIFICATIONS_COLLECTION, id), notif);
    } catch (err) {
      console.warn('emitTeamActionNotification firestore warning:', err);
      recordEmployeePendingOp(input.session.ownerUid, {
        kind: 'notification_create',
        id,
        payload: notif,
        timestamp: now,
      });
    }
  } else {
    recordEmployeePendingOp(input.session.ownerUid, {
      kind: 'notification_create',
      id,
      payload: notif,
      timestamp: now,
    });
  }

  return notif;
}

export async function markTeamNotificationsRead(
  ownerUid: string,
  notificationIds: string[]
): Promise<void> {
  if (!ownerUid || notificationIds.length === 0) return;
  const idSet = new Set(notificationIds);
  const localList = getLocalTeamNotifications(ownerUid);
  if (localList.length > 0) {
    safeWriteJson(
      `${TEAM_NOTIFICATIONS_PREFIX}${ownerUid}`,
      localList.map((n) => (idSet.has(n.id) ? { ...n, read: true } : n)),
      TEAM_UPDATED_EVENT
    );
  }
  if (auth.currentUser && auth.currentUser.uid === ownerUid) {
    await Promise.all(
      notificationIds.map((id) =>
        updateDoc(doc(db, TEAM_NOTIFICATIONS_COLLECTION, id), { read: true }).catch(() => {})
      )
    );
  }
}

export function subscribeTeamNotifications(
  ownerUid: string,
  onData: (notifications: TeamActionNotification[]) => void
): () => void {
  const belongsToOwner = (n: TeamActionNotification): boolean => {
    const resolved = n.ownerUserId || n.ownerUid;
    return resolved === ownerUid;
  };

  const emitMerged = (cloudList?: TeamActionNotification[]) => {
    const localList = getLocalTeamNotifications(ownerUid).filter(belongsToOwner);
    if (!cloudList) {
      onData(localList.slice(0, 30));
      return;
    }
    const map = new Map<string, TeamActionNotification>();
    for (const n of localList) map.set(n.id, n);
    for (const n of cloudList) map.set(n.id, n);
    const merged = Array.from(map.values())
      .filter(belongsToOwner)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 30);
    onData(merged);
  };

  if (auth.currentUser && auth.currentUser.uid === ownerUid) {
    const q = query(
      collection(db, TEAM_NOTIFICATIONS_COLLECTION),
      where('ownerUid', '==', ownerUid),
      limit(30)
    );
    const unsubSnap = onSnapshot(
      q,
      (snap) => {
        const cloudList: TeamActionNotification[] = [];
        snap.forEach((docSnap) => {
          const raw = docSnap.data() as TeamActionNotification;
          if (raw && raw.actorRole === 'employee' && belongsToOwner(raw)) {
            cloudList.push({ ...raw, id: docSnap.id });
          }
        });
        emitMerged(cloudList);
      },
      (error) => {
        console.warn('subscribeTeamNotifications fallback to local:', error);
        emitMerged();
      }
    );
    const listener = () => emitMerged();
    window.addEventListener(TEAM_UPDATED_EVENT, listener);
    return () => {
      unsubSnap();
      window.removeEventListener(TEAM_UPDATED_EVENT, listener);
    };
  }

  emitMerged();
  const listener = () => emitMerged();
  window.addEventListener(TEAM_UPDATED_EVENT, listener);
  return () => window.removeEventListener(TEAM_UPDATED_EVENT, listener);
}
