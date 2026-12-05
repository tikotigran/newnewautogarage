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
  onSnapshot,
  query,
  setDoc,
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
  isValidEmployeeEmail,
  isValidEmployeePassword,
  normalizeEmail,
  normalizeTeamPermissions,
  verifyTeamPassword,
} from '../utils/teamAccess';

const GARAGE_DOCUMENTS_COLLECTION = 'garage_documents';
const TEAM_MEMBER_RECORD_KIND = 'team_member';
const TEAM_NOTIFICATION_RECORD_KIND = 'team_notification';

export const TEAM_DIRECTORY_KEY = 'autogarage_team_directory_v1';
export const ACTIVE_TEAM_SESSION_KEY = 'autogarage_active_team_session_v1';
export const TEAM_WORKSPACE_MIRROR_PREFIX = 'autogarage_team_workspace_mirror_v1_';
export const TEAM_PENDING_SYNC_PREFIX = 'autogarage_team_pending_sync_v1_';
export const TEAM_NOTIFICATIONS_PREFIX = 'autogarage_team_notifications_v1_';
export const TEAM_UPDATED_EVENT = 'autogarage_team_updated';

interface StoredTeamMemberEnvelope extends Omit<GarageDocument, 'fileUrl'> {
  fileUrl: string;
  recordKind: 'team_member';
  teamMemberData: TeamMemberRecord;
}

