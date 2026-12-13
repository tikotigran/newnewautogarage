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
  TeamMemberRecord,
  TeamPermissions,
  Vehicle,
  WarrantyRecord,
} from '../types/garage';
import { Language, pickLocalized } from './i18nUtils';

export const DEFAULT_TEAM_PERMISSIONS: TeamPermissions = {
  canAddVehicles: true,
  canEditAndSellVehicles: true,
  canDeleteVehicles: false,
  canCreateDocsAndWarranty: true,
  canUseChecklistAndReminders: true,
  canViewOwnerFinances: false,
};

export function normalizeTeamPermissions(raw?: Partial<TeamPermissions> | null): TeamPermissions {
  return {
    canAddVehicles: raw?.canAddVehicles !== undefined ? Boolean(raw.canAddVehicles) : DEFAULT_TEAM_PERMISSIONS.canAddVehicles,
    canEditAndSellVehicles:
      raw?.canEditAndSellVehicles !== undefined
        ? Boolean(raw.canEditAndSellVehicles)
        : DEFAULT_TEAM_PERMISSIONS.canEditAndSellVehicles,
    canDeleteVehicles:
      raw?.canDeleteVehicles !== undefined
        ? Boolean(raw.canDeleteVehicles)
        : DEFAULT_TEAM_PERMISSIONS.canDeleteVehicles,
    canCreateDocsAndWarranty:
      raw?.canCreateDocsAndWarranty !== undefined
        ? Boolean(raw.canCreateDocsAndWarranty)
        : DEFAULT_TEAM_PERMISSIONS.canCreateDocsAndWarranty,
    canUseChecklistAndReminders:
      raw?.canUseChecklistAndReminders !== undefined
        ? Boolean(raw.canUseChecklistAndReminders)
        : DEFAULT_TEAM_PERMISSIONS.canUseChecklistAndReminders,
    canViewOwnerFinances:
      raw?.canViewOwnerFinances !== undefined
        ? Boolean(raw.canViewOwnerFinances)
        : DEFAULT_TEAM_PERMISSIONS.canViewOwnerFinances,
  };
}

export function normalizeEmail(email: string): string {
  return String(email || '').trim().toLowerCase();
}

export function isValidEmployeeEmail(email: string): boolean {
  const normalized = normalizeEmail(email);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized);
}

export function isValidEmployeePassword(password: string): boolean {
  return typeof password === 'string' && password.trim().length >= 6;
}

export function resolveTeamRecordOwnerUid(
  data?: { ownerUserId?: string; ownerUid?: string } | null
): string {
  return String(data?.ownerUserId || data?.ownerUid || '').trim();
}

export function isTeamAccessRecordActive(
  data?: { blocked?: boolean; status?: string } | null
): boolean {
  if (!data) return false;
  if (data.blocked === true) return false;
  if (typeof data.status === 'string' && data.status.trim().length > 0) {
    return data.status.trim().toLowerCase() === 'active';
  }
  return true;
}

export function buildSafeTeamMemberDocId(email: string, employeeUid?: string | null): string {
  const cleanUid = String(employeeUid || '').trim();
  if (cleanUid && /^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
    return cleanUid;
  }
  const cleanEmail = normalizeEmail(email);
  const sanitized = cleanEmail.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').slice(0, 110);
  return sanitized ? `emp_${sanitized}` : `emp_${Date.now()}`;
}

export interface TeamAccessDocumentPayload {
  email: string;
  employeeEmail: string;
  employeeUid: string;
  employeeFirebaseUid?: string;
  memberId: string;
  ownerUserId: string;
  ownerUid: string;
  ownerEmail?: string;
  ownerDisplayName?: string;
  garageId: string;
  garageName?: string;
  name: string;
  displayName: string;
  status: 'active' | 'blocked';
  blocked: boolean;
  permissions: TeamPermissions;
  createdAt: string;
  updatedAt: string;
}

