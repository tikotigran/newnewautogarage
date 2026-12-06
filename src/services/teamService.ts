import { initializeApp, deleteApp, getApps } from 'firebase/app';
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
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
  buildSafeTeamMemberDocId,
  buildTeamAccessDocumentPayload,
  buildTeamMemberSubcollectionPayload,
  hashTeamPassword,
  isFirestorePermissionDeniedError,
  isTeamAccessRecordActive,
  isValidEmployeeEmail,
  isValidEmployeePassword,
  normalizeEmail,
  normalizeTeamPermissions,
  resolveTeamRecordOwnerUid,
  verifyTeamPassword,
} from '../utils/teamAccess';

const GARAGE_DOCUMENTS_COLLECTION = 'garage_documents';
const TEAM_ACCESS_COLLECTION = 'team_access';
const TEAM_MEMBERS_COLLECTION = 'team_members';
const TEAM_NOTIFICATIONS_COLLECTION = 'team_notifications';
const USERS_COLLECTION = 'users';
const EMPLOYEE_AUTH_WORKER_NAME = 'EmployeeAuthWorker';

export const TEAM_DIRECTORY_KEY = 'autogarage_team_directory_v1';
export const ACTIVE_TEAM_SESSION_KEY = 'autogarage_active_team_session_v1';
export const TEAM_WORKSPACE_MIRROR_PREFIX = 'autogarage_team_workspace_mirror_v1_';
export const TEAM_PENDING_SYNC_PREFIX = 'autogarage_team_pending_sync_v1_';
export const TEAM_NOTIFICATIONS_PREFIX = 'autogarage_team_notifications_v1_';
export const TEAM_UPDATED_EVENT = 'autogarage_team_updated';

interface StoredTeamAccessDoc {
  email?: string;
  employeeEmail?: string;
  employeeUid?: string;
  employeeFirebaseUid?: string;
  memberId?: string;
  ownerUid?: string;
  ownerUserId?: string;
  ownerEmail?: string;
  ownerDisplayName?: string;
  garageId?: string;
  garageName?: string;
  name?: string;
  displayName?: string;
  blocked?: boolean;
  status?: 'active' | 'blocked' | string;
  permissions?: Partial<TeamPermissions>;
  passwordHash?: string;
  createdAt?: string;
  updatedAt?: string;
}

function ownerTeamMembersCol(ownerUid: string) {
  return collection(db, USERS_COLLECTION, ownerUid, TEAM_MEMBERS_COLLECTION);
}

function ownerTeamMemberDocRef(ownerUid: string, memberId: string) {
  return doc(db, USERS_COLLECTION, ownerUid, TEAM_MEMBERS_COLLECTION, memberId);
}

function teamAccessEmailDocRef(email: string) {
  return doc(db, TEAM_ACCESS_COLLECTION, normalizeEmail(email));
}

function resolveRecordOwnerUid(data?: { ownerUid?: string; ownerUserId?: string } | null): string {
  return resolveTeamRecordOwnerUid(data);
}

