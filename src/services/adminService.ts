import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  CERFA_CALIBRATION_UPDATED_EVENT,
  CerfaTemplatesCalibrationPayload,
  getCachedCerfaTemplatesCalibration,
  resolveCerfaTemplatesCalibration,
  setCachedCerfaTemplatesCalibration,
} from '../utils/cerfaConfig';
import {
  AppUserProfileType,
  BillingCycle,
  DynamicExpenseCategory,
  FeatureFlagsConfig,
  FrenchTaxConfiguration,
  GlobalTextOverrides,
  PlatformAuditActionType,
  PlatformAuditLogEntry,
  SubscriptionPlan,
  SubscriptionPlanId,
  SystemThemeConfig,
  UserProfile,
} from '../types/garage';
import {
  buildTaxDefaultsFirestorePayload,
  parseTaxDefaultsFirestoreData,
} from '../utils/frenchTaxEngine';
import {
  buildPlatformAuditEntry,
  canManagePlatformAdminSettings,
  computeFeatureFlagDiffs,
  computeTaxDefaultsDiffs,
} from '../utils/platformAdminSettings';
import { Language } from '../utils/i18nUtils';
import {
  computePlanPricing,
  DEFAULT_DYNAMIC_EXPENSE_CATEGORIES,
  DEFAULT_FEATURE_FLAGS,
  DEFAULT_SUBSCRIPTION_PLANS,
  DEFAULT_SYSTEM_THEME_CONFIG,
  getPlanCapabilities,
  getSystemThemeSignature,
  isSuperAdminUser,
  normalizeFeatureFlags,
  normalizeSubscriptionPlans,
  resolveSystemThemeConfig,
  sortExpenseCategories,
  SUPERADMIN_BOOTSTRAP_EMAIL,
} from '../utils/adminUtils';

const LOCAL_ACCOUNTS_KEY = 'autogarage_admin_accounts_store';
const LOCAL_CURRENT_PROFILE_KEY = 'autogarage_current_user_profile';
const LOCAL_SYSTEM_CONFIG_KEY = 'autogarage_system_theme_config';
const LOCAL_EXPENSES_CONFIG_KEY = 'autogarage_system_expenses_config';
const LOCAL_FEATURES_CONFIG_KEY = 'autogarage_system_features_config';
const LOCAL_TEXTS_CONFIG_KEY = 'autogarage_system_texts_config';
const LOCAL_TAX_DEFAULTS_KEY = 'autogarage_superadmin_tax_defaults';
const LOCAL_PLANS_KEY = 'autogarage_subscription_plans';
const LOCAL_PLATFORM_AUDIT_LOG_KEY = 'autogarage_platform_audit_logs_v1';
const PLATFORM_AUDIT_LOGS_COLLECTION = 'platform_audit_logs';
const PLATFORM_AUDIT_UPDATED_EVENT = 'autogarage_platform_audit_updated';
const ACTIVE_TEAM_SESSION_KEY = 'autogarage_active_team_session_v1';

export const PENDING_PROFILE_TYPE_KEY = 'autogarage_pending_profile_type';

export function setPendingProfileType(profileType: AppUserProfileType): void {
  try {
    localStorage.setItem(PENDING_PROFILE_TYPE_KEY, profileType);
  } catch {
    // ignore
  }
}

export function getPendingProfileType(): AppUserProfileType | null {
  try {
    const val = localStorage.getItem(PENDING_PROFILE_TYPE_KEY);
    return val === 'particulier' || val === 'micro_entrepreneur' ? val : null;
  } catch {
    return null;
  }
}

export function clearPendingProfileType(): void {
  try {
    localStorage.removeItem(PENDING_PROFILE_TYPE_KEY);
  } catch {
    // ignore
  }
}

const SEEDED_ACCOUNTS: UserProfile[] = [
  {
    uid: 'garage_hq_admin',
    email: SUPERADMIN_BOOTSTRAP_EMAIL,
    displayName: 'Direction AutoGarage',
    garageName: 'AutoGarage Manager HQ',
    profileType: 'micro_entrepreneur',
    role: 'superadmin',
    planId: 'enterprise',
    vehicleLimit: 9999,
    activeVehiclesCount: 4,
    subscriptionStatus: 'active',
    mrrAmount: 79,
    lastPaymentDate: '2026-11-01',
    createdAt: '2026-01-15T09:00:00Z',
    updatedAt: '2026-11-01T10:00:00Z',
  },
  {
    uid: 'garage_lyon_01',
    email: 'contact@lyonautoselect.fr',
    displayName: 'Marc Dupont',
    garageName: 'Lyon Auto Select',
    profileType: 'micro_entrepreneur',
    role: 'user',
    planId: 'pro',
    vehicleLimit: 50,
    activeVehiclesCount: 24,
    subscriptionStatus: 'active',
    mrrAmount: 39,
    lastPaymentDate: '2026-11-03',
    createdAt: '2026-03-12T14:20:00Z',
    updatedAt: '2026-11-03T08:15:00Z',
  },
  {
    uid: 'garage_paris_02',
    email: 'sophie@parisvo-motors.fr',
    displayName: 'Sophie Martin',
    garageName: 'Paris VO Motors',
    role: 'user',
    planId: 'pro',
    vehicleLimit: 50,
    activeVehiclesCount: 31,
    subscriptionStatus: 'active',
    mrrAmount: 39,
    lastPaymentDate: '2026-11-05',
    createdAt: '2026-05-20T11:00:00Z',
    updatedAt: '2026-11-05T16:40:00Z',
  },
  {
    uid: 'garage_nice_03',
    email: 'luc.bernard@azur-occasion.fr',
    displayName: 'Luc Bernard',
    garageName: 'Azur Occasion',
    role: 'user',
    planId: 'starter',
    vehicleLimit: 5,
    activeVehiclesCount: 4,
    subscriptionStatus: 'trial',
    mrrAmount: 0,
    createdAt: '2026-10-28T09:30:00Z',
    updatedAt: '2026-11-08T12:00:00Z',
  },
  {
    uid: 'garage_bordeaux_04',
    email: 'admin@gironde-auto.fr',
    displayName: 'Antoine Moreau',
    garageName: 'Gironde Auto Négoce',
    role: 'user',
    planId: 'enterprise',
    vehicleLimit: 9999,
    activeVehiclesCount: 86,
    subscriptionStatus: 'past_due',
    mrrAmount: 79,
    lastPaymentDate: '2026-10-01',
    createdAt: '2026-02-04T10:15:00Z',
    updatedAt: '2026-11-02T09:00:00Z',
  },
];

function readLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, value: T, eventName?: string): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    if (eventName) {
      window.dispatchEvent(new Event(eventName));
    }
  } catch (err) {
    console.warn('localStorage write error:', err);
  }
}

export interface PlatformAdminActorContext {
  uid: string;
  email: string;
  role: 'superadmin' | 'platform_owner';
}

export function assertPlatformAdminAccess(explicitUid?: string): PlatformAdminActorContext {
  const teamSession = readLocal<{ role?: string } | null>(ACTIVE_TEAM_SESSION_KEY, null);
  if (teamSession?.role === 'employee') {
    throw new Error('RBAC_FORBIDDEN: Employee accounts cannot access or modify platform settings.');
  }

  const storedProfile = readLocal<UserProfile | null>(LOCAL_CURRENT_PROFILE_KEY, null);
  const firebaseUser = auth.currentUser;
  const effectiveEmail = firebaseUser?.email || storedProfile?.email || '';
  const emailVerified = firebaseUser ? firebaseUser.emailVerified : true;

  const allowed = canManagePlatformAdminSettings({
    email: effectiveEmail,
    emailVerified,
    profile: storedProfile,
    isEmployee: false,
  });

  if (!allowed) {
    throw new Error('RBAC_FORBIDDEN: SuperAdmin or Platform Owner privileges are required.');
  }

  const actorRole: 'superadmin' | 'platform_owner' =
    storedProfile?.role === 'platform_owner' ? 'platform_owner' : 'superadmin';
  return {
    uid: explicitUid || firebaseUser?.uid || storedProfile?.uid || 'superadmin',
    email: effectiveEmail || SUPERADMIN_BOOTSTRAP_EMAIL,
    role: actorRole,
  };
}

export async function ensureAndGetUserProfile(user: User | null): Promise<UserProfile | null> {
  if (!user) {
    return readLocal<UserProfile | null>(LOCAL_CURRENT_PROFILE_KEY, null);
  }

  const now = new Date().toISOString();
  const ref = doc(db, 'users', user.uid);
  const isBootstrapAdmin = isSuperAdminUser({
    email: user.email,
    emailVerified: user.emailVerified,
  });

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      let profile = snap.data() as UserProfile;
      if (isBootstrapAdmin && profile.role !== 'superadmin') {
        profile = {
          ...profile,
          role: 'superadmin',
          planId: 'enterprise',
          vehicleLimit: 9999,
          updatedAt: now,
        };
        try {
          await updateDoc(ref, {
            role: 'superadmin',
            planId: 'enterprise',
            vehicleLimit: 9999,
            updatedAt: now,
          });
        } catch {
          // ignore if Firestore rules haven't been redeployed yet
        }
      }
      writeLocal(LOCAL_CURRENT_PROFILE_KEY, profile);
      return profile;
    }

    const pendingProfile = getPendingProfileType();
    if (pendingProfile) {
      clearPendingProfileType();
    }
    const platformTaxDefaults = getSuperAdminTaxDefaults();
    const defaultProfileMode: AppUserProfileType =
      pendingProfile || platformTaxDefaults.defaultProfileType || 'micro_entrepreneur';

    const defaultPlanId: SubscriptionPlanId = isBootstrapAdmin ? 'enterprise' : 'starter';
    const newProfile: UserProfile = {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || user.email?.split('@')[0] || 'Garage User',
      garageName: '',
      profileType: defaultProfileMode,
      role: isBootstrapAdmin ? 'superadmin' : 'user',
      planId: defaultPlanId,
      plan: defaultPlanId,
      subscriptionTier: defaultPlanId,
      billingCycle: 'monthly',
      vehicleLimit: isBootstrapAdmin ? 9999 : 5,
      activeVehiclesCount: 0,
      subscriptionStatus: 'active',
      mrrAmount: isBootstrapAdmin ? 79 : 0,
      createdAt: now,
      updatedAt: now,
    };

    try {
      await setDoc(ref, newProfile);
    } catch {
      // If Firestore rules reject self-assigning superadmin on create, create as 'user'
      if (newProfile.role === 'superadmin') {
        await setDoc(ref, { ...newProfile, role: 'user' });
      }
    }
    writeLocal(LOCAL_CURRENT_PROFILE_KEY, newProfile);
    return newProfile;
  } catch (err) {
    console.warn('ensureAndGetUserProfile fallback:', err);
    return readLocal<UserProfile | null>(LOCAL_CURRENT_PROFILE_KEY, null);
  }
}

export function subscribeUserProfile(
  uid: string | undefined,
  onData: (profile: UserProfile | null) => void
): () => void {
  if (!uid) {
    onData(null);
    return () => {};
  }

  let unsub: (() => void) | null = null;
  if (auth.currentUser) {
    try {
      unsub = onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (snap.exists()) {
            const profile = snap.data() as UserProfile;
            writeLocal(LOCAL_CURRENT_PROFILE_KEY, profile);
            onData(profile);
          }
        },
        (err) => {
          console.warn('subscribeUserProfile snapshot warning:', err);
        }
      );
    } catch {
      // ignore
    }
  }

  const localListener = () => {
    const local = readLocal<UserProfile | null>(LOCAL_CURRENT_PROFILE_KEY, null);
    if (local && local.uid === uid) {
      onData(local);
    }
  };
  window.addEventListener('autogarage_user_profile_updated', localListener);

  return () => {
    if (unsub) unsub();
    window.removeEventListener('autogarage_user_profile_updated', localListener);
  };
}