export function buildTeamAccessDocumentPayload(input: {
  email: string;
  employeeUid?: string | null;
  memberId: string;
  ownerUserId: string;
  ownerEmail?: string;
  ownerDisplayName?: string;
  garageId: string;
  garageName?: string;
  name: string;
  blocked?: boolean;
  permissions?: Partial<TeamPermissions> | null;
  createdAt?: string;
  updatedAt: string;
}): { docId: string; payload: TeamAccessDocumentPayload } {
  const cleanEmail = normalizeEmail(input.email).slice(0, 160);
  const cleanUid = String(input.employeeUid || '').trim().slice(0, 128);
  const cleanOwnerUid = String(input.ownerUserId || '').trim().slice(0, 128);
  const cleanName = (
    String(input.name || '').trim() ||
    cleanEmail.split('@')[0] ||
    'Employé'
  ).slice(0, 120);
  const blocked = Boolean(input.blocked);
  const payload: TeamAccessDocumentPayload = {
    email: cleanEmail,
    employeeEmail: cleanEmail,
    employeeUid: cleanUid,
    ...(cleanUid ? { employeeFirebaseUid: cleanUid } : {}),
    memberId: String(input.memberId || buildSafeTeamMemberDocId(cleanEmail, cleanUid)).trim().slice(0, 128),
    ownerUserId: cleanOwnerUid,
    ownerUid: cleanOwnerUid,
    ...(input.ownerEmail?.trim() ? { ownerEmail: normalizeEmail(input.ownerEmail).slice(0, 160) } : {}),
    ...(input.ownerDisplayName?.trim() ? { ownerDisplayName: input.ownerDisplayName.trim().slice(0, 120) } : {}),
    garageId: String(input.garageId || 'default').trim().slice(0, 128),
    ...(input.garageName?.trim() ? { garageName: input.garageName.trim().slice(0, 120) } : {}),
    name: cleanName,
    displayName: cleanName,
    status: blocked ? 'blocked' : 'active',
    blocked,
    permissions: normalizeTeamPermissions(input.permissions),
    createdAt: input.createdAt || input.updatedAt,
    updatedAt: input.updatedAt,
  };
  return { docId: cleanEmail, payload };
}

export function buildTeamMemberSubcollectionPayload(
  member: TeamMemberRecord & { ownerUserId?: string; status?: 'active' | 'blocked'; name?: string; employeeUid?: string }
): TeamMemberRecord & {
  ownerUserId: string;
  status: 'active' | 'blocked';
  name: string;
  employeeUid: string;
} {
  const cleanEmail = normalizeEmail(member.email).slice(0, 160);
  const cleanOwnerUid = resolveRecordOwnerUidSafe(member).slice(0, 128);
  const cleanName = (
    String(member.name || member.displayName || '').trim() ||
    cleanEmail.split('@')[0] ||
    'Employé'
  ).slice(0, 120);
  const cleanUid = String(member.employeeUid || member.employeeFirebaseUid || '').trim().slice(0, 128);
  const docId = String(member.id || buildSafeTeamMemberDocId(cleanEmail, cleanUid)).trim().slice(0, 128);
  const blocked = Boolean(member.blocked) || member.status === 'blocked';

  return {
    id: docId,
    ownerUserId: cleanOwnerUid,
    ownerUid: cleanOwnerUid,
    ...(member.ownerEmail?.trim() ? { ownerEmail: normalizeEmail(member.ownerEmail).slice(0, 160) } : {}),
    ...(member.ownerDisplayName?.trim() ? { ownerDisplayName: member.ownerDisplayName.trim().slice(0, 120) } : {}),
    garageId: String(member.garageId || 'default').trim().slice(0, 128),
    ...(member.garageName?.trim() ? { garageName: member.garageName.trim().slice(0, 120) } : {}),
    email: cleanEmail,
    name: cleanName,
    displayName: cleanName,
    role: 'employee',
    passwordHash: String(member.passwordHash || '').slice(0, 200),
    employeeUid: cleanUid,
    ...(cleanUid ? { employeeFirebaseUid: cleanUid } : {}),
    blocked,
    status: blocked ? 'blocked' : 'active',
    permissions: normalizeTeamPermissions(member.permissions),
    ...(member.lastLoginAt ? { lastLoginAt: member.lastLoginAt.slice(0, 50) } : {}),
    createdAt: member.createdAt,
    updatedAt: member.updatedAt,
  };
}