interface StoredTeamNotificationEnvelope extends Omit<GarageDocument, 'fileUrl'> {
  fileUrl: string;
  recordKind: 'team_notification';
  teamNotificationData: TeamActionNotification;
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
      if (v !== undefined) {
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

// --- Team Directory (Local + Firestore Envelope) ---

export function getLocalTeamDirectory(): TeamMemberRecord[] {
  const list = safeReadJson<TeamMemberRecord[]>(TEAM_DIRECTORY_KEY, []);
  return Array.isArray(list) ? list : [];
}

function setLocalTeamDirectory(list: TeamMemberRecord[]): void {
  safeWriteJson(TEAM_DIRECTORY_KEY, list, TEAM_UPDATED_EVENT);
}

function toFirestoreTeamMemberEnvelope(member: TeamMemberRecord): StoredTeamMemberEnvelope {
  const summary = `Employee: ${member.displayName} (${member.email}) · Blocked: ${member.blocked}`;
  return stripUndefined({
    id: member.id,
    userId: member.ownerUid,
    garageId: member.garageId || DEFAULT_GARAGE_ID,
    title: `Accès Employé — ${member.displayName}`.slice(0, 160),
    category: 'contrats',
    bindingType: 'client',
    clientName: member.displayName.slice(0, 140),
    clientEmail: member.email.slice(0, 160),
    fileName: `team_member_${member.id}.json`.slice(0, 200),
    mimeType: 'application/json',
    fileSize: Math.max(1, summary.length),
    fileUrl: `data:application/json;charset=utf-8,${encodeURIComponent(
      JSON.stringify({ id: member.id, email: member.email, blocked: member.blocked })
    )}`,
    documentDate: (member.createdAt || new Date().toISOString()).slice(0, 10),
    notes: summary.slice(0, 500),
    createdAt: member.createdAt,
    updatedAt: member.updatedAt,
    recordKind: TEAM_MEMBER_RECORD_KIND,
    teamMemberData: member,
  });
}

function toFirestoreNotificationEnvelope(
  notif: TeamActionNotification
): StoredTeamNotificationEnvelope {
  const summary = `${notif.actorName}: ${notif.actionType} ${notif.vehicleLabel || notif.docNumber || ''}`.trim();
  return stripUndefined({
    id: notif.id,
    userId: notif.ownerUid,
    garageId: notif.garageId || DEFAULT_GARAGE_ID,
    title: `Notification équipe — ${notif.actorName}`.slice(0, 160),
    category: 'documents_administratifs',
    bindingType: notif.vehicleId ? 'vehicle' : 'client',
    vehicleId: notif.vehicleId,
    vehicleLabel: notif.vehicleLabel?.slice(0, 160),
    clientName: notif.actorName.slice(0, 140),
    clientEmail: notif.actorEmail.slice(0, 160),
    fileName: `team_notif_${notif.id}.json`.slice(0, 200),
    mimeType: 'application/json',
    fileSize: Math.max(1, summary.length),
    fileUrl: `data:application/json;charset=utf-8,${encodeURIComponent(summary)}`,
    documentDate: (notif.createdAt || new Date().toISOString()).slice(0, 10),
    notes: summary.slice(0, 500),
    createdAt: notif.createdAt,
    updatedAt: notif.createdAt,
    recordKind: TEAM_NOTIFICATION_RECORD_KIND,
    teamNotificationData: notif,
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
    // Keep local directory synced with latest cloud team records
    const otherOwners = getLocalTeamDirectory().filter((m) => m.ownerUid !== ownerUid);
    safeWriteJson(TEAM_DIRECTORY_KEY, [...otherOwners, ...merged]);
    onData(merged);
  };

  if (auth.currentUser) {
    const q = query(
      collection(db, GARAGE_DOCUMENTS_COLLECTION),
      where('userId', '==', ownerUid)
    );
    const unsubSnap = onSnapshot(
      q,
      (snap) => {
        const cloudList: TeamMemberRecord[] = [];
        snap.forEach((docSnap) => {
          const raw = docSnap.data() as Partial<StoredTeamMemberEnvelope>;
          if (raw.recordKind === TEAM_MEMBER_RECORD_KIND && raw.teamMemberData) {
            cloudList.push({
              ...raw.teamMemberData,
              id: docSnap.id,
              permissions: normalizeTeamPermissions(raw.teamMemberData.permissions),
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
  // Enforce single employee slot per owner (replace or reject if already taken by another garage)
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

  setLocalTeamDirectory([member, ...directory]);

  if (auth.currentUser && auth.currentUser.uid === input.ownerUid) {
    try {
      await setDoc(
        doc(db, GARAGE_DOCUMENTS_COLLECTION, id),
        toFirestoreTeamMemberEnvelope(member)
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `${GARAGE_DOCUMENTS_COLLECTION}/${id}`);
    }
  }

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
  const existing = directory.find((m) => m.id === memberId && m.ownerUid === ownerUid);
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
    displayName:
      updates.displayName !== undefined
        ? updates.displayName.trim() || existing.displayName
        : existing.displayName,
    blocked: updates.blocked !== undefined ? Boolean(updates.blocked) : existing.blocked,
    permissions:
      updates.permissions !== undefined
        ? normalizeTeamPermissions({ ...existing.permissions, ...updates.permissions })
        : existing.permissions,
    passwordHash: nextPasswordHash,
    updatedAt: new Date().toISOString(),
  });

  setLocalTeamDirectory(directory.map((m) => (m.id === memberId ? updated : m)));

  if (auth.currentUser && auth.currentUser.uid === ownerUid) {
    try {
      await setDoc(
        doc(db, GARAGE_DOCUMENTS_COLLECTION, memberId),
        toFirestoreTeamMemberEnvelope(updated)
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `${GARAGE_DOCUMENTS_COLLECTION}/${memberId}`);
    }
  }

  return updated;
}

export async function deleteTeamEmployee(ownerUid: string, memberId: string): Promise<void> {
  const directory = getLocalTeamDirectory();
  setLocalTeamDirectory(
    directory.filter((m) => !(m.id === memberId && m.ownerUid === ownerUid))
  );

  // If the deleted employee currently holds an active local session, clear it
  const active = getActiveTeamSession();
  if (active && active.memberId === memberId) {
    clearActiveTeamSession();
  }

  if (auth.currentUser && auth.currentUser.uid === ownerUid) {
    try {
      await deleteDoc(doc(db, GARAGE_DOCUMENTS_COLLECTION, memberId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `${GARAGE_DOCUMENTS_COLLECTION}/${memberId}`);
    }
  }
}

// --- Active Employee Session ---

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
  | { status: 'blocked'; member: TeamMemberRecord }
  | { status: 'invalid_password'; member: TeamMemberRecord }
  | { status: 'ok'; session: ActiveTeamSession; member: TeamMemberRecord };

export async function authenticateTeamEmployee(
  email: string,
  password: string
): Promise<EmployeeLoginResult> {
  const cleanEmail = normalizeEmail(email);
  if (!cleanEmail) return { status: 'not_found' };

  const directory = getLocalTeamDirectory();
  const member = directory.find((m) => normalizeEmail(m.email) === cleanEmail);
  if (!member) {
    return { status: 'not_found' };
  }
  if (member.blocked) {
    return { status: 'blocked', member };
  }
  const valid = await verifyTeamPassword(password, member.passwordHash);
  if (!valid) {
    return { status: 'invalid_password', member };
  }

  const now = new Date().toISOString();
  const updatedMember: TeamMemberRecord = { ...member, lastLoginAt: now };
  setLocalTeamDirectory(
    directory.map((m) => (m.id === member.id ? updatedMember : m))
  );

  // Hydrate Owner's workspace snapshot into working stores before mounting the session
  restoreTeamWorkspaceMirror(member.ownerUid, member.garageId);

  const session: ActiveTeamSession = {
    role: 'employee',
    memberId: member.id,
    ownerUid: member.ownerUid,
    ownerEmail: member.ownerEmail,
    ownerDisplayName: member.ownerDisplayName,
    garageId: member.garageId || DEFAULT_GARAGE_ID,
    garageName: member.garageName,
    employeeEmail: member.email,
    employeeName: member.displayName,
    permissions: normalizeTeamPermissions(member.permissions),
    loggedInAt: now,
  };
  saveActiveTeamSession(session);
  return { status: 'ok', session, member: updatedMember };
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

  // Apply any pending employee changes on top so edits survive logout/re-login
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
          doc(db, GARAGE_DOCUMENTS_COLLECTION, op.id),
          toFirestoreNotificationEnvelope({ ...op.payload, ownerUid }),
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
    garageId: input.garageId || input.session.garageId || DEFAULT_GARAGE_ID,
    actorRole: 'employee',
    actorMemberId: input.session.memberId,
    actorName: input.session.employeeName,
    actorEmail: input.session.employeeEmail,
    actionType: input.actionType,
    vehicleId: input.vehicleId,
    vehicleLabel: input.vehicleLabel,
    billingDocId: input.billingDocId,
    warrantyId: input.warrantyId,
    docNumber: input.docNumber,
    amount: input.amount,
    statusLabel: input.statusLabel,
    details: input.details,
    createdAt: now,
  });

  const existing = getLocalTeamNotifications(input.session.ownerUid);
  safeWriteJson(
    `${TEAM_NOTIFICATIONS_PREFIX}${input.session.ownerUid}`,
    [notif, ...existing].slice(0, 150),
    TEAM_UPDATED_EVENT
  );

  if (auth.currentUser && auth.currentUser.uid === input.session.ownerUid) {
    try {
      await setDoc(
        doc(db, GARAGE_DOCUMENTS_COLLECTION, id),
        toFirestoreNotificationEnvelope(notif)
      );
    } catch (err) {
      console.warn('emitTeamActionNotification firestore warning:', err);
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

export function subscribeTeamNotifications(
  ownerUid: string,
  onData: (notifications: TeamActionNotification[]) => void
): () => void {
  const emitMerged = (cloudList?: TeamActionNotification[]) => {
    const localList = getLocalTeamNotifications(ownerUid);
    if (!cloudList) {
      onData(localList);
      return;
    }
    const map = new Map<string, TeamActionNotification>();
    for (const n of localList) map.set(n.id, n);
    for (const n of cloudList) map.set(n.id, n);
    const merged = Array.from(map.values())
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 100);
    onData(merged);
  };

  if (auth.currentUser && auth.currentUser.uid === ownerUid) {
    const q = query(
      collection(db, GARAGE_DOCUMENTS_COLLECTION),
      where('userId', '==', ownerUid)
    );
    const unsubSnap = onSnapshot(
      q,
      (snap) => {
        const cloudList: TeamActionNotification[] = [];
        snap.forEach((docSnap) => {
          const raw = docSnap.data() as Partial<StoredTeamNotificationEnvelope>;
          if (raw.recordKind === TEAM_NOTIFICATION_RECORD_KIND && raw.teamNotificationData) {
            cloudList.push({ ...raw.teamNotificationData, id: docSnap.id });
          }
        });
        emitMerged(cloudList);
      },
      () => {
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