export async function updateUserProfileType(
  uid: string | undefined,
  profileType: AppUserProfileType
): Promise<void> {
  const now = new Date().toISOString();
  const current = readLocal<UserProfile | null>(LOCAL_CURRENT_PROFILE_KEY, null);
  if (current && (!uid || current.uid === uid)) {
    writeLocal(LOCAL_CURRENT_PROFILE_KEY, {
      ...current,
      profileType,
      updatedAt: now,
    });
  }

  if (auth.currentUser && uid) {
    try {
      await updateDoc(doc(db, 'users', uid), {
        profileType,
        updatedAt: now,
      });
    } catch (err) {
      console.warn('updateUserProfileType sync warning:', err);
    }
  }
}

export function getLocalAccounts(): UserProfile[] {
  const existing = readLocal<UserProfile[] | null>(LOCAL_ACCOUNTS_KEY, null);
  if (!existing) {
    writeLocal(LOCAL_ACCOUNTS_KEY, SEEDED_ACCOUNTS);
    return SEEDED_ACCOUNTS;
  }
  return existing;
}

export function subscribeAllUserAccounts(
  onData: (accounts: UserProfile[]) => void
): () => void {
  if (auth.currentUser) {
    const q = collection(db, 'users');
    return onSnapshot(
      q,
      (snap) => {
        const list: UserProfile[] = [];
        snap.forEach((docSnap) => {
          list.push(docSnap.data() as UserProfile);
        });
        if (list.length === 0) {
          onData(getLocalAccounts());
        } else {
          onData(list);
        }
      },
      () => {
        onData(getLocalAccounts());
      }
    );
  }

  const emitLocal = () => onData(getLocalAccounts());
  emitLocal();
  window.addEventListener('autogarage_admin_updated', emitLocal);
  return () => window.removeEventListener('autogarage_admin_updated', emitLocal);
}