function resolveRecordOwnerUidSafe(data?: { ownerUid?: string; ownerUserId?: string } | null): string {
  return String(data?.ownerUserId || data?.ownerUid || '').trim();
}

// --- Salted PBKDF2-SHA256 Password Hashing (No plaintext passwords stored) ---

const PBKDF2_ITERATIONS = 100000;
const HASH_PREFIX = 'pbkdf2_sha256';

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  const len = Math.floor(clean.length / 2);
  const out = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16) || 0;
  }
  return out;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function generateRandomSaltBytes(length = 16): Uint8Array {
  const bytes = new Uint8Array(length);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
    return bytes;
  }
  for (let i = 0; i < length; i += 1) {
    bytes[i] = Math.floor(Math.random() * 256);
  }
  return bytes;
}

// Pure-JS SHA-256 + HMAC-SHA256 fallback (for environments without WebCrypto SubtleCrypto)
const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256Bytes(data: Uint8Array): Uint8Array {
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  const rotr = (v: number, n: number) => (v >>> n) | (v << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, hh] = h;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (hh + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  for (let i = 0; i < 8; i += 1) {
    outView.setUint32(i * 4, h[i], false);
  }
  return out;
}

function hmacSha256Bytes(key: Uint8Array, message: Uint8Array): Uint8Array {
  const blockSize = 64;
  const k = key.length > blockSize ? sha256Bytes(key) : key;
  const ipad = new Uint8Array(blockSize + message.length);
  const opad = new Uint8Array(blockSize + 32);
  for (let i = 0; i < blockSize; i += 1) {
    const kb = i < k.length ? k[i] : 0;
    ipad[i] = kb ^ 0x36;
    opad[i] = kb ^ 0x5c;
  }
  ipad.set(message, blockSize);
  const inner = sha256Bytes(ipad);
  opad.set(inner, blockSize);
  return sha256Bytes(opad);
}

function pbkdf2Sha256Fallback(password: string, salt: Uint8Array, iterations: number): Uint8Array {
  const pwdBytes = new TextEncoder().encode(password);
  const blockInput = new Uint8Array(salt.length + 4);
  blockInput.set(salt, 0);
  blockInput[salt.length] = 0;
  blockInput[salt.length + 1] = 0;
  blockInput[salt.length + 2] = 0;
  blockInput[salt.length + 3] = 1;

  let u = hmacSha256Bytes(pwdBytes, blockInput);
  const t = new Uint8Array(u);
  for (let i = 1; i < iterations; i += 1) {
    u = hmacSha256Bytes(pwdBytes, u);
    for (let j = 0; j < 32; j += 1) {
      t[j] ^= u[j];
    }
  }
  return t;
}

async function derivePbkdf2Hex(
  password: string,
  salt: Uint8Array,
  iterations: number
): Promise<string> {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    try {
      const keyMaterial = await globalThis.crypto.subtle.importKey(
        'raw',
        new TextEncoder().encode(password),
        'PBKDF2',
        false,
        ['deriveBits']
      );
      const saltBuffer = new Uint8Array(salt).buffer as ArrayBuffer;
      const derivedBits = await globalThis.crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          hash: 'SHA-256',
          salt: saltBuffer,
          iterations,
        },
        keyMaterial,
        256
      );
      return bytesToHex(new Uint8Array(derivedBits));
    } catch {
      // Fallback below
    }
  }
  return bytesToHex(pbkdf2Sha256Fallback(password, salt, iterations));
}

export async function hashTeamPassword(password: string): Promise<string> {
  const clean = String(password || '');
  const salt = generateRandomSaltBytes(16);
  const derivedHex = await derivePbkdf2Hex(clean, salt, PBKDF2_ITERATIONS);
  return `${HASH_PREFIX}$${PBKDF2_ITERATIONS}$${bytesToHex(salt)}$${derivedHex}`;
}

export async function verifyTeamPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== HASH_PREFIX) return false;
  const iterations = Number(parts[1]);
  const saltHex = parts[2];
  const expectedHex = parts[3];
  if (!Number.isFinite(iterations) || iterations < 10000 || !saltHex || !expectedHex) {
    return false;
  }
  const salt = hexToBytes(saltHex);
  const computedHex = await derivePbkdf2Hex(String(password || ''), salt, iterations);
  return constantTimeEqualHex(computedHex, expectedHex);
}