function resolveTeamRecordEmail(
  data?: { employeeEmail?: string; email?: string } | null
): string {
  return normalizeEmail(data?.email || data?.employeeEmail || '');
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

function toFirestoreSubTeamMemberDoc(member: TeamMemberRecord) {
  return stripUndefined(buildTeamMemberSubcollectionPayload(member));
}

function toFirestoreEmailTeamAccessDoc(member: TeamMemberRecord) {
  return buildTeamAccessDocumentPayload({
    email: member.email,
    employeeUid: member.employeeFirebaseUid,
    memberId: member.id,
    ownerUserId: member.ownerUid,
    ownerEmail: member.ownerEmail,
    ownerDisplayName: member.ownerDisplayName,
    garageId: member.garageId || DEFAULT_GARAGE_ID,
    garageName: member.garageName,
    name: member.displayName,
    blocked: member.blocked,
    permissions: member.permissions,
    createdAt: member.createdAt,
    updatedAt: member.updatedAt,
  });
}

async function provisionSecondaryFirebaseAuthUser(
  email: string,
  password: string
): Promise<{ uid?: string; emailAlreadyInUse: boolean }> {
  if (!auth.currentUser) {
    return { uid: undefined, emailAlreadyInUse: false };
  }

  const existingWorker = getApps().find((a) => a.name === EMPLOYEE_AUTH_WORKER_NAME);
  if (existingWorker) {
    await deleteApp(existingWorker).catch(() => {});
  }

  let workerApp: ReturnType<typeof initializeApp> | null = null;
  let workerAuth: ReturnType<typeof getAuth> | null = null;
  try {
    workerApp = initializeApp(firebaseConfig, EMPLOYEE_AUTH_WORKER_NAME);
    workerAuth = getAuth(workerApp);
    const cred = await createUserWithEmailAndPassword(workerAuth, email, password);
    const uid = cred.user?.uid;
    await firebaseSignOut(workerAuth).catch(() => {});
    return { uid, emailAlreadyInUse: false };
  } catch (err: unknown) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code || '').toLowerCase()
        : '';
    if (code.includes('email-already-in-use')) {
      // Account already existed in Firebase Auth: try resolving UID in isolated worker if passwords match,
      // and always continue so team_access/{normalizedEmail} & users/{ownerUserId}/team_members link properly.
      let existingUid: string | undefined;
      if (workerAuth) {
        try {
          const signInCred = await signInWithEmailAndPassword(workerAuth, email, password);
          existingUid = signInCred.user?.uid;
        } catch {
          // Different password or provider — still proceed to link Firestore records
        } finally {
          await firebaseSignOut(workerAuth).catch(() => {});
        }
      }
      return { uid: existingUid, emailAlreadyInUse: true };
    }
    if (code.includes('invalid-email')) {
      throw new Error('INVALID_EMPLOYEE_EMAIL');
    }
    if (code.includes('weak-password')) {
      throw new Error('INVALID_EMPLOYEE_PASSWORD');
    }
    console.warn('EmployeeAuthWorker provision warning:', err);
    return { uid: undefined, emailAlreadyInUse: false };
  } finally {
    if (workerAuth) {
      await firebaseSignOut(workerAuth).catch(() => {});
    }
    if (workerApp) {
      await deleteApp(workerApp).catch(() => {});
    }
  }
}

function normalizeTeamMemberSnapshot(
  docId: string,
  raw: Omit<Partial<TeamMemberRecord>, 'permissions'> & {
    permissions?: Partial<TeamPermissions>;
    ownerUserId?: string;
    status?: string;
    name?: string;
    employeeUid?: string;
    employeeEmail?: string;
  },
  fallbackOwnerUid: string
): TeamMemberRecord | null {
  const email = normalizeEmail(raw.email || raw.employeeEmail || '');
  if (!email) return null;
  const ownerUid = resolveRecordOwnerUid(raw) || fallbackOwnerUid;
  const blocked = raw.blocked === true || String(raw.status || '').toLowerCase() === 'blocked';
  const displayName =
    String(raw.name || raw.displayName || '').trim() || email.split('@')[0] || 'Employé';
  const employeeFirebaseUid =
    String(raw.employeeUid || raw.employeeFirebaseUid || '').trim() || undefined;
  return {
    id: docId,
    ownerUid,
    ownerEmail: raw.ownerEmail,
    ownerDisplayName: raw.ownerDisplayName,
    garageId: raw.garageId || DEFAULT_GARAGE_ID,
    garageName: raw.garageName,
    email,
    displayName,
    role: 'employee',
    passwordHash: raw.passwordHash || '',
    employeeFirebaseUid,
    blocked,
    permissions: normalizeTeamPermissions(raw.permissions),
    lastLoginAt: raw.lastLoginAt,
    createdAt: raw.createdAt || raw.updatedAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || raw.createdAt || new Date().toISOString(),
  };
}