export async function updateUserAccount(
  uid: string,
  updates: Partial<UserProfile>
): Promise<void> {
  assertPlatformAdminAccess();
  const now = new Date().toISOString();
  const updatedLocal = getLocalAccounts().map((acc) =>
    acc.uid === uid ? { ...acc, ...updates, updatedAt: now } : acc
  );
  writeLocal(LOCAL_ACCOUNTS_KEY, updatedLocal, 'autogarage_admin_updated');

  if (auth.currentUser) {
    try {
      await updateDoc(doc(db, 'users', uid), {
        ...updates,
        updatedAt: now,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  }
}

export function getSystemThemeConfig(): SystemThemeConfig {
  const saved = readLocal<SystemThemeConfig | null>(LOCAL_SYSTEM_CONFIG_KEY, null);
  return resolveSystemThemeConfig(saved);
}

const systemThemeSubscribers = new Set<(config: SystemThemeConfig) => void>();
let sharedThemeSnapshotUnsub: (() => void) | null = null;
let sharedThemeWindowListener: (() => void) | null = null;
let lastEmittedSystemThemeKey: string | null = null;

function buildSystemThemeEmitKey(cfg: SystemThemeConfig): string {
  return `${getSystemThemeSignature(cfg)}|${JSON.stringify(cfg.cerfaAdjustments || {})}`;
}

function emitSystemThemeConfigIfChanged(cfg: SystemThemeConfig): void {
  const nextKey = buildSystemThemeEmitKey(cfg);
  if (lastEmittedSystemThemeKey === nextKey) {
    return;
  }
  lastEmittedSystemThemeKey = nextKey;
  systemThemeSubscribers.forEach((cb) => cb(cfg));
}

export function subscribeSystemThemeConfig(
  onData: (config: SystemThemeConfig) => void
): () => void {
  const initial = getSystemThemeConfig();
  lastEmittedSystemThemeKey = buildSystemThemeEmitKey(initial);
  onData(initial);
  systemThemeSubscribers.add(onData);

  if (systemThemeSubscribers.size === 1) {
    try {
      sharedThemeSnapshotUnsub = onSnapshot(
        doc(db, 'settings', 'branding'),
        (snap) => {
          if (snap.exists() && !snap.metadata.hasPendingWrites) {
            const remoteRaw = snap.data() as Partial<SystemThemeConfig>;
            const localRaw = readLocal<SystemThemeConfig | null>(LOCAL_SYSTEM_CONFIG_KEY, null);
            const remoteTs = remoteRaw?.updatedAt ? Date.parse(remoteRaw.updatedAt) : 0;
            const localTs = localRaw?.updatedAt ? Date.parse(localRaw.updatedAt) : 0;
            // Do not overwrite newer or equal local SuperAdmin edits with an older/echo Firestore snapshot
            // or overwrite local edits while signed out (e.g. Dev SuperAdmin mode).
            if (
              localRaw &&
              (!auth.currentUser ||
                (Number.isFinite(localTs) &&
                  localTs > 0 &&
                  (!Number.isFinite(remoteTs) || remoteTs === 0 || localTs >= remoteTs)))
            ) {
              return;
            }
            const cfg = resolveSystemThemeConfig(remoteRaw);
            const nextKey = buildSystemThemeEmitKey(cfg);
            if (lastEmittedSystemThemeKey === nextKey) {
              return;
            }
            writeLocal(LOCAL_SYSTEM_CONFIG_KEY, cfg);
            lastEmittedSystemThemeKey = nextKey;
            systemThemeSubscribers.forEach((cb) => cb(cfg));
          }
        },
        () => {}
      );
    } catch {
      // Fallback silently to local config
    }

    sharedThemeWindowListener = () => {
      const cfg = getSystemThemeConfig();
      emitSystemThemeConfigIfChanged(cfg);
    };
    window.addEventListener('autogarage_system_config_updated', sharedThemeWindowListener);
  }

  return () => {
    systemThemeSubscribers.delete(onData);
    if (systemThemeSubscribers.size === 0) {
      if (sharedThemeSnapshotUnsub) {
        sharedThemeSnapshotUnsub();
        sharedThemeSnapshotUnsub = null;
      }
      if (sharedThemeWindowListener) {
        window.removeEventListener('autogarage_system_config_updated', sharedThemeWindowListener);
        sharedThemeWindowListener = null;
      }
      lastEmittedSystemThemeKey = null;
    }
  };
}

export async function saveSystemThemeConfig(
  config: SystemThemeConfig,
  adminUid?: string
): Promise<SystemThemeConfig> {
  const actorCtx = assertPlatformAdminAccess(adminUid);
  const resolved = resolveSystemThemeConfig(config);
  const now = new Date().toISOString();
  const actor = actorCtx.uid;
  const payload: SystemThemeConfig = {
    ...resolved,
    updatedAt: now,
    updatedBy: actor,
  };

  writeLocal(LOCAL_SYSTEM_CONFIG_KEY, payload, 'autogarage_system_config_updated');

  if (auth.currentUser) {
    try {
      await Promise.all([
        setDoc(doc(db, 'system_config', 'global'), payload),
        setDoc(doc(db, 'settings', 'branding'), payload),
        setDoc(
          doc(db, 'settings', 'ui_customization'),
          {
            layout: {
              cardBorderRadius: resolved.cardBorderRadius,
              buttonBorderRadius: resolved.buttonBorderRadius,
              cardPadding: resolved.cardPadding,
              sectionGap: resolved.sectionGap,
            },
            updatedAt: now,
            updatedBy: actor,
          },
          { merge: true }
        ),
      ]);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/branding');
    }
  }

  return payload;
}

export function getSubscriptionPlans(): SubscriptionPlan[] {
  const saved = readLocal<SubscriptionPlan[] | null>(LOCAL_PLANS_KEY, null);
  return normalizeSubscriptionPlans(saved);
}

export async function fetchSubscriptionPlansFromCloud(): Promise<SubscriptionPlan[]> {
  try {
    const snap = await getDoc(doc(db, 'platform_settings', 'subscription_plans'));
    if (snap.exists() && Array.isArray(snap.data()?.plans)) {
      const normalized = normalizeSubscriptionPlans(snap.data()?.plans);
      writeLocal(LOCAL_PLANS_KEY, normalized);
      return normalized;
    }
  } catch (err) {
    console.warn('fetchSubscriptionPlansFromCloud fallback:', err);
  }
  return getSubscriptionPlans();
}

const subscriptionPlanSubscribers = new Set<(plans: SubscriptionPlan[]) => void>();
let sharedPlansSnapshotUnsub: (() => void) | null = null;
let sharedPlansWindowListener: (() => void) | null = null;

export function subscribeSubscriptionPlans(
  onData: (plans: SubscriptionPlan[]) => void
): () => void {
  onData(getSubscriptionPlans());
  subscriptionPlanSubscribers.add(onData);

  if (subscriptionPlanSubscribers.size === 1) {
    let attached = false;
    try {
      sharedPlansSnapshotUnsub = onSnapshot(
        doc(db, 'platform_settings', 'subscription_plans'),
        (snap) => {
          if (snap.exists() && Array.isArray(snap.data()?.plans)) {
            const normalized = normalizeSubscriptionPlans(snap.data()?.plans);
            writeLocal(LOCAL_PLANS_KEY, normalized);
            subscriptionPlanSubscribers.forEach((cb) => cb(normalized));
          }
        },
        (err) => {
          console.warn('subscribeSubscriptionPlans snapshot warning:', err);
        }
      );
      attached = true;
    } catch {
      attached = false;
    }

    if (!attached) {
      void fetchSubscriptionPlansFromCloud().then((plans) => {
        subscriptionPlanSubscribers.forEach((cb) => cb(plans));
      });
    }

    sharedPlansWindowListener = () => {
      const localPlans = getSubscriptionPlans();
      subscriptionPlanSubscribers.forEach((cb) => cb(localPlans));
    };
    window.addEventListener('autogarage_plans_updated', sharedPlansWindowListener);
    window.addEventListener('autogarage_admin_updated', sharedPlansWindowListener);
  }

  return () => {
    subscriptionPlanSubscribers.delete(onData);
    if (subscriptionPlanSubscribers.size === 0) {
      if (sharedPlansSnapshotUnsub) {
        sharedPlansSnapshotUnsub();
        sharedPlansSnapshotUnsub = null;
      }
      if (sharedPlansWindowListener) {
        window.removeEventListener('autogarage_plans_updated', sharedPlansWindowListener);
        window.removeEventListener('autogarage_admin_updated', sharedPlansWindowListener);
        sharedPlansWindowListener = null;
      }
    }
  };
}

export async function saveSubscriptionPlans(
  plans: SubscriptionPlan[],
  adminUid?: string
): Promise<SubscriptionPlan[]> {
  const actorCtx = assertPlatformAdminAccess(adminUid);
  const normalized = normalizeSubscriptionPlans(plans);
  writeLocal(LOCAL_PLANS_KEY, normalized, 'autogarage_plans_updated');
  window.dispatchEvent(new Event('autogarage_admin_updated'));

  if (auth.currentUser) {
    try {
      await setDoc(
        doc(db, 'platform_settings', 'subscription_plans'),
        {
          plans: normalized,
          updatedAtIso: new Date().toISOString(),
          updatedBy: actorCtx.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'platform_settings/subscription_plans');
    }
  }
  return normalized;
}

function addMonthsOrYearsIsoDate(baseDate: Date, billingCycle: BillingCycle): string {
  const next = new Date(baseDate.getTime());
  if (billingCycle === 'annual') {
    next.setFullYear(next.getFullYear() + 1);
  } else {
    next.setMonth(next.getMonth() + 1);
  }
  return next.toISOString().slice(0, 10);
}

export async function changeUserSubscriptionPlan(params: {
  uid: string;
  planId: SubscriptionPlanId;
  billingCycle: BillingCycle;
  plans?: SubscriptionPlan[];
  currentProfile?: UserProfile | null;
}): Promise<UserProfile> {
  const { uid, planId, billingCycle, plans = getSubscriptionPlans(), currentProfile } = params;
  const resolvedPlans = normalizeSubscriptionPlans(plans);
  const selectedPlan =
    resolvedPlans.find((p) => p.id === planId) ||
    DEFAULT_SUBSCRIPTION_PLANS.find((p) => p.id === planId) ||
    DEFAULT_SUBSCRIPTION_PLANS[0];
  const capabilities = getPlanCapabilities(planId, resolvedPlans);
  const pricing = computePlanPricing(selectedPlan.priceMonthly, billingCycle);
  const nowDate = new Date();
  const nowIso = nowDate.toISOString();
  const todayStr = nowIso.slice(0, 10);
  const nextRenewalDate =
    selectedPlan.priceMonthly > 0 ? addMonthsOrYearsIsoDate(nowDate, billingCycle) : '';

  const subscriptionPatch = {
    planId,
    plan: planId,
    subscriptionTier: planId,
    billingCycle,
    vehicleLimit: capabilities.vehicleLimit,
    subscriptionStatus: 'active' as const,
    mrrAmount: pricing.effectiveMonthly,
    lastPaymentDate: todayStr,
    nextRenewalDate,
    updatedAt: nowIso,
  };

  const baseProfile: UserProfile =
    currentProfile ||
    readLocal<UserProfile | null>(LOCAL_CURRENT_PROFILE_KEY, null) || {
      uid,
      email: auth.currentUser?.email || '',
      displayName: auth.currentUser?.displayName || auth.currentUser?.email?.split('@')[0] || 'Garage User',
      garageName: '',
      role: 'user',
      planId,
      vehicleLimit: capabilities.vehicleLimit,
      activeVehiclesCount: 0,
      subscriptionStatus: 'active',
      mrrAmount: pricing.effectiveMonthly,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

  const updatedProfile: UserProfile = {
    ...baseProfile,
    ...subscriptionPatch,
  };

  if (auth.currentUser) {
    try {
      const userRef = doc(db, 'users', uid);
      try {
        await updateDoc(userRef, subscriptionPatch);
      } catch (updateErr) {
        // Fallback only if doc does not exist yet (re-throws if update is denied by rules)
        await setDoc(userRef, updatedProfile, { merge: true });
        void updateErr;
      }

      // Sync all user-owned garage documents in Firestore
      const garagesSnap = await getDocs(
        query(collection(db, 'garages'), where('userId', '==', uid))
      );
      await Promise.all(
        garagesSnap.docs.map((gDoc) =>
          updateDoc(gDoc.ref, {
            planId,
            plan: planId,
            subscriptionTier: planId,
            billingCycle,
            updatedAt: nowIso,
          }).catch(() => undefined)
        )
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  }

  writeLocal(LOCAL_CURRENT_PROFILE_KEY, updatedProfile, 'autogarage_user_profile_updated');

  const existingAccounts = getLocalAccounts();
  const hasAcc = existingAccounts.some((acc) => acc.uid === uid);
  const updatedAccounts = hasAcc
    ? existingAccounts.map((acc) => (acc.uid === uid ? { ...acc, ...subscriptionPatch } : acc))
    : [updatedProfile, ...existingAccounts];
  writeLocal(LOCAL_ACCOUNTS_KEY, updatedAccounts, 'autogarage_admin_updated');

  return updatedProfile;
}

// 1. Dynamic Expense Categories (/system_config/expenses)
export function getDynamicExpenseCategories(): DynamicExpenseCategory[] {
  const saved = readLocal<DynamicExpenseCategory[] | null>(LOCAL_EXPENSES_CONFIG_KEY, null);
  return sortExpenseCategories(saved && saved.length > 0 ? saved : DEFAULT_DYNAMIC_EXPENSE_CATEGORIES);
}

const dynamicCategorySubscribers = new Set<(categories: DynamicExpenseCategory[]) => void>();
let sharedDynamicCatSnapshotUnsub: (() => void) | null = null;
let sharedDynamicCatWindowListener: (() => void) | null = null;

export function subscribeDynamicExpenseCategories(
  onData: (categories: DynamicExpenseCategory[]) => void
): () => void {
  onData(getDynamicExpenseCategories());
  dynamicCategorySubscribers.add(onData);

  if (dynamicCategorySubscribers.size === 1) {
    if (auth.currentUser) {
      try {
        sharedDynamicCatSnapshotUnsub = onSnapshot(
          doc(db, 'system_config', 'expenses'),
          (snap) => {
            if (snap.exists()) {
              const list =
                (snap.data()?.categories as DynamicExpenseCategory[]) ||
                DEFAULT_DYNAMIC_EXPENSE_CATEGORIES;
              const sorted = sortExpenseCategories(list);
              writeLocal(LOCAL_EXPENSES_CONFIG_KEY, sorted);
              dynamicCategorySubscribers.forEach((cb) => cb(sorted));
            }
          },
          () => {}
        );
      } catch {
        // ignore
      }
    }

    sharedDynamicCatWindowListener = () => {
      const localCats = getDynamicExpenseCategories();
      dynamicCategorySubscribers.forEach((cb) => cb(localCats));
    };
    window.addEventListener(
      'autogarage_expenses_config_updated',
      sharedDynamicCatWindowListener
    );
  }

  return () => {
    dynamicCategorySubscribers.delete(onData);
    if (dynamicCategorySubscribers.size === 0) {
      if (sharedDynamicCatSnapshotUnsub) {
        sharedDynamicCatSnapshotUnsub();
        sharedDynamicCatSnapshotUnsub = null;
      }
      if (sharedDynamicCatWindowListener) {
        window.removeEventListener(
          'autogarage_expenses_config_updated',
          sharedDynamicCatWindowListener
        );
        sharedDynamicCatWindowListener = null;
      }
    }
  };
}

export async function saveDynamicExpenseCategories(
  categories: DynamicExpenseCategory[],
  adminUid?: string
): Promise<void> {
  const actorCtx = assertPlatformAdminAccess(adminUid);
  const sorted = sortExpenseCategories(categories);
  writeLocal(LOCAL_EXPENSES_CONFIG_KEY, sorted, 'autogarage_expenses_config_updated');
  if (auth.currentUser) {
    try {
      await setDoc(
        doc(db, 'system_config', 'expenses'),
        { categories: sorted, updatedAt: new Date().toISOString(), updatedBy: actorCtx.uid },
        { merge: true }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'system_config/expenses');
    }
  }
}

// 2. Global Feature Flags (/platform_settings/feature_flags)
export function getFeatureFlags(): FeatureFlagsConfig {
  const saved = readLocal<Partial<FeatureFlagsConfig> | null>(LOCAL_FEATURES_CONFIG_KEY, null);
  return normalizeFeatureFlags(saved);
}

export async function fetchFeatureFlagsFromCloud(): Promise<FeatureFlagsConfig> {
  try {
    const snap = await getDoc(doc(db, 'platform_settings', 'feature_flags'));
    if (snap.exists()) {
      const normalized = normalizeFeatureFlags(snap.data() as Record<string, unknown>);
      writeLocal(LOCAL_FEATURES_CONFIG_KEY, normalized);
      return normalized;
    }
    // Legacy fallback if older system_config/features document exists
    const legacySnap = await getDoc(doc(db, 'system_config', 'features'));
    if (legacySnap.exists()) {
      const normalized = normalizeFeatureFlags(legacySnap.data() as Record<string, unknown>);
      writeLocal(LOCAL_FEATURES_CONFIG_KEY, normalized);
      return normalized;
    }
  } catch (err) {
    console.warn('fetchFeatureFlagsFromCloud fallback:', err);
  }
  return getFeatureFlags();
}

const featureFlagSubscribers = new Set<(flags: FeatureFlagsConfig) => void>();
let sharedFeatureFlagsSnapshotUnsub: (() => void) | null = null;
let sharedFeatureFlagsWindowListener: (() => void) | null = null;

export function subscribeFeatureFlags(
  onData: (flags: FeatureFlagsConfig) => void
): () => void {
  onData(getFeatureFlags());
  featureFlagSubscribers.add(onData);

  if (featureFlagSubscribers.size === 1) {
    let attached = false;
    try {
      sharedFeatureFlagsSnapshotUnsub = onSnapshot(
        doc(db, 'platform_settings', 'feature_flags'),
        (snap) => {
          if (snap.exists()) {
            const flags = normalizeFeatureFlags(snap.data() as Record<string, unknown>);
            writeLocal(LOCAL_FEATURES_CONFIG_KEY, flags);
            featureFlagSubscribers.forEach((cb) => cb(flags));
          }
        },
        (err) => {
          console.warn('subscribeFeatureFlags snapshot warning:', err);
        }
      );
      attached = true;
    } catch {
      attached = false;
    }

    if (!attached) {
      void fetchFeatureFlagsFromCloud().then((flags) => {
        featureFlagSubscribers.forEach((cb) => cb(flags));
      });
    }

    sharedFeatureFlagsWindowListener = () => {
      const flags = getFeatureFlags();
      featureFlagSubscribers.forEach((cb) => cb(flags));
    };
    window.addEventListener('autogarage_features_config_updated', sharedFeatureFlagsWindowListener);
  }

  return () => {
    featureFlagSubscribers.delete(onData);
    if (featureFlagSubscribers.size === 0) {
      if (sharedFeatureFlagsSnapshotUnsub) {
        sharedFeatureFlagsSnapshotUnsub();
        sharedFeatureFlagsSnapshotUnsub = null;
      }
      if (sharedFeatureFlagsWindowListener) {
        window.removeEventListener(
          'autogarage_features_config_updated',
          sharedFeatureFlagsWindowListener
        );
        sharedFeatureFlagsWindowListener = null;
      }
    }
  };
}

export function getPlatformAuditLogs(): PlatformAuditLogEntry[] {
  const list = readLocal<PlatformAuditLogEntry[]>(LOCAL_PLATFORM_AUDIT_LOG_KEY, []);
  if (!Array.isArray(list)) return [];
  return [...list].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );
}

export function subscribePlatformAuditLogs(
  onData: (logs: PlatformAuditLogEntry[]) => void
): () => void {
  onData(getPlatformAuditLogs());

  let unsub: (() => void) | null = null;
  if (auth.currentUser) {
    try {
      const q = query(
        collection(db, PLATFORM_AUDIT_LOGS_COLLECTION),
        orderBy('timestamp', 'desc'),
        limit(100)
      );
      unsub = onSnapshot(
        q,
        (snap) => {
          const remote: PlatformAuditLogEntry[] = [];
          snap.forEach((docSnap) => {
            remote.push(docSnap.data() as PlatformAuditLogEntry);
          });
          const local = getPlatformAuditLogs();
          const mergedMap = new Map<string, PlatformAuditLogEntry>();
          for (const item of local) {
            mergedMap.set(item.id, item);
          }
          for (const item of remote) {
            mergedMap.set(item.id, item);
          }
          const merged = Array.from(mergedMap.values())
            .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
            .slice(0, 200);
          writeLocal(LOCAL_PLATFORM_AUDIT_LOG_KEY, merged);
          onData(merged);
        },
        (err) => {
          console.warn('subscribePlatformAuditLogs warning:', err);
        }
      );
    } catch {
      // fallback to local store
    }
  }

  const listener = () => onData(getPlatformAuditLogs());
  window.addEventListener(PLATFORM_AUDIT_UPDATED_EVENT, listener);
  return () => {
    if (unsub) unsub();
    window.removeEventListener(PLATFORM_AUDIT_UPDATED_EVENT, listener);
  };
}

export async function recordPlatformAuditLog(
  entry: PlatformAuditLogEntry
): Promise<PlatformAuditLogEntry> {
  const current = getPlatformAuditLogs();
  const next = [entry, ...current.filter((item) => item.id !== entry.id)].slice(0, 200);
  writeLocal(LOCAL_PLATFORM_AUDIT_LOG_KEY, next, PLATFORM_AUDIT_UPDATED_EVENT);

  if (auth.currentUser) {
    try {
      await setDoc(doc(db, PLATFORM_AUDIT_LOGS_COLLECTION, entry.id), entry);
    } catch (err) {
      console.warn('recordPlatformAuditLog Firestore fallback (kept locally):', err);
    }
  }
  return entry;
}

export async function saveFeatureFlags(
  flags: FeatureFlagsConfig,
  adminUid?: string,
  options?: {
    actionType?: Extract<
      PlatformAuditActionType,
      'feature_flag_updated' | 'feature_flags_bulk_saved' | 'feature_flags_reset'
    >;
    lang?: Language;
  }
): Promise<{ savedToCloud: boolean; flags: FeatureFlagsConfig; auditEntry?: PlatformAuditLogEntry }> {
  const actorCtx = assertPlatformAdminAccess(adminUid);
  const prevFlags = getFeatureFlags();
  const normalized = normalizeFeatureFlags(flags);
  const nowIso = new Date().toISOString();
  const diffs = computeFeatureFlagDiffs(prevFlags, normalized, options?.lang || 'ru');

  writeLocal(LOCAL_FEATURES_CONFIG_KEY, normalized, 'autogarage_features_config_updated');
  window.dispatchEvent(new Event('autogarage_admin_updated'));

  let savedToCloud = false;
  if (auth.currentUser) {
    try {
      await setDoc(
        doc(db, 'platform_settings', 'feature_flags'),
        {
          cerfaGenerator: normalized.cerfaGenerator,
          pnlCalculator: normalized.pnlCalculator,
          expenseAnalytics: normalized.expenseAnalytics,
          multiGarage: normalized.multiGarage,
          repairChecklist: normalized.repairChecklist,
          suppliersModule: normalized.suppliersModule,
          documentsModule: normalized.documentsModule,
          exportsBackup: normalized.exportsBackup,
          updatedAtIso: nowIso,
          updatedBy: actorCtx.uid,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      savedToCloud = true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'platform_settings/feature_flags');
    }
  }

  let auditEntry: PlatformAuditLogEntry | undefined;
  if (diffs.length > 0) {
    const actionType = options?.actionType || 'feature_flag_updated';
    const summary =
      actionType === 'feature_flags_reset'
        ? `Reset all platform feature flags (${diffs.length} changed)`
        : diffs.length === 1
        ? `Toggled ${diffs[0].field}: ${diffs[0].oldValue} → ${diffs[0].newValue}`
        : `Updated ${diffs.length} platform feature flags`;

    auditEntry = await recordPlatformAuditLog(
      buildPlatformAuditEntry({
        section: 'feature_flags',
        actionType,
        actorUid: actorCtx.uid,
        actorEmail: actorCtx.email,
        actorRole: actorCtx.role,
        targetDoc: 'platform_settings/feature_flags',
        summary,
        changes: diffs,
        timestamp: nowIso,
      })
    );
  }

  return { savedToCloud, flags: normalized, auditEntry };
}

// 3. Global UI & Copywriting Text Overrides (/settings/ui_customization + /settings/copywriting + /system_config/texts)
export function getGlobalTextOverrides(): GlobalTextOverrides {
  return readLocal<GlobalTextOverrides>(LOCAL_TEXTS_CONFIG_KEY, {});
}

let globalTextOverridesHydrationPromise: Promise<GlobalTextOverrides> | null = null;

function hydrateGlobalTextOverridesOnce(): Promise<GlobalTextOverrides> {
  if (!globalTextOverridesHydrationPromise) {
    globalTextOverridesHydrationPromise = getDoc(doc(db, 'settings', 'ui_customization'))
      .then((snap) => {
        if (snap.exists() && snap.data()?.overrides) {
          const overrides = (snap.data()?.overrides as GlobalTextOverrides) || {};
          writeLocal(LOCAL_TEXTS_CONFIG_KEY, overrides);
          return overrides;
        }
        return getGlobalTextOverrides();
      })
      .catch(() => getGlobalTextOverrides());
  }
  return globalTextOverridesHydrationPromise;
}

export function subscribeGlobalTextOverrides(
  onData: (overrides: GlobalTextOverrides) => void
): () => void {
  let active = true;
  onData(getGlobalTextOverrides());

  void hydrateGlobalTextOverridesOnce().then((overrides) => {
    if (active) {
      onData(overrides);
    }
  });

  const listener = () => {
    globalTextOverridesHydrationPromise = Promise.resolve(getGlobalTextOverrides());
    if (active) {
      onData(getGlobalTextOverrides());
    }
  };
  window.addEventListener('autogarage_texts_config_updated', listener);
  return () => {
    active = false;
    window.removeEventListener('autogarage_texts_config_updated', listener);
  };
}

export async function saveGlobalTextOverrides(
  overrides: GlobalTextOverrides,
  adminUid?: string
): Promise<void> {
  const actorCtx = assertPlatformAdminAccess(adminUid);
  writeLocal(LOCAL_TEXTS_CONFIG_KEY, overrides, 'autogarage_texts_config_updated');
  if (auth.currentUser) {
    const now = new Date().toISOString();
    const actor = actorCtx.uid;
    const payload = { overrides, updatedAt: now, updatedBy: actor };
    try {
      await Promise.all([
        setDoc(doc(db, 'settings', 'ui_customization'), payload, { merge: true }),
        setDoc(doc(db, 'settings', 'copywriting'), payload, { merge: true }),
        setDoc(doc(db, 'system_config', 'texts'), payload, { merge: true }),
      ]);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/ui_customization');
    }
  }
}

// 4. SuperAdmin Global French Tax Defaults (/settings/tax_defaults)
export function getSuperAdminTaxDefaults(): FrenchTaxConfiguration {
  const saved = readLocal<unknown>(LOCAL_TAX_DEFAULTS_KEY, null);
  return parseTaxDefaultsFirestoreData(saved);
}

export function subscribeSuperAdminTaxDefaults(
  onData: (config: FrenchTaxConfiguration) => void
): () => void {
  onData(getSuperAdminTaxDefaults());

  getDoc(doc(db, 'settings', 'tax_defaults'))
    .then((snap) => {
      if (snap.exists()) {
        const cfg = parseTaxDefaultsFirestoreData(snap.data());
        writeLocal(LOCAL_TAX_DEFAULTS_KEY, cfg);
        onData(cfg);
      }
    })
    .catch(() => {});

  let unsub: (() => void) | null = null;
  try {
    unsub = onSnapshot(
      doc(db, 'settings', 'tax_defaults'),
      (snap) => {
        if (snap.exists()) {
          const cfg = parseTaxDefaultsFirestoreData(snap.data());
          writeLocal(LOCAL_TAX_DEFAULTS_KEY, cfg);
          onData(cfg);
        }
      },
      () => {}
    );
  } catch {
    // ignore
  }

  const listener = () => onData(getSuperAdminTaxDefaults());
  window.addEventListener('autogarage_tax_defaults_updated', listener);
  return () => {
    if (unsub) unsub();
    window.removeEventListener('autogarage_tax_defaults_updated', listener);
  };
}

export async function saveSuperAdminTaxDefaults(
  config: FrenchTaxConfiguration,
  adminUid?: string,
  options?: {
    actionType?: Extract<
      PlatformAuditActionType,
      'tax_defaults_updated' | 'tax_defaults_reset'
    >;
  }
): Promise<{ savedToCloud: boolean; config: FrenchTaxConfiguration; auditEntry?: PlatformAuditLogEntry }> {
  const actorCtx = assertPlatformAdminAccess(adminUid);
  const prevConfig = getSuperAdminTaxDefaults();
  const nowIso = new Date().toISOString();
  const payload = buildTaxDefaultsFirestorePayload(config, {
    updatedAt: nowIso,
    updatedBy: actorCtx.uid,
  });
  const diffs = computeTaxDefaultsDiffs(prevConfig, payload.config);

  writeLocal(LOCAL_TAX_DEFAULTS_KEY, payload.config, 'autogarage_tax_defaults_updated');

  let savedToCloud = false;
  if (auth.currentUser) {
    try {
      await setDoc(doc(db, 'settings', 'tax_defaults'), payload);
      savedToCloud = true;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/tax_defaults');
    }
  }

  let auditEntry: PlatformAuditLogEntry | undefined;
  if (diffs.length > 0) {
    const actionType = options?.actionType || 'tax_defaults_updated';
    const summary =
      actionType === 'tax_defaults_reset'
        ? `Reset French tax defaults to statutory baseline (${diffs.length} changed)`
        : `Updated ${diffs.length} French tax default setting${diffs.length > 1 ? 's' : ''}`;

    auditEntry = await recordPlatformAuditLog(
      buildPlatformAuditEntry({
        section: 'tax_defaults',
        actionType,
        actorUid: actorCtx.uid,
        actorEmail: actorCtx.email,
        actorRole: actorCtx.role,
        targetDoc: 'settings/tax_defaults',
        summary,
        changes: diffs,
        timestamp: nowIso,
      })
    );
  }

  return { savedToCloud, config: payload.config, auditEntry };
}

// 5. Global Cerfa Field Calibration Coordinates (/platform_settings/cerfa_templates)
let cerfaCalibrationCloudHydrated = false;
let cerfaCalibrationInFlight: Promise<CerfaTemplatesCalibrationPayload> | null = null;

export function getCerfaTemplatesCalibration(): CerfaTemplatesCalibrationPayload {
  return getCachedCerfaTemplatesCalibration();
}

export async function fetchCerfaTemplatesCalibrationFromCloud(): Promise<CerfaTemplatesCalibrationPayload> {
  if (cerfaCalibrationInFlight) {
    return cerfaCalibrationInFlight;
  }

  cerfaCalibrationInFlight = (async () => {
    try {
      const snap = await getDoc(doc(db, 'platform_settings', 'cerfa_templates'));
      cerfaCalibrationCloudHydrated = true;
      if (snap.exists()) {
        const resolved = resolveCerfaTemplatesCalibration(
          snap.data() as Partial<CerfaTemplatesCalibrationPayload>
        );
        return setCachedCerfaTemplatesCalibration(resolved);
      }
    } catch (err) {
      console.warn('fetchCerfaTemplatesCalibrationFromCloud fallback:', err);
    } finally {
      cerfaCalibrationInFlight = null;
    }
    return getCachedCerfaTemplatesCalibration();
  })();

  return cerfaCalibrationInFlight;
}

export async function ensureCerfaCalibrationHydrated(): Promise<CerfaTemplatesCalibrationPayload> {
  if (cerfaCalibrationCloudHydrated) {
    return getCachedCerfaTemplatesCalibration();
  }
  return fetchCerfaTemplatesCalibrationFromCloud();
}

export function subscribeCerfaTemplatesCalibration(
  onData: (calibration: CerfaTemplatesCalibrationPayload) => void
): () => void {
  onData(getCachedCerfaTemplatesCalibration());

  void fetchCerfaTemplatesCalibrationFromCloud().then((cal) => {
    onData(cal);
  });

  let unsub: (() => void) | null = null;
  try {
    unsub = onSnapshot(
      doc(db, 'platform_settings', 'cerfa_templates'),
      (snap) => {
        cerfaCalibrationCloudHydrated = true;
        if (snap.exists()) {
          const resolved = resolveCerfaTemplatesCalibration(
            snap.data() as Partial<CerfaTemplatesCalibrationPayload>
          );
          setCachedCerfaTemplatesCalibration(resolved);
          onData(resolved);
        }
      },
      (err) => {
        console.warn('subscribeCerfaTemplatesCalibration snapshot warning:', err);
      }
    );
  } catch {
    // Fallback to local cache
  }

  const listener = () => onData(getCachedCerfaTemplatesCalibration());
  window.addEventListener(CERFA_CALIBRATION_UPDATED_EVENT, listener);
  return () => {
    if (unsub) unsub();
    window.removeEventListener(CERFA_CALIBRATION_UPDATED_EVENT, listener);
  };
}

export async function saveCerfaTemplatesCalibration(
  calibration: Partial<CerfaTemplatesCalibrationPayload>,
  adminUid?: string
): Promise<{ savedToCloud: boolean; calibration: CerfaTemplatesCalibrationPayload }> {
  const actorCtx = assertPlatformAdminAccess(adminUid);
  const nowIso = new Date().toISOString();
  const actor = actorCtx.uid;
  const resolved = setCachedCerfaTemplatesCalibration({
    ...resolveCerfaTemplatesCalibration(calibration),
    updatedAtIso: nowIso,
    updatedBy: actor,
  });
  cerfaCalibrationCloudHydrated = true;

  if (auth.currentUser) {
    try {
      await setDoc(
        doc(db, 'platform_settings', 'cerfa_templates'),
        {
          cerfa_15776_02: resolved.cerfa_15776_02,
          updatedAtIso: nowIso,
          updatedBy: actor,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      return { savedToCloud: true, calibration: resolved };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'platform_settings/cerfa_templates');
    }
  }

  return { savedToCloud: false, calibration: resolved };
}