// --- Session Access & Financial Privacy Helpers ---

export function isEmployeeSession(session?: ActiveTeamSession | null): session is ActiveTeamSession {
  return Boolean(session && session.role === 'employee');
}

export function canSessionSeeOwnerFinances(session?: ActiveTeamSession | null): boolean {
  if (!isEmployeeSession(session)) return true;
  return Boolean(session.permissions?.canViewOwnerFinances);
}

/**
 * Resolves the authoritative garage owner UID for audit logs, restore points, and
 * cross-collection writes so employee actions under Firebase Auth never overwrite
 * an explicit owner userId with the employee's own auth.uid.
 */
export function resolveAuditOwnerUid(params: {
  explicitUserId?: string | null;
  activeEmployeeOwnerUid?: string | null;
  authUid?: string | null;
}): string {
  const explicit = String(params.explicitUserId || '').trim();
  if (explicit && explicit !== 'garage_pro_dealer') {
    return explicit;
  }
  const empOwner = String(params.activeEmployeeOwnerUid || '').trim();
  if (empOwner) {
    return empOwner;
  }
  const authUid = String(params.authUid || '').trim();
  if (authUid) {
    return authUid;
  }
  return explicit || 'garage_pro_dealer';
}

export function getEffectiveTeamPermissions(
  session?: ActiveTeamSession | null
): TeamPermissions {
  if (!isEmployeeSession(session)) {
    return {
      canAddVehicles: true,
      canEditAndSellVehicles: true,
      canDeleteVehicles: true,
      canCreateDocsAndWarranty: true,
      canUseChecklistAndReminders: true,
      canViewOwnerFinances: true,
    };
  }
  return normalizeTeamPermissions(session.permissions);
}

export function isExpenseCreatedByEmployee(
  expense: Pick<GeneralExpense, 'createdByRole' | 'createdByUserId' | 'createdByEmail'>,
  session?: ActiveTeamSession | null
): boolean {
  if (expense.createdByRole !== 'employee') {
    return false;
  }
  if (!session) return true;
  const matchesMemberId = Boolean(
    expense.createdByUserId && session.memberId && expense.createdByUserId === session.memberId
  );
  const matchesEmail = Boolean(
    expense.createdByEmail &&
      session.employeeEmail &&
      normalizeEmail(expense.createdByEmail) === normalizeEmail(session.employeeEmail)
  );
  if (expense.createdByUserId || expense.createdByEmail) {
    return matchesMemberId || matchesEmail;
  }
  return true;
}

/**
 * Determines whether the current session may view the real euro amount of a
 * vehicle cost row in the Expenses tab / modal.
 * - Owner or Employee with `canViewOwnerFinances === true`: sees all amounts.
 * - Restricted Employee: sees the real amount ONLY for expenses created by
 *   this employee (`createdByUserId` or `createdByEmail` match); all owner
 *   expenses and repairs are hard-masked as `•••• €` without an eye button.
 */
export function canSessionViewExpenseRowAmount(input: {
  source: 'expense' | 'repair';
  expense?: Pick<GeneralExpense, 'createdByRole' | 'createdByUserId' | 'createdByEmail'> | null;
  session?: ActiveTeamSession | null;
  canViewOwnerFinances?: boolean;
}): boolean {
  const canSeeOwner =
    input.canViewOwnerFinances !== undefined
      ? input.canViewOwnerFinances
      : canSessionSeeOwnerFinances(input.session);
  if (canSeeOwner) return true;
  if (input.source !== 'expense' || !input.expense) return false;
  return isExpenseCreatedByEmployee(input.expense, input.session);
}

/**
 * Enforces «Employee sees only their own numbers» when `canViewOwnerFinances` is false:
 * - Employee sees ONLY general expenses created by that employee.
 * - Owner repairs (workshop tasks) are hidden from Employee when financial visibility is off.
 * - Owner (or Employee with `canViewOwnerFinances === true`) sees everything.
 */