export function subscribeTeamMembers(
  ownerUid: string,
  onData: (members: TeamMemberRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  let subcolMembers: TeamMemberRecord[] | null = null;
  let accessFallbackMembers: TeamMemberRecord[] | null = null;

  const syncMergedCloudOrLocal = (hasCloudResponse: boolean) => {
    if (!hasCloudResponse) {
      const localForOwner = getLocalTeamDirectory().filter((m) => m.ownerUid === ownerUid);
      onData(localForOwner);
      return;
    }

    const byEmail = new Map<string, TeamMemberRecord>();

    for (const m of accessFallbackMembers || []) {
      byEmail.set(normalizeEmail(m.email), m);
    }
    for (const m of subcolMembers || []) {
      const key = normalizeEmail(m.email);
      const existing = byEmail.get(key);
      if (!existing || (m.updatedAt || '') >= (existing.updatedAt || '')) {
        byEmail.set(key, m);
      }
    }

    const merged = Array.from(byEmail.values()).sort((a, b) =>
      (b.updatedAt || '').localeCompare(a.updatedAt || '')
    );
    const otherOwners = getLocalTeamDirectory().filter((m) => m.ownerUid !== ownerUid);
    safeWriteJson(TEAM_DIRECTORY_KEY, [...otherOwners, ...merged]);
    onData(merged);
  };

  if (auth.currentUser && auth.currentUser.uid === ownerUid) {
    // 1. Primary owner subcollection: users/{ownerUserId}/team_members
    const subcolQuery = query(ownerTeamMembersCol(ownerUid), limit(25));
    const unsubSubcol = onSnapshot(
      subcolQuery,
      (snap) => {
        const list: TeamMemberRecord[] = [];
        snap.forEach((docSnap) => {
          const normalized = normalizeTeamMemberSnapshot(
            docSnap.id,
            docSnap.data() as Partial<TeamMemberRecord> & {
              ownerUserId?: string;
              status?: string;
              name?: string;
              employeeUid?: string;
            },
            ownerUid
          );
          if (normalized) list.push(normalized);
        });
        subcolMembers = list;
        syncMergedCloudOrLocal(true);
      },
      (error) => {
        console.warn('subscribeTeamMembers subcollection warning:', error);
        onError?.(error);
        syncMergedCloudOrLocal(accessFallbackMembers !== null);
      }
    );

    // 2. Fallback live listener on root team_access filtered by ownerUserId
    const accessQuery = query(
      collection(db, TEAM_ACCESS_COLLECTION),
      where('ownerUserId', '==', ownerUid),
      limit(25)
    );
    const unsubAccess = onSnapshot(
      accessQuery,
      (snap) => {
        const list: TeamMemberRecord[] = [];
        snap.forEach((docSnap) => {
          const data = docSnap.data() as StoredTeamAccessDoc;
          const fallbackId =
            String(data.memberId || '').trim() ||
            buildSafeTeamMemberDocId(
              resolveTeamRecordEmail(data) || docSnap.id,
              data.employeeUid || data.employeeFirebaseUid
            );
          const normalized = normalizeTeamMemberSnapshot(
            fallbackId,
            {
              ...data,
              email: resolveTeamRecordEmail(data) || docSnap.id,
            },
            ownerUid
          );
          if (normalized) list.push(normalized);
        });
        accessFallbackMembers = list;
        syncMergedCloudOrLocal(true);
      },
      (error) => {
        console.warn('subscribeTeamMembers team_access fallback warning:', error);
        if (subcolMembers === null) {
          onError?.(error);
        }
        syncMergedCloudOrLocal(subcolMembers !== null);
      }
    );

    return () => {
      unsubSubcol();
      unsubAccess();
    };
  }

  syncMergedCloudOrLocal(false);
  const listener = () => syncMergedCloudOrLocal(false);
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
  const emailTakenByOther = directory.find(
    (m) => normalizeEmail(m.email) === cleanEmail && m.ownerUid !== input.ownerUid
  );
  if (emailTakenByOther) {
    throw new Error('EMPLOYEE_EMAIL_IN_USE');
  }

  const now = new Date().toISOString();
  const passwordHash = await hashTeamPassword(input.password);
  const { uid: employeeUid } = await provisionSecondaryFirebaseAuthUser(cleanEmail, input.password);

  // Check if owner already has a subcollection record for this email so we reuse its ID cleanly
  let existingSubMemberId: string | undefined;
  let existingCreatedAt: string | undefined;
  if (auth.currentUser && auth.currentUser.uid === input.ownerUid) {
    try {
      const existingSnap = await getDocs(query(ownerTeamMembersCol(input.ownerUid), limit(25)));
      existingSnap.forEach((d) => {
        const data = d.data() as { email?: string; createdAt?: string };
        if (normalizeEmail(data.email || '') === cleanEmail) {
          existingSubMemberId = d.id;
          existingCreatedAt = data.createdAt;
        }
      });
    } catch {
      // Ignore pre-check failures; write path below will surface real permission errors
    }
  } else {
    const localExisting = directory.find(
      (m) => m.ownerUid === input.ownerUid && normalizeEmail(m.email) === cleanEmail
    );
    existingSubMemberId = localExisting?.id;
    existingCreatedAt = localExisting?.createdAt;
  }

  const memberDocId =
    (employeeUid && buildSafeTeamMemberDocId(cleanEmail, employeeUid)) ||
    existingSubMemberId ||
    buildSafeTeamMemberDocId(cleanEmail);

  const member: TeamMemberRecord = stripUndefined({
    id: memberDocId,
    ownerUid: input.ownerUid,
    ownerEmail: input.ownerEmail?.trim() || undefined,
    ownerDisplayName: input.ownerDisplayName?.trim() || undefined,
    garageId: input.garageId || DEFAULT_GARAGE_ID,
    garageName: input.garageName?.trim() || undefined,
    email: cleanEmail,
    displayName: input.displayName.trim() || cleanEmail.split('@')[0],
    role: 'employee',
    passwordHash,
    employeeFirebaseUid: employeeUid,
    blocked: false,
    permissions: normalizeTeamPermissions(input.permissions || DEFAULT_TEAM_PERMISSIONS),
    createdAt: existingCreatedAt || now,
    updatedAt: now,
  });

  if (auth.currentUser && auth.currentUser.uid === input.ownerUid) {
    const { docId: accessDocId, payload: accessPayload } = toFirestoreEmailTeamAccessDoc(member);
    const subMemberPayload = toFirestoreSubTeamMemberDoc(member);

    try {
      await setDoc(teamAccessEmailDocRef(accessDocId), stripUndefined(accessPayload));
    } catch (err) {
      setLocalTeamDirectory(directory);
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `${TEAM_ACCESS_COLLECTION}/${accessDocId}`
      );
    }

    try {
      await setDoc(ownerTeamMemberDocRef(input.ownerUid, memberDocId), subMemberPayload);
    } catch (err) {
      setLocalTeamDirectory(directory);
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `${USERS_COLLECTION}/${input.ownerUid}/${TEAM_MEMBERS_COLLECTION}/${memberDocId}`
      );
    }
  }

  const nextDirectory = [
    member,
    ...directory.filter(
      (m) => !(m.ownerUid === input.ownerUid && (m.id === member.id || normalizeEmail(m.email) === cleanEmail))
    ),
  ];
  setLocalTeamDirectory(nextDirectory);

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
      const snap = await getDoc(ownerTeamMemberDocRef(ownerUid, memberId));
      if (snap.exists()) {
        const normalized = normalizeTeamMemberSnapshot(
          snap.id,
          snap.data() as Partial<TeamMemberRecord>,
          ownerUid
        );
        if (normalized) existing = normalized;
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.GET,
        `${USERS_COLLECTION}/${ownerUid}/${TEAM_MEMBERS_COLLECTION}/${memberId}`
      );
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

  const nextDir = directory.some((m) => m.id === memberId && m.ownerUid === ownerUid)
    ? directory.map((m) => (m.id === memberId && m.ownerUid === ownerUid ? updated : m))
    : [updated, ...directory];
  setLocalTeamDirectory(nextDir);

  if (auth.currentUser && auth.currentUser.uid === ownerUid) {
    const { docId: accessDocId, payload: accessPayload } = toFirestoreEmailTeamAccessDoc(updated);
    const subMemberPayload = toFirestoreSubTeamMemberDoc(updated);

    try {
      await setDoc(teamAccessEmailDocRef(accessDocId), stripUndefined(accessPayload));
    } catch (err) {
      setLocalTeamDirectory(directory);
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `${TEAM_ACCESS_COLLECTION}/${accessDocId}`
      );
    }

    try {
      await setDoc(ownerTeamMemberDocRef(ownerUid, memberId), subMemberPayload);
    } catch (err) {
      setLocalTeamDirectory(directory);
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `${USERS_COLLECTION}/${ownerUid}/${TEAM_MEMBERS_COLLECTION}/${memberId}`
      );
    }
  }

  return updated;
}

