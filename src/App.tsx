import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Sidebar, SidebarNavTarget } from './components/Sidebar';
import { MobileBottomMenuSheet } from './components/MobileBottomMenuSheet';
import { VehicleList } from './components/VehicleList';
import { VehicleDetail } from './components/VehicleDetail';
import { AddVehiclePage } from './components/AddVehiclePage';
import { BuyerModal } from './components/BuyerModal';
import { CancelSaleConfirmModal } from './components/CancelSaleConfirmModal';
import { Settings, SettingsTab } from './components/Settings';
import { Cerfa15776Modal } from './components/Cerfa15776Modal';
import { AnalyticsView } from './components/AnalyticsView';
import { SuppliersView } from './components/SuppliersView';
import { ClientsView } from './components/ClientsView';
import { BillingView } from './components/BillingView';
import { WarrantyView } from './components/WarrantyView';
import { RemindersView } from './components/RemindersView';
import { DocumentsView } from './components/DocumentsView';
import { PoliceBookView } from './components/PoliceBookView';
import { ExportsBackupView } from './components/ExportsBackupView';
import { ShowroomManagerView } from './components/ShowroomManagerView';
import { AdminPanel } from './components/AdminPanel';
import { AuthModal } from './components/AuthModal';
import { GarageSelector } from './components/GarageSelector';
import { DemoModeBanner } from './components/DemoModeBanner';
import { QuickCreateAction, QuickCreateDropdown } from './components/QuickCreateDropdown';
import { QuickVehiclePickerModal } from './components/QuickVehiclePickerModal';
import { QuickVehicleExpenseModal } from './components/QuickVehicleExpenseModal';
import {
  QuickTaskReminderModal,
  QuickTaskReminderMode,
} from './components/QuickTaskReminderModal';
import { HeaderNotifications } from './components/HeaderNotifications';
import { HeaderLanguageDropdown } from './components/HeaderLanguageDropdown';
import { BrandLogo } from './components/BrandLogo';
import { LandingPage } from './components/landing/LandingPage';
import { isLandingUrl } from './utils/landingUtils';
import { PublicGarageShowroom } from './components/public/PublicGarageShowroom';
import { PublicGarageVehiclesPage } from './components/public/PublicGarageVehiclesPage';
import { PublicGarageReprisePage } from './components/public/PublicGarageReprisePage';
import { GlobalMarketplacePage } from './components/public/GlobalMarketplacePage';
import { PublicVehicleDetailPage } from './components/public/PublicVehicleDetailPage';
import {
  buildPublicCarPath,
  buildPublicReprisePath,
  buildPublicVehiclesPath,
  getPublicListingId,
  isValidPublicSlug,
  parsePublicRoute,
  PublicRouteMatch,
  resolveShowroomSettingsFromGarage,
} from './utils/publicShowroomUtils';
import {
  deletePublicInquiry,
  markPublicInquiriesRead,
  subscribeOwnerPublicInquiries,
} from './services/publicShowroomService';
import {
  ActiveTeamSession,
  AppUserProfileType,
  BillingCatalogItem,
  BillingDocument,
  Vehicle,
  VehicleStatus,
  BuyerInfo,
  UserProfile,
  SystemThemeConfig,
  GarageWorkspace,
  FeatureFlagsConfig,
  Supplier,
  Purchase,
  Client,
  GarageDocument,
  DocumentHistoryEvent,
  UserActivityLog,
  ChangeLogEntry,
  BackupSnapshotRecord,
  LegalStatus,
  TaxRegime,
  RepairTask,
  GeneralExpense,
  SubscriptionPlan,
  SubscriptionPlanId,
  WarrantyRecord,
  ReminderRecord,
  TeamActionNotification,
  PublicInquiryRecord,
} from './types/garage';
import {
  auth,
  onAuthStateChanged,
  signOut,
  User,
} from './services/firebase';
import {
  clearLocalGarageCache,
  subscribeVehicles,
  subscribeGarages,
  subscribeAllFleetExpensesAndRepairs,
  createGarage,
  updateGarage,
  deleteGarage,
  getGarageSettings,
  setActiveGarageId as persistActiveGarageId,
  fetchGarageSettingsFromCloud,
  saveGarageSettings,
  createVehicle,
  updateVehicle,
  cancelVehicleSale,
  deleteVehicle,
  addGeneralExpense,
  deleteGeneralExpense,
  deleteRepairTask,
  seedDemoGarageData,
  getActiveGarageId,
  subscribeClients,
  addClient,
} from './services/garageService';
import {
  buildProfileSettingsPatch,
  buildTransactionTaxSnapshot,
  normalizeFrenchTaxConfig,
  resolveEffectiveSettingsForDeal,
  resolveUserProfileType,
} from './utils/frenchTaxEngine';
import {
  ensureAndGetUserProfile,
  ensureCerfaCalibrationHydrated,
  subscribeFeatureFlags,
  subscribeSubscriptionPlans,
  subscribeUserProfile,
  updateUserProfileType,
} from './services/adminService';
import {
  DEFAULT_FEATURE_FLAGS,
  DEFAULT_SUBSCRIPTION_PLANS,
  getPlanCapabilities,
  isSuperAdminUser,
  isViewAllowedByFeatureFlags,
  resolveEffectiveFeatureFlagsForPlan,
  SIDEBAR_COLLAPSED_STORAGE_KEY,
} from './utils/adminUtils';
import { useTheme } from './contexts/ThemeContext';
import {
  AdminTab,
  buildAdminUrlForTab,
  isAdminRoutePath,
  resolveAdminTabFromLocation,
} from './utils/platformAdminSettings';
import {
  buildGarageUpdatePayload,
  canDeleteGarage,
  DEFAULT_GARAGE_ID,
  filterVehiclesByGarage,
  hasOpenGarageWorkspace,
  removeGarageFromList,
  removeVehiclesForGarage,
  resolveNextActiveGarageId,
  resolveSinglePrimaryGarageId,
  upsertGarageInList,
} from './utils/garageUtils';
import {
  subscribeSuppliers,
  subscribePurchases,
  seedDemoSuppliersAndPurchases,
  updatePurchase,
  deleteSupplier,
  deletePurchase,
} from './services/supplierService';
import {
  filterSuppliersByGarage,
  filterPurchasesByGarage,
} from './utils/suppliers';
import { resolveLinkedVehiclePurchase } from './utils/policeBook';
import { filterClientsByGarage } from './utils/clients';
import {
  migrateLegacyWarrantiesAndReminders,
  subscribeDocuments,
  subscribeDocumentHistory,
  seedDemoDocuments,
  deleteGarageDocument,
} from './services/documentService';
import {
  collectDemoRecordsForCleanup,
  GUEST_DEMO_STORAGE_KEY,
  hasActiveDemoFleet,
} from './utils/demoUtils';
import {
  filterDocumentsByGarage,
  filterDocumentHistoryByGarage,
} from './utils/documents';
import {
  subscribeBillingCatalog,
  subscribeBillingDocuments,
  seedDemoBillingData,
} from './services/billingService';
import { filterBillingByGarage } from './utils/billing';
import { subscribeWarranties } from './services/warrantyService';
import { subscribeReminders } from './services/remindersService';
import { filterWarrantiesByGarage } from './utils/warranty';
import { filterRemindersByGarage } from './utils/reminders';
import {
  logEntityChange,
  logUserActivity,
  subscribeActivityLogs,
  subscribeBackupSnapshots,
  subscribeChangeLogs,
} from './services/auditAndBackupService';
import { computeEntityFieldDiffs, filterAuditLogsByGarage } from './utils/exportBackup';
import { createDemoCerfaVehicle } from './utils/cerfa15776';
import { AlertCircle, ArrowLeft, BellRing, Car, CheckCircle2, Eye, EyeOff, ListChecks, Loader2, Menu, Moon, Receipt, ShieldAlert, Sun } from 'lucide-react';
import { useI18n } from './i18n/I18nContext';
import { pickLocalized } from './utils/i18nUtils';
import { resolveMobileBottomNavItems, resolveMobileHeaderTitle } from './utils/mobileNavUtils';
import { buildSoldRevertUpdate, resolvePendingVehicleSelection } from './utils/vehicleFormUtils';
import {
  computeVehicleInventoryFinancials,
  countActiveStockVehicles,
} from './utils/inventoryUtils';
import {
  getQuickCreateEligibleVehicles,
  isViewingVehicleDetailView,
  QuickCreateVehicleAction,
  resolveQuickCreateVehicleAction,
} from './utils/quickCreateUtils';
import {
  clearActiveTeamSession,
  emitTeamActionNotification,
  getActiveTeamSession,
  markTeamNotificationsRead,
  persistTeamWorkspaceMirror,
  recordEmployeePendingOp,
  resolveEmployeeSessionFromFirebaseUser,
  restoreTeamWorkspaceMirror,
  saveActiveTeamSession,
  subscribeEmployeeAccessForSession,
  subscribeTeamNotifications,
  syncActiveSessionWithDirectory,
  syncPendingEmployeeChangesToCloud,
} from './services/teamService';
import {
  canSessionSeeOwnerFinances,
  formatAuthErrorMessage,
  getEffectiveTeamPermissions,
  isEmployeeSession,
  isExpenseCreatedByEmployee,
  isFirestorePermissionDeniedError,
} from './utils/teamAccess';

export type ActiveAppView =
  | 'desktop'
  | 'sold_vehicles'
  | 'new_vehicle'
  | 'edit_vehicle'
  | 'analytics'
  | 'suppliers'
  | 'clients'
  | 'billing'
  | 'warranty'
  | 'reminders'
  | 'documents'
  | 'police_book'
  | 'exports'
  | 'showroom'
  | 'settings'
  | 'admin';

const DEV_SUPERADMIN_SESSION_KEY = 'autogarage_dev_superadmin_session';

const isDevPreviewEnvironment = (): boolean => {
  if (import.meta.env.DEV) return true;
  if (typeof window === 'undefined') return false;
  return (
    window.location.hostname === 'localhost' ||
    window.location.hostname.includes('run.app')
  );
};

const readRestoredDevSuperAdminProfile = (): UserProfile | null => {
  if (!isDevPreviewEnvironment() || typeof window === 'undefined') return null;
  try {
    if (localStorage.getItem(DEV_SUPERADMIN_SESSION_KEY) !== 'true') {
      return null;
    }
    const raw = localStorage.getItem('autogarage_current_user_profile');
    if (raw) {
      const parsed = JSON.parse(raw) as UserProfile;
      if (
        parsed &&
        parsed.uid === 'dev_superadmin_hq' &&
        isSuperAdminUser({ email: parsed.email, emailVerified: true, profile: parsed })
      ) {
        return parsed;
      }
    }
    return null;
  } catch {
    return null;
  }
};

const isAdminUrl = (): boolean => {
  if (typeof window === 'undefined') return false;
  return isAdminRoutePath(window.location.pathname, window.location.search);
};

const isNewVehicleUrl = (): boolean => {
  if (typeof window === 'undefined') return false;
  return window.location.pathname === '/vehicles/new';
};

const isDemoUrl = (): boolean => {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('demo') === '1';
};