export function filterExpensesForSession(
  expenses: GeneralExpense[],
  repairs: RepairTask[],
  session?: ActiveTeamSession | null
): { visibleExpenses: GeneralExpense[]; visibleRepairs: RepairTask[] } {
  if (canSessionSeeOwnerFinances(session)) {
    return {
      visibleExpenses: expenses,
      visibleRepairs: repairs,
    };
  }
  return {
    visibleExpenses: expenses.filter((exp) => isExpenseCreatedByEmployee(exp, session)),
    visibleRepairs: [],
  };
}

export function resolveExpenseAuthorLabel(
  expense: Pick<GeneralExpense, 'createdByRole' | 'createdByName' | 'createdByEmail'>,
  lang: Language
): { role: 'owner' | 'employee'; label: string } {
  if (expense.createdByRole === 'employee') {
    const actor = expense.createdByName?.trim() || expense.createdByEmail?.trim();
    return {
      role: 'employee',
      label: actor
        ? pickLocalized(lang, {
            fr: `Employé : ${actor}`,
            ru: `Сотрудник: ${actor}`,
            hy: `Աշխատակից՝ ${actor}`,
            ka: `თანამშრომელი: ${actor}`,
          })
        : pickLocalized(lang, {
            fr: 'Employé',
            ru: 'Сотрудник',
            hy: 'Աշխատակից',
            ka: 'თანამშრომელი',
          }),
    };
  }
  return {
    role: 'owner',
    label: pickLocalized(lang, {
      fr: 'Propriétaire',
      ru: 'Владелец',
      hy: 'Սեփականատեր',
      ka: 'მფლობელი',
    }),
  };
}

export function resolveTeamMemberPermissionCount(member: TeamMemberRecord): number {
  const p = normalizeTeamPermissions(member.permissions);
  return [
    p.canAddVehicles,
    p.canEditAndSellVehicles,
    p.canDeleteVehicles,
    p.canCreateDocsAndWarranty,
    p.canUseChecklistAndReminders,
    p.canViewOwnerFinances,
  ].filter(Boolean).length;
}