export async function deleteTeamEmployee(
  ownerUid: string,
  memberId: string,
  employeeEmail?: string
): Promise<void> {
  const directory = getLocalTeamDirectory();
  const target = directory.find((m) => m.id === memberId && m.ownerUid === ownerUid);

  if (auth.currentUser && auth.currentUser.uid === ownerUid) {
    let cleanEmail = normalizeEmail(employeeEmail || target?.email || '');
    let employeeFirebaseUid = target?.employeeFirebaseUid;

    try {
      const subSnap = await getDoc(ownerTeamMemberDocRef(ownerUid, memberId));
      if (subSnap.exists()) {
        const subData = subSnap.data() as {
          email?: string;
          employeeUid?: string;
          employeeFirebaseUid?: string;
        };
        if (!cleanEmail) cleanEmail = normalizeEmail(subData.email || '');
        if (!employeeFirebaseUid) {
          employeeFirebaseUid = subData.employeeUid || subData.employeeFirebaseUid;
        }
        await deleteDoc(ownerTeamMemberDocRef(ownerUid, memberId));
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.DELETE,
        `${USERS_COLLECTION}/${ownerUid}/${TEAM_MEMBERS_COLLECTION}/${memberId}`
      );
    }

    if (cleanEmail) {
      try {
        await deleteDoc(teamAccessEmailDocRef(cleanEmail));
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.DELETE,
          `${TEAM_ACCESS_COLLECTION}/${cleanEmail}`
        );
      }
    }

    // Best-effort cleanup of any legacy UID-keyed / root team_members docs
    if (employeeFirebaseUid) {
      await deleteDoc(doc(db, TEAM_ACCESS_COLLECTION, employeeFirebaseUid)).catch(() => {});
    }
    await deleteDoc(doc(db, TEAM_MEMBERS_COLLECTION, memberId)).catch(() => {});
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

async function selfLinkEmployeeUidIfMissing(
  firebaseUid: string,
  cleanEmail: string,
  data: StoredTeamAccessDoc
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== firebaseUid) return;
  const existingUid = String(data.employeeUid || data.employeeFirebaseUid || '').trim();
  if (existingUid === firebaseUid) return;
  try {
    await updateDoc(teamAccessEmailDocRef(cleanEmail), {
      employeeUid: firebaseUid,
      employeeFirebaseUid: firebaseUid,
      updatedAt: new Date().toISOString(),
    });
  } catch {
    // Non-fatal if rule denies self-link
  }
}