const readGuestDemoStorage = (): boolean => {
  try {
    return localStorage.getItem(GUEST_DEMO_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

export default function App() {
  const { lang, t } = useI18n();
  const langRef = useRef(lang);
  langRef.current = lang;
  const [activeTeamSession, setActiveTeamSession] = useState<ActiveTeamSession | null>(
    () => getActiveTeamSession()
  );
  const activeTeamSessionRef = useRef<ActiveTeamSession | null>(activeTeamSession);
  activeTeamSessionRef.current = activeTeamSession;
  const [authExternalError, setAuthExternalError] = useState<string | null>(null);
  const [teamNotifications, setTeamNotifications] = useState<TeamActionNotification[]>([]);
  const [publicInquiries, setPublicInquiries] = useState<PublicInquiryRecord[]>([]);
  const isEmployee = isEmployeeSession(activeTeamSession);

  const [isAdminMode, setIsAdminMode] = useState<boolean>(() => isAdminUrl());
  const [adminTab, setAdminTab] = useState<AdminTab>(() =>
    typeof window === 'undefined'
      ? 'dashboard'
      : resolveAdminTabFromLocation(window.location.pathname, window.location.search)
  );
  const [publicRoute, setPublicRoute] = useState<PublicRouteMatch>(() => parsePublicRoute());
  const [isLandingMode, setIsLandingMode] = useState<boolean>(() =>
    parsePublicRoute() ? false : isLandingUrl()
  );
  const [user, setUser] = useState<User | null>(null);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(
    () =>
      !auth.currentUser &&
      !isEmployeeSession(getActiveTeamSession()) &&
      (isDemoUrl() || readGuestDemoStorage())
  );
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>('login');
  const guestDemoAutoSeededRef = useRef(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const {
    theme,
    setTheme,
    systemConfig,
    setSystemConfig,
    setPreviewConfig,
    setWorkspaceScope,
  } = useTheme();
  const [featureFlags, setFeatureFlags] = useState<FeatureFlagsConfig>(DEFAULT_FEATURE_FLAGS);
  const [subscriptionPlans, setSubscriptionPlans] = useState<SubscriptionPlan[]>(DEFAULT_SUBSCRIPTION_PLANS);
  const [globalToast, setGlobalToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const showGlobalToast = useCallback((message: string) => {
    setGlobalToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setGlobalToast(null);
      toastTimerRef.current = null;
    }, 3500);
  }, []);
  const [authReady, setAuthReady] = useState(false);
  const [garages, setGarages] = useState<GarageWorkspace[]>([]);
  const [activeGarageId, setActiveGarageId] = useState<string | null>(() => {
    const initialEmp = getActiveTeamSession();
    if (isEmployeeSession(initialEmp)) {
      return initialEmp.garageId || DEFAULT_GARAGE_ID;
    }
    if (!auth.currentUser && (isDemoUrl() || readGuestDemoStorage())) {
      return getActiveGarageId() || DEFAULT_GARAGE_ID;
    }
    return null;
  });
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const vehiclesRef = useRef<Vehicle[]>([]);
  vehiclesRef.current = vehicles;
  const [vehiclesLoadError, setVehiclesLoadError] = useState<'permission_denied' | 'error' | null>(null);
  const [firestoreQuotaExceeded, setFirestoreQuotaExceeded] = useState(false);
  const [fleetRepairs, setFleetRepairs] = useState<RepairTask[]>([]);
  const [fleetExpenses, setFleetExpenses] = useState<GeneralExpense[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [billingDocuments, setBillingDocuments] = useState<BillingDocument[]>([]);
  const [billingCatalog, setBillingCatalog] = useState<BillingCatalogItem[]>([]);
  const [warranties, setWarranties] = useState<WarrantyRecord[]>([]);
  const [warrantyPrefill, setWarrantyPrefill] = useState<{
    vehicle: Vehicle;
    nonce: number;
  } | null>(null);
  const [reminders, setReminders] = useState<ReminderRecord[]>([]);
  const [reminderPrefill, setReminderPrefill] = useState<{
    vehicle?: Vehicle | null;
    date?: string | null;
    nonce: number;
  } | null>(null);
  const [documents, setDocuments] = useState<GarageDocument[]>([]);
  const [documentHistory, setDocumentHistory] = useState<DocumentHistoryEvent[]>([]);
  const [activityLogs, setActivityLogs] = useState<UserActivityLog[]>([]);
  const [changeLogs, setChangeLogs] = useState<ChangeLogEntry[]>([]);
  const [backupSnapshots, setBackupSnapshots] = useState<BackupSnapshotRecord[]>([]);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [pendingSelectedVehicleId, setPendingSelectedVehicleId] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ActiveAppView>(() =>
    isAdminUrl() ? 'admin' : isNewVehicleUrl() ? 'new_vehicle' : 'desktop'
  );
  const [previousViewBeforeSettings, setPreviousViewBeforeSettings] =
    useState<Exclude<ActiveAppView, 'settings'>>('desktop');
  const [activeSettingsTab, setActiveSettingsTab] = useState<SettingsTab>('company');

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [mobileBottomMenuOpen, setMobileBottomMenuOpen] = useState(false);

  const handleToggleSidebarCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Modals & dedicated vehicle edit state
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [editReturnTarget, setEditReturnTarget] = useState<{
    view: 'desktop' | 'sold_vehicles';
    reopenDetail: boolean;
  }>({ view: 'desktop', reopenDetail: false });
  const [isBuyerModalOpen, setIsBuyerModalOpen] = useState(false);
  const [sellingVehicle, setSellingVehicle] = useState<Vehicle | null>(null);
  const [buyerModalInitialStep, setBuyerModalInitialStep] = useState<1 | 2 | 3>(1);
  const [preselectedSaleClientId, setPreselectedSaleClientId] = useState<string | null>(null);
  const [pendingSaleReturnContext, setPendingSaleReturnContext] = useState<{
    vehicle: Vehicle;
    returnView: Exclude<ActiveAppView, 'settings' | 'clients'>;
  } | null>(null);
  const [clientsCreateRequest, setClientsCreateRequest] = useState<number | null>(null);
  const [clientsListResetNonce, setClientsListResetNonce] = useState<number | null>(null);
  const [quickVehiclePickerAction, setQuickVehiclePickerAction] =
    useState<QuickCreateVehicleAction | null>(null);
  const [quickExpenseVehicleId, setQuickExpenseVehicleId] = useState<string | null>(null);
  const [quickTaskReminderModalMode, setQuickTaskReminderModalMode] =
    useState<QuickTaskReminderMode | null>(null);
  const [cancelSaleTarget, setCancelSaleTarget] = useState<{
    vehicle: Vehicle;
    targetStatus: VehicleStatus;
  } | null>(null);
  const [isQuickAlignerOpen, setIsQuickAlignerOpen] = useState(false);
  const [documentsAlignerMode, setDocumentsAlignerMode] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [cerfaVehicle, setCerfaVehicle] = useState<Vehicle | null>(null);
  const [isSeeding, setIsSeeding] = useState(false);
  const [settingsVersion, setSettingsVersion] = useState(0);
  const [suppliersTabRequest, setSuppliersTabRequest] = useState<{
    tab: 'purchases' | 'suppliers' | 'channels';
    supplierId?: string;
    openNewPurchase?: boolean;
    nonce: number;
  } | null>(null);
  const [exportsTabRequest, setExportsTabRequest] = useState<{
    tab: 'exports' | 'facturx' | 'audit' | 'backup';
    nonce: number;
  } | null>(null);
  const [vehicleDetailTabRequest, setVehicleDetailTabRequest] = useState<{
    tab: 'overview' | 'repairs' | 'reminders' | 'expenses' | 'documents';
    nonce: number;
  } | null>(null);
  const selectedGarageBrandPaletteId = useMemo(
    () => getGarageSettings(activeGarageId || undefined).selectedBrandPaletteId,
    [activeGarageId, settingsVersion]
  );

  useEffect(() => {
    setWorkspaceScope({
      isAdminMode,
      garagePaletteId: selectedGarageBrandPaletteId,
    });
  }, [isAdminMode, selectedGarageBrandPaletteId, setWorkspaceScope]);

  const isSuperAdmin =
    !isEmployee &&
    isSuperAdminUser({
      email: user?.email,
      emailVerified: user?.emailVerified,
      profile: userProfile,
    });

  const activePlanId: SubscriptionPlanId =
    isDemoMode || isEmployee
      ? 'pro'
      : userProfile?.planId || userProfile?.plan || userProfile?.subscriptionTier || 'starter';

  const effectiveFeatureFlags = useMemo(
    () =>
      resolveEffectiveFeatureFlagsForPlan(
        featureFlags,
        activePlanId,
        isSuperAdmin,
        subscriptionPlans
      ),
    [featureFlags, activePlanId, isSuperAdmin, subscriptionPlans]
  );

  const planCapabilities = useMemo(
    () => getPlanCapabilities(activePlanId, subscriptionPlans),
    [activePlanId, subscriptionPlans]
  );

  const currentPlanObj = useMemo(
    () => subscriptionPlans.find((p) => p.id === activePlanId) || subscriptionPlans[0],
    [subscriptionPlans, activePlanId]
  );

  const upgradePlanObj = useMemo(() => {
    const nextId: SubscriptionPlanId = activePlanId === 'starter' ? 'pro' : 'enterprise';
    return (
      subscriptionPlans.find((p) => p.id === nextId) ||
      subscriptionPlans[subscriptionPlans.length - 1]
    );
  }, [subscriptionPlans, activePlanId]);

  const teamPermissions = useMemo(
    () => getEffectiveTeamPermissions(activeTeamSession),
    [activeTeamSession]
  );
  const canViewOwnerFinances = useMemo(
    () => canSessionSeeOwnerFinances(activeTeamSession),
    [activeTeamSession]
  );
  const isAuthenticatedWorkspace = Boolean(user) || isEmployee;

  const isViewAllowedForSession = useCallback(
    (view: ActiveAppView): boolean => {
      if (!isViewAllowedByFeatureFlags(view, effectiveFeatureFlags)) return false;
      if (!isEmployee) return true;
      if (view === 'settings' || view === 'admin') return false;
      if (view === 'new_vehicle') return teamPermissions.canAddVehicles;
      if (view === 'edit_vehicle' || view === 'showroom') {
        return teamPermissions.canEditAndSellVehicles;
      }
      if (
        view === 'analytics' ||
        view === 'suppliers' ||
        view === 'police_book' ||
        view === 'exports'
      ) {
        return canViewOwnerFinances;
      }
      if (view === 'billing' || view === 'warranty') {
        return teamPermissions.canCreateDocsAndWarranty;
      }
      if (view === 'reminders') {
        return teamPermissions.canUseChecklistAndReminders;
      }
      return true;
    },
    [effectiveFeatureFlags, isEmployee, teamPermissions, canViewOwnerFinances]
  );

  const handleAdminTabChange = useCallback((nextTab: AdminTab) => {
    setAdminTab(nextTab);
    if (typeof window !== 'undefined') {
      const targetPath = buildAdminUrlForTab(nextTab);
      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (currentFull !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
    }
  }, []);

  // Sync /admin/*, ?view=admin, or /vehicles/new URL path
  const handleSetActiveView = (view: ActiveAppView) => {
    const safeView = isViewAllowedForSession(view) ? view : 'desktop';
    if (safeView === 'settings' && activeView !== 'settings') {
      setPreviousViewBeforeSettings(
        activeView === 'edit_vehicle'
          ? editReturnTarget.view
          : (activeView as Exclude<ActiveAppView, 'settings'>)
      );
    }
    if (safeView !== 'documents') {
      setDocumentsAlignerMode(false);
    }
    if (safeView !== 'admin') {
      setPreviewConfig(null);
    }
    setIsAdminMode(safeView === 'admin');
    setActiveView(safeView);
    if (typeof window !== 'undefined' && !parsePublicRoute()) {
      const targetPath =
        safeView === 'admin'
          ? buildAdminUrlForTab(adminTab)
          : safeView === 'new_vehicle'
          ? '/vehicles/new'
          : '/';
      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (
        (safeView === 'admin' && !isAdminUrl()) ||
        (safeView === 'new_vehicle' && window.location.pathname !== '/vehicles/new') ||
        (safeView !== 'admin' && safeView !== 'new_vehicle' && (currentFull !== '/' || isAdminUrl()))
      ) {
        window.history.pushState({}, '', targetPath);
      }
    }
  };

  const handleNavigatePublicRoute = useCallback((nextPath: string) => {
    const hashIndex = nextPath.indexOf('#');
    const pathAndSearch = hashIndex >= 0 ? nextPath.slice(0, hashIndex) : nextPath;
    const hashFragment = hashIndex >= 0 ? nextPath.slice(hashIndex + 1) : '';
    const queryIndex = pathAndSearch.indexOf('?');
    const pathOnly = queryIndex >= 0 ? pathAndSearch.slice(0, queryIndex) : pathAndSearch;
    const searchOnly = queryIndex >= 0 ? pathAndSearch.slice(queryIndex) : '';

    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', nextPath);
      if (hashFragment) {
        window.setTimeout(() => {
          const target = document.getElementById(hashFragment);
          if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }, 60);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
    const parsed = parsePublicRoute(pathOnly, searchOnly);
    setPublicRoute(parsed);
    if (parsed) {
      setIsLandingMode(false);
      setIsAdminMode(false);
    }
  }, []);

  const handleReturnFromPublicRoute = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/');
    }
    setPublicRoute(null);
  }, []);

  const handleOpenUpgradePlan = () => {
    if (isEmployee) return;
    setSelectedVehicle(null);
    setActiveSettingsTab('subscription');
    handleSetActiveView('settings');
  };

  const handleBackToGarageFromAdmin = () => {
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/');
    }
    setPreviewConfig(null);
    setIsAdminMode(false);
    setActiveView('desktop');
    if (!user && !isEmployee && isSuperAdmin && !isDemoMode) {
      void handleEnterGuestDemo();
    }
  };

  useEffect(() => {
    const onPopState = () => {
      const nextPublic = parsePublicRoute();
      if (nextPublic) {
        setPublicRoute(nextPublic);
        setIsLandingMode(false);
        setIsAdminMode(false);
        return;
      }
      setPublicRoute(null);
      if (isLandingUrl()) {
        setIsLandingMode(true);
        setIsAdminMode(false);
        return;
      }
      setIsLandingMode(false);
      const admin = isAdminUrl();
      if (admin) {
        setAdminTab(
          resolveAdminTabFromLocation(window.location.pathname, window.location.search)
        );
        setIsAdminMode(true);
        setActiveView('admin');
        return;
      }
      setIsAdminMode(false);
      setActiveView(isNewVehicleUrl() ? 'new_vehicle' : 'desktop');
    };
    const onSettingsUpdated = () => {
      setSettingsVersion((n) => n + 1);
    };
    window.addEventListener('popstate', onPopState);
    window.addEventListener('autogarage_settings_updated', onSettingsUpdated);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('autogarage_settings_updated', onSettingsUpdated);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Subscribe to feature flags, subscription plans, and hydrate Cerfa field calibration once
  useEffect(() => {
    const unsubFlags = subscribeFeatureFlags((flags) => {
      setFeatureFlags(flags);
    });
    const unsubPlans = subscribeSubscriptionPlans((plans) => {
      setSubscriptionPlans(plans);
    });
    void ensureCerfaCalibrationHydrated();
    return () => {
      unsubFlags();
      unsubPlans();
    };
  }, []);

  // Enforce multiGarage, module feature flags, and employee role permissions globally
  useEffect(() => {
    if (isEmployee && (activeView === 'settings' || activeView === 'admin')) {
      setDocumentsAlignerMode(false);
      setIsAdminMode(false);
      setActiveView('desktop');
      return;
    }
    if (!authReady || (!isAuthenticatedWorkspace && !isDemoMode)) return;
    if (isEmployee && activeTeamSession?.garageId) {
      const sessionGarageId = activeTeamSession.garageId;
      const sessionGarageExists = garages.length === 0 || garages.some((g) => g.id === sessionGarageId);
      const sessionGarageHasVehicles =
        vehicles.length === 0 || filterVehiclesByGarage(vehicles, sessionGarageId).length > 0;
      let targetGarageId = sessionGarageId;
      if (garages.length > 0 && (!sessionGarageExists || !sessionGarageHasVehicles)) {
        const fallbackGarageWithVehicles = garages.find(
          (g) => filterVehiclesByGarage(vehicles, g.id).length > 0
        );
        targetGarageId = fallbackGarageWithVehicles?.id || resolveSinglePrimaryGarageId(garages, activeGarageId);
      }
      if (activeGarageId !== targetGarageId) {
        setActiveGarageId(targetGarageId);
        persistActiveGarageId(targetGarageId);
      }
    } else if (!effectiveFeatureFlags.multiGarage) {
      const primaryGarageId = resolveSinglePrimaryGarageId(garages, activeGarageId);
      if (activeGarageId !== primaryGarageId) {
        setActiveGarageId(primaryGarageId);
        persistActiveGarageId(primaryGarageId);
      }
    }
    if (!isViewAllowedForSession(activeView)) {
      setDocumentsAlignerMode(false);
      setIsAdminMode(false);
      setActiveView('desktop');
    }
    if (!effectiveFeatureFlags.documentsModule && documentsAlignerMode) {
      setDocumentsAlignerMode(false);
    }
  }, [
    authReady,
    isAuthenticatedWorkspace,
    isDemoMode,
    isEmployee,
    activeTeamSession?.garageId,
    effectiveFeatureFlags,
    garages,
    vehicles,
    activeGarageId,
    activeView,
    documentsAlignerMode,
    isViewAllowedForSession,
  ]);

  // Initialize Auth, Employee Session & RBAC Profile
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        try {
          const empSession = await resolveEmployeeSessionFromFirebaseUser({
            uid: currentUser.uid,
            email: currentUser.email || currentUser.providerData?.[0]?.email || null,
          });
          if (empSession) {
            try {
              const prevUid = localStorage.getItem('autogarage_last_uid');
              if (prevUid !== empSession.ownerUid) {
                clearLocalGarageCache({ preserveTeamSession: true });
                restoreTeamWorkspaceMirror(empSession.ownerUid, empSession.garageId);
                localStorage.setItem('autogarage_last_uid', empSession.ownerUid);
              }
              saveActiveTeamSession(empSession);
              localStorage.removeItem(GUEST_DEMO_STORAGE_KEY);
            } catch {
              // ignore
            }
            setIsDemoMode(false);
            if (typeof window !== 'undefined' && (isAdminUrl() || isDemoUrl())) {
              window.history.replaceState({}, '', '/');
            }
            setAuthExternalError(null);
            setUser(currentUser);
            setActiveTeamSession(empSession);
            setActiveGarageId(empSession.garageId);
            persistActiveGarageId(empSession.garageId);
            setDocumentsAlignerMode(false);
            setIsAdminMode(false);
            setActiveView((prev) => (prev === 'settings' || prev === 'admin' ? 'desktop' : prev));
            setUserProfile({
              uid: currentUser.uid,
              email: empSession.employeeEmail,
              displayName: empSession.employeeName,
              garageName: empSession.garageName || 'Garage',
              role: 'user',
              planId: 'pro',
              vehicleLimit: 9999,
              activeVehiclesCount: 0,
              subscriptionStatus: 'active',
              mrrAmount: 0,
              createdAt: empSession.loggedInAt,
              updatedAt: empSession.loggedInAt,
            });
            setAuthReady(true);
            return;
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : '';
          if (msg === 'EMPLOYEE_ACCESS_BLOCKED' || isFirestorePermissionDeniedError(err)) {
            clearActiveTeamSession();
            setActiveTeamSession(null);
            setUser(null);
            setUserProfile(null);
            setAuthExternalError(formatAuthErrorMessage(err, langRef.current).message);
            setAuthReady(true);
            await signOut(auth).catch(() => {});
            return;
          }
        }

        // Standard Owner / SuperAdmin login
        clearActiveTeamSession();
        setActiveTeamSession(null);
        setAuthExternalError(null);
        setUser(currentUser);
        try {
          const prevUid = localStorage.getItem('autogarage_last_uid');
          if (prevUid !== currentUser.uid) {
            clearLocalGarageCache();
            localStorage.setItem('autogarage_last_uid', currentUser.uid);
          }
          localStorage.removeItem(GUEST_DEMO_STORAGE_KEY);
        } catch {
          // ignore
        }
        setIsDemoMode(false);
        if (typeof window !== 'undefined' && isDemoUrl()) {
          window.history.replaceState({}, '', '/');
        }
        const profile = await ensureAndGetUserProfile(currentUser);
        setUserProfile(profile);
        setAuthReady(true);
        void syncPendingEmployeeChangesToCloud(currentUser.uid);
        void migrateLegacyWarrantiesAndReminders(currentUser.uid);
        return;
      }

      // Signed-out Firebase Auth: preserve local fallback Employee session if active
      setUser(null);
      const localCheck = syncActiveSessionWithDirectory();
      if (localCheck.session) {
        const s = localCheck.session;
        setIsDemoMode(false);
        setAuthExternalError(null);
        setActiveTeamSession(s);
        setActiveGarageId(s.garageId);
        persistActiveGarageId(s.garageId);
        setIsAdminMode(false);
        setActiveView((prev) => (prev === 'settings' || prev === 'admin' ? 'desktop' : prev));
        setUserProfile({
          uid: s.memberId,
          email: s.employeeEmail,
          displayName: s.employeeName,
          garageName: s.garageName || 'Garage',
          role: 'user',
          planId: 'pro',
          vehicleLimit: 9999,
          activeVehiclesCount: 0,
          subscriptionStatus: 'active',
          mrrAmount: 0,
          createdAt: s.loggedInAt,
          updatedAt: s.loggedInAt,
        });
        setAuthReady(true);
        return;
      }

      setActiveTeamSession(null);
      setUserProfile(readRestoredDevSuperAdminProfile());
      if (localCheck.revokedReason) {
        setAuthExternalError(
          pickLocalized(langRef.current, {
            fr: 'Accès employé bloqué ou supprimé par le propriétaire.',
            ru: 'Доступ сотрудника заблокирован или удалён владельцем.',
            hy: 'Աշխատակցի մուտքը արգելափակվել կամ ջնջվել է սեփականատիրոջ կողմից։',
            ka: 'თანამშრომლის წვდომა დაბლოკილია ან წაშლილია მფლობელის მიერ.',
          })
        );
      }
      setAuthReady(true);
    });

    return () => unsubscribe();
  }, []);

  // Real-time sync of current Owner's subscription & profile document (never for Employee)
  useEffect(() => {
    if (!user?.uid || isEmployee) return;
    const unsubProfile = subscribeUserProfile(user.uid, (profile) => {
      if (profile) setUserProfile(profile);
    });
    return () => unsubProfile();
  }, [user?.uid, isEmployee]);

  // Real-time permission sync & remote block enforcement for active Employee
  useEffect(() => {
    const currentSession = activeTeamSessionRef.current;
    if (!isEmployee || !currentSession) return;
    return subscribeEmployeeAccessForSession(
      currentSession,
      user?.uid || null,
      (nextSession) => {
        setActiveTeamSession(nextSession);
      },
      () => {
        clearActiveTeamSession();
        setActiveTeamSession(null);
        setUserProfile(null);
        setSelectedVehicle(null);
        setActiveView('desktop');
        setAuthExternalError(
          pickLocalized(langRef.current, {
            fr: 'Votre accès employé a été bloqué ou supprimé par le propriétaire.',
            ru: 'Ваш доступ сотрудника был заблокирован или удалён владельцем.',
            hy: 'Ձեր աշխատակցի մուտքը արգելափակվել կամ ջնջվել է սեփականատիրոջ կողմից։',
            ka: 'თქვენი თანამშრომლის წვდომა დაბლოკილია ან წაშლილია მფლობელის მიერ.',
          })
        );
        if (auth.currentUser) {
          void signOut(auth);
        }
      }
    );
  }, [isEmployee, activeTeamSession?.memberId, activeTeamSession?.ownerUid, user?.uid]);

  const handleTeamEmployeeLogin = (session: ActiveTeamSession) => {
    try {
      localStorage.setItem('autogarage_last_uid', session.ownerUid);
      localStorage.removeItem(GUEST_DEMO_STORAGE_KEY);
    } catch {
      // ignore
    }
    saveActiveTeamSession(session);
    setAuthExternalError(null);
    setIsDemoMode(false);
    setActiveTeamSession(session);
    setActiveGarageId(session.garageId);
    persistActiveGarageId(session.garageId);
    setUserProfile({
      uid: auth.currentUser?.uid || session.memberId,
      email: session.employeeEmail,
      displayName: session.employeeName,
      garageName: session.garageName || 'Garage',
      role: 'user',
      planId: 'pro',
      vehicleLimit: 9999,
      activeVehiclesCount: 0,
      subscriptionStatus: 'active',
      mrrAmount: 0,
      createdAt: session.loggedInAt,
      updatedAt: session.loggedInAt,
    });
    setSelectedVehicle(null);
    setPendingSelectedVehicleId(null);
    setActiveView('desktop');
    setIsAdminMode(false);
    setIsAuthModalOpen(false);
  };

  const handleDevSuperAdminLogin = (profile: UserProfile) => {
    try {
      localStorage.setItem('autogarage_current_user_profile', JSON.stringify(profile));
      if (isDevPreviewEnvironment()) {
        localStorage.setItem(DEV_SUPERADMIN_SESSION_KEY, 'true');
      }
    } catch {
      // ignore
    }
    setUserProfile(profile);
  };

  const handleSignOut = async () => {
    clearActiveTeamSession();
    setActiveTeamSession(null);
    setAuthExternalError(null);
    clearLocalGarageCache();
    try {
      localStorage.removeItem('autogarage_last_uid');
      localStorage.removeItem(DEV_SUPERADMIN_SESSION_KEY);
      localStorage.removeItem('autogarage_current_user_profile');
    } catch {
      // ignore
    }
    persistActiveGarageId(null);
    setActiveGarageId(null);
    setSelectedVehicle(null);
    setPendingSelectedVehicleId(null);
    setGarages([]);
    setVehicles([]);
    setVehiclesLoadError(null);
    setFirestoreQuotaExceeded(false);
    setFleetRepairs([]);
    setFleetExpenses([]);
    setSuppliers([]);
    setPurchases([]);
    setClients([]);
    setBillingDocuments([]);
    setBillingCatalog([]);
    setDocuments([]);
    setDocumentHistory([]);
    setActivityLogs([]);
    setChangeLogs([]);
    setBackupSnapshots([]);
    setTeamNotifications([]);
    setUserProfile(null);
    setMobileSidebarOpen(false);
    setMobileBottomMenuOpen(false);
    setIsAuthModalOpen(false);
    setDocumentsAlignerMode(false);
    setIsDemoMode(false);
    setAuthInitialMode('login');
    guestDemoAutoSeededRef.current = false;
    setActiveView('desktop');
    setIsAdminMode(false);
    setIsLandingMode(false);
    setUser(null);
    if (typeof window !== 'undefined' && (isAdminUrl() || isDemoUrl() || isLandingUrl())) {
      window.history.replaceState({}, '', '/');
    }
    if (auth.currentUser) {
      await signOut(auth);
    }
  };

  const effectiveUserId =
    isEmployee && activeTeamSession
      ? activeTeamSession.ownerUid
      : user?.uid || 'garage_pro_dealer';

  // Subscribe to Employee Action Notifications (ONLY for Owner)
  useEffect(() => {
    if (!authReady || isEmployee || !user?.uid || isDemoMode) {
      setTeamNotifications([]);
      return;
    }
    return subscribeTeamNotifications(user.uid, (list) => {
      setTeamNotifications(list);
    });
  }, [authReady, isEmployee, user?.uid, isDemoMode]);

  // Subscribe to Public Storefront Buyer Inquiries (ONLY for Owner)
  useEffect(() => {
    if (!authReady || isEmployee || (!isAuthenticatedWorkspace && !isDemoMode)) {
      setPublicInquiries([]);
      return;
    }
    return subscribeOwnerPublicInquiries(user?.uid, setPublicInquiries, isDemoMode);
  }, [authReady, isEmployee, isAuthenticatedWorkspace, isDemoMode, user?.uid]);

  // Subscribe to garages (authenticated main garage workspace or active guest demo)
  useEffect(() => {
    if (!authReady || (!isAuthenticatedWorkspace && !isDemoMode) || isAdminMode) {
      setGarages([]);
      return;
    }
    const unsubscribe = subscribeGarages(effectiveUserId, (list) => {
      setGarages(list);
    });
    return () => unsubscribe();
  }, [authReady, isAuthenticatedWorkspace, isDemoMode, isAdminMode, effectiveUserId]);

  // Sync owner's cloud garage settings when active workspace / garage changes
  useEffect(() => {
    if (!authReady || !isAuthenticatedWorkspace || !activeGarageId || isDemoMode || isAdminMode) {
      return;
    }
    if (isEmployee && !canViewOwnerFinances) {
      return;
    }
    if (!effectiveUserId || effectiveUserId === 'garage_pro_dealer') return;
    fetchGarageSettingsFromCloud(effectiveUserId, activeGarageId)
      .then(() => {
        setSettingsVersion((n) => n + 1);
      })
      .catch(() => {});
  }, [
    authReady,
    isAuthenticatedWorkspace,
    isDemoMode,
    isAdminMode,
    isEmployee,
    canViewOwnerFinances,
    effectiveUserId,
    activeGarageId,
  ]);

  // Sync activeGarageId with garageService for per-garage Cerfa & Settings isolation
  const handleSelectGarage = (garageId: string | null) => {
    setActiveGarageId(garageId);
    setSelectedVehicle(null);
    setPendingSelectedVehicleId(null);
    persistActiveGarageId(garageId);
    if (garageId === null && activeView !== 'desktop' && activeView !== 'settings') {
      handleSetActiveView('desktop');
    }
    if (garageId && activeView === 'admin') {
      handleSetActiveView('desktop');
    }
  };

  const handleCreateGarage = async (input: {
    name: string;
    profileType?: AppUserProfileType;
    entityType: 'morale' | 'physique';
    legalStatus?: LegalStatus;
    city?: string;
    siret?: string;
    taxRegime?: TaxRegime;
    taxRatePercent?: number;
  }) => {
    const created = await createGarage(effectiveUserId, input);
    setGarages((prev) => upsertGarageInList(prev, created));
    if (!effectiveFeatureFlags.multiGarage) {
      handleSelectGarage(created.id);
    }
  };

  const handleUpdateGarage = async (
    garageId: string,
    input: {
      name: string;
      profileType: AppUserProfileType;
      city?: string;
      siret?: string;
    }
  ) => {
    const existing = garages.find((g) => g.id === garageId);
    if (existing) {
      const optimistic = buildGarageUpdatePayload(existing, input);
      setGarages((prev) => upsertGarageInList(prev, optimistic));
    }
    try {
      const updated = await updateGarage(effectiveUserId, garageId, input, existing);
      setGarages((prev) => upsertGarageInList(prev, updated));
      setSettingsVersion((n) => n + 1);
    } catch (err) {
      if (existing) {
        setGarages((prev) => upsertGarageInList(prev, existing));
      }
      throw err;
    }
  };

  const handleDeleteGarage = async (garageId: string) => {
    const check = canDeleteGarage(garages, garageId);
    if (!check.allowed) return;

    const prevGarages = garages;
    const prevVehicles = vehicles;
    const prevActiveGarageId = activeGarageId;
    const prevSelectedVehicle = selectedVehicle;

    const remaining = removeGarageFromList(garages, garageId);
    const nextActiveId = resolveNextActiveGarageId(
      remaining,
      garageId,
      activeGarageId,
      effectiveFeatureFlags.multiGarage
    );

    setGarages(remaining);
    setVehicles((prev) => removeVehiclesForGarage(prev, garageId));
    if (prevSelectedVehicle) {
      const belongsToDeleted = prevSelectedVehicle.garageId
        ? prevSelectedVehicle.garageId === garageId
        : garageId === DEFAULT_GARAGE_ID;
      if (belongsToDeleted) {
        setSelectedVehicle(null);
        setPendingSelectedVehicleId(null);
      }
    }
    if (nextActiveId !== activeGarageId) {
      handleSelectGarage(nextActiveId);
    }

    try {
      await deleteGarage(effectiveUserId, garageId);
      setGarages((prev) => removeGarageFromList(prev, garageId));
      setVehicles((prev) => removeVehiclesForGarage(prev, garageId));
      setSettingsVersion((n) => n + 1);
    } catch (err) {
      setGarages(prevGarages);
      setVehicles(prevVehicles);
      if (nextActiveId !== prevActiveGarageId) {
        handleSelectGarage(prevActiveGarageId);
      }
      setSelectedVehicle(prevSelectedVehicle);
      throw err;
    }
  };

  const activeProfileType: AppUserProfileType = useMemo(() => {
    const activeGarage = activeGarageId ? garages.find((g) => g.id === activeGarageId) : null;
    if (activeGarage?.profileType || activeGarage?.legalStatus || activeGarage?.taxRegime) {
      return resolveUserProfileType(activeGarage);
    }
    if (activeGarageId) {
      return resolveUserProfileType(getGarageSettings(activeGarageId));
    }
    if (userProfile?.profileType) {
      return userProfile.profileType;
    }
    return resolveUserProfileType(getGarageSettings());
  }, [activeGarageId, garages, userProfile?.profileType, settingsVersion]);

  const resolvedHeaderGarageId = activeGarageId || undefined;
  const hideSensitivePrices = useMemo(
    () =>
      canViewOwnerFinances
        ? Boolean(getGarageSettings(resolvedHeaderGarageId).hideSensitivePrices)
        : false,
    [canViewOwnerFinances, resolvedHeaderGarageId, settingsVersion]
  );

  const activePublicShowroomSlug = useMemo(() => {
    const resolved = resolveShowroomSettingsFromGarage(
      getGarageSettings(resolvedHeaderGarageId),
      activeGarageId || DEFAULT_GARAGE_ID
    );
    return isValidPublicSlug(resolved.slug) ? resolved.slug : null;
  }, [activeGarageId, resolvedHeaderGarageId, settingsVersion]);

  const handleTogglePrivacyMode = async () => {
    if (isEmployee) return;
    const current = getGarageSettings(resolvedHeaderGarageId);
    const next = {
      ...current,
      hideSensitivePrices: !Boolean(current.hideSensitivePrices),
    };
    setSettingsVersion((n) => n + 1);
    await saveGarageSettings(next, effectiveUserId, resolvedHeaderGarageId);
  };

  const handleSelectGaragePalette = (paletteId: string) => {
    if (isEmployee) return;
    const current = getGarageSettings(resolvedHeaderGarageId);
    const next = {
      ...current,
      selectedBrandPaletteId: paletteId,
    };
    setSettingsVersion((n) => n + 1);
    void saveGarageSettings(next, effectiveUserId, resolvedHeaderGarageId);
  };

  // Subscribe to real-time vehicles (authenticated workspace or active guest demo)
  useEffect(() => {
    if (!authReady || (!isAuthenticatedWorkspace && !isDemoMode) || isAdminMode) {
      setVehicles([]);
      setVehiclesLoadError(null);
      setSelectedVehicle(null);
      return;
    }
    if (isEmployee && !canViewOwnerFinances && Boolean(user)) {
      setVehicles([]);
      setVehiclesLoadError(null);
      setSelectedVehicle(null);
      return;
    }

    setVehiclesLoadError(null);
    const isQuotaErr = (err: unknown): boolean => {
      const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
      return msg.includes('quota') && (msg.includes('exceeded') || msg.includes('free daily'));
    };
    const unsubscribe = subscribeVehicles(
      effectiveUserId,
      (data) => {
        setVehiclesLoadError(null);
        setFirestoreQuotaExceeded(false);
        setVehicles(data);

        // Keep selected vehicle in sync if updated
        setSelectedVehicle((prev) => {
          if (!prev) return null;
          return data.find((v) => v.id === prev.id) || null;
        });
      },
      (err) => {
        if (isQuotaErr(err)) {
          setFirestoreQuotaExceeded(true);
        }
        setVehiclesLoadError(
          isFirestorePermissionDeniedError(err) ? 'permission_denied' : 'error'
        );
      }
    );

    return () => unsubscribe();
  }, [
    authReady,
    isAuthenticatedWorkspace,
    isDemoMode,
    isAdminMode,
    isEmployee,
    canViewOwnerFinances,
    user,
    effectiveUserId,
  ]);

  const fleetVehicleIdsKey = useMemo(
    () => vehicles.map((v) => v.id).sort().join(','),
    [vehicles]
  );

  // Subscribe to all fleet repair tasks and general expenses only when vehicle IDs set changes
  useEffect(() => {
    if (!authReady || (!isAuthenticatedWorkspace && !isDemoMode) || isAdminMode || !fleetVehicleIdsKey) {
      setFleetRepairs([]);
      setFleetExpenses([]);
      return;
    }
    const unsub = subscribeAllFleetExpensesAndRepairs(
      vehiclesRef.current,
      ({ repairs, expenses }) => {
        setFleetRepairs(repairs);
        setFleetExpenses(expenses);
      }
    );
    return () => unsub();
  }, [authReady, isAuthenticatedWorkspace, isDemoMode, isAdminMode, fleetVehicleIdsKey]);

  // Subscribe to real-time core operational collections (RBAC-guarded per permission)
  useEffect(() => {
    if (!authReady || (!isAuthenticatedWorkspace && !isDemoMode) || isAdminMode) {
      setSuppliers([]);
      setPurchases([]);
      setClients([]);
      setBillingDocuments([]);
      setBillingCatalog([]);
      setWarranties([]);
      setReminders([]);
      setDocuments([]);
      return;
    }
    const handleQuotaErr = (err: unknown) => {
      const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
      if (msg.includes('quota') && (msg.includes('exceeded') || msg.includes('free daily'))) {
        setFirestoreQuotaExceeded(true);
      }
    };

    const unsubs: Array<() => void> = [];

    if (canViewOwnerFinances) {
      unsubs.push(subscribeSuppliers(effectiveUserId, setSuppliers, handleQuotaErr));
      unsubs.push(subscribePurchases(effectiveUserId, setPurchases, handleQuotaErr));
      unsubs.push(subscribeBillingDocuments(effectiveUserId, setBillingDocuments, handleQuotaErr));
      unsubs.push(subscribeBillingCatalog(effectiveUserId, setBillingCatalog, handleQuotaErr));
      unsubs.push(subscribeDocuments(effectiveUserId, setDocuments, handleQuotaErr));
    } else {
      setSuppliers([]);
      setPurchases([]);
      setBillingDocuments([]);
      setBillingCatalog([]);
      setDocuments([]);
    }

    unsubs.push(subscribeClients(effectiveUserId, setClients, handleQuotaErr));

    if (canViewOwnerFinances || teamPermissions.canCreateDocsAndWarranty) {
      unsubs.push(subscribeWarranties(effectiveUserId, setWarranties, handleQuotaErr));
    } else {
      setWarranties([]);
    }

    if (canViewOwnerFinances || teamPermissions.canUseChecklistAndReminders) {
      unsubs.push(subscribeReminders(effectiveUserId, setReminders, handleQuotaErr));
    } else {
      setReminders([]);
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [
    authReady,
    isAuthenticatedWorkspace,
    isDemoMode,
    isAdminMode,
    effectiveUserId,
    canViewOwnerFinances,
    teamPermissions.canCreateDocsAndWarranty,
    teamPermissions.canUseChecklistAndReminders,
  ]);

  // Lazy-subscribe to document_history only when viewing documents, exports, or a vehicle detail (finance-authorized only)
  const needsDocumentHistory =
    canViewOwnerFinances &&
    (activeView === 'documents' || activeView === 'exports' || Boolean(selectedVehicle));
  useEffect(() => {
    if (!authReady || (!isAuthenticatedWorkspace && !isDemoMode) || isAdminMode || !needsDocumentHistory) {
      setDocumentHistory([]);
      return;
    }
    return subscribeDocumentHistory(effectiveUserId, setDocumentHistory, (err) => {
      const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
      if (msg.includes('quota') && (msg.includes('exceeded') || msg.includes('free daily'))) {
        setFirestoreQuotaExceeded(true);
      }
    });
  }, [authReady, isAuthenticatedWorkspace, isDemoMode, isAdminMode, effectiveUserId, needsDocumentHistory]);

  // Lazy-subscribe to audit logs & backup snapshots only when Exports & Backup view is open
  const needsAuditAndBackups = activeView === 'exports' && canViewOwnerFinances;
  useEffect(() => {
    if (!authReady || (!isAuthenticatedWorkspace && !isDemoMode) || isAdminMode || !needsAuditAndBackups) {
      setActivityLogs([]);
      setChangeLogs([]);
      setBackupSnapshots([]);
      return;
    }
    const handleQuotaErr = (err: unknown) => {
      const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
      if (msg.includes('quota') && (msg.includes('exceeded') || msg.includes('free daily'))) {
        setFirestoreQuotaExceeded(true);
      }
    };
    const unsubActivity = subscribeActivityLogs(effectiveUserId, setActivityLogs, handleQuotaErr);
    const unsubChanges = subscribeChangeLogs(effectiveUserId, setChangeLogs, handleQuotaErr);
    const unsubSnapshots = subscribeBackupSnapshots(effectiveUserId, setBackupSnapshots, handleQuotaErr);
    return () => {
      unsubActivity();
      unsubChanges();
      unsubSnapshots();
    };
  }, [authReady, isAuthenticatedWorkspace, isDemoMode, isAdminMode, effectiveUserId, needsAuditAndBackups]);

  // Persist Owner workspace mirror for same-browser employee fallback login
  useEffect(() => {
    if (!authReady || isEmployee || !user?.uid || isDemoMode || isAdminMode) return;
    const timer = window.setTimeout(() => {
      const settingsByGarageId: Record<string, ReturnType<typeof getGarageSettings>> = {
        [DEFAULT_GARAGE_ID]: getGarageSettings(DEFAULT_GARAGE_ID),
      };
      if (activeGarageId) {
        settingsByGarageId[activeGarageId] = getGarageSettings(activeGarageId);
      }
      for (const g of garages) {
        settingsByGarageId[g.id] = getGarageSettings(g.id);
      }
      persistTeamWorkspaceMirror({
        ownerUid: user.uid,
        updatedAt: new Date().toISOString(),
        activeGarageId,
        vehicles,
        repairs: fleetRepairs,
        expenses: fleetExpenses,
        garages,
        suppliers,
        purchases,
        clients,
        billingDocuments,
        billingCatalog,
        warranties,
        reminders,
        documents,
        settingsByGarageId,
      });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [
    authReady,
    isEmployee,
    user?.uid,
    isDemoMode,
    isAdminMode,
    activeGarageId,
    vehicles,
    fleetRepairs,
    fleetExpenses,
    garages,
    suppliers,
    purchases,
    clients,
    billingDocuments,
    billingCatalog,
    warranties,
    reminders,
    documents,
    settingsVersion,
  ]);

  // Strictly isolated vehicles for the active garage (with single-garage fallback for employee)
  const garageVehicles = useMemo(() => {
    if (!activeGarageId) return isEmployee ? vehicles : [];
    const filtered = filterVehiclesByGarage(vehicles, activeGarageId);
    if (isEmployee && filtered.length === 0 && vehicles.length > 0 && garages.length <= 1) {
      return vehicles;
    }
    return filtered;
  }, [vehicles, activeGarageId, isEmployee, garages.length]);

  const soldGarageVehiclesCount = useMemo(
    () => garageVehicles.filter((v) => v.status === 'sold').length,
    [garageVehicles]
  );

  const activeStockVehiclesCount = useMemo(
    () => countActiveStockVehicles(vehicles),
    [vehicles]
  );

  const quickPickerVehicles = useMemo(() => {
    if (!quickVehiclePickerAction) return [];
    return getQuickCreateEligibleVehicles(garageVehicles, quickVehiclePickerAction);
  }, [garageVehicles, quickVehiclePickerAction]);

  const quickExpenseVehicle = useMemo(() => {
    if (!quickExpenseVehicleId) return null;
    return (
      garageVehicles.find((v) => v.id === quickExpenseVehicleId) ||
      vehicles.find((v) => v.id === quickExpenseVehicleId) ||
      null
    );
  }, [quickExpenseVehicleId, garageVehicles, vehicles]);

  const quickExpenseFinancials = useMemo(() => {
    if (!quickExpenseVehicle) return null;
    const vehicleRepairs = fleetRepairs.filter((r) => r.vehicleId === quickExpenseVehicle.id);
    const vehicleExpenses = fleetExpenses.filter((e) => e.vehicleId === quickExpenseVehicle.id);
    return computeVehicleInventoryFinancials(quickExpenseVehicle, vehicleRepairs, vehicleExpenses);
  }, [quickExpenseVehicle, fleetRepairs, fleetExpenses]);

  // Wait until a newly created vehicle appears in the resolved list before opening its detail view
  useEffect(() => {
    if (!pendingSelectedVehicleId) return;
    const resolvedList = activeGarageId ? garageVehicles : vehicles;
    const matched = resolvePendingVehicleSelection(pendingSelectedVehicleId, resolvedList);
    if (matched) {
      setSelectedVehicle(matched);
      setPendingSelectedVehicleId(null);
    }
  }, [pendingSelectedVehicleId, activeGarageId, garageVehicles, vehicles]);

  const garageSuppliers = useMemo(
    () => filterSuppliersByGarage(suppliers, activeGarageId),
    [suppliers, activeGarageId]
  );

  const garagePurchases = useMemo(
    () => filterPurchasesByGarage(purchases, activeGarageId),
    [purchases, activeGarageId]
  );

  const garageClients = useMemo(
    () => filterClientsByGarage(clients, activeGarageId),
    [clients, activeGarageId]
  );

  const garageBillingDocuments = useMemo(
    () => filterBillingByGarage(billingDocuments, activeGarageId),
    [billingDocuments, activeGarageId]
  );

  const garageBillingCatalog = useMemo(
    () => filterBillingByGarage(billingCatalog, activeGarageId),
    [billingCatalog, activeGarageId]
  );

  const garageWarranties = useMemo(
    () => filterWarrantiesByGarage(warranties, activeGarageId),
    [warranties, activeGarageId]
  );

  const garageReminders = useMemo(
    () => filterRemindersByGarage(reminders, activeGarageId),
    [reminders, activeGarageId]
  );

  const garageDocuments = useMemo(
    () => filterDocumentsByGarage(documents, activeGarageId),
    [documents, activeGarageId]
  );

  const garageDocumentHistory = useMemo(
    () => filterDocumentHistoryByGarage(documentHistory, activeGarageId),
    [documentHistory, activeGarageId]
  );

  const garageActivityLogs = useMemo(
    () => filterAuditLogsByGarage(activityLogs, activeGarageId),
    [activityLogs, activeGarageId]
  );

  const garageChangeLogs = useMemo(
    () => filterAuditLogsByGarage(changeLogs, activeGarageId),
    [changeLogs, activeGarageId]
  );

  const garageBackupSnapshots = useMemo(
    () => filterAuditLogsByGarage(backupSnapshots, activeGarageId),
    [backupSnapshots, activeGarageId]
  );

  const handleSeedSuppliers = async () => {
    const targetGarageId = activeGarageId || DEFAULT_GARAGE_ID;
    let scopedVehicles = activeGarageId ? garageVehicles : vehicles;
    if (scopedVehicles.length === 0) {
      scopedVehicles = await seedDemoGarageData(effectiveUserId, targetGarageId);
    }
    await seedDemoSuppliersAndPurchases(
      effectiveUserId,
      targetGarageId,
      scopedVehicles
    );
    setIsDemoMode(true);
  };

  const handleSeedDocuments = async () => {
    const targetGarageId = activeGarageId || DEFAULT_GARAGE_ID;
    let scopedVehicles = activeGarageId ? garageVehicles : vehicles;
    if (scopedVehicles.length === 0) {
      scopedVehicles = await seedDemoGarageData(effectiveUserId, targetGarageId);
    }
    await seedDemoDocuments(
      effectiveUserId,
      targetGarageId,
      scopedVehicles,
      userProfile?.email || user?.email || undefined
    );
    setIsDemoMode(true);
  };

  // Seed demo data handler (scoped to active garage)
  const handleSeedData = async () => {
    try {
      setIsSeeding(true);
      const targetGarageId = activeGarageId || DEFAULT_GARAGE_ID;
      if (!activeGarageId) {
        setActiveGarageId(targetGarageId);
        persistActiveGarageId(targetGarageId);
      }
      const seededVehicles = await seedDemoGarageData(effectiveUserId, targetGarageId);
      if (garageSuppliers.length === 0) {
        await seedDemoSuppliersAndPurchases(
          effectiveUserId,
          targetGarageId,
          seededVehicles
        );
      }
      if (garageDocuments.length === 0) {
        await seedDemoDocuments(
          effectiveUserId,
          targetGarageId,
          seededVehicles,
          userProfile?.email || user?.email || undefined
        );
      }
      if (garageBillingDocuments.length === 0) {
        await seedDemoBillingData(
          effectiveUserId,
          targetGarageId,
          seededVehicles,
          garageClients
        );
      }
      setIsDemoMode(true);
    } catch (err) {
      console.error('Seed demo error:', err);
    } finally {
      setIsSeeding(false);
    }
  };

  const handleEnterGuestDemo = async () => {
    const preservedDevSuperAdmin = readRestoredDevSuperAdminProfile();
    clearLocalGarageCache();
    try {
      localStorage.setItem(GUEST_DEMO_STORAGE_KEY, 'true');
      if (preservedDevSuperAdmin) {
        localStorage.setItem(
          'autogarage_current_user_profile',
          JSON.stringify(preservedDevSuperAdmin)
        );
      }
    } catch {
      // ignore
    }
    guestDemoAutoSeededRef.current = true;
    persistActiveGarageId(DEFAULT_GARAGE_ID);
    setActiveGarageId(DEFAULT_GARAGE_ID);
    setSelectedVehicle(null);
    setPendingSelectedVehicleId(null);
    setDocumentsAlignerMode(false);
    setActiveView('desktop');
    setIsAdminMode(false);
    setAuthInitialMode('login');
    setIsDemoMode(true);
    try {
      setIsSeeding(true);
      const seededVehicles = await seedDemoGarageData(effectiveUserId, DEFAULT_GARAGE_ID);
      await seedDemoSuppliersAndPurchases(effectiveUserId, DEFAULT_GARAGE_ID, seededVehicles);
      await seedDemoDocuments(effectiveUserId, DEFAULT_GARAGE_ID, seededVehicles);
      await seedDemoBillingData(effectiveUserId, DEFAULT_GARAGE_ID, seededVehicles);
    } catch (err) {
      console.error('Guest demo seed error:', err);
    } finally {
      setIsSeeding(false);
    }
  };

  const handleExitGuestDemo = (targetMode: 'login' | 'register' = 'login') => {
    clearLocalGarageCache();
    persistActiveGarageId(null);
    guestDemoAutoSeededRef.current = false;
    setActiveGarageId(null);
    setSelectedVehicle(null);
    setPendingSelectedVehicleId(null);
    setGarages([]);
    setVehicles([]);
    setFleetRepairs([]);
    setFleetExpenses([]);
    setSuppliers([]);
    setPurchases([]);
    setClients([]);
    setBillingDocuments([]);
    setBillingCatalog([]);
    setDocuments([]);
    setDocumentHistory([]);
    setActivityLogs([]);
    setChangeLogs([]);
    setBackupSnapshots([]);
    setMobileSidebarOpen(false);
    setMobileBottomMenuOpen(false);
    setIsAuthModalOpen(false);
    setDocumentsAlignerMode(false);
    setIsAdminMode(false);
    setActiveView('desktop');
    setAuthInitialMode(targetMode);
    setIsDemoMode(false);
    if (typeof window !== 'undefined' && isDemoUrl()) {
      window.history.replaceState({}, '', '/');
    }
  };

  const handleClearAuthenticatedDemo = async () => {
    const plan = collectDemoRecordsForCleanup({
      activeGarageId,
      vehicles,
      suppliers,
      purchases,
      documents,
    });
    const actor = userProfile?.email || user?.email || undefined;
    await Promise.all([
      ...plan.purchaseIds.map((pid) => deletePurchase(pid)),
      ...plan.supplierIds.map((sid) => deleteSupplier(sid)),
      ...plan.documents.map((docItem) => deleteGarageDocument(docItem, actor)),
      ...plan.vehicleIds.map((vid) => deleteVehicle(vid)),
    ]);

    const deletedVehicleIds = new Set(plan.vehicleIds);
    const deletedSupplierIds = new Set(plan.supplierIds);
    const deletedPurchaseIds = new Set(plan.purchaseIds);
    const deletedDocumentIds = new Set(plan.documents.map((d) => d.id));

    if (deletedVehicleIds.size > 0) {
      setVehicles((prev) => prev.filter((v) => !deletedVehicleIds.has(v.id)));
    }
    if (deletedSupplierIds.size > 0) {
      setSuppliers((prev) => prev.filter((s) => !deletedSupplierIds.has(s.id)));
    }
    if (deletedPurchaseIds.size > 0) {
      setPurchases((prev) => prev.filter((p) => !deletedPurchaseIds.has(p.id)));
    }
    if (deletedDocumentIds.size > 0) {
      setDocuments((prev) => prev.filter((d) => !deletedDocumentIds.has(d.id)));
    }

    try {
      localStorage.removeItem(GUEST_DEMO_STORAGE_KEY);
    } catch {
      // ignore
    }
    setSelectedVehicle(null);
    setPendingSelectedVehicleId(null);
    setDocumentsAlignerMode(false);
    setIsDemoMode(false);
    if (activeView !== 'desktop') {
      handleSetActiveView('desktop');
    }
    showGlobalToast(
      pickLocalized(lang, {
        fr: 'Mode démo quitté — données de démonstration supprimées.',
        ru: 'Вы вышли из демо-режима. Демо-данные удалены.',
        hy: 'Դուրս եկաք դեմո ռեժիմից։ Դեմո տվյալները ջնջված են։',
        ka: 'გახვედით დემო რეჟიმიდან. დემო მონაცემები წაშლილია.',
      })
    );
  };

  useEffect(() => {
    if (!authReady || isAuthenticatedWorkspace || !isDemoMode || guestDemoAutoSeededRef.current) return;
    guestDemoAutoSeededRef.current = true;
    if (!activeGarageId) {
      setActiveGarageId(DEFAULT_GARAGE_ID);
      persistActiveGarageId(DEFAULT_GARAGE_ID);
    }
    let hasLocalVehicles = false;
    try {
      const raw = localStorage.getItem('autogarage_vehicles_store');
      const parsed = raw ? (JSON.parse(raw) as Vehicle[]) : [];
      hasLocalVehicles = Array.isArray(parsed) && parsed.length > 0;
    } catch {
      hasLocalVehicles = false;
    }
    if (!hasLocalVehicles) {
      void (async () => {
        try {
          setIsSeeding(true);
          const seededVehicles = await seedDemoGarageData(effectiveUserId, DEFAULT_GARAGE_ID);
          await seedDemoSuppliersAndPurchases(effectiveUserId, DEFAULT_GARAGE_ID, seededVehicles);
          await seedDemoDocuments(effectiveUserId, DEFAULT_GARAGE_ID, seededVehicles);
          await seedDemoBillingData(effectiveUserId, DEFAULT_GARAGE_ID, seededVehicles);
        } finally {
          setIsSeeding(false);
        }
      })();
    }
  }, [authReady, isAuthenticatedWorkspace, isDemoMode, activeGarageId, effectiveUserId]);

  // Quick status change (prompts for confirmation when reverting from 'sold')
  const handleQuickStatusChange = async (vehicleId: string, newStatus: VehicleStatus) => {
    if (!teamPermissions.canEditAndSellVehicles) return;
    const prev = vehicles.find((v) => v.id === vehicleId);
    if (!prev) {
      await updateVehicle(vehicleId, { status: newStatus });
      return;
    }
    if (prev.status === 'sold' && newStatus !== 'sold') {
      setCancelSaleTarget({ vehicle: prev, targetStatus: newStatus });
      return;
    }
    const revertPlan = buildSoldRevertUpdate(prev, newStatus);
    await updateVehicle(vehicleId, revertPlan.updates);
    if (isEmployee && !auth.currentUser && activeTeamSession) {
      recordEmployeePendingOp(activeTeamSession.ownerUid, {
        kind: 'vehicle_upsert',
        id: vehicleId,
        payload: { ...prev, ...revertPlan.updates, updatedAt: new Date().toISOString() },
        timestamp: new Date().toISOString(),
      });
    }
    if (prev.status !== newStatus) {
      const actor = isEmployee
        ? activeTeamSession?.employeeEmail || null
        : userProfile?.email || user?.email || null;
      const label = `${prev.make} ${prev.model} (${prev.registrationNumber || prev.vin})`;
      const changes: Array<{ field: string; oldValue: string; newValue: string }> = [
        { field: 'status', oldValue: prev.status, newValue: newStatus },
      ];
      void logUserActivity({
        userId: effectiveUserId,
        garageId: prev.garageId || activeGarageId,
        actorEmail: actor,
        action: 'vehicle_updated',
        entityType: 'vehicle',
        entityId: vehicleId,
        targetLabel: label,
        details: `Statut: ${prev.status} → ${newStatus}`,
      });
      void logEntityChange({
        userId: effectiveUserId,
        garageId: prev.garageId || activeGarageId,
        actorEmail: actor,
        operation: 'update',
        entityType: 'vehicle',
        entityId: vehicleId,
        entityLabel: label,
        changes,
      });
      void emitTeamActionNotification({
        session: activeTeamSession,
        actionType: 'vehicle_status',
        garageId: prev.garageId || activeGarageId || undefined,
        vehicleId,
        vehicleLabel: label,
        statusLabel: newStatus,
      });
    }
  };

  const handleQuickToggleField = async (
    vehicleId: string,
    field: 'ctPassed' | 'docsCompleted',
    value: boolean
  ) => {
    if (!teamPermissions.canEditAndSellVehicles) return;
    await updateVehicle(vehicleId, { [field]: value });
    if (isEmployee && !auth.currentUser && activeTeamSession) {
      const prev = vehicles.find((v) => v.id === vehicleId);
      if (prev) {
        recordEmployeePendingOp(activeTeamSession.ownerUid, {
          kind: 'vehicle_upsert',
          id: vehicleId,
          payload: { ...prev, [field]: value, updatedAt: new Date().toISOString() },
          timestamp: new Date().toISOString(),
        });
      }
    }
  };

  const handleAddQuickExpense = async (
    vehicleId: string,
    payload: { category: string; description: string; amount: number; date: string }
  ) => {
    const target = vehicles.find((v) => v.id === vehicleId);
    const createdByRole = isEmployee ? ('employee' as const) : ('owner' as const);
    const createdByUserId = isEmployee
      ? activeTeamSession?.memberId
      : user?.uid || undefined;
    const createdByName = isEmployee
      ? activeTeamSession?.employeeName
      : user?.displayName || userProfile?.displayName || undefined;
    const createdByEmail = isEmployee
      ? activeTeamSession?.employeeEmail
      : userProfile?.email || user?.email || undefined;

    const expenseId = await addGeneralExpense(vehicleId, effectiveUserId, {
      garageId: target?.garageId || activeGarageId || undefined,
      category: payload.category,
      description: payload.description,
      amount: payload.amount,
      date: payload.date,
      createdByRole,
      createdByUserId,
      createdByName,
      createdByEmail,
    });

    if (isEmployee && !auth.currentUser && activeTeamSession && expenseId) {
      const now = new Date().toISOString();
      recordEmployeePendingOp(activeTeamSession.ownerUid, {
        kind: 'expense_upsert',
        id: expenseId,
        vehicleId,
        payload: {
          id: expenseId,
          vehicleId,
          userId: effectiveUserId,
          garageId: target?.garageId || activeGarageId || undefined,
          category: payload.category,
          description: payload.description,
          amount: payload.amount,
          date: payload.date,
          createdByRole,
          createdByUserId,
          createdByName,
          createdByEmail,
          createdAt: now,
          updatedAt: now,
        },
        timestamp: now,
      });
    }

    const vehicleLabel = target
      ? `${target.make} ${target.model} (${target.registrationNumber || target.vin})`
      : undefined;
    void emitTeamActionNotification({
      session: activeTeamSession,
      actionType: 'expense_added',
      garageId: target?.garageId || activeGarageId || undefined,
      vehicleId,
      vehicleLabel,
      amount: payload.amount,
      details: `${payload.category} — ${payload.description}`.slice(0, 200),
    });
  };

  const handleDeleteQuickExpense = async (vehicleId: string, expenseId: string) => {
    if (isEmployee && !canViewOwnerFinances) {
      const exp = fleetExpenses.find((e) => e.id === expenseId);
      if (!exp || !isExpenseCreatedByEmployee(exp, activeTeamSession)) return;
    }
    await deleteGeneralExpense(vehicleId, expenseId);
    if (isEmployee && !auth.currentUser && activeTeamSession) {
      recordEmployeePendingOp(activeTeamSession.ownerUid, {
        kind: 'expense_delete',
        id: expenseId,
        vehicleId,
        timestamp: new Date().toISOString(),
      });
    }
  };

  const handleDeleteQuickRepair = async (vehicleId: string, repairId: string) => {
    if (isEmployee && !canViewOwnerFinances) return;
    await deleteRepairTask(vehicleId, repairId);
  };

  // Confirm sale cancellation (clears buyer & sale fields in Firestore/localStorage + sale history)
  const handleConfirmCancelSale = async () => {
    if (!cancelSaleTarget || !teamPermissions.canEditAndSellVehicles) return;
    const { vehicle: targetVehicle, targetStatus } = cancelSaleTarget;
    await cancelVehicleSale(targetVehicle.id, effectiveUserId, targetStatus);
    const label = `${targetVehicle.make} ${targetVehicle.model} (${targetVehicle.registrationNumber || targetVehicle.vin})`;
    void emitTeamActionNotification({
      session: activeTeamSession,
      actionType: 'vehicle_status',
      garageId: targetVehicle.garageId || activeGarageId || undefined,
      vehicleId: targetVehicle.id,
      vehicleLabel: label,
      statusLabel: targetStatus,
    });
    setCancelSaleTarget(null);
    showGlobalToast(
      pickLocalized(lang, {
        fr: 'Vente annulée. Les données acheteur ont été supprimées et le véhicule est remis en vente.',
        ru: 'Продажа отменена. Данные покупателя удалены, автомобиль возвращён в статус «В продаже».',
        hy: 'Վաճառքը չեղարկված է։ Գնորդի տվյալները ջնջվել են, մեքենան վերադարձվել է վաճառքի։',
        ka: 'გაყიდვა გაუქმებულია. მყიდველის მონაცემები წაშლილია, ავტომობილი დაბრუნდა გაყიდვაში.',
      })
    );
  };

  // Open sell modal
  const handleOpenSellModal = (vehicle: Vehicle) => {
    if (!teamPermissions.canEditAndSellVehicles) return;
    setBuyerModalInitialStep(1);
    setPreselectedSaleClientId(null);
    setSellingVehicle(vehicle);
    setIsBuyerModalOpen(true);
  };

  // Link or create & link a supplier directly from Livre de police (1. Entrée / Achat)
  const handleLinkSupplierFromPoliceBook = async (vehicle: Vehicle, supplier: Supplier) => {
    await updateVehicle(vehicle.id, {
      supplierId: supplier.id,
      supplierName: supplier.name,
    });

    const linkedPurchase = resolveLinkedVehiclePurchase(vehicle, garagePurchases);
    if (linkedPurchase) {
      await updatePurchase(linkedPurchase.id, {
        supplierId: supplier.id,
        supplierName: supplier.name,
        supplierType: supplier.type,
      });
    }

    setSuppliers((prev) =>
      prev.some((s) => s.id === supplier.id) ? prev : [supplier, ...prev]
    );
    setVehicles((prev) =>
      prev.map((v) =>
        v.id === vehicle.id
          ? { ...v, supplierId: supplier.id, supplierName: supplier.name }
          : v
      )
    );
    if (linkedPurchase) {
      setPurchases((prev) =>
        prev.map((p) =>
          p.id === linkedPurchase.id
            ? {
                ...p,
                supplierId: supplier.id,
                supplierName: supplier.name,
                supplierType: supplier.type,
              }
            : p
        )
      );
    }
    setSelectedVehicle((prev) =>
      prev && prev.id === vehicle.id
        ? { ...prev, supplierId: supplier.id, supplierName: supplier.name }
        : prev
    );
  };

  // Confirm sale (always preserves or freezes an immutable TransactionTaxSnapshot)
  const handleConfirmSale = async (
    vehicleId: string,
    buyerInfo: BuyerInfo,
    vehicleUpdates?: Partial<Vehicle>
  ) => {
    const targetVehicle = vehicles.find((v) => v.id === vehicleId);
    if (!targetVehicle) return;

    const settingsForGarage = getGarageSettings(targetVehicle.garageId || activeGarageId || undefined);
    const sellerProfile: AppUserProfileType =
      buyerInfo.sellerProfileType === 'particulier' || buyerInfo.sellerProfileType === 'micro_entrepreneur'
        ? buyerInfo.sellerProfileType
        : vehicleUpdates?.purchaseStatus === 'particulier' || targetVehicle.purchaseStatus === 'particulier'
        ? 'particulier'
        : 'micro_entrepreneur';
    const resolvedSellerProfileId =
      buyerInfo.sellerProfileId ||
      vehicleUpdates?.sellerProfileId ||
      targetVehicle.sellerProfileId;
    const effectiveSaleSettings = resolveEffectiveSettingsForDeal({
      vehicle: {
        purchaseStatus: sellerProfile === 'particulier' ? 'particulier' : 'micro',
        buyerInfo: {
          ...buyerInfo,
          sellerProfileType: sellerProfile,
        },
      },
      garageSettings: settingsForGarage,
    });
    const effectiveSaleTaxConfig = normalizeFrenchTaxConfig(effectiveSaleSettings);
    const isVatExemptSeller =
      sellerProfile === 'particulier' ||
      effectiveSaleTaxConfig.businessTaxRegime === 'micro' ||
      effectiveSaleTaxConfig.businessTaxRegime === 'none';

    const submittedSnap = buyerInfo.taxSnapshot;
    const submittedSnapMatchesSeller =
      Boolean(submittedSnap?.isHistoricalSnapshot) &&
      (sellerProfile === 'particulier'
        ? submittedSnap?.taxRegime === 'none' || submittedSnap?.legalStatus === 'particulier'
        : submittedSnap?.taxRegime !== 'none' && submittedSnap?.legalStatus !== 'particulier');

    const enrichedBuyerInfo: BuyerInfo = submittedSnapMatchesSeller
      ? {
          ...buyerInfo,
          sellerProfileType: sellerProfile,
          sellerProfileId: resolvedSellerProfileId,
        }
      : {
          ...buyerInfo,
          sellerProfileType: sellerProfile,
          sellerProfileId: resolvedSellerProfileId,
          vatRegime: isVatExemptSeller
            ? 'franchise_base'
            : buyerInfo.vatRegime || effectiveSaleTaxConfig.vatRegime || 'tva_marge',
          vatRatePercent: isVatExemptSeller
            ? 0
            : buyerInfo.vatRatePercent ?? effectiveSaleTaxConfig.vatRatePercent ?? 20,
          taxSnapshot: buildTransactionTaxSnapshot({
            salePrice: Number(buyerInfo.salePrice) || 0,
            purchasePrice: Number(targetVehicle.purchasePrice) || 0,
            repairCostTotal: Number(targetVehicle.repairCostTotal) || 0,
            generalExpensesTotal: Number(targetVehicle.generalExpensesTotal) || 0,
            settings: effectiveSaleSettings,
            vatRegimeOverride: isVatExemptSeller ? 'franchise_base' : buyerInfo.vatRegime,
            vatRateOverride: isVatExemptSeller ? 0 : buyerInfo.vatRatePercent,
          }),
        };

    const computedTotalInvested =
      Math.round(
        ((Number(targetVehicle.purchasePrice) || 0) +
          (Number(targetVehicle.repairCostTotal) || 0) +
          (Number(targetVehicle.generalExpensesTotal) || 0) +
          Number.EPSILON) *
          100
      ) / 100;

    const realizedSalePrice = Number(enrichedBuyerInfo.salePrice) || 0;
    const netProfit = enrichedBuyerInfo.taxSnapshot
      ? enrichedBuyerInfo.taxSnapshot.netProfitAfterTax
      : Math.round((realizedSalePrice - computedTotalInvested + Number.EPSILON) * 100) / 100;
    const marginPercentage =
      realizedSalePrice > 0
        ? Math.round(((netProfit / realizedSalePrice) * 100 + Number.EPSILON) * 100) / 100
        : 0;

    const saleUpdatePayload: Partial<Vehicle> = {
      ...(vehicleUpdates || {}),
      purchaseStatus: sellerProfile === 'particulier' ? 'particulier' : 'micro',
      sellerProfileId: resolvedSellerProfileId,
      status: 'sold',
      publishedToPublic: false,
      buyerInfo: enrichedBuyerInfo,
      totalInvested: computedTotalInvested,
      netProfit,
      marginPercentage,
    };

    await updateVehicle(vehicleId, saleUpdatePayload);

    if (isEmployee && !auth.currentUser && activeTeamSession) {
      recordEmployeePendingOp(activeTeamSession.ownerUid, {
        kind: 'vehicle_upsert',
        id: vehicleId,
        payload: { ...targetVehicle, ...saleUpdatePayload, updatedAt: new Date().toISOString() },
        timestamp: new Date().toISOString(),
      });
    }

    const actor = isEmployee
      ? activeTeamSession?.employeeEmail || null
      : userProfile?.email || user?.email || null;
    const label = `${targetVehicle.make} ${targetVehicle.model} (${vehicleUpdates?.registrationNumber || targetVehicle.registrationNumber || vehicleUpdates?.vin || targetVehicle.vin})`;
    void logUserActivity({
      userId: effectiveUserId,
      garageId: targetVehicle.garageId || activeGarageId,
      actorEmail: actor,
      action: 'vehicle_sold',
      entityType: 'vehicle',
      entityId: vehicleId,
      targetLabel: label,
      details: `${buyerInfo.fullName} · ${buyerInfo.salePrice} €`,
    });
    void logEntityChange({
      userId: effectiveUserId,
      garageId: targetVehicle.garageId || activeGarageId,
      actorEmail: actor,
      operation: 'update',
      entityType: 'vehicle',
      entityId: vehicleId,
      entityLabel: label,
      changes: [
        { field: 'status', oldValue: targetVehicle.status, newValue: 'sold' },
        { field: 'salePrice', oldValue: String(targetVehicle.buyerInfo?.salePrice || '—'), newValue: String(buyerInfo.salePrice) },
        { field: 'buyer', oldValue: targetVehicle.buyerInfo?.fullName || '—', newValue: buyerInfo.fullName },
      ],
    });
    void emitTeamActionNotification({
      session: activeTeamSession,
      actionType: 'vehicle_sold',
      garageId: targetVehicle.garageId || activeGarageId || undefined,
      vehicleId,
      vehicleLabel: label,
      amount: realizedSalePrice,
      details: `${buyerInfo.fullName} · ${realizedSalePrice} €`,
    });
  };

  const handleStartEditVehicle = (vehicle: Vehicle, reopenDetail: boolean) => {
    if (!teamPermissions.canEditAndSellVehicles) return;
    const returnView: 'desktop' | 'sold_vehicles' =
      activeView === 'sold_vehicles' || vehicle.status === 'sold' ? 'sold_vehicles' : 'desktop';
    setEditReturnTarget({ view: returnView, reopenDetail });
    setEditingVehicle(vehicle);
    handleSetActiveView('edit_vehicle');
  };

  const handleCancelEditVehicle = () => {
    setEditingVehicle(null);
    if (!editReturnTarget.reopenDetail) {
      setSelectedVehicle(null);
    }
    handleSetActiveView(editReturnTarget.view);
  };

  // Create or Update vehicle
  const handleSaveVehicle = async (data: Omit<Vehicle, 'id' | 'createdAt' | 'updatedAt'>) => {
    const actor = isEmployee
      ? activeTeamSession?.employeeEmail || null
      : userProfile?.email || user?.email || null;
    if (editingVehicle) {
      if (!teamPermissions.canEditAndSellVehicles) return;
      const preservedGarageId =
        data.garageId || editingVehicle.garageId || activeGarageId || undefined;
      const safeData =
        isEmployee && !canViewOwnerFinances
          ? { ...data, purchasePrice: editingVehicle.purchasePrice }
          : data;
      const revertPlan = buildSoldRevertUpdate(editingVehicle, safeData.status, {
        ...safeData,
        ...(preservedGarageId ? { garageId: preservedGarageId } : {}),
      });
      await updateVehicle(editingVehicle.id, revertPlan.updates);
      if (isEmployee && !auth.currentUser && activeTeamSession) {
        recordEmployeePendingOp(activeTeamSession.ownerUid, {
          kind: 'vehicle_upsert',
          id: editingVehicle.id,
          payload: { ...editingVehicle, ...revertPlan.updates, updatedAt: new Date().toISOString() },
          timestamp: new Date().toISOString(),
        });
      }
      const label = `${safeData.make} ${safeData.model} (${safeData.registrationNumber || safeData.vin})`;
      if (editingVehicle.status !== safeData.status) {
        void emitTeamActionNotification({
          session: activeTeamSession,
          actionType: 'vehicle_status',
          garageId: editingVehicle.garageId || activeGarageId || undefined,
          vehicleId: editingVehicle.id,
          vehicleLabel: label,
          statusLabel: safeData.status,
        });
      }
      const diffs = computeEntityFieldDiffs(
        editingVehicle as unknown as Record<string, unknown>,
        data as unknown as Record<string, unknown>,
        ['make', 'model', 'trim', 'year', 'mileage', 'vin', 'registrationNumber', 'purchasePrice', 'targetSalePrice', 'status']
      );
      if (revertPlan.shouldClearBuyerInfo && editingVehicle.buyerInfo?.fullName) {
        diffs.push({
          field: 'buyer',
          oldValue: editingVehicle.buyerInfo.fullName,
          newValue: '—',
        });
      }
      void logUserActivity({
        userId: effectiveUserId,
        garageId: editingVehicle.garageId || activeGarageId,
        actorEmail: actor,
        action: 'vehicle_updated',
        entityType: 'vehicle',
        entityId: editingVehicle.id,
        targetLabel: label,
        details: `${diffs.length} champ(s) modifié(s)`,
      });
      if (diffs.length > 0) {
        void logEntityChange({
          userId: effectiveUserId,
          garageId: editingVehicle.garageId || activeGarageId,
          actorEmail: actor,
          operation: 'update',
          entityType: 'vehicle',
          entityId: editingVehicle.id,
          entityLabel: label,
          changes: diffs,
        });
      }
      const savedId = editingVehicle.id;
      const nextReturnView: 'desktop' | 'sold_vehicles' =
        data.status === 'sold' && editReturnTarget.view === 'sold_vehicles'
          ? 'sold_vehicles'
          : data.status !== 'sold' && editReturnTarget.view === 'sold_vehicles'
          ? 'desktop'
          : editReturnTarget.view;
      setEditingVehicle(null);
      if (editReturnTarget.reopenDetail) {
        setPendingSelectedVehicleId(savedId);
      } else {
        setSelectedVehicle(null);
      }
      handleSetActiveView(nextReturnView);
      showGlobalToast(
        pickLocalized(lang, {
          fr: 'Fiche véhicule mise à jour.',
          ru: 'Карточка автомобиля обновлена.',
          hy: 'Ավտոմեքենայի տվյալները թարմացվել են։',
          ka: 'ავტომობილის მონაცემები განახლდა.',
        })
      );
    } else {
      if (!teamPermissions.canAddVehicles) return;
      if (
        !isEmployee &&
        !planCapabilities.isUnlimitedVehicles &&
        activeStockVehiclesCount >= planCapabilities.vehicleLimit
      ) {
        const curName = currentPlanObj?.name || 'Starter';
        const nextName = upgradePlanObj?.name || 'Pro';
        handleOpenUpgradePlan();
        showGlobalToast(
          pickLocalized(lang, {
            fr: `Limite atteinte (${planCapabilities.vehicleLimit} véhicules sur ${curName}). Passez à ${nextName}.`,
            ru: `Достигнут лимит тарифа ${curName} (${planCapabilities.vehicleLimit} авто). Перейдите на ${nextName}.`,
            hy: `${curName} սակագնի սահմանաչափը սպառվել է (${planCapabilities.vehicleLimit} մեքենա)։`,
            ka: `${curName} ტარიფის ლიმიტი ამოწურულია (${planCapabilities.vehicleLimit} ავტო).`,
          })
        );
        return;
      }
      const targetGarage = data.garageId || activeGarageId || DEFAULT_GARAGE_ID;
      const createdByRole = isEmployee ? ('employee' as const) : ('owner' as const);
      const createdByUserId = isEmployee
        ? activeTeamSession?.memberId
        : user?.uid || undefined;
      const createdByName = isEmployee
        ? activeTeamSession?.employeeName
        : user?.displayName || userProfile?.displayName || undefined;
      const createdByEmail = isEmployee
        ? activeTeamSession?.employeeEmail
        : userProfile?.email || user?.email || undefined;

      const vehiclePayload: Omit<Vehicle, 'id' | 'createdAt' | 'updatedAt'> = {
        ...data,
        garageId: targetGarage,
        createdByRole,
        createdByUserId,
        createdByName,
        createdByEmail,
      };
      const newId = await createVehicle(vehiclePayload);
      const label = `${data.make} ${data.model} (${data.registrationNumber || data.vin || 'Nouveau'})`;
      if (newId && isEmployee && !auth.currentUser && activeTeamSession) {
        const now = new Date().toISOString();
        recordEmployeePendingOp(activeTeamSession.ownerUid, {
          kind: 'vehicle_upsert',
          id: newId,
          payload: {
            ...(vehiclePayload as Vehicle),
            id: newId,
            repairCostTotal: 0,
            generalExpensesTotal: 0,
            totalExpenses: 0,
            totalInvested: Number(data.purchasePrice) || 0,
            netProfit: 0,
            marginPercentage: 0,
            photos: data.photos || [],
            documents: data.documents || [],
            createdAt: now,
            updatedAt: now,
          },
          timestamp: now,
        });
      }
      if (newId) {
        void logUserActivity({
          userId: effectiveUserId,
          garageId: targetGarage,
          actorEmail: actor,
          action: 'vehicle_created',
          entityType: 'vehicle',
          entityId: newId,
          targetLabel: label,
          details: `${data.year} · ${data.purchasePrice} €`,
        });
        void logEntityChange({
          userId: effectiveUserId,
          garageId: targetGarage,
          actorEmail: actor,
          operation: 'create',
          entityType: 'vehicle',
          entityId: newId,
          entityLabel: label,
          changes: [
            { field: 'make', oldValue: '—', newValue: data.make },
            { field: 'model', oldValue: '—', newValue: data.model },
            { field: 'purchasePrice', oldValue: '—', newValue: `${data.purchasePrice} €` },
          ],
        });
        void emitTeamActionNotification({
          session: activeTeamSession,
          actionType: 'vehicle_added',
          garageId: targetGarage,
          vehicleId: newId,
          vehicleLabel: label,
        });
      }
      if (newId) {
        const resolvedList = activeGarageId ? garageVehicles : vehicles;
        const immediateCreated = resolvePendingVehicleSelection(newId, resolvedList);
        if (immediateCreated) {
          setSelectedVehicle(immediateCreated);
          setPendingSelectedVehicleId(null);
        } else {
          setPendingSelectedVehicleId(newId);
        }
      }
      handleSetActiveView('desktop');
    }
  };

  // Delete vehicle
  const handleDeleteVehicle = async (vehicleId: string) => {
    if (!teamPermissions.canDeleteVehicles) return;
    const prev = vehicles.find((v) => v.id === vehicleId);
    await deleteVehicle(vehicleId);
    if (isEmployee && !auth.currentUser && activeTeamSession) {
      recordEmployeePendingOp(activeTeamSession.ownerUid, {
        kind: 'vehicle_delete',
        id: vehicleId,
        timestamp: new Date().toISOString(),
      });
    }
    if (prev) {
      const actor = isEmployee
        ? activeTeamSession?.employeeEmail || null
        : userProfile?.email || user?.email || null;
      const label = `${prev.make} ${prev.model} (${prev.registrationNumber || prev.vin})`;
      void logUserActivity({
        userId: effectiveUserId,
        garageId: prev.garageId || activeGarageId,
        actorEmail: actor,
        action: 'vehicle_deleted',
        entityType: 'vehicle',
        entityId: vehicleId,
        targetLabel: label,
      });
      void logEntityChange({
        userId: effectiveUserId,
        garageId: prev.garageId || activeGarageId,
        actorEmail: actor,
        operation: 'delete',
        entityType: 'vehicle',
        entityId: vehicleId,
        entityLabel: label,
        changes: [{ field: 'status', oldValue: prev.status, newValue: 'deleted' }],
      });
    }
    setPendingSelectedVehicleId(null);
    setSelectedVehicle(null);
  };

  if (publicRoute?.kind === 'showroom') {
    return (
      <PublicGarageShowroom
        slug={publicRoute.slug}
        onSelectVehicle={(item) =>
          handleNavigatePublicRoute(
            buildPublicCarPath('showroom', publicRoute.slug, getPublicListingId(item))
          )
        }
        onNavigateVehicles={() =>
          handleNavigatePublicRoute(buildPublicVehiclesPath(publicRoute.slug))
        }
        onNavigateReprise={() =>
          handleNavigatePublicRoute(buildPublicReprisePath(publicRoute.slug))
        }
        onNavigateMarketplace={() => handleNavigatePublicRoute('/catalogue')}
        onNavigateWorkspace={handleReturnFromPublicRoute}
        canReturnToWorkspace={isAuthenticatedWorkspace || isDemoMode}
      />
    );
  }

  if (publicRoute?.kind === 'showroom_vehicles') {
    return (
      <PublicGarageVehiclesPage
        slug={publicRoute.slug}
        onSelectVehicle={(item) =>
          handleNavigatePublicRoute(
            buildPublicCarPath('showroom', publicRoute.slug, getPublicListingId(item))
          )
        }
        onNavigateHome={() => handleNavigatePublicRoute(`/v/${publicRoute.slug}`)}
        onNavigateReprise={() =>
          handleNavigatePublicRoute(buildPublicReprisePath(publicRoute.slug))
        }
        onNavigateContact={() => handleNavigatePublicRoute(`/v/${publicRoute.slug}#contact-acces`)}
        onNavigateMarketplace={() => handleNavigatePublicRoute('/catalogue')}
      />
    );
  }

  if (publicRoute?.kind === 'showroom_reprise') {
    return (
      <PublicGarageReprisePage
        slug={publicRoute.slug}
        onBackToGarage={() => handleNavigatePublicRoute(`/v/${publicRoute.slug}`)}
        onNavigateVehicles={() =>
          handleNavigatePublicRoute(buildPublicVehiclesPath(publicRoute.slug))
        }
        onNavigateContact={() => handleNavigatePublicRoute(`/v/${publicRoute.slug}#contact-acces`)}
        onNavigateMarketplace={() => handleNavigatePublicRoute('/catalogue')}
      />
    );
  }

  if (publicRoute?.kind === 'showroom_car') {
    return (
      <PublicVehicleDetailPage
        origin="showroom"
        slug={publicRoute.slug}
        listingId={publicRoute.listingId}
        onBackToCatalogue={() =>
          handleNavigatePublicRoute(buildPublicVehiclesPath(publicRoute.slug))
        }
        onOpenGarageShowroom={(s) => handleNavigatePublicRoute(`/v/${s}`)}
        onNavigateMarketplace={() => handleNavigatePublicRoute('/catalogue')}
        onNavigateWorkspace={handleReturnFromPublicRoute}
        canReturnToWorkspace={isAuthenticatedWorkspace || isDemoMode}
      />
    );
  }

  if (publicRoute?.kind === 'marketplace') {
    return (
      <GlobalMarketplacePage
        onSelectVehicle={(item) =>
          handleNavigatePublicRoute(
            buildPublicCarPath('marketplace', item.garageSlug, getPublicListingId(item))
          )
        }
        onOpenGarageShowroom={(slug) => handleNavigatePublicRoute(`/v/${slug}`)}
        onNavigateWorkspace={handleReturnFromPublicRoute}
        canReturnToWorkspace={isAuthenticatedWorkspace || isDemoMode}
      />
    );
  }

  if (publicRoute?.kind === 'marketplace_car') {
    return (
      <PublicVehicleDetailPage
        origin="marketplace"
        listingId={publicRoute.listingId}
        onBackToCatalogue={() => handleNavigatePublicRoute('/catalogue')}
        onOpenGarageShowroom={(s) => handleNavigatePublicRoute(`/v/${s}`)}
        onNavigateMarketplace={() => handleNavigatePublicRoute('/catalogue')}
        onNavigateWorkspace={handleReturnFromPublicRoute}
        canReturnToWorkspace={isAuthenticatedWorkspace || isDemoMode}
      />
    );
  }

  const authLoading = !authReady;

  if (authLoading) {
    return (
      <div
        data-testid="auth-loading-screen"
        className="min-h-screen bg-[var(--background)] flex flex-col items-center justify-center text-[var(--foreground)] space-y-4 p-4"
      >
        <BrandLogo alt="AutoGarage Manager" size="lg" testId="loading-brand-logo" />
        <Loader2 className="w-8 h-8 animate-spin text-[var(--primary)]" />
        <p className="text-sm font-semibold text-[var(--muted-foreground)]">
          Initialisation sécurisée d'AutoGarage Manager...
        </p>
      </div>
    );
  }

  const handleEnterFromLanding = () => {
    setIsLandingMode(false);
    if (typeof window !== 'undefined' && isLandingUrl()) {
      window.history.pushState({}, '', '/');
    }
    if (!isAuthenticatedWorkspace && !isDemoMode) {
      void handleEnterGuestDemo();
    }
  };

  const handleBackFromLanding = () => {
    setIsLandingMode(false);
    if (typeof window !== 'undefined' && isLandingUrl()) {
      window.history.pushState({}, '', '/');
    }
  };

  if (isLandingMode) {
    return (
      <LandingPage
        onTryCloud={handleEnterFromLanding}
        isAdminPreview={isSuperAdmin}
        onBackToApp={
          isSuperAdmin || isAuthenticatedWorkspace || isDemoMode
            ? handleBackFromLanding
            : undefined
        }
      />
    );
  }

  if (isAdminMode) {
    return (
      <div
        data-layout-mode="standalone-admin"
        className="min-h-screen flex bg-[var(--background)] text-[var(--foreground)] font-sans selection:bg-[var(--primary)] selection:text-[var(--primary-foreground)]"
      >
        <div className="flex-1 min-w-0">
          <AdminPanel
            isSuperAdmin={isSuperAdmin}
            currentUserUid={user?.uid || userProfile?.uid}
            initialTab={adminTab}
            onTabChange={handleAdminTabChange}
            systemConfig={systemConfig}
            onSystemConfigChange={setSystemConfig}
            onPreviewConfigChange={setPreviewConfig}
            theme={theme}
            onThemeChange={setTheme}
            onBackToApp={handleBackToGarageFromAdmin}
            onSignIn={() => setIsAuthModalOpen(true)}
            onOpenAlignerMode={() => setIsQuickAlignerOpen(true)}
          />
        </div>

        {/* Quick Aligner Mode triggered from Superadmin Cerfa configurator */}
        <Cerfa15776Modal
          isOpen={isQuickAlignerOpen}
          onClose={() => setIsQuickAlignerOpen(false)}
          vehicle={createDemoCerfaVehicle(effectiveUserId)}
          userId={effectiveUserId}
          activeGarageId={activeGarageId}
          isSuperAdmin={isSuperAdmin}
          initialAlignerMode={true}
          calibrationDummyMode={true}
        />

        {/* Auth Modal */}
        <AuthModal
          isOpen={isAuthModalOpen}
          onClose={() => setIsAuthModalOpen(false)}
          onDevSuperAdminLogin={handleDevSuperAdminLogin}
          onTeamEmployeeLogin={handleTeamEmployeeLogin}
        />
      </div>
    );
  }

  if (!isAuthenticatedWorkspace && !isDemoMode) {
    return (
      <AuthModal
        variant="page"
        isOpen={true}
        initialMode={authInitialMode}
        externalError={authExternalError}
        onClose={() => {}}
        onDevSuperAdminLogin={handleDevSuperAdminLogin}
        onTeamEmployeeLogin={handleTeamEmployeeLogin}
        onEnterDemoMode={handleEnterGuestDemo}
      />
    );
  }

  const handleSidebarNavigate = (target: SidebarNavTarget) => {
    setEditingVehicle(null);
    if (target === 'inventory') {
      setPendingSelectedVehicleId(null);
      setSelectedVehicle(null);
      handleSetActiveView('desktop');
    } else if (target === 'sold_vehicles') {
      setPendingSelectedVehicleId(null);
      setSelectedVehicle(null);
      handleSetActiveView('sold_vehicles');
    } else if (
      target === 'analytics' &&
      effectiveFeatureFlags.expenseAnalytics &&
      canViewOwnerFinances
    ) {
      handleSetActiveView('analytics');
    } else if (
      target === 'suppliers' &&
      effectiveFeatureFlags.suppliersModule &&
      canViewOwnerFinances
    ) {
      setSuppliersTabRequest(null);
      handleSetActiveView('suppliers');
    } else if (target === 'clients') {
      setPendingSaleReturnContext(null);
      setClientsCreateRequest(null);
      setClientsListResetNonce(Date.now());
      handleSetActiveView('clients');
    } else if (target === 'billing' && teamPermissions.canCreateDocsAndWarranty) {
      handleSetActiveView('billing');
    } else if (target === 'warranty' && teamPermissions.canCreateDocsAndWarranty) {
      handleSetActiveView('warranty');
    } else if (target === 'reminders' && teamPermissions.canUseChecklistAndReminders) {
      setReminderPrefill(null);
      handleSetActiveView('reminders');
    } else if (target === 'documents' && effectiveFeatureFlags.documentsModule) {
      setDocumentsAlignerMode(false);
      handleSetActiveView('documents');
    } else if (target === 'police_book' && canViewOwnerFinances) {
      handleSetActiveView('police_book');
    } else if (
      target === 'exports' &&
      effectiveFeatureFlags.exportsBackup &&
      canViewOwnerFinances
    ) {
      handleSetActiveView('exports');
    } else if (
      target === 'showroom' &&
      (!isEmployee || teamPermissions.canEditAndSellVehicles)
    ) {
      setPendingSelectedVehicleId(null);
      setSelectedVehicle(null);
      handleSetActiveView('showroom');
    } else if (target === 'settings' && !isEmployee) {
      if (activeView !== 'settings') {
        setActiveSettingsTab('company');
      }
      handleSetActiveView('settings');
    } else if (target === 'admin' && isSuperAdmin && !isEmployee) {
      handleSetActiveView('admin');
    } else if (
      isEmployee &&
      (target === 'settings' ||
        target === 'admin' ||
        (target === 'showroom' && !teamPermissions.canEditAndSellVehicles))
    ) {
      setPendingSelectedVehicleId(null);
      setSelectedVehicle(null);
      handleSetActiveView('desktop');
    }
  };

  const handleQuickCreateAction = (action: QuickCreateAction) => {
    const nonce = Date.now();
    if (action === 'vehicles') {
      if (!teamPermissions.canAddVehicles) return;
      if (
        !isEmployee &&
        !planCapabilities.isUnlimitedVehicles &&
        activeStockVehiclesCount >= planCapabilities.vehicleLimit
      ) {
        handleOpenUpgradePlan();
        return;
      }
      setEditingVehicle(null);
      setSelectedVehicle(null);
      handleSetActiveView('new_vehicle');
      return;
    }

    if (action === 'purchases') {
      if (!canViewOwnerFinances) return;
      if (effectiveFeatureFlags.suppliersModule) {
        setSelectedVehicle(null);
        setSuppliersTabRequest({ tab: 'purchases', openNewPurchase: true, nonce });
        handleSetActiveView('suppliers');
      } else if (teamPermissions.canAddVehicles) {
        setEditingVehicle(null);
        setSelectedVehicle(null);
        handleSetActiveView('new_vehicle');
      }
      return;
    }

    if (action === 'sales' || action === 'expenses') {
      if (action === 'sales' && !teamPermissions.canEditAndSellVehicles) return;
      const resolution = resolveQuickCreateVehicleAction({
        action,
        activeView,
        selectedVehicle,
        garageVehicles,
        documentsAlignerMode,
        isAdminMode,
      });

      if (resolution.mode === 'direct') {
        if (action === 'sales') {
          handleOpenSellModal(resolution.vehicle);
        } else {
          setQuickExpenseVehicleId(resolution.vehicle.id);
        }
        return;
      }

      if (resolution.mode === 'empty' && action === 'sales') {
        showGlobalToast(
          pickLocalized(lang, {
            fr: 'Aucun véhicule disponible à la vente. Ajoutez d’abord un véhicule.',
            ru: 'Нет доступных непроданных автомобилей. Сначала добавьте автомобиль.',
            hy: 'Վաճառքի համար հասանելի մեքենա չկա։ Սկզբում ավելացրեք մեքենա։',
            ka: 'გასაყიდი ავტომობილი არ არის. ჯერ დაამატეთ ავტომობილი.',
          })
        );
      }

      setQuickVehiclePickerAction(action);
      return;
    }

    if (action === 'facturx') {
      if (!canViewOwnerFinances || !teamPermissions.canCreateDocsAndWarranty) return;
      if (effectiveFeatureFlags.exportsBackup) {
        setSelectedVehicle(null);
        setExportsTabRequest({ tab: 'facturx', nonce });
        handleSetActiveView('exports');
      } else if (effectiveFeatureFlags.documentsModule) {
        setSelectedVehicle(null);
        setDocumentsAlignerMode(false);
        handleSetActiveView('documents');
      } else if (!isEmployee) {
        handleOpenUpgradePlan();
      }
      return;
    }

    if (action === 'clients') {
      setSelectedVehicle(null);
      setPendingSaleReturnContext(null);
      setClientsListResetNonce(null);
      setClientsCreateRequest(nonce);
      handleSetActiveView('clients');
    }
  };

  const activeGarageRecord = garages.find((g) => g.id === activeGarageId) || null;
  const activeGarageTitle =
    activeGarageRecord?.name ||
    (isEmployee ? activeTeamSession?.garageName : null) ||
    'AutoGarage Manager';
  const mobileHeaderTitle = resolveMobileHeaderTitle({
    activeView,
    hasSelectedVehicle: Boolean(selectedVehicle),
    selectedVehicleTitle: selectedVehicle
      ? `${selectedVehicle.make} ${selectedVehicle.model}`.trim()
      : null,
    garageName: activeGarageTitle,
    lang,
  });
  const activeMobileQuickModal: 'task' | 'reminder' | 'expense' | null =
    quickTaskReminderModalMode ||
    (quickExpenseVehicleId || quickVehiclePickerAction === 'expenses' ? 'expense' : null);

  const mobileBottomNavItems = resolveMobileBottomNavItems({
    activeView,
    editReturnView: editReturnTarget.view,
    mobileSidebarOpen: mobileSidebarOpen || mobileBottomMenuOpen,
    activeQuickModal: activeMobileQuickModal,
    hasOpenedGarage: hasOpenGarageWorkspace(effectiveFeatureFlags.multiGarage, activeGarageId),
    canSeeOwnerFinances: canViewOwnerFinances,
    featureFlags: effectiveFeatureFlags,
    permissions: teamPermissions,
    lang,
  });

  return (
    <div
      data-layout-mode="sidebar"
      className="h-screen overflow-hidden bg-[var(--background)] text-[var(--foreground)] font-sans selection:bg-[var(--primary)] selection:text-[var(--primary-foreground)] flex"
    >
      {/* Left Collapsible Sidebar & Mobile Drawer */}
      <Sidebar
        isCollapsed={sidebarCollapsed}
        onToggleCollapse={handleToggleSidebarCollapse}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        activeView={activeView === 'edit_vehicle' ? editReturnTarget.view : activeView}
        onNavigate={handleSidebarNavigate}
        soldVehiclesCount={soldGarageVehiclesCount}
        activeSettingsTab={activeSettingsTab}
        onSelectSettingsTab={setActiveSettingsTab}
        onExitSettings={() => handleSetActiveView(previousViewBeforeSettings)}
        garages={garages}
        activeGarageId={activeGarageId}
        onSelectGarage={handleSelectGarage}
        featureFlags={effectiveFeatureFlags}
        isSuperAdmin={isSuperAdmin}
        theme={theme}
        onThemeChange={setTheme}
        systemConfig={systemConfig}
        selectedPaletteId={selectedGarageBrandPaletteId}
        onSelectPalette={handleSelectGaragePalette}
        user={user}
        activeSessionEmail={
          isEmployee ? activeTeamSession?.employeeEmail || null : userProfile?.email || null
        }
        onOpenAuthModal={() => setIsAuthModalOpen(true)}
        onSignOut={handleSignOut}
        profileType={activeProfileType}
        planId={activePlanId}
        plans={subscriptionPlans}
        onOpenSubscription={handleOpenUpgradePlan}
        activeTeamSession={activeTeamSession}
        teamPermissions={teamPermissions}
        canViewOwnerFinances={canViewOwnerFinances}
        publicShowroomUrl={activePublicShowroomSlug ? `/v/${activePublicShowroomSlug}` : null}
        onOpenPublicShowroom={
          activePublicShowroomSlug
            ? () => handleNavigatePublicRoute(`/v/${activePublicShowroomSlug}`)
            : undefined
        }
      />

      {/* Workspace Column */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col pt-14 md:pt-0">
        {/* Global Top Header Bar aligned with Sidebar header (h-14 on mobile, h-16 on md+) */}
        <header
          data-testid="workspace-top-header"
          className="fixed top-0 inset-x-0 md:relative md:inset-x-auto w-full z-40 md:z-30 h-14 md:h-16 shrink-0 border-b border-[var(--ag-header-border)] bg-[var(--ag-header-bg)]/95 text-[var(--ag-header-text)] backdrop-blur-md"
        >
          <div className="h-full max-w-6xl w-full mx-auto px-3 md:px-5 flex items-center justify-between gap-2 md:gap-3">
            <div className="flex items-center gap-2 md:gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                data-testid="top-header-mobile-menu-btn"
                onClick={() => {
                  setMobileBottomMenuOpen(false);
                  setMobileSidebarOpen((prev) => !prev);
                }}
                aria-label={t('openNavMenu')}
                aria-expanded={mobileSidebarOpen}
                className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-[var(--ag-button-radius)] bg-[var(--surface-muted)]/70 hover:bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] transition shrink-0 cursor-pointer"
              >
                <Menu className="w-4 h-4 text-[var(--primary)]" />
              </button>
              <span
                data-testid="mobile-header-page-title"
                className="md:hidden text-sm font-bold text-[var(--ag-header-text)] truncate"
              >
                {mobileHeaderTitle}
              </span>
              <span className="hidden md:inline text-[18px] font-bold text-[var(--ag-header-text)] truncate">
                {activeGarageTitle}
              </span>
            </div>

            <div
              data-testid="header-utility-controls"
              className="flex items-center gap-1.5 md:gap-2 shrink-0"
            >
              <QuickCreateDropdown
                onSelectAction={handleQuickCreateAction}
                teamPermissions={teamPermissions}
                canViewOwnerFinances={canViewOwnerFinances}
              />

              <HeaderNotifications
                vehicles={activeGarageId ? garageVehicles : vehicles}
                reminders={teamPermissions.canUseChecklistAndReminders ? garageReminders : []}
                warranties={teamPermissions.canCreateDocsAndWarranty ? garageWarranties : []}
                billingDocuments={
                  canViewOwnerFinances && teamPermissions.canCreateDocsAndWarranty
                    ? garageBillingDocuments
                    : []
                }
                documents={garageDocuments}
                teamNotifications={isEmployee ? [] : teamNotifications}
                publicInquiries={isEmployee ? [] : publicInquiries}
                isEmployee={isEmployee}
                onMarkTeamNotificationsRead={(ids) =>
                  !isEmployee && user?.uid
                    ? markTeamNotificationsRead(user.uid, ids)
                    : Promise.resolve()
                }
                onMarkPublicInquiriesRead={(ids) =>
                  !isEmployee ? markPublicInquiriesRead(ids) : Promise.resolve()
                }
                onDeletePublicInquiry={(id) =>
                  !isEmployee ? deletePublicInquiry(id) : Promise.resolve()
                }
                onOpenPublicListingUrl={(url) => handleNavigatePublicRoute(url)}
                onSelectVehicleId={(vehicleId) => {
                  const target =
                    (activeGarageId ? garageVehicles : vehicles).find(
                      (v) => v.id === vehicleId
                    ) || vehicles.find((v) => v.id === vehicleId);
                  if (target) {
                    setPendingSelectedVehicleId(null);
                    setSelectedVehicle(target);
                    handleSetActiveView('desktop');
                  }
                }}
                onOpenReminders={
                  teamPermissions.canUseChecklistAndReminders
                    ? (reminderDate) => {
                        setPendingSelectedVehicleId(null);
                        setSelectedVehicle(null);
                        setReminderPrefill({ date: reminderDate || null, nonce: Date.now() });
                        handleSetActiveView('reminders');
                      }
                    : undefined
                }
                onOpenWarranty={
                  teamPermissions.canCreateDocsAndWarranty
                    ? () => {
                        setPendingSelectedVehicleId(null);
                        setSelectedVehicle(null);
                        handleSetActiveView('warranty');
                      }
                    : undefined
                }
                onOpenBilling={
                  teamPermissions.canCreateDocsAndWarranty
                    ? () => {
                        setPendingSelectedVehicleId(null);
                        setSelectedVehicle(null);
                        handleSetActiveView('billing');
                      }
                    : undefined
                }
              />

              <HeaderLanguageDropdown />

              {!isEmployee && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={hideSensitivePrices}
                  data-testid="header-privacy-toggle-btn"
                  aria-label={pickLocalized(lang, {
                    fr: hideSensitivePrices
                      ? 'Mode présentation client activé (prix d’achat et marge masqués)'
                      : 'Masquer les prix d’achat et la marge',
                    ru: hideSensitivePrices
                      ? 'Скрывать закупочные цены и прибыль: включено'
                      : 'Скрывать закупочные цены и прибыль: выключено',
                    hy: hideSensitivePrices
                      ? 'Թաքցնել գնման գները և շահույթը՝ միացված է'
                      : 'Թաքցնել գնման գները և շահույթը՝ անջատված է',
                    ka: hideSensitivePrices
                      ? 'შესყიდვის ფასებისა და მოგების დამალვა: ჩართულია'
                      : 'შესყიდვის ფასებისა და მოგების დამალვა: გამორთულია',
                  })}
                  title={pickLocalized(lang, {
                    fr: 'Masquer les prix d’achat, frais et marge (mode présentation client). Cliquez sur un montant pour l’afficher temporairement.',
                    ru: 'Скрывать закупочные цены, расходы и прибыль (режим показа клиенту). Нажмите на сумму, чтобы временно показать её.',
                    hy: 'Թաքցնել գնման գները, ծախսերը և շահույթը (հաճախորդին ցուցադրման ռեժիմ)։',
                    ka: 'შესყიდვის ფასების, ხარჯებისა და მოგების დამალვა (კლიენტის ჩვენების რეჟიმი).',
                  })}
                  onClick={() => void handleTogglePrivacyMode()}
                  className={`hidden md:inline-flex items-center gap-1.5 h-9 pl-2.5 pr-2 rounded-[var(--ag-button-radius)] border transition cursor-pointer shrink-0 ${
                    hideSensitivePrices
                      ? 'bg-[var(--primary)]/15 hover:bg-[var(--primary)]/25 border-[var(--primary)]/50 text-[var(--primary)]'
                      : 'bg-[var(--surface-muted)]/70 hover:bg-[var(--surface-muted)] border-[var(--border)] text-[var(--foreground)]'
                  }`}
                >
                  {hideSensitivePrices ? (
                    <EyeOff className="w-4 h-4 text-[var(--primary)] shrink-0" />
                  ) : (
                    <Eye className="w-4 h-4 text-[var(--primary)] shrink-0" />
                  )}
                  <span
                    aria-hidden="true"
                    className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full border transition-colors ${
                      hideSensitivePrices
                        ? 'bg-[var(--primary)] border-[var(--primary)]'
                        : 'bg-[var(--background)] border-[var(--border)]'
                    }`}
                  >
                    <span
                      className={`inline-block h-2.5 w-2.5 transform rounded-full bg-white shadow transition-transform ${
                        hideSensitivePrices ? 'translate-x-3.5' : 'translate-x-0.5'
                      }`}
                    />
                  </span>
                </button>
              )}

              <button
                type="button"
                data-testid="header-theme-toggle-btn"
                aria-label={pickLocalized(lang, {
                  fr: theme === 'dark' ? 'Passer au thème clair' : 'Passer au thème sombre',
                  ru: theme === 'dark' ? 'Переключить на светлую тему' : 'Переключить на тёмную тему',
                  hy: theme === 'dark' ? 'Անցնել լուսավոր թեմայի' : 'Անցնել մուգ թեմայի',
                  ka: theme === 'dark' ? 'ღია თემაზე გადასვლა' : 'მუქ თემაზე გადასვლა',
                })}
                title={pickLocalized(lang, {
                  fr: theme === 'dark' ? 'Thème clair' : 'Thème sombre',
                  ru: theme === 'dark' ? 'Светлая тема' : 'Тёмная тема',
                  hy: theme === 'dark' ? 'Լուսավոր թեմա' : 'Մուգ թեմա',
                  ka: theme === 'dark' ? 'ღია თემა' : 'მუქი თემა',
                })}
                onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                className="inline-flex items-center justify-center h-9 w-9 rounded-[var(--ag-button-radius)] bg-[var(--surface-muted)]/70 hover:bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--foreground)] transition cursor-pointer shrink-0"
              >
                {theme === 'dark' ? (
                  <Sun className="w-4 h-4 text-[var(--primary)]" />
                ) : (
                  <Moon className="w-4 h-4 text-[var(--primary)]" />
                )}
              </button>
            </div>
          </div>
        </header>

        {hasActiveDemoFleet({
          isDemoModeFlag: isDemoMode,
          isAuthenticated: isAuthenticatedWorkspace,
          vehicles: activeGarageId ? garageVehicles : vehicles,
          suppliers: activeGarageId ? garageSuppliers : suppliers,
          documents: activeGarageId ? garageDocuments : documents,
        }) && (
          <DemoModeBanner
            isAuthenticated={isAuthenticatedWorkspace}
            onExitGuestDemo={() => handleExitGuestDemo('login')}
            onExitAuthenticatedDemo={handleClearAuthenticatedDemo}
          />
        )}

        {/* Main App Container */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
        <main className="min-w-0 max-w-6xl w-full mx-auto p-3.5 pb-24 md:p-5 md:pb-5">
          {activeView === 'settings' && !isEmployee && (
            <div className="lg:hidden flex items-center justify-end gap-2 mb-4">
              <button
                type="button"
                data-testid="settings-mobile-back-btn"
                onClick={() => handleSetActiveView(previousViewBeforeSettings)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[var(--ag-button-radius)] bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] text-xs font-semibold shadow-sm"
              >
                <ArrowLeft className="w-3.5 h-3.5 text-[var(--muted-foreground)]" />
                <span>
                  {pickLocalized(lang, {
                    fr: 'Retour',
                    ru: 'В приложение',
                    hy: 'Վերադառնալ',
                    ka: 'დაბრუნება',
                  })}
                </span>
              </button>
            </div>
          )}

          {firestoreQuotaExceeded && (
            <div
              data-testid="firestore-quota-exceeded-banner"
              role="alert"
              className="mb-4 rounded-xl border border-[var(--warning)]/45 bg-[var(--warning)]/12 px-4 py-3 text-xs text-[var(--foreground)] flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold">
                  {pickLocalized(lang, {
                    fr: 'Quota journalier Firestore dépassé (Free daily read units). Les lectures reprendront à minuit (heure du Pacifique).',
                    ru: 'Превышена дневная квота чтения Firestore (Free daily read units). Лимит обновится в полночь по тихоокеанскому времени (PT).',
                    hy: 'Firestore-ի օրական ընթերցման քվոտան սպառվել է։ Սահմանաչափը կվերականգնվի կեսգիշերին (PT)։',
                    ka: 'Firestore-ის დღიური წაკითხვის კვოტა ამოიწურა. ლიმიტი განახლდება შუაღამისას (PT).',
                  })}
                </p>
                <a
                  href="https://console.firebase.google.com/project/gen-lang-client-0991582754/firestore/databases/ai-studio-032a65ec-8c40-4191-badb-5e3c9b87e4c5/data?openUpgradeDialog=true"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block underline font-semibold text-[var(--primary)] hover:opacity-80"
                >
                  {pickLocalized(lang, {
                    fr: 'Ouvrir les options de mise à niveau Firestore →',
                    ru: 'Открыть параметры квоты и тарифа Firestore →',
                    hy: 'Բացել Firestore-ի արդիականացման ընտրանքները →',
                    ka: 'გახსენით Firestore-ის განახლების პარამეტრები →',
                  })}
                </a>
              </div>
            </div>
          )}

          {vehiclesLoadError === 'permission_denied' &&
            (garageVehicles.length > 0 ||
              (activeView !== 'desktop' && activeView !== 'sold_vehicles') ||
              selectedVehicle !== null) && (
              <div
                data-testid="workspace-permission-error-banner"
                role="alert"
                className="mb-4 rounded-xl border border-[var(--ag-expense-color)]/45 bg-[var(--ag-expense-color)]/10 px-4 py-3 text-xs text-[var(--foreground)] flex items-start gap-2.5"
              >
                <ShieldAlert className="w-4 h-4 text-[var(--ag-expense-color)] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-[var(--ag-expense-color)]">
                    {pickLocalized(lang, {
                      fr: 'Accès Firestore refusé (permission-denied) lors du chargement des véhicules du propriétaire.',
                      ru: 'Ошибка доступа Firestore (permission-denied) при загрузке автомобилей владельца.',
                      hy: 'Firestore մուտքի սխալ (permission-denied) սեփականատիրոջ մեքենաները բեռնելիս։',
                      ka: 'Firestore წვდომის შეცდომა (permission-denied) მფლობელის ავტომობილების ჩატვირთვისას.',
                    })}
                  </p>
                  <p className="font-mono text-[11px] text-[var(--muted-foreground)]">
                    ownerUid: {effectiveUserId} · path: vehicles (userId == {effectiveUserId})
                  </p>
                </div>
              </div>
            )}

          {hasOpenGarageWorkspace(effectiveFeatureFlags.multiGarage, activeGarageId) &&
          activeView === 'analytics' &&
          effectiveFeatureFlags.expenseAnalytics &&
          canViewOwnerFinances ? (
            <AnalyticsView
              vehicles={activeGarageId ? garageVehicles : vehicles}
              purchases={garagePurchases}
              fleetRepairs={fleetRepairs}
              fleetExpenses={fleetExpenses}
              featureFlags={effectiveFeatureFlags}
              activeGarageId={activeGarageId}
              profileType={activeProfileType}
              onSelectVehicle={(v) => {
                setPendingSelectedVehicleId(null);
                setSelectedVehicle(v);
                handleSetActiveView('desktop');
              }}
            />
          ) : hasOpenGarageWorkspace(effectiveFeatureFlags.multiGarage, activeGarageId) &&
            activeView === 'suppliers' &&
            effectiveFeatureFlags.suppliersModule &&
            canViewOwnerFinances ? (
            <SuppliersView
              vehicles={activeGarageId ? garageVehicles : vehicles}
              suppliers={garageSuppliers}
              purchases={garagePurchases}
              userId={effectiveUserId}
              activeGarageId={activeGarageId}
              onSelectVehicle={(v) => {
                setPendingSelectedVehicleId(null);
                setSelectedVehicle(v);
                handleSetActiveView('desktop');
              }}
              onSeedSuppliers={handleSeedSuppliers}
              requestedTab={suppliersTabRequest}
              onConsumeRequestedTab={() => setSuppliersTabRequest(null)}
            />
          ) : hasOpenGarageWorkspace(effectiveFeatureFlags.multiGarage, activeGarageId) &&
            activeView === 'clients' ? (
            <ClientsView
              clients={garageClients}
              vehicles={activeGarageId ? garageVehicles : vehicles}
              billingDocuments={garageBillingDocuments}
              userId={effectiveUserId}
              activeGarageId={activeGarageId}
              requestedCreateNonce={clientsCreateRequest}
              onConsumeCreateRequest={() => setClientsCreateRequest(null)}
              resetToListNonce={clientsListResetNonce}
              pendingSaleReturnLabel={
                pendingSaleReturnContext
                  ? `${pendingSaleReturnContext.vehicle.make} ${pendingSaleReturnContext.vehicle.model}`.trim()
                  : undefined
              }
              onClientCreatedForSale={(createdClient) => {
                const ctx = pendingSaleReturnContext;
                setPendingSaleReturnContext(null);
                setClientsCreateRequest(null);
                if (ctx) {
                  setPreselectedSaleClientId(createdClient.id);
                  setBuyerModalInitialStep(3);
                  setSellingVehicle(ctx.vehicle);
                  handleSetActiveView(ctx.returnView);
                  setIsBuyerModalOpen(true);
                }
              }}
              onCancelCreateForSale={() => {
                const ctx = pendingSaleReturnContext;
                setPendingSaleReturnContext(null);
                setClientsCreateRequest(null);
                if (ctx) {
                  setBuyerModalInitialStep(3);
                  setSellingVehicle(ctx.vehicle);
                  handleSetActiveView(ctx.returnView);
                  setIsBuyerModalOpen(true);
                }
              }}
              onSelectVehicle={(v) => {
                setPendingSelectedVehicleId(null);
                setSelectedVehicle(v);
                handleSetActiveView('desktop');
              }}
              onValidationToast={showGlobalToast}
            />
          ) : hasOpenGarageWorkspace(effectiveFeatureFlags.multiGarage, activeGarageId) &&
            activeView === 'billing' &&
            teamPermissions.canCreateDocsAndWarranty ? (
            <BillingView
              documents={garageBillingDocuments}
              catalogItems={garageBillingCatalog}
              vehicles={activeGarageId ? garageVehicles : vehicles}
              clients={garageClients}
              garageSettings={getGarageSettings(resolvedHeaderGarageId)}
              garages={garages}
              userId={effectiveUserId}
              userEmail={
                isEmployee
                  ? activeTeamSession?.employeeEmail || null
                  : userProfile?.email || user?.email || null
              }
              activeGarageId={activeGarageId}
              hideSensitivePrices={hideSensitivePrices || !canViewOwnerFinances}
              activeTeamSession={activeTeamSession}
              canViewOwnerFinances={canViewOwnerFinances}
              onAddClient={async (input) =>
                addClient({
                  ...input,
                  userId: input.userId || effectiveUserId,
                  garageId: input.garageId || activeGarageId || DEFAULT_GARAGE_ID,
                })
              }
              onSaveSettings={async (nextSettings) => {
                if (isEmployee) return;
                await saveGarageSettings(nextSettings, effectiveUserId, resolvedHeaderGarageId);
                setSettingsVersion((n) => n + 1);
              }}
              onToast={showGlobalToast}
            />
          ) : hasOpenGarageWorkspace(effectiveFeatureFlags.multiGarage, activeGarageId) &&
            activeView === 'warranty' &&
            teamPermissions.canCreateDocsAndWarranty ? (
            <WarrantyView
              warranties={garageWarranties}
              vehicles={activeGarageId ? garageVehicles : vehicles}
              garageSettings={getGarageSettings(resolvedHeaderGarageId)}
              garages={garages}
              userId={effectiveUserId}
              activeGarageId={activeGarageId}
              activeTeamSession={activeTeamSession}
              prefillVehicle={warrantyPrefill?.vehicle || null}
              prefillNonce={warrantyPrefill?.nonce || 0}
              onConsumePrefill={() => setWarrantyPrefill(null)}
              onToast={showGlobalToast}
            />
          ) : hasOpenGarageWorkspace(effectiveFeatureFlags.multiGarage, activeGarageId) &&
            activeView === 'reminders' &&
            teamPermissions.canUseChecklistAndReminders ? (
            <RemindersView
              reminders={garageReminders}
              vehicles={activeGarageId ? garageVehicles : vehicles}
              userId={effectiveUserId}
              activeGarageId={activeGarageId}
              activeTeamSession={activeTeamSession}
              prefillVehicle={reminderPrefill?.vehicle || null}
              prefillDate={reminderPrefill?.date || null}
              prefillNonce={reminderPrefill?.nonce || 0}
              onConsumePrefill={() => setReminderPrefill(null)}
              onOpenVehicle={(v) => {
                setPendingSelectedVehicleId(null);
                setSelectedVehicle(v);
                handleSetActiveView('desktop');
              }}
              onToast={showGlobalToast}
            />
          ) : hasOpenGarageWorkspace(effectiveFeatureFlags.multiGarage, activeGarageId) &&
            activeView === 'documents' &&
            effectiveFeatureFlags.documentsModule ? (
            documentsAlignerMode && effectiveFeatureFlags.cerfaGenerator ? (
              <Cerfa15776Modal
                variant="page"
                isOpen={true}
                onClose={() => {
                  setDocumentsAlignerMode(false);
                }}
                vehicle={
                  selectedVehicle ||
                  garageVehicles[0] ||
                  vehicles[0] ||
                  createDemoCerfaVehicle(effectiveUserId)
                }
                vehicles={garageVehicles.length > 0 ? garageVehicles : vehicles}
                userId={effectiveUserId}
                activeGarageId={activeGarageId}
                isSuperAdmin={isSuperAdmin}
                initialAlignerMode={false}
                canUseCerfaAutofill={planCapabilities.canUseCerfaAutofillAll}
                onSaveVehicleFields={async (vehicleId, patch) => {
                  await updateVehicle(vehicleId, patch);
                }}
                onValidationToast={showGlobalToast}
              />
            ) : (
              <DocumentsView
                vehicles={activeGarageId ? garageVehicles : vehicles}
                purchases={garagePurchases}
                documents={garageDocuments}
                historyEvents={garageDocumentHistory}
                userId={effectiveUserId}
                userEmail={userProfile?.email || user?.email || null}
                activeGarageId={activeGarageId}
                onSelectVehicle={(v) => {
                  setPendingSelectedVehicleId(null);
                  setSelectedVehicle(v);
                  handleSetActiveView('desktop');
                }}
                onSeedDocuments={handleSeedDocuments}
                onOpenCerfaGenerator={
                  effectiveFeatureFlags.cerfaGenerator
                    ? (v) => {
                        if (v) setSelectedVehicle(v);
                        setDocumentsAlignerMode(true);
                      }
                    : undefined
                }
              />
            )
          ) : hasOpenGarageWorkspace(effectiveFeatureFlags.multiGarage, activeGarageId) &&
            activeView === 'police_book' &&
            canViewOwnerFinances ? (
            <PoliceBookView
              vehicles={activeGarageId ? garageVehicles : vehicles}
              suppliers={garageSuppliers}
              purchases={garagePurchases}
              clients={garageClients}
              garageSettings={getGarageSettings(activeGarageId || undefined)}
              profileType={activeProfileType}
              hideSensitivePrices={hideSensitivePrices}
              userId={effectiveUserId}
              activeGarageId={activeGarageId}
              onOpenVehicle={(v) => {
                setPendingSelectedVehicleId(null);
                setSelectedVehicle(v);
                handleSetActiveView('desktop');
              }}
              onOpenSupplier={(supplierId) => {
                setSelectedVehicle(null);
                setSuppliersTabRequest({
                  tab: 'suppliers',
                  supplierId,
                  nonce: Date.now(),
                });
                handleSetActiveView('suppliers');
              }}
              onLinkSupplier={handleLinkSupplierFromPoliceBook}
              onOpenSaleModal={(v) => {
                handleOpenSellModal(v);
              }}
            />
          ) : hasOpenGarageWorkspace(effectiveFeatureFlags.multiGarage, activeGarageId) &&
            activeView === 'exports' &&
            effectiveFeatureFlags.exportsBackup &&
            canViewOwnerFinances ? (
            <ExportsBackupView
              vehicles={activeGarageId ? garageVehicles : vehicles}
              fleetRepairs={fleetRepairs}
              fleetExpenses={fleetExpenses}
              suppliers={garageSuppliers}
              purchases={garagePurchases}
              documents={garageDocuments}
              documentHistory={garageDocumentHistory}
              activityLogs={garageActivityLogs}
              changeLogs={garageChangeLogs}
              backupSnapshots={garageBackupSnapshots}
              userId={effectiveUserId}
              userEmail={userProfile?.email || user?.email || null}
              activeGarageId={activeGarageId}
              profileType={activeProfileType}
              onNavigateSettings={() => handleSetActiveView('settings')}
              requestedTab={exportsTabRequest}
            />
          ) : activeView === 'settings' && !isEmployee ? (
            <Settings
              key={activeGarageId || DEFAULT_GARAGE_ID}
              variant="page"
              isOpen={true}
              activeTab={activeSettingsTab}
              onTabChange={setActiveSettingsTab}
              onClose={() => handleSetActiveView(previousViewBeforeSettings)}
              userId={effectiveUserId}
              userProfile={userProfile}
              subscriptionPlans={subscriptionPlans}
              allVehiclesCount={activeStockVehiclesCount}
              activeGarageId={activeGarageId}
              vehicles={activeGarageId ? garageVehicles : vehicles}
              repairs={fleetRepairs}
              expenses={fleetExpenses}
              purchases={garagePurchases}
              theme={theme}
              onThemeChange={setTheme}
              systemConfig={systemConfig}
              onPlanUpdated={(updated) => setUserProfile(updated)}
              onSubscriptionToast={showGlobalToast}
              onOpenAlignerMode={() => {
                if (effectiveFeatureFlags.cerfaGenerator) {
                  setDocumentsAlignerMode(true);
                  handleSetActiveView('documents');
                } else {
                  setIsQuickAlignerOpen(true);
                }
              }}
              userEmail={userProfile?.email || user?.email || null}
              userRole={isSuperAdmin ? 'superadmin' : (userProfile?.role || 'user')}
              isEmployee={isEmployee}
              onSettingsSaved={() => {
                setSettingsVersion((n) => n + 1);
              }}
            />
          ) : hasOpenGarageWorkspace(effectiveFeatureFlags.multiGarage, activeGarageId) &&
            activeView === 'showroom' &&
            (!isEmployee || teamPermissions.canEditAndSellVehicles) ? (
            <ShowroomManagerView
              key={activeGarageId || DEFAULT_GARAGE_ID}
              userId={effectiveUserId}
              activeGarageId={activeGarageId}
              vehicles={activeGarageId ? garageVehicles : vehicles}
              isEmployee={isEmployee}
              onSettingsSaved={() => {
                setSettingsVersion((n) => n + 1);
              }}
              onOpenPublicShowroom={(slug) => handleNavigatePublicRoute(`/v/${slug}`)}
              onOpenGlobalMarketplace={() => handleNavigatePublicRoute('/catalogue')}
            />
          ) : effectiveFeatureFlags.multiGarage && !activeGarageId && !isEmployee ? (
            <GarageSelector
              garages={garages}
              allVehicles={vehicles}
              onSelectGarage={handleSelectGarage}
              onCreateGarage={handleCreateGarage}
              onUpdateGarage={handleUpdateGarage}
              onDeleteGarage={handleDeleteGarage}
            />
          ) : hasOpenGarageWorkspace(effectiveFeatureFlags.multiGarage, activeGarageId) &&
            activeView === 'new_vehicle' &&
            teamPermissions.canAddVehicles ? (
            <AddVehiclePage
              userId={effectiveUserId}
              activeGarageId={activeGarageId}
              existingVehicles={activeGarageId ? garageVehicles : vehicles}
              defaultPurchaseStatus="micro"
              suppliers={garageSuppliers}
              canViewOwnerFinances={canViewOwnerFinances}
              onBack={() => handleSetActiveView('desktop')}
              onOpenExistingVehicle={(existing) => {
                setEditingVehicle(null);
                setPendingSelectedVehicleId(null);
                setSelectedVehicle(existing);
                handleSetActiveView('desktop');
              }}
              onSubmit={handleSaveVehicle}
              onValidationToast={showGlobalToast}
            />
          ) : hasOpenGarageWorkspace(effectiveFeatureFlags.multiGarage, activeGarageId) &&
            activeView === 'edit_vehicle' &&
            editingVehicle &&
            teamPermissions.canEditAndSellVehicles ? (
            <AddVehiclePage
              key={editingVehicle.id}
              userId={effectiveUserId}
              activeGarageId={activeGarageId}
              initialVehicle={editingVehicle}
              existingVehicles={activeGarageId ? garageVehicles : vehicles}
              suppliers={garageSuppliers}
              canViewOwnerFinances={canViewOwnerFinances}
              onBack={handleCancelEditVehicle}
              onOpenExistingVehicle={(existing) => {
                setEditingVehicle(null);
                setPendingSelectedVehicleId(null);
                setSelectedVehicle(existing);
                handleSetActiveView('desktop');
              }}
              onSubmit={handleSaveVehicle}
              onValidationToast={showGlobalToast}
            />
          ) : selectedVehicle ? (
            <VehicleDetail
              vehicle={selectedVehicle}
              onBack={() => {
                setPendingSelectedVehicleId(null);
                setSelectedVehicle(null);
              }}
              onOpenEdit={(v) => handleStartEditVehicle(v, true)}
              onOpenSellModal={handleOpenSellModal}
              onRequestCancelSale={(v, targetStatus = 'for_sale') =>
                setCancelSaleTarget({ vehicle: v, targetStatus })
              }
              onOpenWarranty={(v) => {
                if (!teamPermissions.canCreateDocsAndWarranty) return;
                setPendingSelectedVehicleId(null);
                setSelectedVehicle(null);
                setWarrantyPrefill({ vehicle: v, nonce: Date.now() });
                handleSetActiveView('warranty');
              }}
              onOpenReminder={(v) => {
                if (!teamPermissions.canUseChecklistAndReminders) return;
                setPendingSelectedVehicleId(null);
                setSelectedVehicle(null);
                setReminderPrefill({ vehicle: v, nonce: Date.now() });
                handleSetActiveView('reminders');
              }}
              onCreateReminder={() => {
                if (!teamPermissions.canUseChecklistAndReminders) return;
                setQuickTaskReminderModalMode('reminder');
              }}
              onDeleteVehicle={handleDeleteVehicle}
              userId={effectiveUserId}
              userEmail={
                isEmployee
                  ? activeTeamSession?.employeeEmail || null
                  : userProfile?.email || user?.email || null
              }
              activeGarageId={activeGarageId}
              documents={garageDocuments}
              documentHistory={garageDocumentHistory}
              purchases={garagePurchases}
              reminders={teamPermissions.canUseChecklistAndReminders ? garageReminders : []}
              vehicles={activeGarageId ? garageVehicles : vehicles}
              featureFlags={effectiveFeatureFlags}
              profileType={activeProfileType}
              onValidationToast={showGlobalToast}
              requestedTab={vehicleDetailTabRequest}
              activeTeamSession={activeTeamSession}
              teamPermissions={teamPermissions}
              canViewOwnerFinances={canViewOwnerFinances}
            />
          ) : (
            <VehicleList
              key={activeView === 'sold_vehicles' ? 'sold' : 'active'}
              inventoryScope={activeView === 'sold_vehicles' ? 'sold' : 'active'}
              activeGarageId={activeGarageId}
              vehicles={garageVehicles}
              repairs={fleetRepairs}
              expenses={fleetExpenses}
              profileType={activeProfileType}
              onSelectVehicle={(v) => {
                setPendingSelectedVehicleId(null);
                setSelectedVehicle(v);
              }}
              onEditVehicle={(v) => handleStartEditVehicle(v, false)}
              onNewVehicle={() => {
                if (!teamPermissions.canAddVehicles) return;
                if (
                  !isEmployee &&
                  !planCapabilities.isUnlimitedVehicles &&
                  activeStockVehiclesCount >= planCapabilities.vehicleLimit
                ) {
                  handleOpenUpgradePlan();
                  return;
                }
                setEditingVehicle(null);
                setSelectedVehicle(null);
                handleSetActiveView('new_vehicle');
              }}
              onQuickStatusChange={handleQuickStatusChange}
              onQuickToggleField={handleQuickToggleField}
              onAddQuickExpense={handleAddQuickExpense}
              onDeleteQuickExpense={handleDeleteQuickExpense}
              onDeleteQuickRepair={handleDeleteQuickRepair}
              onOpenSellModal={handleOpenSellModal}
              onOpenCerfa={effectiveFeatureFlags.cerfaGenerator ? (v) => setCerfaVehicle(v) : undefined}
              onSeedData={handleSeedData}
              isSeeding={isSeeding}
              featureFlags={effectiveFeatureFlags}
              vehicleLimit={planCapabilities.isUnlimitedVehicles ? 9999 : planCapabilities.vehicleLimit}
              totalOwnedVehiclesCount={activeStockVehiclesCount}
              currentPlanName={currentPlanObj?.name}
              upgradePlanName={upgradePlanObj?.name}
              onOpenUpgradePlan={handleOpenUpgradePlan}
              activeTeamSession={activeTeamSession}
              teamPermissions={teamPermissions}
              canViewOwnerFinances={canViewOwnerFinances}
              loadError={vehiclesLoadError}
              ownerUid={effectiveUserId}
            />
          )}
        </main>
        </div>
      </div>

      {/* Fixed Mobile Bottom Navigation Bar (< 768px only) */}
      <nav
        aria-label={t('navSectionLabel')}
        data-testid="mobile-bottom-nav"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 border-t border-[var(--ag-header-border)] bg-[var(--ag-header-bg)]/95 text-[var(--ag-header-text)] backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 h-full max-w-md mx-auto px-0.5">
          {mobileBottomNavItems.map((item) => {
            const icon =
              item.id === 'inventory' ? (
                <Car className="w-[18px] h-[18px] shrink-0" />
              ) : item.id === 'expenses' ? (
                <Receipt className="w-[18px] h-[18px] shrink-0" />
              ) : item.id === 'task' ? (
                <ListChecks className="w-[18px] h-[18px] shrink-0" />
              ) : item.id === 'reminder' ? (
                <BellRing className="w-[18px] h-[18px] shrink-0" />
              ) : (
                <Menu className="w-[18px] h-[18px] shrink-0" />
              );

            return (
              <button
                key={item.id}
                type="button"
                disabled={item.disabled}
                data-testid={`mobile-bottom-nav-${item.id}`}
                onClick={() => {
                  if (item.disabled) return;
                  if (item.target === 'menu') {
                    setMobileSidebarOpen(false);
                    setQuickTaskReminderModalMode(null);
                    setMobileBottomMenuOpen((prev) => !prev);
                    return;
                  }
                  setMobileBottomMenuOpen(false);
                  setMobileSidebarOpen(false);
                  if (item.target === 'expenses') {
                    setQuickTaskReminderModalMode(null);
                    handleQuickCreateAction('expenses');
                    return;
                  }
                  if (item.target === 'task') {
                    setQuickTaskReminderModalMode('task');
                    return;
                  }
                  if (item.target === 'reminder') {
                    setQuickTaskReminderModalMode('reminder');
                    return;
                  }
                  setQuickTaskReminderModalMode(null);
                  handleSidebarNavigate('inventory');
                }}
                aria-current={item.active ? 'page' : undefined}
                className={`relative min-w-0 flex flex-col items-center justify-center gap-1 px-0 text-[8.5px] min-[360px]:text-[9px] min-[390px]:text-[10px] font-semibold transition-colors cursor-pointer ${
                  item.disabled
                    ? 'opacity-40 cursor-not-allowed text-[var(--muted-foreground)]'
                    : item.active
                    ? 'text-[var(--primary)] font-bold'
                    : 'text-[var(--ag-header-text)]/75 hover:text-[var(--ag-header-text)]'
                }`}
              >
                {item.active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 left-1/2 -translate-x-1/2 w-7 h-0.5 rounded-full bg-[var(--primary)]"
                  />
                )}
                {icon}
                <span className="whitespace-nowrap leading-none tracking-[-0.025em] min-[390px]:tracking-[-0.01em] max-w-full overflow-hidden text-ellipsis">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile Bottom Sheet Menu (< 768px only) */}
      <MobileBottomMenuSheet
        open={mobileBottomMenuOpen}
        onClose={() => setMobileBottomMenuOpen(false)}
        activeView={activeView === 'edit_vehicle' ? editReturnTarget.view : activeView}
        onNavigate={handleSidebarNavigate}
        soldVehiclesCount={soldGarageVehiclesCount}
        garageTitle={activeGarageTitle}
        hasOpenedGarage={hasOpenGarageWorkspace(effectiveFeatureFlags.multiGarage, activeGarageId)}
        featureFlags={effectiveFeatureFlags}
        isEmployee={isEmployee}
        isSuperAdmin={isSuperAdmin}
        canSeeOwnerFinances={canViewOwnerFinances}
        permissions={teamPermissions}
        publicShowroomUrl={activePublicShowroomSlug ? `/v/${activePublicShowroomSlug}` : null}
        onOpenPublicShowroom={
          activePublicShowroomSlug
            ? () => handleNavigatePublicRoute(`/v/${activePublicShowroomSlug}`)
            : undefined
        }
      />


      {/* Searchable Vehicle Picker for Quick-Create Sales / Expenses */}
      <QuickVehiclePickerModal
        isOpen={Boolean(quickVehiclePickerAction)}
        action={quickVehiclePickerAction}
        vehicles={quickPickerVehicles}
        onSelectVehicle={(chosenVehicle) => {
          const pendingAction = quickVehiclePickerAction;
          setQuickVehiclePickerAction(null);
          if (pendingAction === 'sales') {
            handleOpenSellModal(chosenVehicle);
          } else if (pendingAction === 'expenses') {
            setQuickExpenseVehicleId(chosenVehicle.id);
          }
        }}
        onClose={() => setQuickVehiclePickerAction(null)}
        onAddVehicle={() => {
          if (!teamPermissions.canAddVehicles) return;
          if (
            !isEmployee &&
            !planCapabilities.isUnlimitedVehicles &&
            activeStockVehiclesCount >= planCapabilities.vehicleLimit
          ) {
            handleOpenUpgradePlan();
            return;
          }
          setEditingVehicle(null);
          setSelectedVehicle(null);
          handleSetActiveView('new_vehicle');
        }}
      />

      {/* Global Quick Expense Modal */}
      <QuickVehicleExpenseModal
        isOpen={Boolean(quickExpenseVehicle)}
        vehicle={quickExpenseVehicle}
        expenses={fleetExpenses}
        repairs={fleetRepairs}
        totalExpenses={quickExpenseFinancials?.totalExpenses ?? 0}
        totalInvested={quickExpenseFinancials?.totalInvested ?? 0}
        activeTeamSession={activeTeamSession}
        canViewOwnerFinances={canViewOwnerFinances}
        onClose={() => setQuickExpenseVehicleId(null)}
        onAddExpense={handleAddQuickExpense}
        onDeleteExpense={handleDeleteQuickExpense}
        onDeleteRepair={handleDeleteQuickRepair}
      />

      {/* Global Quick Task & Reminder Modal */}
      <QuickTaskReminderModal
        mode={quickTaskReminderModalMode}
        vehicles={activeGarageId ? garageVehicles : vehicles}
        initialVehicleId={
          isViewingVehicleDetailView({
            activeView,
            selectedVehicle,
            documentsAlignerMode,
            isAdminMode,
          }) && selectedVehicle
            ? selectedVehicle.id
            : activeView === 'edit_vehicle' &&
              editingVehicle &&
              !documentsAlignerMode &&
              !isAdminMode
            ? editingVehicle.id
            : null
        }
        userId={effectiveUserId}
        activeGarageId={activeGarageId}
        activeTeamSession={activeTeamSession}
        onClose={() => setQuickTaskReminderModalMode(null)}
        onSaved={(result) => {
          showGlobalToast(result.message);
        }}
      />

      {/* Buyer Info & Sale Closing Modal */}
      <BuyerModal
        isOpen={isBuyerModalOpen}
        onClose={() => {
          setIsBuyerModalOpen(false);
          setSellingVehicle(null);
          setPreselectedSaleClientId(null);
          setBuyerModalInitialStep(1);
        }}
        vehicle={sellingVehicle}
        garageSettings={getGarageSettings(sellingVehicle?.garageId || activeGarageId || undefined)}
        profileType={activeProfileType}
        clients={garageClients}
        preselectedClientId={preselectedSaleClientId}
        initialStep={buyerModalInitialStep}
        onAddClient={async (input) =>
          addClient({
            ...input,
            userId: input.userId || effectiveUserId,
            garageId: input.garageId || activeGarageId || DEFAULT_GARAGE_ID,
          })
        }
        onRequestNewClient={(veh) => {
          const safeReturnView: Exclude<ActiveAppView, 'settings' | 'clients'> =
            activeView === 'settings' || activeView === 'clients' ? 'desktop' : activeView;
          setIsBuyerModalOpen(false);
          setPendingSaleReturnContext({ vehicle: veh, returnView: safeReturnView });
          setClientsListResetNonce(null);
          setClientsCreateRequest(Date.now());
          handleSetActiveView('clients');
        }}
        onConfirmSale={handleConfirmSale}
        onValidationToast={showGlobalToast}
      />

      {/* Cancel Sale Confirmation Modal */}
      <CancelSaleConfirmModal
        isOpen={Boolean(cancelSaleTarget)}
        vehicle={cancelSaleTarget?.vehicle || null}
        targetStatus={cancelSaleTarget?.targetStatus || 'for_sale'}
        onConfirm={handleConfirmCancelSale}
        onClose={() => setCancelSaleTarget(null)}
      />

      {/* Quick Cerfa Preview Modal fallback when Documents page mode is off */}
      <Cerfa15776Modal
        isOpen={isQuickAlignerOpen}
        onClose={() => setIsQuickAlignerOpen(false)}
        vehicle={selectedVehicle || vehicles[0] || createDemoCerfaVehicle(effectiveUserId)}
        userId={effectiveUserId}
        activeGarageId={activeGarageId}
        isSuperAdmin={isSuperAdmin}
        onValidationToast={showGlobalToast}
      />

      {/* Quick Cerfa 15776*02 Modal from List View */}
      {cerfaVehicle && (
        <Cerfa15776Modal
          isOpen={true}
          onClose={() => setCerfaVehicle(null)}
          vehicle={cerfaVehicle}
          userId={effectiveUserId}
          activeGarageId={activeGarageId}
          isSuperAdmin={isSuperAdmin}
          canUseCerfaAutofill={planCapabilities.canUseCerfaAutofillAll}
          onValidationToast={showGlobalToast}
        />
      )}

      {/* Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        externalError={authExternalError}
        onClose={() => setIsAuthModalOpen(false)}
        onDevSuperAdminLogin={handleDevSuperAdminLogin}
        onTeamEmployeeLogin={handleTeamEmployeeLogin}
      />

      {/* Global Confirmation & Validation Toast */}
      {globalToast && (() => {
        const isValidationAlert =
          /Cerfa|обязательн|obligatoires|պարտադիր|სავალდებულო|Limite atteinte|Достигнут лимит|déjà enregistré|уже зарегистрирована|արդեն գրանցված|უკვე დარეგისტრირებულია/i.test(
            globalToast
          );
        return (
          <div
            role={isValidationAlert ? 'alert' : 'status'}
            aria-live={isValidationAlert ? 'assertive' : 'polite'}
            data-testid="app-global-toast"
            className={`fixed bottom-20 md:bottom-4 right-3 left-3 md:left-auto md:right-4 z-[60] max-w-md bg-[var(--card)] text-[var(--foreground)] rounded-[var(--ag-card-radius)] px-4 py-3 shadow-2xl flex items-center gap-2.5 text-xs font-semibold border ${
              isValidationAlert
                ? 'border-[var(--ag-expense-color)]/80 ring-2 ring-[var(--ag-expense-color)]/20'
                : 'border-[var(--primary)]/50'
            }`}
          >
            {isValidationAlert ? (
              <AlertCircle className="w-4 h-4 text-[var(--ag-expense-color)] shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0" />
            )}
            <span>{globalToast}</span>
          </div>
        );
      })()}
    </div>
  );
}