export function resolveTeamNotificationText(
  notif: TeamActionNotification,
  lang: Language
): { title: string; description: string } {
  const actor = notif.actorName?.trim() || notif.actorEmail?.trim() || 'Employé';
  const vehiclePart = notif.vehicleLabel?.trim();

  switch (notif.actionType) {
    case 'vehicle_added':
      return {
        title: pickLocalized(lang, {
          fr: `Employé (${actor}) a ajouté un véhicule`,
          ru: `Сотрудник (${actor}) добавил авто`,
          hy: `Աշխատակիցը (${actor}) ավելացրել է ավտոմեքենա`,
          ka: `თანამშრომელმა (${actor}) დაამატა ავტომობილი`,
        }),
        description: vehiclePart || notif.details || '',
      };

    case 'vehicle_sold': {
      const priceText =
        typeof notif.amount === 'number' && Number.isFinite(notif.amount) && notif.amount > 0
          ? `${Math.round(notif.amount * 100) / 100} €`
          : '';
      return {
        title: pickLocalized(lang, {
          fr: `Employé (${actor}) a vendu un véhicule`,
          ru: `Сотрудник (${actor}) оформил продажу авто`,
          hy: `Աշխատակիցը (${actor}) վաճառել է ավտոմեքենան`,
          ka: `თანამშრომელმა (${actor}) გააფორმა გაყიდვა`,
        }),
        description: [vehiclePart, priceText, notif.details].filter(Boolean).join(' · '),
      };
    }

    case 'vehicle_status':
      return {
        title: pickLocalized(lang, {
          fr: `Employé (${actor}) a changé le statut`,
          ru: `Сотрудник (${actor}) изменил статус авто`,
          hy: `Աշխատակիցը (${actor}) փոխել է կարգավիճակը`,
          ka: `თანამშრომელმა (${actor}) შეცვალა სტატუსი`,
        }),
        description: [vehiclePart, notif.statusLabel].filter(Boolean).join(' · '),
      };

    case 'expense_added': {
      const amountStr =
        typeof notif.amount === 'number' && Number.isFinite(notif.amount)
          ? `${Math.round(notif.amount * 100) / 100} €`
          : '';
      return {
        title: pickLocalized(lang, {
          fr: `Employé (${actor}) a ajouté une dépense`,
          ru: `Сотрудник (${actor}) добавил расход${amountStr ? ` (${amountStr})` : ''}`,
          hy: `Աշխատակիցը (${actor}) ավելացրել է ծախս${amountStr ? ` (${amountStr})` : ''}`,
          ka: `თანამშრომელმა (${actor}) დაამატა ხარჯი${amountStr ? ` (${amountStr})` : ''}`,
        }),
        description: [vehiclePart, notif.details, amountStr].filter(Boolean).join(' · '),
      };
    }

    case 'billing_created':
      return {
        title: pickLocalized(lang, {
          fr: `Employé (${actor}) a créé un document${notif.docNumber ? ` (${notif.docNumber})` : ''}`,
          ru: `Сотрудник (${actor}) создал документ${notif.docNumber ? ` (${notif.docNumber})` : ''}`,
          hy: `Աշխատակիցը (${actor}) ստեղծել է փաստաթուղթ${notif.docNumber ? ` (${notif.docNumber})` : ''}`,
          ka: `თანამშრომელმა (${actor}) შექმნა დოკუმენტი${notif.docNumber ? ` (${notif.docNumber})` : ''}`,
        }),
        description: [vehiclePart, notif.details].filter(Boolean).join(' · '),
      };

    case 'warranty_created':
      return {
        title: pickLocalized(lang, {
          fr: `Employé (${actor}) a émis une garantie${notif.docNumber ? ` (${notif.docNumber})` : ''}`,
          ru: `Сотрудник (${actor}) оформил гарантию${notif.docNumber ? ` (${notif.docNumber})` : ''}`,
          hy: `Աշխատակիցը (${actor}) ձևակերպել է երաշխիք${notif.docNumber ? ` (${notif.docNumber})` : ''}`,
          ka: `თანამშრომელმა (${actor}) გააფორმა გარანტია${notif.docNumber ? ` (${notif.docNumber})` : ''}`,
        }),
        description: [vehiclePart, notif.details].filter(Boolean).join(' · '),
      };

    default:
      return {
        title: actor,
        description: vehiclePart || notif.details || '',
      };
  }
}

export function extractErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    return String((err as { code?: unknown }).code || '').toLowerCase();
  }
  return '';
}

export function isFirebaseCredentialErrorCode(code: string): boolean {
  const c = String(code || '').toLowerCase();
  return (
    c.includes('invalid-credential') ||
    c.includes('user-not-found') ||
    c.includes('wrong-password') ||
    c.includes('invalid-login-credentials')
  );
}

export function isFirestorePermissionDeniedError(err: unknown): boolean {
  const code = extractErrorCode(err);
  const msg = err instanceof Error ? err.message : String(err || '');
  const lower = msg.toLowerCase();
  return (
    code.includes('permission-denied') ||
    lower.includes('permission-denied') ||
    lower.includes('missing or insufficient permissions') ||
    lower.includes('team_access_permission_denied')
  );
}