export async function resolveEmployeeSessionFromFirebaseUser(firebaseUser: {
  uid: string;
  email?: string | null;
}): Promise<ActiveTeamSession | null> {
  if (!firebaseUser?.uid) return null;
  const now = new Date().toISOString();
  const cleanEmail = normalizeEmail(firebaseUser.email || '');

  try {
    // 1. FIRST: targeted point-read on team_access/{normalizedEmail}
    if (cleanEmail) {
      const emailSnap = await getDoc(teamAccessEmailDocRef(cleanEmail));
      if (emailSnap.exists()) {
        const data = emailSnap.data() as StoredTeamAccessDoc;
        if (!isTeamAccessRecordActive(data)) {
          clearActiveTeamSession();
          throw createTeamAccessError('employee-access-blocked', 'EMPLOYEE_ACCESS_BLOCKED');
        }
        const resolvedOwnerUid = resolveRecordOwnerUid(data);
        if (resolvedOwnerUid) {
          await selfLinkEmployeeUidIfMissing(firebaseUser.uid, cleanEmail, data);
          const resolvedMemberId = String(
            data.memberId || buildSafeTeamMemberDocId(cleanEmail, firebaseUser.uid)
          ).trim();
          const session: ActiveTeamSession = {
            role: 'employee',
            memberId: resolvedMemberId,
            ownerUid: resolvedOwnerUid,
            ownerEmail: data.ownerEmail,
            ownerDisplayName: data.ownerDisplayName,
            garageId: data.garageId || DEFAULT_GARAGE_ID,
            garageName: data.garageName,
            employeeEmail: resolveTeamRecordEmail(data) || cleanEmail,
            employeeName: String(data.name || data.displayName || cleanEmail || 'Employé').trim(),
            permissions: normalizeTeamPermissions(data.permissions),
            loggedInAt: now,
          };
          restoreTeamWorkspaceMirror(session.ownerUid, session.garageId);
          saveActiveTeamSession(session);
          return session;
        }
      }
    }

    // 2. Legacy fallback: point-read by Firebase UID in case an older record was UID-keyed
    try {
      const legacySnap = await getDoc(doc(db, TEAM_ACCESS_COLLECTION, firebaseUser.uid));
      if (legacySnap.exists()) {
        const directData = legacySnap.data() as StoredTeamAccessDoc;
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
              memberId: String(directData.memberId || legacySnap.id).trim(),
              ownerUid: resolvedOwnerUid,
              ownerEmail: directData.ownerEmail,
              ownerDisplayName: directData.ownerDisplayName,
              garageId: directData.garageId || DEFAULT_GARAGE_ID,
              garageName: directData.garageName,
              employeeEmail: directEmail || cleanEmail,
              employeeName: String(
                directData.name || directData.displayName || cleanEmail || 'Employé'
              ).trim(),
              permissions: normalizeTeamPermissions(directData.permissions),
              loggedInAt: now,
            };
            restoreTeamWorkspaceMirror(session.ownerUid, session.garageId);
            saveActiveTeamSession(session);
            return session;
          }
        }
      }
    } catch (legacyErr) {
      if (legacyErr instanceof Error && legacyErr.message === 'EMPLOYEE_ACCESS_BLOCKED') {
        throw legacyErr;
      }
      if (!isFirestorePermissionDeniedError(legacyErr)) {
        throw legacyErr;
      }
    }

    // 3. Offline / same-browser local directory fallback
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

  // 1. Live Firestore listener on team_access/{normalizedEmail} & users/{ownerUid}/team_members/{memberId}
  if (firebaseUid && firebaseUid !== currentSession.ownerUid) {
    const cleanEmail = normalizeEmail(currentSession.employeeEmail || '');
    if (cleanEmail) {
      let hadAccessDoc = false;
      const unsubEmailAccess = onSnapshot(
        teamAccessEmailDocRef(cleanEmail),
        (snap) => {
          if (!snap.exists()) {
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
          const nextName = String(
            data.name || data.displayName || currentSession.employeeName
          ).trim();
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
          console.warn('subscribeEmployeeAccessForSession email listener warning:', err);
        }
      );
      unsubs.push(unsubEmailAccess);
    }

    if (currentSession.memberId && currentSession.ownerUid) {
      let hadSubMemberDoc = false;
      const unsubSubMember = onSnapshot(
        ownerTeamMemberDocRef(currentSession.ownerUid, currentSession.memberId),
        (snap) => {
          if (!snap.exists()) {
            if (hadSubMemberDoc) {
              clearActiveTeamSession();
              onRevoked('deleted');
            }
            return;
          }
          hadSubMemberDoc = true;
          const member = snap.data() as TeamMemberRecord & {
            ownerUserId?: string;
            status?: string;
            name?: string;
          };
          if (!isTeamAccessRecordActive(member)) {
            clearActiveTeamSession();
            onRevoked('blocked');
            return;
          }
          const nextOwnerUid = resolveRecordOwnerUid(member) || currentSession.ownerUid;
          const nextPermissions = normalizeTeamPermissions(member.permissions);
          const nextName = String(
            member.name || member.displayName || currentSession.employeeName
          ).trim();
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
      unsubs.push(unsubSubMember);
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

  const directory = getLocalTeamDirectory();
  const localMember = directory.find((m) => normalizeEmail(m.email) === cleanEmail);
  if (localMember) {
    if (localMember.blocked) {
      return { status: 'blocked', member: localMember };
    }
    const valid = await verifyTeamPassword(password, localMember.passwordHash);
    if (!valid) {
      return { status: 'invalid_password', member: localMember };
    }

    const now = new Date().toISOString();
    const updatedMember: TeamMemberRecord = { ...localMember, email: cleanEmail, lastLoginAt: now };
    setLocalTeamDirectory(
      directory.map((m) => (m.id === localMember.id ? updatedMember : m))
    );

    restoreTeamWorkspaceMirror(localMember.ownerUid, localMember.garageId);

    const session: ActiveTeamSession = {
      role: 'employee',
      memberId: localMember.id,
      ownerUid: localMember.ownerUid,
      ownerEmail: localMember.ownerEmail,
      ownerDisplayName: localMember.ownerDisplayName,
      garageId: localMember.garageId || DEFAULT_GARAGE_ID,
      garageName: localMember.garageName,
      employeeEmail: cleanEmail,
      employeeName: localMember.displayName,
      permissions: normalizeTeamPermissions(localMember.permissions),
      loggedInAt: now,
    };
    saveActiveTeamSession(session);
    return { status: 'ok', session, member: updatedMember };
  }

  // If user is already signed in with Firebase Auth, run targeted point-read on team_access/{normalizedEmail}
  if (auth.currentUser) {
    try {
      const snap = await getDoc(teamAccessEmailDocRef(cleanEmail));
      if (snap.exists()) {
        const data = snap.data() as StoredTeamAccessDoc;
        if (!isTeamAccessRecordActive(data)) {
          return { status: 'blocked' };
        }
        const resolvedOwnerUid = resolveRecordOwnerUid(data);
        if (resolvedOwnerUid) {
          const now = new Date().toISOString();
          const session: ActiveTeamSession = {
            role: 'employee',
            memberId: String(data.memberId || buildSafeTeamMemberDocId(cleanEmail)).trim(),
            ownerUid: resolvedOwnerUid,
            ownerEmail: data.ownerEmail,
            ownerDisplayName: data.ownerDisplayName,
            garageId: data.garageId || DEFAULT_GARAGE_ID,
            garageName: data.garageName,
            employeeEmail: cleanEmail,
            employeeName: String(data.name || data.displayName || cleanEmail).trim(),
            permissions: normalizeTeamPermissions(data.permissions),
            loggedInAt: now,
          };
          restoreTeamWorkspaceMirror(resolvedOwnerUid, data.garageId);
          saveActiveTeamSession(session);
          return { status: 'ok', session };
        }
      }
    } catch (err) {
      if (isFirestorePermissionDeniedError(err)) {
        return {
          status: 'permission_denied',
          errorMessage: err instanceof Error ? err.message : String(err),
        };
      }
    }
  }

  return { status: 'not_found' };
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