export function formatAuthErrorMessage(
  err: unknown,
  lang: Language,
  options?: { hostname?: string; popupBlockedText?: string }
): { message: string; isUnauthorizedDomain: boolean } {
  const code = extractErrorCode(err);
  const rawMsg = err instanceof Error ? err.message : String(err || '');
  const lower = rawMsg.toLowerCase();
  const hostname = options?.hostname || 'run.app';

  if (code.includes('unauthorized-domain') || lower.includes('unauthorized-domain')) {
    return {
      isUnauthorizedDomain: true,
      message: pickLocalized(lang, {
        fr: `Domaine non autorisé dans Firebase Auth (${hostname}).`,
        ru: `Домен «${hostname}» не добавлен в список разрешённых доменов Firebase Auth.`,
        hy: `«${hostname}» դոմենը ավելացված չէ Firebase Auth-ի թույլատրված դոմեններում։`,
        ka: `დომენი «${hostname}» არ არის დამატებული Firebase Auth-ის ნებადაրთულ დომენებში.`,
      }),
    };
  }

  if (
    code.includes('popup-blocked') ||
    code.includes('popup-closed') ||
    lower.includes('popup-blocked') ||
    lower.includes('popup-closed')
  ) {
    return {
      isUnauthorizedDomain: false,
      message:
        options?.popupBlockedText ||
        pickLocalized(lang, {
          fr: 'La fenêtre de connexion Google a été bloquée ou fermée.',
          ru: 'Окно входа через Google было заблокировано или закрыто.',
          hy: 'Google մուտքի պատուհանը արգելափակվել կամ փակվել է։',
          ka: 'Google-ით შესვლის ფანჯარა დაიბლოკა ან დაიხურა.',
        }),
    };
  }

  if (rawMsg === 'EMPLOYEE_ACCESS_BLOCKED' || lower.includes('employee_access_blocked')) {
    return {
      isUnauthorizedDomain: false,
      message: pickLocalized(lang, {
        fr: "L'accès de cet employé a été bloqué par le propriétaire.",
        ru: 'Доступ сотрудника заблокирован владельцем гаража.',
        hy: 'Աշխատակցի մուտքը արգելափակված է սեփականատիրոջ կողմից։',
        ka: 'თანამშრომლის წვდომა დაბლოკილია მფლობელის მიერ.',
      }),
    };
  }

  if (rawMsg === 'EMPLOYEE_INVALID_PASSWORD') {
    return {
      isUnauthorizedDomain: false,
      message: pickLocalized(lang, {
        fr: 'Mot de passe employé incorrect.',
        ru: 'Неверный пароль сотрудника.',
        hy: 'Աշխատակցի գաղտնաբառը սխալ է։',
        ka: 'თანამშრომლის პაროლი არასწორია.',
      }),
    };
  }

  if (isFirestorePermissionDeniedError(err)) {
    return {
      isUnauthorizedDomain: false,
      message: pickLocalized(lang, {
        fr: 'Accès Firestore refusé (permission-denied) lors de la vérification du compte employé dans team_access.',
        ru: 'Ошибка доступа Firestore (permission-denied) при проверке аккаунта сотрудника в team_access. Проверьте логин/пароль или правила доступа Firestore.',
        hy: 'Firestore մուտքի սխալ (permission-denied)՝ team_access-ում աշխատակցի հաշիվը ստուգելիս։',
        ka: 'Firestore წვდომის შეცდომა (permission-denied) team_access-ში თანამშრომლის შემოწმებისას.',
      }),
    };
  }

  if (isFirebaseCredentialErrorCode(code) || isFirebaseCredentialErrorCode(lower)) {
    return {
      isUnauthorizedDomain: false,
      message: pickLocalized(lang, {
        fr: 'E-mail ou mot de passe incorrect.',
        ru: 'Неверный email или пароль.',
        hy: 'Սխալ էլ. փոստ կամ գաղտնաբառ։',
        ka: 'არასწორი ელფოსტა ან პაროლი.',
      }),
    };
  }

  if (code.includes('invalid-email') || lower.includes('invalid-email')) {
    return {
      isUnauthorizedDomain: false,
      message: pickLocalized(lang, {
        fr: 'Adresse e-mail invalide.',
        ru: 'Некорректный формат email.',
        hy: 'Անվավեր էլ. փոստի հասցե։',
        ka: 'არასწორი ელფოსტის ფორმატი.',
      }),
    };
  }

  if (code.includes('email-already-in-use') || lower.includes('email-already-in-use')) {
    return {
      isUnauthorizedDomain: false,
      message: pickLocalized(lang, {
        fr: 'Cette adresse e-mail est déjà utilisée.',
        ru: 'Этот email уже зарегистрирован.',
        hy: 'Այս էլ. փոստը արդեն գրանցված է։',
        ka: 'ეს ელფოსტა უკვე რეგისტრირებულია.',
      }),
    };
  }

  if (code.includes('weak-password') || lower.includes('weak-password')) {
    return {
      isUnauthorizedDomain: false,
      message: pickLocalized(lang, {
        fr: 'Le mot de passe doit contenir au moins 6 caractères.',
        ru: 'Пароль должен содержать минимум 6 символов.',
        hy: 'Գաղտնաբառը պետք է պարունակի առնվազն 6 նիշ։',
        ka: 'პაროლი უნდა შეიცავდეს მინიმუმ 6 სიმბოლოს.',
      }),
    };
  }

  if (code.includes('too-many-requests') || lower.includes('too-many-requests')) {
    return {
      isUnauthorizedDomain: false,
      message: pickLocalized(lang, {
        fr: 'Trop de tentatives. Veuillez réessayer dans quelques minutes.',
        ru: 'Слишком много попыток входа. Повторите позже.',
        hy: 'Չափազանց շատ փորձեր։ Փորձեք մի փոքր ուշ։',
        ka: 'ძალიან ბევრი მცდელობაა. სცადეთ მოგვიანებით.',
      }),
    };
  }

  if (code.includes('network-request-failed') || lower.includes('network-request-failed')) {
    return {
      isUnauthorizedDomain: false,
      message: pickLocalized(lang, {
        fr: 'Erreur réseau. Vérifiez votre connexion Internet.',
        ru: 'Ошибка сети. Проверьте подключение к интернету.',
        hy: 'Ցանցային սխալ։ Ստուգեք ինտերնետ կապը։',
        ka: 'ქსელის შეცდომა. შეამოწმეთ ინტერნეტ კავშირი.',
      }),
    };
  }

  return {
    isUnauthorizedDomain: false,
    message:
      rawMsg.trim() ||
      pickLocalized(lang, {
        fr: "Erreur d'authentification.",
        ru: 'Ошибка авторизации.',
        hy: 'Նույնականացման սխալ։',
        ka: 'ავტორიზაციის შეცდომა.',
      }),
  };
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

const MAX_MIRROR_URL_LENGTH = 2048;

function stripHeavyMirrorUrl(value?: string): string {
  if (!value || typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:') || trimmed.length > MAX_MIRROR_URL_LENGTH) {
    return '';
  }
  return trimmed;
}

/**
 * Strips heavy data: URIs and oversized base64 blobs before persisting the
 * workspace mirror to localStorage (~5MB browser quota protection).
 */
export function sanitizeMirrorForLocalStorage(
  snapshot: TeamWorkspaceMirrorSnapshot
): TeamWorkspaceMirrorSnapshot {
  const sanitizedSettings: Record<string, GarageSettings> = {};
  if (snapshot.settingsByGarageId) {
    for (const [gId, s] of Object.entries(snapshot.settingsByGarageId)) {
      const cleanLogo = stripHeavyMirrorUrl(s.logoDataUrl);
      const cleanSig = stripHeavyMirrorUrl(s.signatureDataUrl);
      sanitizedSettings[gId] = {
        ...s,
        ...(cleanLogo ? { logoDataUrl: cleanLogo } : { logoDataUrl: undefined }),
        ...(cleanSig ? { signatureDataUrl: cleanSig } : { signatureDataUrl: undefined }),
      };
    }
  }

  return {
    ...snapshot,
    vehicles: (snapshot.vehicles || []).map((v) => ({
      ...v,
      photos: (v.photos || []).map(stripHeavyMirrorUrl).filter(Boolean),
      documents: (v.documents || []).map((d) => ({
        ...d,
        url: stripHeavyMirrorUrl(d.url) || '#',
      })),
    })),
    expenses: (snapshot.expenses || []).map((e) => {
      const cleanReceipt = stripHeavyMirrorUrl(e.receiptUrl);
      return {
        ...e,
        receiptUrl: cleanReceipt || undefined,
      };
    }),
    purchases: (snapshot.purchases || []).map((p) => {
      const cleanProof = stripHeavyMirrorUrl(p.invoiceProofUrl);
      return {
        ...p,
        invoiceProofUrl: cleanProof || undefined,
        vehicleDocuments: Array.isArray(p.vehicleDocuments)
          ? p.vehicleDocuments.map((d) => ({
              ...d,
              url: stripHeavyMirrorUrl(d.url) || '#',
            }))
          : p.vehicleDocuments,
      };
    }),
    documents: (snapshot.documents || []).map((docItem) => ({
      ...docItem,
      fileUrl: stripHeavyMirrorUrl(docItem.fileUrl),
    })),
    settingsByGarageId: sanitizedSettings,
  };
}


