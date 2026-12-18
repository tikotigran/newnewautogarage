import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Building2,
  Coins,
  Palette,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Phone,
  Mail,
  MapPin,
  Hash,
  Scale,
  Download,
  Upload,
  Trash2,
  FileSpreadsheet,
  Sparkles,
  User,
  KeyRound,
  Calculator,
  History,
  Crown,
  Globe,
  Landmark,
  Receipt,
  ImagePlus,
  RefreshCw,
  PenTool,
  Send,
  Calendar,
  AlertTriangle,
  ArrowLeft,
  Plus,
  Edit3,
  Star,
  Eye,
  EyeOff,
  ChevronUp,
  ChevronDown,
  Search,
  ListFilter,
  Users,
  Loader2,
  Check,
  Sun,
  Moon,
  MoreVertical,
  Info,
} from 'lucide-react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../services/firebase';
import {
  DynamicExpenseCategory,
  ExpenseTemplateItem,
  ExpenseTemplateLang,
  FrenchTaxConfiguration,
  GarageSettings,
  GeneralExpense,
  IsRateMode,
  LegalStatus,
  Purchase,
  RepairTask,
  SellerProfileEntry,
  StatusProfileData,
  SubscriptionPlan,
  SystemThemeConfig,
  TaxRegime,
  TaxSettingsAuditEntry,
  UserProfile,
  VatRegime,
  Vehicle,
  VoDeskStatusItem,
} from '../types/garage';
import {
  buildExpenseTemplateDraft,
  bulkAddExpenseTemplates,
  commitExpenseTemplateDraft,
  DEFAULT_EXPENSE_TEMPLATE_IDS,
  ExpenseTemplateDraft,
  filterAndLimitExpenseTemplates,
  getTemplateDisplayLabel,
  MAX_EXPENSE_TEMPLATES,
  normalizeExpenseTemplates,
  TEMPLATE_TRANSLATION_LANGS,
} from '../utils/expenseTemplatesUtils';
import {
  bulkSaveExpenseTemplatesToDb,
  deleteExpenseTemplateFromDb,
  getMergedLocalExpenseTemplates,
  resetDefaultExpenseTemplatesInDb,
  saveExpenseTemplateToDb,
  subscribeExpenseTemplates,
  updateExpenseTemplateInDb,
} from '../services/expenseTemplatesService';
import {
  DEFAULT_DYNAMIC_EXPENSE_CATEGORIES,
  normalizeGarageBrandPaletteId,
  resolveBrandPalettes,
  resolveSystemThemeConfig,
} from '../utils/adminUtils';
import { subscribeDynamicExpenseCategories } from '../services/adminService';
import { SubscriptionPlanTab } from './SubscriptionPlanTab';
import { TeamAccessSection } from './TeamAccessSection';
import { SignaturePad } from './SignaturePad';
import { ThemedSelect } from './ThemedSelect';
import { LocaleDateInput } from './LocaleDateInput';
import { FORM_NO_AUTOFILL_PROPS, getNoAutofillProps } from '../utils/formAutofillUtils';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { formatFrenchDate } from '../utils/cerfa15776';
import {
  DEFAULT_GARAGE_SETTINGS,
  getGarageSettings,
  fetchGarageSettingsFromCloud,
  saveGarageSettings,
  exportGarageDatabase,
  importGarageDatabase,
  clearLocalGarageCache,
} from '../services/garageService';
import {
  cleanSiretInput,
  isValidCleanSiret,
  lookupFrenchCompanyBySiret,
} from '../services/frenchCompanyLookup';
import { logEntityChange, logUserActivity } from '../services/auditAndBackupService';
import { computeEntityFieldDiffs } from '../utils/exportBackup';
import {
  getCerfaTemplatesCalibration,
  getSuperAdminTaxDefaults,
  getSystemThemeConfig,
  subscribeCerfaTemplatesCalibration,
} from '../services/adminService';
import {
  calculateCorporateIS,
  calculateFrenchVat,
  calculateMicroEntrepriseTaxes,
  calculateVehicleProfitBeforeTaxes,
  getLegalStatusShortLabel,
  getTodayIsoDate,
  mapLegalStatusToTaxRegime,
  normalizeFrenchTaxConfig,
  roundCurrency,
} from '../utils/frenchTaxEngine';
import {
  deleteSellerProfileEntry,
  ensureBusinessProfiles,
  ensurePersonalProfiles,
  getSellerProfileDisplayName,
  setDefaultSellerProfileEntry,
  syncSellerProfileArraysToSettings,
  upsertSellerProfileEntry,
} from '../utils/profileSeparationUtils';
import { useI18n } from '../i18n/I18nContext';
import { getIntlLocale, pickLocalized } from '../utils/i18nUtils';
import { AnalyticsTimeRange, CustomDateRange } from '../utils/analytics';
import {
  buildAccountantMailtoUrl,
  buildExpensesJournalCsv,
  buildSalesJournalCsv,
  hexToRgbTuple,
  isLightRgb,
  normalizeHexColor,
  parseBackupPayload,
  serializeBackupPayload,
  validateEmail,
  validateGarageSettings,
  validateHexColor,
  validatePersonalProfileEntry,
  vehiclesToCsv,
} from '../utils/settingsUtils';
import {
  DEFAULT_BRAND_PRIMARY_COLOR,
  DEFAULT_BRAND_SECONDARY_COLOR,
  MAX_VO_DESK_STATUSES,
  addCustomVoDeskStatus,
  formatVoStatusDeleteBlockedMessage,
  moveVoDeskStatus,
  normalizeVoDeskStatuses,
  removeCustomVoDeskStatus,
  resolveVoStatusDisplayLabel,
  toggleVoDeskStatusVisibility,
} from '../utils/voStatusUtils';
import { processLogoImageFile } from '../utils/imageHelpers';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';

export type SettingsTab =
  | 'company'
  | 'branding'
  | 'stock_statuses'
  | 'documents_signature'
  | 'accounting'
  | 'taxes_backup'
  | 'templates'
  | 'team'
  | 'finance'
  | 'appearance'
  | 'subscription'
  | 'security';

interface SettingsProps {
  isOpen: boolean;
  onClose: () => void;
  userId?: string;
  userProfile?: UserProfile | null;
  subscriptionPlans?: SubscriptionPlan[];
  allVehiclesCount?: number;
  activeGarageId?: string | null;
  vehicles?: Vehicle[];
  repairs?: RepairTask[];
  expenses?: GeneralExpense[];
  purchases?: Purchase[];
  theme: 'dark' | 'light';
  onThemeChange: (theme: 'dark' | 'light') => void;
  systemConfig?: SystemThemeConfig;
  onSettingsSaved?: (newSettings: GarageSettings) => void;
  onPlanUpdated?: (updatedProfile: UserProfile) => void;
  onSubscriptionToast?: (text: string) => void;
  onOpenAlignerMode?: () => void;
  userEmail?: string | null;
  userRole?: string;
  isEmployee?: boolean;
  variant?: 'modal' | 'page';
  activeTab?: SettingsTab;
  onTabChange?: (tab: SettingsTab) => void;
}

const STREET_TYPES = [
  'Rue',
  'Avenue',
  'Boulevard',
  'Impasse',
  'Allée',
  'Chemin',
  'Place',
  'Route',
  'Cours',
  'Square',
];

const DOCUMENT_COLOR_PRESETS: { id: string; label: string; primary: string; secondary: string }[] = [
  { id: 'classic-blue', label: 'Bleu', primary: '#294E7A', secondary: '#F0F7FF' },
  { id: 'slate-pro', label: 'Ardoise', primary: '#1E293B', secondary: '#F1F5F9' },
  { id: 'emerald', label: 'Émeraude', primary: '#0F766E', secondary: '#F0FDFA' },
  { id: 'burgundy', label: 'Bordeaux', primary: '#9F1239', secondary: '#FFF1F2' },
  { id: 'indigo', label: 'Indigo', primary: '#3730A3', secondary: '#EEF2FF' },
  { id: 'amber', label: 'Cuivre', primary: '#92400E', secondary: '#FFFBEB' },
];

export type PrimarySettingsTab =
  | 'company'
  | 'branding'
  | 'stock_statuses'
  | 'documents_signature'
  | 'templates'
  | 'accounting'
  | 'taxes_backup'
  | 'team';

export function resolveDisplayTab(tab: SettingsTab): PrimarySettingsTab | 'subscription' {
  if (tab === 'subscription') return 'subscription';
  if (tab === 'templates') return 'templates';
  if (tab === 'branding') return 'branding';
  if (tab === 'stock_statuses') return 'stock_statuses';
  if (tab === 'documents_signature') return 'documents_signature';
  if (tab === 'accounting') return 'accounting';
  if (tab === 'team') return 'team';
  if (
    tab === 'taxes_backup' ||
    tab === 'finance' ||
    tab === 'security' ||
    tab === 'appearance'
  ) {
    return 'taxes_backup';
  }
  return 'company';
}

function triggerCsvDownload(csvBody: string, fileName: string): void {
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const SectionInfoTooltip: React.FC<{
  text: string;
  ariaLabel?: string;
  testId?: string;
}> = ({ text, ariaLabel, testId }) => {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placement: 'top' | 'bottom' }>({
    top: 0,
    left: 0,
    placement: 'bottom',
  });

  const isOpen = hovered || pinned;

  const updatePosition = () => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const tooltipWidth = 264;
    const estimatedHeight = tooltipRef.current?.offsetHeight || 68;
    const margin = 12;
    const gap = 8;

    let left = rect.left + rect.width / 2 - 28;
    left = Math.max(margin, Math.min(left, window.innerWidth - tooltipWidth - margin));

    const spaceBelow = window.innerHeight - rect.bottom - margin;
    const placement: 'top' | 'bottom' =
      spaceBelow < estimatedHeight + gap && rect.top > estimatedHeight + gap ? 'top' : 'bottom';
    const top = placement === 'bottom' ? rect.bottom + gap : Math.max(margin, rect.top - estimatedHeight - gap);

    setCoords({ top, left, placement });
  };

  useEffect(() => {
    if (!isOpen) return;
    updatePosition();
    const rafId = window.requestAnimationFrame(updatePosition);
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (triggerRef.current && triggerRef.current.contains(e.target as Node)) return;
      setPinned(false);
      setHovered(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPinned(false);
        setHovered(false);
      }
    };
    const handleScrollOrResize = () => {
      setPinned(false);
      setHovered(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [isOpen]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-testid={testId}
        aria-label={ariaLabel || text}
        aria-expanded={isOpen}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (pinned) {
            setPinned(false);
            setHovered(false);
          } else {
            setPinned(true);
          }
        }}
        className="w-4 h-4 rounded-full inline-flex items-center justify-center shrink-0 text-[var(--muted-foreground)] hover:text-[var(--foreground)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/50 transition-colors cursor-pointer"
      >
        <Info className="w-4 h-4" />
      </button>
      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipRef}
            role="tooltip"
            style={{ top: coords.top, left: coords.left, width: 264 }}
            className="fixed z-[9999] pointer-events-none px-3 py-2 rounded-xl bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] shadow-2xl text-[11px] leading-snug font-normal whitespace-normal break-words"
          >
            {text}
          </div>,
          document.body
        )}
    </>
  );
};

export const Settings: React.FC<SettingsProps> = ({
  isOpen,
  onClose,
  userId,
  userProfile = null,
  subscriptionPlans,
  allVehiclesCount,
  activeGarageId,
  vehicles = [],
  repairs = [],
  expenses = [],
  purchases = [],
  theme,
  onThemeChange,
  systemConfig,
  onSettingsSaved,
  onPlanUpdated,
  onSubscriptionToast,
  onOpenAlignerMode,
  userEmail,
  userRole = 'user',
  isEmployee = false,
  variant = 'modal',
  activeTab: controlledActiveTab,
  onTabChange,
}) => {
  const { lang, t } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });
  const intlLocale = getIntlLocale(lang);

  useBodyScrollLock(isOpen && variant !== 'page');

  const [internalActiveTab, setInternalActiveTab] = useState<SettingsTab>('company');
  const rawActiveTab = controlledActiveTab ?? internalActiveTab;
  const displayTab = resolveDisplayTab(rawActiveTab);

  const setActiveTab = (tab: SettingsTab) => {
    if (onTabChange) {
      onTabChange(tab);
    } else {
      setInternalActiveTab(tab);
    }
  };

  const [settings, setSettings] = useState<GarageSettings>(DEFAULT_GARAGE_SETTINGS);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmClearCache, setConfirmClearCache] = useState(false);
  const [isProcessingLogo, setIsProcessingLogo] = useState(false);
  const [isSavingSignature, setIsSavingSignature] = useState(false);

  // Accounting export period state
  const [exportRange, setExportRange] = useState<AnalyticsTimeRange>('month');
  const [customExportRange, setCustomExportRange] = useState<CustomDateRange>(() => {
    const today = new Date().toISOString().slice(0, 10);
    const firstOfMonth = `${today.slice(0, 7)}-01`;
    return { startDate: firstOfMonth, endDate: today };
  });

  const [simPurchase, setSimPurchase] = useState<number>(2000);
  const [simRepairs, setSimRepairs] = useState<number>(5000);
  const [simSale, setSimSale] = useState<number>(5000);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [cerfaCalibration, setCerfaCalibration] = useState(() =>
    getCerfaTemplatesCalibration()
  );

  useEffect(() => {
    const unsub = subscribeCerfaTemplatesCalibration((cal) => {
      setCerfaCalibration(cal);
    });
    return () => unsub();
  }, []);

  const isPage = variant === 'page';
  const targetGarageId = activeGarageId || DEFAULT_GARAGE_ID;
  const hasProfileEditsRef = useRef(false);
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const [selectedBusinessId, setSelectedBusinessId] = useState<string>('');
  const [isBusinessFormExpanded, setIsBusinessFormExpanded] = useState(false);
  const [isDocumentColorsExpanded, setIsDocumentColorsExpanded] = useState(false);
  const [isBusinessMenuOpen, setIsBusinessMenuOpen] = useState(false);
  const businessMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isBusinessMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (businessMenuRef.current && !businessMenuRef.current.contains(event.target as Node)) {
        setIsBusinessMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsBusinessMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isBusinessMenuOpen]);
  const [selectedPersonalId, setSelectedPersonalId] = useState<string>('');
  const [editingPersonalDraft, setEditingPersonalDraft] = useState<SellerProfileEntry | null>(null);
  const [personalErrors, setPersonalErrors] = useState<Record<string, string>>({});
  const [isSavingPersonal, setIsSavingPersonal] = useState(false);
  const [openPersonalMenuId, setOpenPersonalMenuId] = useState<string | null>(null);
  const [confirmDeletePersonalId, setConfirmDeletePersonalId] = useState<string | null>(null);
  const personalMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openPersonalMenuId) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (personalMenuRef.current && !personalMenuRef.current.contains(event.target as Node)) {
        setOpenPersonalMenuId(null);
        setConfirmDeletePersonalId(null);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenPersonalMenuId(null);
        setConfirmDeletePersonalId(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openPersonalMenuId]);
  const [newVoStatusLabel, setNewVoStatusLabel] = useState('');
  const [voStatusError, setVoStatusError] = useState<string | null>(null);
  const [voStatusNotice, setVoStatusNotice] = useState<string | null>(null);

  // Expense templates database state (real-time account-wide Firestore + local cache)
  const [accountExpenseTemplates, setAccountExpenseTemplates] = useState<ExpenseTemplateItem[]>(
    () => getMergedLocalExpenseTemplates(lang)
  );
  const [dynamicCategories, setDynamicCategories] = useState<DynamicExpenseCategory[]>(
    DEFAULT_DYNAMIC_EXPENSE_CATEGORIES
  );
  const [newTplLabel, setNewTplLabel] = useState('');
  const [newTplCategory, setNewTplCategory] = useState('parts_labor');
  const [newTplDraft, setNewTplDraft] = useState<ExpenseTemplateDraft | null>(null);
  const [bulkTplText, setBulkTplText] = useState('');
  const [bulkTplDefaultCategory, setBulkTplDefaultCategory] = useState('parts_labor');
  const [tplFilterQuery, setTplFilterQuery] = useState('');
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [editingTplCategory, setEditingTplCategory] = useState('parts_labor');
  const [editingTplLabels, setEditingTplLabels] = useState<Record<ExpenseTemplateLang, string>>({
    ru: '',
    fr: '',
    en: '',
    hy: '',
    ka: '',
  });
  const [isSavingTpl, setIsSavingTpl] = useState(false);
  const [tplFeedback, setTplFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const bulkTplFileInputRef = useRef<HTMLInputElement | null>(null);
  const [isLookingUpSiret, setIsLookingUpSiret] = useState(false);
  const [siretLookupStatus, setSiretLookupStatus] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const siretDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const siretAbortRef = useRef<AbortController | null>(null);
  const lastAutoLookupSiretRef = useRef<string>('');

  const resetSiretLookupState = () => {
    if (siretDebounceRef.current) {
      clearTimeout(siretDebounceRef.current);
      siretDebounceRef.current = null;
    }
    if (siretAbortRef.current) {
      siretAbortRef.current.abort();
      siretAbortRef.current = null;
    }
    setIsLookingUpSiret(false);
    setSiretLookupStatus(null);
  };

  useEffect(() => {
    return () => {
      if (siretDebounceRef.current) clearTimeout(siretDebounceRef.current);
      if (siretAbortRef.current) siretAbortRef.current.abort();
    };
  }, []);

  useEffect(() => {
    const unsubTemplates = subscribeExpenseTemplates(userId, lang, (templates) => {
      setAccountExpenseTemplates(templates);
    });
    return () => unsubTemplates();
  }, [userId, lang]);

  useEffect(() => {
    const unsubCats = subscribeDynamicExpenseCategories((cats) => {
      const merged = [...cats];
      for (const reqId of ['parts_labor', 'fluids']) {
        const fallback = DEFAULT_DYNAMIC_EXPENSE_CATEGORIES.find((c) => c.id === reqId);
        if (fallback && !merged.some((c) => c.id === reqId)) {
          merged.push(fallback);
        }
      }
      merged.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
      setDynamicCategories(merged.length > 0 ? merged : DEFAULT_DYNAMIC_EXPENSE_CATEGORIES);
    });
    return () => unsubCats();
  }, []);

  useEffect(() => {
    let isCancelled = false;
    if (isOpen || isPage) {
      hasProfileEditsRef.current = false;
      const current = getGarageSettings(targetGarageId);
      const globalDefaults = getSuperAdminTaxDefaults();
      const currentProCandidate =
        current.profileType === 'particulier' ||
        current.legalStatus === 'particulier' ||
        current.taxRegime === 'none'
          ? {
              ...current,
              profileType: 'micro_entrepreneur' as const,
              legalStatus: undefined,
              taxRegime: undefined,
            }
          : {
              ...current,
              profileType: 'micro_entrepreneur' as const,
            };
      const normalizedTaxConfig = normalizeFrenchTaxConfig(currentProCandidate, globalDefaults);
      const resolvedRate =
        normalizedTaxConfig.businessTaxRegime === 'micro'
          ? roundCurrency(
              normalizedTaxConfig.socialContributionRate +
                (normalizedTaxConfig.versementLiberatoireEnabled
                  ? normalizedTaxConfig.versementLiberatoireRate
                  : 0)
            )
          : normalizedTaxConfig.businessTaxRegime === 'custom'
          ? normalizedTaxConfig.corporateTaxCustomRate
          : normalizedTaxConfig.isRateMode === 'custom'
          ? normalizedTaxConfig.corporateTaxCustomRate
          : normalizedTaxConfig.isRateMode === 'standard_25' || !normalizedTaxConfig.reducedIsEligible
          ? normalizedTaxConfig.corporateTaxRateStandard
          : normalizedTaxConfig.corporateTaxRateReduced;
      const resolvedEntityType: 'morale' | 'physique' =
        normalizedTaxConfig.legalStatus === 'micro_entreprise' ||
        normalizedTaxConfig.legalStatus === 'ei'
          ? 'physique'
          : 'morale';
      const bizList = ensureBusinessProfiles(current);
      const persList = ensurePersonalProfiles(current);
      const synced = syncSellerProfileArraysToSettings(
        {
          ...DEFAULT_GARAGE_SETTINGS,
          ...current,
          defaultCerfaTemplate: 'cerfa_15776_02',
          garageId: targetGarageId,
          theme: themeRef.current,
          profileType: 'micro_entrepreneur',
          entityType: resolvedEntityType,
          legalStatus: normalizedTaxConfig.legalStatus,
          taxRegime: normalizedTaxConfig.businessTaxRegime,
          defaultMarginPercent: current.defaultMarginPercent ?? 20,
          currency: current.currency || 'EUR',
          brandPrimaryColor: current.brandPrimaryColor || DEFAULT_BRAND_PRIMARY_COLOR,
          brandSecondaryColor: current.brandSecondaryColor || DEFAULT_BRAND_SECONDARY_COLOR,
          voDeskStatuses: normalizeVoDeskStatuses(current.voDeskStatuses, lang),
          taxRatePercent: resolvedRate,
          frenchTaxConfig: normalizedTaxConfig,
          isCalculationHistory: current.isCalculationHistory || [],
          taxAuditHistory: current.taxAuditHistory || [],
        },
        bizList,
        persList
      );
      setSettings(synced);
      const defBiz = bizList.find((b) => b.isDefault) || bizList[0];
      setSelectedBusinessId(defBiz?.id || 'biz_default');
      setEditingPersonalDraft(null);
      setPersonalErrors({});
      setErrors({});
      setStatusMessage(null);
      setNewVoStatusLabel('');
      setVoStatusError(null);
      setVoStatusNotice(null);
      setConfirmClearCache(false);

      if (userId) {
        fetchGarageSettingsFromCloud(userId, targetGarageId).then((cloudSettings) => {
          if (isCancelled || hasProfileEditsRef.current) return;
          const cloudProCandidate =
            cloudSettings.profileType === 'particulier' ||
            cloudSettings.legalStatus === 'particulier' ||
            cloudSettings.taxRegime === 'none'
              ? {
                  ...cloudSettings,
                  profileType: 'micro_entrepreneur' as const,
                  legalStatus: undefined,
                  taxRegime: undefined,
                }
              : {
                  ...cloudSettings,
                  profileType: 'micro_entrepreneur' as const,
                };
          const cloudTaxConfig = normalizeFrenchTaxConfig(cloudProCandidate, globalDefaults);
          const cloudRate =
            cloudTaxConfig.businessTaxRegime === 'micro'
              ? roundCurrency(
                  cloudTaxConfig.socialContributionRate +
                    (cloudTaxConfig.versementLiberatoireEnabled
                      ? cloudTaxConfig.versementLiberatoireRate
                      : 0)
                )
              : cloudTaxConfig.businessTaxRegime === 'custom'
              ? cloudTaxConfig.corporateTaxCustomRate
              : cloudTaxConfig.isRateMode === 'custom'
              ? cloudTaxConfig.corporateTaxCustomRate
              : cloudTaxConfig.isRateMode === 'standard_25' || !cloudTaxConfig.reducedIsEligible
              ? cloudTaxConfig.corporateTaxRateStandard
              : cloudTaxConfig.corporateTaxRateReduced;
          const cloudEntityType: 'morale' | 'physique' =
            cloudTaxConfig.legalStatus === 'micro_entreprise' ||
            cloudTaxConfig.legalStatus === 'ei'
              ? 'physique'
              : 'morale';
          const cloudBizList = ensureBusinessProfiles(cloudSettings);
          const cloudPersList = ensurePersonalProfiles(cloudSettings);
          setSettings((prev) =>
            syncSellerProfileArraysToSettings(
              {
                ...prev,
                ...cloudSettings,
                defaultCerfaTemplate: 'cerfa_15776_02',
                theme: themeRef.current,
                profileType: 'micro_entrepreneur',
                entityType: cloudEntityType,
                legalStatus: cloudTaxConfig.legalStatus,
                taxRegime: cloudTaxConfig.businessTaxRegime,
                defaultMarginPercent:
                  cloudSettings.defaultMarginPercent ?? prev.defaultMarginPercent ?? 20,
                currency: cloudSettings.currency || prev.currency || 'EUR',
                brandPrimaryColor:
                  cloudSettings.brandPrimaryColor ||
                  prev.brandPrimaryColor ||
                  DEFAULT_BRAND_PRIMARY_COLOR,
                brandSecondaryColor:
                  cloudSettings.brandSecondaryColor ||
                  prev.brandSecondaryColor ||
                  DEFAULT_BRAND_SECONDARY_COLOR,
                voDeskStatuses: normalizeVoDeskStatuses(
                  cloudSettings.voDeskStatuses ?? prev.voDeskStatuses,
                  lang
                ),
                taxRatePercent: cloudRate,
                frenchTaxConfig: cloudTaxConfig,
                isCalculationHistory:
                  cloudSettings.isCalculationHistory || prev.isCalculationHistory || [],
                taxAuditHistory: cloudSettings.taxAuditHistory || prev.taxAuditHistory || [],
              },
              cloudBizList,
              cloudPersList
            )
          );
          const defCloudBiz = cloudBizList.find((b) => b.isDefault) || cloudBizList[0];
          if (defCloudBiz?.id) setSelectedBusinessId(defCloudBiz.id);
        });
      }
    }
    return () => {
      isCancelled = true;
    };
  }, [isOpen, isPage, userId, targetGarageId]);

  const resolvedEmail = userEmail || auth.currentUser?.email || settings.email || 'user@localhost';
  const resolvedUserId = userId || auth.currentUser?.uid || 'garage_pro_dealer';
  const businessProfilesList = useMemo(
    () => ensureBusinessProfiles(settings),
    [settings]
  );
  const personalProfilesList = useMemo(
    () => ensurePersonalProfiles(settings),
    [settings]
  );
  const activeBusinessProfile = useMemo(
    () =>
      businessProfilesList.find((b) => b.id === selectedBusinessId) ||
      businessProfilesList.find((b) => b.isDefault) ||
      businessProfilesList[0] ||
      null,
    [businessProfilesList, selectedBusinessId]
  );
  const activePersonalProfile = useMemo(
    () =>
      personalProfilesList.find((p) => p.id === selectedPersonalId) ||
      personalProfilesList.find((p) => p.isDefault) ||
      personalProfilesList[0] ||
      null,
    [personalProfilesList, selectedPersonalId]
  );
  const taxConfig: FrenchTaxConfiguration = normalizeFrenchTaxConfig(settings);
  const resolvedVatPreview = calculateFrenchVat({
    salePrice: 10000,
    purchasePrice: 8000,
    vatRegime: taxConfig.vatRegime,
    vatRatePercent: taxConfig.vatRatePercent,
  });
  const activeBusinessFields: StatusProfileData = activeBusinessProfile || {
    name: settings.name || '',
    siret: settings.siret || '',
    streetNumber: settings.streetNumber || '',
    streetExtension: settings.streetExtension || '',
    streetType: settings.streetType || '',
    streetName: settings.streetName || '',
    postalCode: settings.postalCode || '',
    city: settings.city || '',
    country: settings.country || '',
    phone: settings.phone || '',
    email: settings.email || '',
    vatNumber: settings.vatNumber || '',
    iban: settings.iban || '',
    legalForm:
      settings.legalForm ||
      getLegalStatusShortLabel(taxConfig.legalStatus, taxConfig.businessTaxRegime),
    tvaMention:
      settings.tvaMention ??
      (taxConfig.businessTaxRegime === 'none' ? '' : resolvedVatPreview.legalMention),
  };

  // Live CSV journal calculations for Tab 3
  const salesJournalResult = useMemo(
    () =>
      buildSalesJournalCsv({
        vehicles,
        garageSettings: settings,
        timeRange: exportRange,
        customRange: customExportRange,
      }),
    [vehicles, settings, exportRange, customExportRange]
  );

  const expensesJournalResult = useMemo(
    () =>
      buildExpensesJournalCsv({
        vehicles,
        repairs,
        expenses,
        purchases,
        timeRange: exportRange,
        customRange: customExportRange,
      }),
    [vehicles, repairs, expenses, purchases, exportRange, customExportRange]
  );

  if (!isPage && !isOpen) return null;

  const periodLabels: Record<AnalyticsTimeRange, string> = {
    today: L("Aujourd'hui", 'Сегодня', 'Այսօր', 'დღეს'),
    week: L('Cette semaine', 'Эта неделя', 'Այս շաբաթ', 'ეს კვირა'),
    month: L('Ce mois', 'Этот месяц', 'Այս ամիս', 'ეს თვე'),
    '3months': L('3 mois', '3 месяца', '3 ամիս', '3 თვე'),
    '6months': L('6 mois', '6 месяцев', '6 ամիս', '6 თვე'),
    quarter: L('Trimestre', 'Квартал', 'Եռամսյակ', 'კვარტალი'),
    year: L('Année', 'Год', 'Տարի', 'წელი'),
    custom: L('Personnalisé', 'Произвольный период', 'Այլ ժամկետ', 'არჩევითი'),
    all: L('Tout', 'Всё время', 'Ամբողջը', 'სულ'),
  };

  const activePeriodLabel =
    exportRange === 'custom'
      ? `${customExportRange.startDate} → ${customExportRange.endDate}`
      : periodLabels[exportRange];

  const updateBusinessField = (patch: Partial<StatusProfileData>) => {
    hasProfileEditsRef.current = true;
    setSettings((prev) => {
      const currentBiz = ensureBusinessProfiles(prev);
      const currentPers = ensurePersonalProfiles(prev);
      const targetId =
        selectedBusinessId && currentBiz.some((b) => b.id === selectedBusinessId)
          ? selectedBusinessId
          : currentBiz[0]?.id || 'biz_default';
      const existing = currentBiz.find((b) => b.id === targetId);
      const upserted = upsertSellerProfileEntry(
        currentBiz,
        {
          ...(existing || activeBusinessFields),
          ...patch,
          id: targetId,
          isDefault: existing ? existing.isDefault : currentBiz.length === 0,
        },
        'micro'
      );
      return syncSellerProfileArraysToSettings(prev, upserted.list, currentPers);
    });
  };

  const runSiretLookup = async (rawSiretValue: string) => {
    const clean = cleanSiretInput(rawSiretValue);
    if (!isValidCleanSiret(clean)) {
      setSiretLookupStatus({
        type: 'error',
        text: L(
          'Saisissez 14 chiffres SIRET pour lancer la recherche automatique.',
          'Введите 14 цифр SIRET для автопоиска данных компании.',
          'Մուտքագրեք 14 նիշանոց SIRET ավտոմատ որոնման համար։',
          'შეიყვანეთ 14-ნიშნა SIRET ავტომატური ძებნისთვის.'
        ),
      });
      return;
    }

    if (siretAbortRef.current) {
      siretAbortRef.current.abort();
    }
    const controller = new AbortController();
    siretAbortRef.current = controller;

    setIsLookingUpSiret(true);
    setSiretLookupStatus(null);

    try {
      const res = await lookupFrenchCompanyBySiret(clean, { signal: controller.signal });
      if (controller.signal.aborted) return;

      if (!res.ok) {
        if (res.reason === 'not_found') {
          setSiretLookupStatus({
            type: 'warning',
            text: L(
              'SIRET introuvable dans le répertoire officiel — vous pouvez remplir les champs manuellement.',
              'SIRET не найден в официальном реестре — можно заполнить поля вручную.',
              'SIRET-ը չի գտնվել — կարող եք լրացնել դաշտերը ձեռքով։',
              'SIRET ვერ მოიძებნა — შეგიძლიათ შეავსოთ ველები ხელით.'
            ),
          });
        } else if (res.reason === 'invalid_siret') {
          setSiretLookupStatus({
            type: 'error',
            text: L(
              'Format SIRET invalide (14 chiffres attendus).',
              'Некорректный SIRET (ожидается 14 цифр).',
              'Անվավեր SIRET ձևաչափ (14 նիշ)։',
              'არასწორი SIRET ფორმატი (14 ციფრი).'
            ),
          });
        } else {
          setSiretLookupStatus({
            type: 'error',
            text: L(
              'Service INSEE momentanément indisponible — vous pouvez remplir les champs manuellement.',
              'Сервис поиска временно недоступен — можно заполнить поля вручную.',
              'Ծառայությունը ժամանակավորապես անհասանելի է — կարող եք լրացնել ձեռքով։',
              'სერვისი დროებით მიუწვდომელია — შეგიძლიათ შეავსოთ ხელით.'
            ),
          });
        }
        return;
      }

      // Apply company & address fields + VAT number, intentionally preserving phone, email, and iban
      updateBusinessField({
        ...(res.data.companyName ? { name: res.data.companyName } : {}),
        siret: res.data.siret,
        streetNumber: res.data.streetNumber,
        streetExtension: res.data.streetSuffix,
        streetType: res.data.streetType,
        streetName: res.data.streetName,
        postalCode: res.data.postalCode,
        city: res.data.city,
        country: res.data.country,
        ...(res.data.vatNumber ? { vatNumber: res.data.vatNumber } : {}),
      });

      setErrors((prev) => {
        const next = { ...prev };
        delete next.name;
        delete next.siret;
        delete next.streetNumber;
        delete next.streetName;
        delete next.postalCode;
        delete next.city;
        return next;
      });

      if (res.warning === 'company_closed') {
        setSiretLookupStatus({
          type: 'warning',
          text: L(
            'Attention : cet établissement est déclaré fermé (C). Données préremplies et modifiables.',
            'Внимание: компания числится закрытой в реестре. Данные подставлены, можно отредактировать вручную.',
            'Ուշադրություն․ ընկերությունը նշված է փակված։ Տվյալները լրացված են և խմբագրելի։',
            'ყურადღება: კომპანია დახურულად ფიქსირდება. მონაცემები შეივსო და რედაქტირებადია.'
          ),
        });
      } else {
        setSiretLookupStatus({
          type: 'success',
          text: L(
            'Entreprise trouvée — coordonnées et N° TVA préremplis (modifiables).',
            'Компания найдена — реквизиты и N° TVA подставлены (доступно ручное редактирование).',
            'Ընկերությունը գտնվեց — տվյալները և ԱԱՀ-ն լրացված են։',
            'კომპანია მოიძებნა — რეკვიზიტები და დღგ შევსებულია.'
          ),
        });
      }
    } finally {
      if (siretAbortRef.current === controller) {
        siretAbortRef.current = null;
        setIsLookingUpSiret(false);
      }
    }
  };

  const handleSiretInputChange = (nextRawValue: string) => {
    updateBusinessField({ siret: nextRawValue });

    if (siretDebounceRef.current) {
      clearTimeout(siretDebounceRef.current);
      siretDebounceRef.current = null;
    }

    const clean = cleanSiretInput(nextRawValue);
    if (clean.length < 14) {
      lastAutoLookupSiretRef.current = '';
      if (siretLookupStatus) {
        setSiretLookupStatus(null);
      }
      return;
    }

    if (isValidCleanSiret(clean) && clean !== lastAutoLookupSiretRef.current) {
      siretDebounceRef.current = setTimeout(() => {
        siretDebounceRef.current = null;
        lastAutoLookupSiretRef.current = clean;
        void runSiretLookup(clean);
      }, 400);
    }
  };

  const handleManualSiretLookup = () => {
    if (siretDebounceRef.current) {
      clearTimeout(siretDebounceRef.current);
      siretDebounceRef.current = null;
    }
    const raw = activeBusinessFields.siret || '';
    const clean = cleanSiretInput(raw);
    if (isValidCleanSiret(clean)) {
      lastAutoLookupSiretRef.current = clean;
    }
    void runSiretLookup(raw);
  };

  const handleAddBusinessProfile = () => {
    hasProfileEditsRef.current = true;
    resetSiretLookupState();
    lastAutoLookupSiretRef.current = '';
    const currentBiz = ensureBusinessProfiles(settings);
    const currentPers = ensurePersonalProfiles(settings);
    const created = upsertSellerProfileEntry(
      currentBiz,
      {
        name: L('Nouvelle entreprise', 'Новая компания', 'Նոր ընկերություն', 'ახალი კომპანია'),
        country: 'France',
        isDefault: currentBiz.length === 0,
      },
      'micro'
    );
    const next = syncSellerProfileArraysToSettings(settings, created.list, currentPers);
    setSettings(next);
    setSelectedBusinessId(created.saved.id);
    setIsBusinessMenuOpen(false);
    setIsBusinessFormExpanded(true);
    setErrors({});
  };

  const handleSetDefaultBusinessProfile = async (id: string) => {
    hasProfileEditsRef.current = true;
    const nextBiz = setDefaultSellerProfileEntry(businessProfilesList, id, 'micro');
    const next = syncSellerProfileArraysToSettings(settings, nextBiz, personalProfilesList);
    setSettings(next);
    await saveGarageSettings(next, userId, targetGarageId);
    if (onSettingsSaved) onSettingsSaved(next);
  };

  const handleDeleteBusinessProfile = async (id: string) => {
    hasProfileEditsRef.current = true;
    const nextBiz = deleteSellerProfileEntry(businessProfilesList, id, 'micro');
    const next = syncSellerProfileArraysToSettings(settings, nextBiz, personalProfilesList);
    setSettings(next);
    setSelectedBusinessId(nextBiz[0]?.id || 'biz_default');
    await saveGarageSettings(next, userId, targetGarageId);
    if (onSettingsSaved) onSettingsSaved(next);
  };

  const handleOpenNewPersonalDraft = () => {
    setPersonalErrors({});
    setEditingPersonalDraft({
      id: '',
      name: '',
      lastName: '',
      firstName: '',
      sex: 'M',
      birthDate: '',
      birthPlace: '',
      siret: '',
      streetNumber: '',
      streetExtension: '',
      streetType: '',
      streetName: '',
      postalCode: '',
      city: '',
      country: 'France',
      phone: '',
      email: '',
      isDefault: personalProfilesList.length === 0,
    });
  };

  const handleSavePersonalDraft = async () => {
    if (!editingPersonalDraft || isSavingPersonal) return;
    const vErrors = validatePersonalProfileEntry(editingPersonalDraft);
    if (Object.keys(vErrors).length > 0) {
      setPersonalErrors(vErrors);
      return;
    }
    setIsSavingPersonal(true);
    setPersonalErrors({});
    hasProfileEditsRef.current = true;
    try {
      const upserted = upsertSellerProfileEntry(
        personalProfilesList,
        {
          ...editingPersonalDraft,
          lastName: (editingPersonalDraft.lastName || '').trim().toUpperCase(),
          firstName: (editingPersonalDraft.firstName || '').trim(),
          birthDate: (editingPersonalDraft.birthDate || '').trim(),
          birthPlace: (editingPersonalDraft.birthPlace || '').trim(),
          postalCode: (editingPersonalDraft.postalCode || '').replace(/\s+/g, ''),
          city: (editingPersonalDraft.city || '').trim(),
        },
        'particulier'
      );
      const next = syncSellerProfileArraysToSettings(
        { ...settings, garageId: targetGarageId, theme },
        businessProfilesList,
        upserted.list
      );
      setSettings(next);
      setSelectedPersonalId(upserted.saved.id);
      await saveGarageSettings(next, userId, targetGarageId);
      if (onSettingsSaved) onSettingsSaved(next);
      setEditingPersonalDraft(null);
      setStatusMessage({
        type: 'success',
        text: L(
          'Profil particulier enregistré et disponible pour vos véhicules.',
          'Личный профиль продавца сохранён и доступен при выборе на автомобилях.',
          'Անհատական պրոֆիլը պահպանված է։',
          'პირადი პროფილი შენახულია.'
        ),
      });
    } finally {
      setIsSavingPersonal(false);
    }
  };

  const handleSetDefaultPersonalProfile = async (id: string) => {
    hasProfileEditsRef.current = true;
    const nextPers = setDefaultSellerProfileEntry(personalProfilesList, id, 'particulier');
    const next = syncSellerProfileArraysToSettings(
      { ...settings, garageId: targetGarageId, theme },
      businessProfilesList,
      nextPers
    );
    setSettings(next);
    await saveGarageSettings(next, userId, targetGarageId);
    if (onSettingsSaved) onSettingsSaved(next);
  };

  const handleDeletePersonalProfile = async (id: string) => {
    hasProfileEditsRef.current = true;
    const nextPers = deleteSellerProfileEntry(personalProfilesList, id, 'particulier');
    const next = syncSellerProfileArraysToSettings(
      { ...settings, garageId: targetGarageId, theme },
      businessProfilesList,
      nextPers
    );
    setSettings(next);
    setSelectedPersonalId(nextPers.find((p) => p.isDefault)?.id || nextPers[0]?.id || '');
    if (editingPersonalDraft?.id === id) setEditingPersonalDraft(null);
    await saveGarageSettings(next, userId, targetGarageId);
    if (onSettingsSaved) onSettingsSaved(next);
  };

  const updateSettingsField = (patch: Partial<GarageSettings>) => {
    hasProfileEditsRef.current = true;
    setSettings((prev) => ({
      ...prev,
      ...patch,
    }));
  };

  const persistImmediatePatch = async (
    patch: Partial<GarageSettings>,
    feedbackText?: string
  ) => {
    hasProfileEditsRef.current = true;
    const merged: GarageSettings = {
      ...settings,
      ...patch,
      garageId: targetGarageId,
      theme,
    };
    setSettings(merged);
    await saveGarageSettings(merged, userId, targetGarageId);
    if (onSettingsSaved) onSettingsSaved(merged);
    if (feedbackText) {
      setStatusMessage({ type: 'success', text: feedbackText });
    }
  };

  const updateTaxConfig = (
    patch: Partial<FrenchTaxConfiguration>,
    extraSettingsPatch?: Partial<GarageSettings>
  ) => {
    hasProfileEditsRef.current = true;
    const nextLegalStatus: LegalStatus =
      patch.legalStatus ?? extraSettingsPatch?.legalStatus ?? taxConfig.legalStatus;
    const nextBusinessRegime: TaxRegime =
      patch.businessTaxRegime ??
      extraSettingsPatch?.taxRegime ??
      (patch.legalStatus ? mapLegalStatusToTaxRegime(patch.legalStatus) : taxConfig.businessTaxRegime);

    const switchedToCorporateFromMicro =
      taxConfig.businessTaxRegime === 'micro' &&
      (nextBusinessRegime === 'sarl' ||
        nextBusinessRegime === 'sas' ||
        nextBusinessRegime === 'custom');

    const nextVatRegime: VatRegime =
      patch.vatRegime ??
      (nextBusinessRegime === 'micro' || nextBusinessRegime === 'none'
        ? 'franchise_base'
        : switchedToCorporateFromMicro && taxConfig.vatRegime === 'franchise_base'
        ? 'tva_marge'
        : taxConfig.vatRegime);
    const nextVatRatePercent =
      patch.vatRatePercent ??
      (nextVatRegime === 'franchise_base'
        ? 0
        : switchedToCorporateFromMicro && taxConfig.vatRatePercent === 0
        ? 20
        : taxConfig.vatRatePercent);

    const nextEntityType: 'morale' | 'physique' =
      nextLegalStatus === 'micro_entreprise' ||
      nextLegalStatus === 'ei' ||
      nextLegalStatus === 'particulier'
        ? 'physique'
        : 'morale';

    const nextConfig = normalizeFrenchTaxConfig({
      ...settings,
      ...extraSettingsPatch,
      profileType: nextLegalStatus === 'particulier' || nextBusinessRegime === 'none'
        ? 'particulier'
        : 'micro_entrepreneur',
      entityType: nextEntityType,
      legalStatus: nextLegalStatus,
      taxRegime: nextBusinessRegime,
      frenchTaxConfig: {
        ...taxConfig,
        ...patch,
        legalStatus: nextLegalStatus,
        businessTaxRegime: nextBusinessRegime,
        vatRegime: nextVatRegime,
        vatRatePercent: nextVatRatePercent,
        effectiveDates: {
          ...taxConfig.effectiveDates,
          ...(patch.effectiveDates || {}),
        },
      },
    });
    const syncedRate =
      nextConfig.businessTaxRegime === 'micro'
        ? roundCurrency(
            nextConfig.socialContributionRate +
              (nextConfig.versementLiberatoireEnabled ? nextConfig.versementLiberatoireRate : 0)
          )
        : nextConfig.businessTaxRegime === 'none'
        ? 0
        : nextConfig.businessTaxRegime === 'custom'
        ? nextConfig.corporateTaxCustomRate
        : nextConfig.isRateMode === 'custom'
        ? nextConfig.corporateTaxCustomRate
        : nextConfig.isRateMode === 'standard_25' || !nextConfig.reducedIsEligible
        ? nextConfig.corporateTaxRateStandard
        : nextConfig.corporateTaxRateReduced;

    const syncedVat = calculateFrenchVat({
      salePrice: 10000,
      purchasePrice: 8000,
      vatRegime: nextConfig.vatRegime,
      vatRatePercent: nextConfig.vatRatePercent,
    });
    const nextLegalForm =
      nextConfig.businessTaxRegime === 'none'
        ? ''
        : getLegalStatusShortLabel(nextConfig.legalStatus, nextConfig.businessTaxRegime);
    const nextTvaMention =
      nextConfig.businessTaxRegime === 'none' ? '' : syncedVat.legalMention;

    setSettings((prev) => ({
      ...prev,
      ...extraSettingsPatch,
      profileType:
        nextConfig.legalStatus === 'particulier' || nextConfig.businessTaxRegime === 'none'
          ? 'particulier'
          : 'micro_entrepreneur',
      entityType: nextEntityType,
      legalStatus: nextConfig.legalStatus,
      taxRegime: nextConfig.businessTaxRegime,
      taxRatePercent: syncedRate,
      legalForm: nextLegalForm,
      tvaMention: nextTvaMention,
      frenchTaxConfig: nextConfig,
    }));
  };

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const targetBizId = activeBusinessProfile?.id || 'biz_default';
    const currentTaxConfig = normalizeFrenchTaxConfig(settings);
    const activeEntityType: 'morale' | 'physique' =
      currentTaxConfig.legalStatus === 'micro_entreprise' ||
      currentTaxConfig.legalStatus === 'ei' ||
      currentTaxConfig.legalStatus === 'particulier'
        ? 'physique'
        : 'morale';
    const activeProfileSlotType =
      currentTaxConfig.legalStatus === 'particulier' ||
      currentTaxConfig.businessTaxRegime === 'none'
        ? 'particulier'
        : 'micro_entrepreneur';

    if (displayTab === 'company') {
      const validationErrors = validateGarageSettings({
        ...settings,
        ...activeBusinessFields,
        profileType: activeProfileSlotType,
        entityType: activeEntityType,
        legalStatus: currentTaxConfig.legalStatus,
        taxRegime: currentTaxConfig.businessTaxRegime,
      });
      setErrors(validationErrors);
      if (Object.keys(validationErrors).length > 0) {
        setIsBusinessFormExpanded(true);
        setStatusMessage({
          type: 'error',
          text: L(
            'Veuillez corriger les champs signalés (nom, code postal, IBAN ou e-mail).',
            'Проверьте выделенные поля (имя, индекс, IBAN или e-mail).',
            'Ստուգեք նշված դաշտերը (անուն, ինդեքս, IBAN կամ էլ․ փոստ)։',
            'შეამოწმეთ მონიშნული ველები (სახელი, ინდექსი, IBAN ან ელფოსტა).'
          ),
        });
        return;
      }
    } else if (displayTab === 'accounting') {
      if (settings.accountantEmail?.trim() && !validateEmail(settings.accountantEmail)) {
        const msg = L(
          "L'adresse e-mail de l'expert-comptable est invalide.",
          'Некорректный e-mail бухгалтера.',
          'Հաշվապահի էլ․ փոստի հասցեն սխալ է։',
          'ბუღალტრის ელფოსტა არასწორია.'
        );
        setErrors({ accountantEmail: msg });
        setStatusMessage({ type: 'error', text: msg });
        return;
      }
      setErrors({});
    } else if (displayTab === 'branding') {
      const brandErrors: Record<string, string> = {};
      if (settings.brandPrimaryColor?.trim() && !validateHexColor(settings.brandPrimaryColor)) {
        brandErrors.brandPrimaryColor = L(
          'Couleur hexadécimale invalide (ex. #294E7A).',
          'Некорректный HEX-цвет (напр. #294E7A).',
          'Անվավեր HEX գույն (#294E7A)։',
          'არასწორი HEX ფერი (#294E7A).'
        );
      }
      if (settings.brandSecondaryColor?.trim() && !validateHexColor(settings.brandSecondaryColor)) {
        brandErrors.brandSecondaryColor = L(
          'Couleur hexadécimale invalide (ex. #f0f7ff).',
          'Некорректный HEX-цвет (напр. #f0f7ff).',
          'Անվավեր HEX գույն (#f0f7ff)։',
          'არასწორი HEX ფერი (#f0f7ff).'
        );
      }
      setErrors(brandErrors);
      if (Object.keys(brandErrors).length > 0) {
        setIsDocumentColorsExpanded(true);
        setStatusMessage({
          type: 'error',
          text: Object.values(brandErrors)[0],
        });
        return;
      }
    } else {
      setErrors({});
    }

    const normalizedTax = normalizeFrenchTaxConfig({
      ...settings,
      profileType: activeProfileSlotType,
      entityType: activeEntityType,
      legalStatus: currentTaxConfig.legalStatus,
      taxRegime: currentTaxConfig.businessTaxRegime,
      frenchTaxConfig: currentTaxConfig,
    });
    const resolvedTaxRate =
      normalizedTax.businessTaxRegime === 'micro'
        ? roundCurrency(
            normalizedTax.socialContributionRate +
              (normalizedTax.versementLiberatoireEnabled
                ? normalizedTax.versementLiberatoireRate
                : 0)
          )
        : normalizedTax.businessTaxRegime === 'none'
        ? 0
        : normalizedTax.businessTaxRegime === 'custom'
        ? normalizedTax.corporateTaxCustomRate
        : normalizedTax.isRateMode === 'custom'
        ? normalizedTax.corporateTaxCustomRate
        : normalizedTax.isRateMode === 'standard_25' || !normalizedTax.reducedIsEligible
        ? normalizedTax.corporateTaxRateStandard
        : normalizedTax.corporateTaxRateReduced;

    const prevSettings = getGarageSettings(targetGarageId);
    const prevTaxConfig = normalizeFrenchTaxConfig(prevSettings);
    const taxDiffs = computeEntityFieldDiffs(
      prevTaxConfig as unknown as Record<string, unknown>,
      normalizedTax as unknown as Record<string, unknown>,
      [
        'legalStatus',
        'businessTaxRegime',
        'socialContributionRate',
        'versementLiberatoireEnabled',
        'versementLiberatoireRate',
        'microBicAbattementPercent',
        'microBicIncomeTaxRate',
        'isRateMode',
        'reducedIsEligible',
        'corporateTaxCustomRate',
        'vatRegime',
        'vatRatePercent',
      ]
    );

    const nextAuditHistory: TaxSettingsAuditEntry[] =
      taxDiffs.length > 0
        ? [
            {
              id: `tax_audit_${Date.now()}`,
              timestamp: new Date().toISOString(),
              actorEmail: resolvedEmail,
              summary: taxDiffs.map((d) => `${d.field}: ${d.oldValue} → ${d.newValue}`).join(' | '),
              changes: taxDiffs.map((d) => ({
                field: String(d.field),
                oldValue: String(d.oldValue ?? ''),
                newValue: String(d.newValue ?? ''),
              })),
            },
            ...(settings.taxAuditHistory || []),
          ].slice(0, 100)
        : settings.taxAuditHistory || [];

    const computedVatSummary = calculateFrenchVat({
      salePrice: 10000,
      purchasePrice: 8000,
      vatRegime: normalizedTax.vatRegime,
      vatRatePercent: normalizedTax.vatRatePercent,
    });
    const resolvedLegalFormLabel = getLegalStatusShortLabel(
      normalizedTax.legalStatus,
      normalizedTax.businessTaxRegime
    );
    const resolvedTvaMention =
      normalizedTax.businessTaxRegime === 'none'
        ? ''
        : computedVatSummary.legalMention;

    const cleanedBizEntry: Partial<SellerProfileEntry> = {
      ...activeBusinessFields,
      id: targetBizId,
      isDefault: activeBusinessProfile ? activeBusinessProfile.isDefault : true,
      siret: (activeBusinessFields.siret || '').trim(),
      legalForm:
        normalizedTax.businessTaxRegime === 'none'
          ? ''
          : resolvedLegalFormLabel,
      tvaMention: resolvedTvaMention,
      postalCode: (activeBusinessFields.postalCode || '').replace(/\s+/g, ''),
      country: (activeBusinessFields.country || '').trim(),
      vatNumber: (activeBusinessFields.vatNumber || '').trim().toUpperCase(),
      iban: (activeBusinessFields.iban || '').replace(/\s+/g, ' ').trim().toUpperCase(),
    };

    const upsertedBiz = upsertSellerProfileEntry(
      businessProfilesList,
      cleanedBizEntry,
      'micro'
    );

    const scopedUpdatedSettings: GarageSettings = syncSellerProfileArraysToSettings(
      {
        ...settings,
        garageId: targetGarageId,
        defaultCerfaTemplate: 'cerfa_15776_02',
        profileType: activeProfileSlotType,
        entityType: activeEntityType,
        legalStatus: normalizedTax.legalStatus,
        taxRegime: normalizedTax.businessTaxRegime,
        legalForm: resolvedLegalFormLabel,
        tvaMention: resolvedTvaMention,
        taxRatePercent: resolvedTaxRate,
        frenchTaxConfig: normalizedTax,
        taxAuditHistory: nextAuditHistory,
        publicShowroom: settings.publicShowroom,
        brandPrimaryColor: normalizeHexColor(
          settings.brandPrimaryColor,
          DEFAULT_BRAND_PRIMARY_COLOR
        ),
        brandSecondaryColor: normalizeHexColor(
          settings.brandSecondaryColor,
          DEFAULT_BRAND_SECONDARY_COLOR
        ),
        voDeskStatuses: normalizeVoDeskStatuses(settings.voDeskStatuses, lang),
        expenseTemplates: normalizeExpenseTemplates(settings.expenseTemplates),
        accountantEmail: (settings.accountantEmail || '').trim(),
        theme,
      },
      upsertedBiz.list,
      personalProfilesList
    );

    setSettings(scopedUpdatedSettings);
    await saveGarageSettings(scopedUpdatedSettings, userId, targetGarageId);

    const diffs = computeEntityFieldDiffs(
      prevSettings as unknown as Record<string, unknown>,
      scopedUpdatedSettings as unknown as Record<string, unknown>,
      [
        'name',
        'siret',
        'streetName',
        'postalCode',
        'city',
        'country',
        'vatNumber',
        'iban',
        'email',
        'accountantEmail',
        'brandPrimaryColor',
        'brandSecondaryColor',
        'legalStatus',
        'taxRegime',
        'taxRatePercent',
        'tvaMention',
        'currency',
        'hideSensitivePrices',
      ]
    );
    void logUserActivity({
      userId: resolvedUserId,
      garageId: scopedUpdatedSettings.garageId,
      actorEmail: resolvedEmail,
      action: taxDiffs.length > 0 ? 'tax_settings_updated' : 'settings_updated',
      entityType: 'settings',
      entityId: scopedUpdatedSettings.garageId || 'garage_default',
      targetLabel: scopedUpdatedSettings.name,
      details: `${diffs.length + taxDiffs.length} champ(s) modifié(s)`,
    });
    if (diffs.length > 0 || taxDiffs.length > 0) {
      void logEntityChange({
        userId: resolvedUserId,
        garageId: scopedUpdatedSettings.garageId,
        actorEmail: resolvedEmail,
        operation: 'update',
        entityType: 'settings',
        entityId: scopedUpdatedSettings.garageId || 'garage_default',
        entityLabel: scopedUpdatedSettings.name,
        changes: [...diffs, ...taxDiffs],
      });
    }
    if (onSettingsSaved) onSettingsSaved(scopedUpdatedSettings);
    if (displayTab === 'company') {
      setIsBusinessFormExpanded(false);
      setIsBusinessMenuOpen(false);
    }
    setStatusMessage({
      type: 'success',
      text: L(
        'Paramètres enregistrés et synchronisés sur vos documents.',
        'Настройки сохранены и синхронизированы с документами.',
        'Կարգավորումները պահպանված և համաժամեցված են։',
        'პარამეტრები შენახულია და სინქრონიზებულია.'
      ),
    });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsProcessingLogo(true);
    try {
      const processedUrl = await processLogoImageFile(file);
      await persistImmediatePatch(
        { logoDataUrl: processedUrl },
        L(
          'Logo enregistré et prêt pour vos factures et rapports.',
          'Логотип загружен и сохранён для ваших счетов и отчётов.',
          'Լոգոն բեռնված և պահպանված է։',
          'ლოგო ატვირთულია და შენახულია.'
        )
      );
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : L(
                'Impossible de traiter le logo.',
                'Ошибка загрузки логотипа.',
                'Լոգոյի բեռնման սխալ։',
                'ლოგოს ატვირთვის შეცდომა.'
              ),
      });
    } finally {
      setIsProcessingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  const handleRemoveLogo = async () => {
    await persistImmediatePatch(
      { logoDataUrl: '' },
      L(
        'Logo supprimé.',
        'Логотип удалён.',
        'Լոգոն հեռացված է։',
        'ლოგო წაშლილია.'
      )
    );
  };

  const handleSaveSignature = async (dataUrl: string) => {
    setIsSavingSignature(true);
    try {
      await persistImmediatePatch(
        { signatureDataUrl: dataUrl },
        L(
          'Signature enregistrée et activée sur vos factures & Cerfa.',
          'Подпись сохранена и добавлена в счета-фактуры и бланки Cerfa.',
          'Ստորագրությունը պահպանված է։',
          'ხელმოწერა შენახულია.'
        )
      );
    } finally {
      setIsSavingSignature(false);
    }
  };

  const handleRemoveSignature = async () => {
    setIsSavingSignature(true);
    try {
      await persistImmediatePatch(
        { signatureDataUrl: '' },
        L(
          'Signature supprimée.',
          'Подпись удалена.',
          'Ստորագրությունը հեռացված է։',
          'ხელმოწერა წაშლილია.'
        )
      );
    } finally {
      setIsSavingSignature(false);
    }
  };

  const handleDownloadSalesJournal = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    triggerCsvDownload(salesJournalResult.csv, `Journal_Ventes_${stamp}.csv`);
    setStatusMessage({
      type: 'success',
      text: L(
        `Journal des ventes exporté (${salesJournalResult.count} vente(s)).`,
        `Журнал продаж скачан (${salesJournalResult.count} продаж).`,
        `Վաճառքների մատյանը արտահանվեց (${salesJournalResult.count})։`,
        `გაყიდვების ჟურნალი ჩამოიტვირთა (${salesJournalResult.count}).`
      ),
    });
  };

  const handleDownloadExpensesJournal = () => {
    const stamp = new Date().toISOString().slice(0, 10);
    triggerCsvDownload(expensesJournalResult.csv, `Depenses_${stamp}.csv`);
    setStatusMessage({
      type: 'success',
      text: L(
        `Export des dépenses téléchargé (${expensesJournalResult.count} ligne(s)).`,
        `Таблица расходов скачана (${expensesJournalResult.count} записей).`,
        `Ծախսերի մատյանը արտահանվեց (${expensesJournalResult.count})։`,
        `ხარჯების ჟურნალი ჩამოიტვირთა (${expensesJournalResult.count}).`
      ),
    });
  };

  const handleSendToAccountant = () => {
    const targetEmail = (settings.accountantEmail || '').trim();
    if (!targetEmail || !validateEmail(targetEmail)) {
      const msg = L(
        "Renseignez une adresse e-mail valide pour l'expert-comptable avant d'envoyer.",
        'Укажите корректный e-mail бухгалтера перед отправкой.',
        'Նշեք հաշվապահի վավեր էլ․ փոստը։',
        'მიუთითეთ ბუღალტრის სწორი ელფოსტა.'
      );
      setErrors((prev) => ({ ...prev, accountantEmail: msg }));
      setStatusMessage({ type: 'error', text: msg });
      return;
    }

    const stamp = new Date().toISOString().slice(0, 10);
    triggerCsvDownload(salesJournalResult.csv, `Journal_Ventes_${stamp}.csv`);
    triggerCsvDownload(expensesJournalResult.csv, `Depenses_${stamp}.csv`);

    const mailtoUrl = buildAccountantMailtoUrl({
      accountantEmail: targetEmail,
      garageName: settings.name || `${settings.firstName || ''} ${settings.lastName || ''}`.trim(),
      siret: settings.siret,
      periodLabel: activePeriodLabel,
      soldCount: salesJournalResult.count,
      totalRevenue: salesJournalResult.totalRevenue,
      expensesCount: expensesJournalResult.count,
      totalExpenses: expensesJournalResult.totalAmount,
      lang,
    });

    const mailLink = document.createElement('a');
    mailLink.href = mailtoUrl;
    document.body.appendChild(mailLink);
    mailLink.click();
    document.body.removeChild(mailLink);

    setStatusMessage({
      type: 'success',
      text: L(
        `Les 2 CSV ont été téléchargés et le message pré-rempli pour ${targetEmail} est prêt.`,
        `Оба CSV-файла скачаны, открыто письмо для ${targetEmail}.`,
        `Երկու CSV ֆայլերը ներբեռնվել են, և նամակը պատրաստ է ${targetEmail}-ի համար։`,
        `ორივე CSV ჩამოტვირთულია და წერილი მზადაა (${targetEmail}).`
      ),
    });
  };

  const handlePasswordReset = async () => {
    if (!auth.currentUser?.email) {
      setStatusMessage({
        type: 'error',
        text: L(
          'La réinitialisation du mot de passe nécessite une session Firebase Email active.',
          'Сброс пароля доступен только при активной сессии Firebase Email.',
          'Գաղտնաբառի վերականգնման համար անհրաժեշտ է ակտիվ Firebase էլ․ փոստի սեսիա։',
          'პაროლის აღდგენა საჭიროებს აქტიურ Firebase Email სესიას.'
        ),
      });
      return;
    }
    try {
      await sendPasswordResetEmail(auth, auth.currentUser.email);
      setStatusMessage({
        type: 'success',
        text: L(
          `Un e-mail de réinitialisation a été envoyé à ${auth.currentUser.email}.`,
          `Письмо для сброса пароля отправлено на ${auth.currentUser.email}.`,
          `Վերականգնման նամակն ուղարկվել է ${auth.currentUser.email} հասցեին։`,
          `აღდგენის წერილი გაიგზავნა მისამართზე ${auth.currentUser.email}.`
        ),
      });
    } catch (err: unknown) {
      setStatusMessage({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : L(
                'Erreur lors de l’envoi.',
                'Ошибка отправки письма.',
                'Ուղարկման սխալ։',
                'გაგზავნის შეცდომა.'
              ),
      });
    }
  };

  const handleExportJson = () => {
    const payload = exportGarageDatabase(vehicles);
    const json = serializeBackupPayload(payload);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AutoGarage_Backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    void logUserActivity({
      userId: resolvedUserId,
      garageId: settings.garageId,
      actorEmail: resolvedEmail,
      action: 'backup_created',
      entityType: 'backup',
      targetLabel: `AutoGarage_Backup_${new Date().toISOString().split('T')[0]}.json`,
      details: `${vehicles.length} véhicules`,
    });
    setStatusMessage({
      type: 'success',
      text: L(
        'Sauvegarde JSON téléchargée avec succès.',
        'Резервная копия JSON скачана.',
        'JSON պահուստային պատճենը ներբեռնվեց։',
        'JSON სარეზერვო ასლი ჩამოიტვირთა.'
      ),
    });
  };

  const handleExportCsv = () => {
    const csv = vehiclesToCsv(vehicles);
    const stamp = new Date().toISOString().split('T')[0];
    triggerCsvDownload(csv, `AutoGarage_Vehicules_${stamp}.csv`);
    void logUserActivity({
      userId: resolvedUserId,
      garageId: settings.garageId,
      actorEmail: resolvedEmail,
      action: 'export_csv',
      targetLabel: `AutoGarage_Vehicules_${stamp}.csv`,
      details: `${vehicles.length} véhicules`,
    });
    setStatusMessage({
      type: 'success',
      text: L(
        'Export CSV des véhicules téléchargé.',
        'Таблица CSV экспортирована.',
        'Ավտոմեքենաների CSV արտահանումը ներբեռնվեց։',
        'ავტომობილების CSV ექსპორტი ჩამოიტვირთა.'
      ),
    });
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBackupPayload(text);
      await importGarageDatabase(parsed, userId);
      const refreshed = getGarageSettings(targetGarageId);
      setSettings(refreshed);
      if (refreshed.theme) onThemeChange(refreshed.theme);
      if (onSettingsSaved) onSettingsSaved(refreshed);
      setStatusMessage({
        type: 'success',
        text: L(
          `Base restaurée avec succès (${parsed.vehicles.length} véhicule(s)).`,
          `Восстановлено автомобилей: ${parsed.vehicles.length}.`,
          `Տվյալների բազան վերականգնված է (${parsed.vehicles.length} մեքենա)։`,
          `ბაზა აღდგენილია (${parsed.vehicles.length} ავტომობილი).`
        ),
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Erreur lors de l’importation.',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmClearCache = () => {
    clearLocalGarageCache();
    setSettings({ ...DEFAULT_GARAGE_SETTINGS, theme });
    setConfirmClearCache(false);
    if (onSettingsSaved) onSettingsSaved(DEFAULT_GARAGE_SETTINGS);
    setStatusMessage({
      type: 'success',
      text: L(
        'Cache local vidé et paramètres réinitialisés par défaut.',
        'Локальный кэш очищен, настройки сброшены по умолчанию.',
        'Տեղային քեշը մաքրված է, կարգավորումները վերականգնված են։',
        'ლოკალური ქეში გასუფთავდა და პარამეტრები განულდა.'
      ),
    });
  };

  const primaryTabs: {
    id: PrimarySettingsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = isEmployee
    ? []
    : [
        {
          id: 'company',
          label: L('Entreprise', 'Компания', 'Ընկերություն', 'კომպանիა'),
          icon: Building2,
        },
        {
          id: 'branding',
          label: L(
            'Marque & Documents',
            'Бренд и документы',
            'Բրենդ և փաստաթղթեր',
            'ბრენდი და დოკუმენტები'
          ),
          icon: Palette,
        },
        {
          id: 'stock_statuses',
          label: L(
            'Statuts du stock',
            'Статусы склада',
            'Պահեստի կարգավիճակներ',
            'საწყობის სტატუსები'
          ),
          icon: ListFilter,
        },
        {
          id: 'documents_signature',
          label: L(
            'Documents & Signature',
            'Документы и подпись',
            'Փաստաթղթեր և ստորագրություն',
            'დოკუმენტები და ხელმოწერა'
          ),
          icon: PenTool,
        },
        {
          id: 'templates',
          label: L(
            'Modèles de frais',
            'Шаблоны расходов',
            'Ծախսերի շաբլոններ',
            'ხარჯების შაბლონები'
          ),
          icon: ListFilter,
        },
        {
          id: 'accounting',
          label: L(
            'Comptabilité & Export',
            'Учёт и экспорт',
            'Հաշվապահություն և արտահանում',
            'ბუღალტერია და ექსპორტი'
          ),
          icon: Receipt,
        },
        {
          id: 'taxes_backup',
          label: L(
            'Taxes & Sauvegarde',
            'Налоги и бэкап',
            'Հարկեր և պահուստավորում',
            'გადასახადები და ასლი'
          ),
          icon: Coins,
        },
        {
          id: 'team' as PrimarySettingsTab,
          label: L(
            'Équipe & Accès',
            'Команда / Доступ',
            'Թիմ / Մուտք',
            'გუნდი / წვდომა'
          ),
          icon: Users,
        },
      ];

  const inputClass =
    'w-full h-9 px-3.5 py-1.5 bg-[var(--background)] border border-[var(--border)] rounded-xl text-sm text-[var(--foreground)] placeholder-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)] transition';
  const labelClass = 'block text-xs font-semibold text-[var(--secondary-foreground)] mb-1';
  const siretDigits = (activeBusinessFields.siret || '').replace(/\s+/g, '');
  const safePrimaryHex = normalizeHexColor(
    settings.brandPrimaryColor,
    DEFAULT_BRAND_PRIMARY_COLOR
  );
  const safeSecondaryHex = normalizeHexColor(
    settings.brandSecondaryColor,
    DEFAULT_BRAND_SECONDARY_COLOR
  );
  const isPrimaryLight = isLightRgb(hexToRgbTuple(safePrimaryHex, [41, 78, 122]));
  const isSecondaryLight = isLightRgb(hexToRgbTuple(safeSecondaryHex, [240, 247, 255]));
  const voDeskStatuses = useMemo(
    () => normalizeVoDeskStatuses(settings.voDeskStatuses, lang),
    [settings.voDeskStatuses, lang]
  );

  const handleToggleVoStatusVisibility = async (id: string) => {
    const nextStatuses = toggleVoDeskStatusVisibility(voDeskStatuses, id);
    setVoStatusError(null);
    setVoStatusNotice(null);
    await persistImmediatePatch({ voDeskStatuses: nextStatuses });
  };

  const handleMoveVoStatus = async (id: string, direction: 'up' | 'down') => {
    const res = moveVoDeskStatus(voDeskStatuses, id, direction);
    if (!res.moved) return;
    setVoStatusError(null);
    const noticeMsg = L(
      'Ordre mis à jour.',
      'Порядок обновлён.',
      'Հերթականությունը թարմացված է։',
      'თანმიმდევრობა განახლდა.'
    );
    setVoStatusNotice(noticeMsg);
    await persistImmediatePatch({ voDeskStatuses: res.list });
  };

  const handleAddVoStatus = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const res = addCustomVoDeskStatus(voDeskStatuses, newVoStatusLabel, lang);
    if (!res.ok) {
      if (res.errorCode === 'limit_reached') {
        setVoStatusError(
          L(
            `Limite atteinte : ${MAX_VO_DESK_STATUSES} statuts maximum par compte.`,
            `Достигнут лимит: максимум ${MAX_VO_DESK_STATUSES} статусов на аккаунт.`,
            `Սահմանաչափը սպառվել է՝ առավելագույնը ${MAX_VO_DESK_STATUSES} կարգավիճակ։`,
            `ლიმიტი ამოწურულია: მაქსიმუმ ${MAX_VO_DESK_STATUSES} სტატუსი.`
          )
        );
      } else if (res.errorCode === 'duplicate') {
        setVoStatusError(
          L(
            'Ce libellé de statut existe déjà.',
            'Статус с таким названием уже существует.',
            'Այս անվանումով կարգավիճակ արդեն կա։',
            'ასეთი სახელწოდების სტატუსი უკვე არსებობს.'
          )
        );
      } else {
        setVoStatusError(
          L(
            'Veuillez saisir un libellé de statut.',
            'Введите название нового статуса.',
            'Մուտքագրեք նոր կարգավիճակի անվանումը։',
            'შეიყვანეთ ახალი სტატუსის დასახელება.'
          )
        );
      }
      return;
    }
    setVoStatusError(null);
    setVoStatusNotice(
      L(
        `Statut « ${res.added.label} » ajouté.`,
        `Статус «${res.added.label}» добавлен.`,
        `«${res.added.label}» կարգավիճակը ավելացվեց։`,
        `სტატუსი «${res.added.label}» დაემატა.`
      )
    );
    setNewVoStatusLabel('');
    await persistImmediatePatch({ voDeskStatuses: res.list });
  };

  const handleRemoveVoStatus = async (item: VoDeskStatusItem) => {
    const res = removeCustomVoDeskStatus(voDeskStatuses, item.id, vehicles);
    if (!res.ok) {
      if (res.errorCode === 'in_use') {
        setVoStatusNotice(null);
        setVoStatusError(formatVoStatusDeleteBlockedMessage(res.vehicleCount));
      }
      return;
    }
    setVoStatusError(null);
    setVoStatusNotice(
      L(
        `Statut « ${item.label} » supprimé.`,
        `Статус «${item.label}» удалён.`,
        `«${item.label}» կարգավիճակը ջնջվեց։`,
        `სტატუსი «${item.label}» წაიშალა.`
      )
    );
    await persistImmediatePatch({ voDeskStatuses: res.list });
  };

  const expenseTemplatesList = accountExpenseTemplates;

  const filteredSettingsTemplates = useMemo(
    () =>
      filterAndLimitExpenseTemplates(
        expenseTemplatesList,
        tplFilterQuery,
        MAX_EXPENSE_TEMPLATES
      ).filtered,
    [expenseTemplatesList, tplFilterQuery]
  );

  const templateCategoryOptions = useMemo(
    () =>
      dynamicCategories.map((cat) => ({
        value: cat.id,
        label: pickLocalized(lang, {
          fr: cat.labelFr,
          ru: cat.labelRu,
          hy: cat.labelHy || cat.labelRu || cat.labelFr,
          ka: cat.labelKa || cat.labelRu || cat.labelFr,
        }),
      })),
    [dynamicCategories, lang]
  );

  const resolveTemplateCategoryLabel = (catId: string) => {
    const found = dynamicCategories.find((c) => c.id === catId);
    if (!found) return catId;
    return pickLocalized(lang, {
      fr: found.labelFr,
      ru: found.labelRu,
      hy: found.labelHy || found.labelRu || found.labelFr,
      ka: found.labelKa || found.labelRu || found.labelFr,
    });
  };

  const showTemplateErrorFeedback = (errorCode: 'empty' | 'duplicate' | 'limit_reached') => {
    if (errorCode === 'duplicate') {
      setTplFeedback({
        type: 'error',
        text: L(
          'Ce modèle existe déjà dans la base.',
          'Такой шаблон уже есть в базе.',
          'Այս շաբլոնը արդեն գոյություն ունի։',
          'ასეთი შაბლონი უკვე არსებობს.'
        ),
      });
    } else if (errorCode === 'limit_reached') {
      setTplFeedback({
        type: 'error',
        text: L(
          `Limite atteinte (${MAX_EXPENSE_TEMPLATES} modèles max).`,
          `Достигнут лимит (${MAX_EXPENSE_TEMPLATES} шаблонов).`,
          `Սահմանաչափը սպառվել է (${MAX_EXPENSE_TEMPLATES})։`,
          `ლიმიტი ამოწურულია (${MAX_EXPENSE_TEMPLATES}).`
        ),
      });
    } else {
      setTplFeedback({
        type: 'error',
        text: L(
          'Veuillez saisir un libellé de modèle.',
          'Введите название шаблона.',
          'Մուտքագրեք շաբլոնի անվանումը։',
          'შეიყვანეთ შაბლონის დასახელება.'
        ),
      });
    }
  };

  const handlePreviewNewTemplate = () => {
    if (isSavingTpl) return;
    if (!newTplLabel.trim()) {
      setNewTplDraft({
        sourceLabel: '',
        sourceLang: lang,
        category: newTplCategory,
        labels: {
          ru: '',
          fr: '',
          en: '',
          hy: '',
          ka: '',
        },
      });
      setTplFeedback(null);
      return;
    }
    const res = buildExpenseTemplateDraft(expenseTemplatesList, {
      label: newTplLabel,
      category: newTplCategory,
      lang,
    });
    if (!res.ok) {
      setNewTplDraft(null);
      showTemplateErrorFeedback(res.errorCode);
      return;
    }
    setNewTplDraft(res.draft);
    setTplFeedback(null);
  };

  const handleCancelNewTemplatePreview = () => {
    setNewTplDraft(null);
    setTplFeedback(null);
  };

  const handleApproveNewTemplate = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isSavingTpl) return;

    let draftToCommit = newTplDraft;
    if (!draftToCommit) {
      const draftRes = buildExpenseTemplateDraft(expenseTemplatesList, {
        label: newTplLabel,
        category: newTplCategory,
        lang,
      });
      if (!draftRes.ok) {
        showTemplateErrorFeedback(draftRes.errorCode);
        return;
      }
      draftToCommit = draftRes.draft;
    }

    const res = commitExpenseTemplateDraft(expenseTemplatesList, {
      labels: draftToCommit.labels,
      category: draftToCommit.category,
      sourceLang: draftToCommit.sourceLang,
      lang,
      userId,
    });
    if (!res.ok) {
      showTemplateErrorFeedback(res.errorCode);
      return;
    }

    setIsSavingTpl(true);
    try {
      await saveExpenseTemplateToDb(userId, res.added);
      const displayAdded = getTemplateDisplayLabel(res.added, lang);
      const enteredLangs = TEMPLATE_TRANSLATION_LANGS.filter((k) => res.added.labels?.[k]);
      const trSummary = enteredLangs
        .map((k) => `${k.toUpperCase()}: ${res.added.labels?.[k]}`)
        .join(' · ');
      setNewTplLabel('');
      setNewTplDraft(null);
      setTplFeedback({
        type: 'success',
        text:
          enteredLangs.length > 1
            ? L(
                `Modèle « ${displayAdded} » ajouté (${trSummary}).`,
                `Шаблон «${displayAdded}» добавлен в базу (${trSummary}).`,
                `«${displayAdded}» շաբլոնը ավելացվեց (${trSummary})։`,
                `შაბლონი «${displayAdded}» დაემატა (${trSummary}).`
              )
            : L(
                `Modèle « ${displayAdded} » ajouté dans la base.`,
                `Шаблон «${displayAdded}» добавлен в базу.`,
                `«${displayAdded}» շաբլոնը ավելացվեց։`,
                `შაბლონი «${displayAdded}» დაემატა.`
              ),
      });
    } catch {
      setTplFeedback({
        type: 'error',
        text: L(
          'Erreur lors de l’enregistrement du modèle dans Firestore.',
          'Ошибка сохранения шаблона в базу данных.',
          'Սխալ՝ շաբլոնը պահպանելիս։',
          'შეცდომა შაბლონის შენახვისას.'
        ),
      });
    } finally {
      setIsSavingTpl(false);
    }
  };

  const handleStartEditTemplate = (tpl: ExpenseTemplateItem) => {
    setEditingTplId(tpl.id);
    setEditingTplCategory(tpl.category);
    const hasAnyLabels = Boolean(
      tpl.labels && TEMPLATE_TRANSLATION_LANGS.some((k) => Boolean(tpl.labels?.[k]?.trim()))
    );
    const fallbackTargetLang: ExpenseTemplateLang = tpl.sourceLang || lang;
    setEditingTplLabels({
      ru: tpl.labels?.ru || (!hasAnyLabels && fallbackTargetLang === 'ru' ? tpl.label : ''),
      fr: tpl.labels?.fr || (!hasAnyLabels && fallbackTargetLang === 'fr' ? tpl.label : ''),
      en: tpl.labels?.en || (!hasAnyLabels && fallbackTargetLang === 'en' ? tpl.label : ''),
      hy: tpl.labels?.hy || (!hasAnyLabels && fallbackTargetLang === 'hy' ? tpl.label : ''),
      ka: tpl.labels?.ka || (!hasAnyLabels && fallbackTargetLang === 'ka' ? tpl.label : ''),
    });
    setTplFeedback(null);
  };

  const handleSaveEditedTemplate = async (tpl: ExpenseTemplateItem) => {
    if (isSavingTpl) return;
    setIsSavingTpl(true);
    try {
      await updateExpenseTemplateInDb(userId, tpl, {
        labels: editingTplLabels,
        category: editingTplCategory,
        activeLang: lang,
      });
      setEditingTplId(null);
      setTplFeedback({
        type: 'success',
        text: L(
          'Traductions et catégorie du modèle mises à jour.',
          'Переводы и категория шаблона обновлены.',
          'Շաբլոնի թարգմանությունները թարմացվել են։',
          'შაბლონის თარგმანები განახლდა.'
        ),
      });
    } catch {
      setTplFeedback({
        type: 'error',
        text: L(
          'Impossible de mettre à jour les traductions.',
          'Не удалось обновить переводы шаблона.',
          'Չհաջողվեց թարմացնել թարգմանությունները։',
          'თარგმანების განახლება ვერ მოხერხდა.'
        ),
      });
    } finally {
      setIsSavingTpl(false);
    }
  };

  const handleDeleteExpenseTemplate = async (tpl: ExpenseTemplateItem) => {
    try {
      await deleteExpenseTemplateFromDb(userId, tpl);
      if (editingTplId === tpl.id) setEditingTplId(null);
      setTplFeedback({
        type: 'success',
        text: L(
          'Modèle supprimé.',
          'Шаблон удалён.',
          'Շաբլոնը ջնջված է։',
          'შაბლონი წაშლილია.'
        ),
      });
    } catch {
      setTplFeedback({
        type: 'error',
        text: L(
          'Erreur lors de la suppression.',
          'Ошибка при удалении шаблона.',
          'Սխալ՝ ջնջելիս։',
          'წაშლის შეცდომა.'
        ),
      });
    }
  };

  const handleBulkImportTemplates = async (rawSource?: string) => {
    if (isSavingTpl) return;
    const sourceText = rawSource ?? bulkTplText;
    if (!sourceText.trim()) {
      setTplFeedback({
        type: 'error',
        text: L(
          'Collez une liste de modèles (1 par ligne) ou importez un fichier .txt / .csv.',
          'Вставьте список шаблонов (по одному на строку) или загрузите файл .txt / .csv.',
          'Տեղադրեք շաբլոնների ցանկը կամ վերբեռնեք .txt / .csv ֆայլ։',
          'ჩასვით შაბლონების სია ან ატვირთეთ .txt / .csv ფაილი.'
        ),
      });
      return;
    }
    const res = bulkAddExpenseTemplates(
      expenseTemplatesList,
      sourceText,
      bulkTplDefaultCategory,
      lang,
      userId
    );
    if (res.addedCount === 0 && res.skippedDuplicates === 0 && res.limitTruncated === 0) {
      setTplFeedback({
        type: 'error',
        text: L(
          'Aucune ligne valide détectée.',
          'Не найдено ни одной корректной строки.',
          'Վավեր տողեր չեն հայտնաբերվել։',
          'სწორი სტრიქონები ვერ მოიძებნა.'
        ),
      });
      return;
    }
    setIsSavingTpl(true);
    try {
      if (res.addedCount > 0) {
        await bulkSaveExpenseTemplatesToDb(userId, res.addedItems);
        setAccountExpenseTemplates(res.list);
        if (!rawSource) {
          setBulkTplText('');
        }
      }
      const limitSuffix =
        res.limitTruncated > 0
          ? L(
              ` (${res.limitTruncated} ignoré(s) : limite ${MAX_EXPENSE_TEMPLATES}).`,
              ` (превышен лимит ${MAX_EXPENSE_TEMPLATES}, не добавлено: ${res.limitTruncated}).`,
              ` (սահմանաչափը գերազանցված է՝ ${res.limitTruncated})։`,
              ` (ლიმიტის გადაჭარბება: ${res.limitTruncated}).`
            )
          : '';
      setTplFeedback({
        type: res.addedCount > 0 ? 'success' : 'error',
        text:
          L(
            `Import terminé : ${res.addedCount} ajouté(s) et traduits (RU/FR/EN/HY/KA), ${res.skippedDuplicates} doublon(s) ignoré(s).`,
            `Импорт завершён: добавлено и переведено на 5 языков ${res.addedCount}, пропущено дублей: ${res.skippedDuplicates}.`,
            `Ներմուծումն ավարտվեց․ ավելացվել և թարգմանվել է ${res.addedCount}, կրկնվող՝ ${res.skippedDuplicates}։`,
            `იმპორტი დასრულდა: დაემატა და ითარგმნა ${res.addedCount}, დუბლიკატი გამოტოვებულია: ${res.skippedDuplicates}.`
          ) + limitSuffix,
      });
    } catch {
      setTplFeedback({
        type: 'error',
        text: L(
          'Erreur lors de l’enregistrement de la liste dans la base.',
          'Ошибка сохранения списка шаблонов в базу данных.',
          'Սխալ՝ ցանկը պահպանելիս։',
          'შეცდომა სიის შენახვისას.'
        ),
      });
    } finally {
      setIsSavingTpl(false);
    }
  };

  const handleBulkTemplatesFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setBulkTplText(text);
      await handleBulkImportTemplates(text);
    } finally {
      if (bulkTplFileInputRef.current) bulkTplFileInputRef.current.value = '';
    }
  };

  const handleResetDefaultTemplates = async () => {
    await resetDefaultExpenseTemplatesInDb(userId);
    setEditingTplId(null);
    const defaultCount = DEFAULT_EXPENSE_TEMPLATE_IDS.size;
    setTplFeedback({
      type: 'success',
      text: L(
        `Les ${defaultCount} modèles par défaut ont été restaurés.`,
        `Восстановлены ${defaultCount} стандартных шаблонов.`,
        `Վերականգնված է ${defaultCount} ստանդարտ շաբլոն։`,
        `აღდგენილია ${defaultCount} სტანდაրտული შაბლონი.`
      ),
    });
  };

  const simPnl = calculateVehicleProfitBeforeTaxes({
    salePrice: simSale,
    purchasePrice: simPurchase,
    repairCostTotal: simRepairs,
    generalExpensesTotal: 0,
  });
  const simMicro = calculateMicroEntrepriseTaxes({
    turnover: simSale,
    config: taxConfig,
  });
  const simVat = calculateFrenchVat({
    salePrice: simSale,
    purchasePrice: simPurchase,
    vatRegime: taxConfig.vatRegime,
    vatRatePercent: taxConfig.vatRatePercent,
  });
  const simCorporateIs = calculateCorporateIS({
    annualTaxableProfit: Math.max(0, simPnl.profitBeforeTaxes),
    config: taxConfig,
  });
  const simNetAfterTaxes =
    taxConfig.businessTaxRegime === 'micro'
      ? roundCurrency(simPnl.profitBeforeTaxes - simMicro.totalSocialAndVlAmount)
      : taxConfig.businessTaxRegime === 'sarl' ||
        taxConfig.businessTaxRegime === 'sas' ||
        taxConfig.businessTaxRegime === 'custom'
      ? roundCurrency(simPnl.profitBeforeTaxes - simCorporateIs.totalIsTax)
      : simPnl.profitBeforeTaxes;
  const combinedMicroRate = roundCurrency(
    taxConfig.socialContributionRate +
      (taxConfig.versementLiberatoireEnabled ? taxConfig.versementLiberatoireRate : 0)
  );
  const activeLegalStatusLabel = getLegalStatusShortLabel(
    taxConfig.legalStatus,
    taxConfig.businessTaxRegime
  );
  const activeTaxHeaderBadge =
    taxConfig.businessTaxRegime === 'micro'
      ? `${activeLegalStatusLabel} (${combinedMicroRate}%)`
      : taxConfig.businessTaxRegime === 'none'
      ? `${activeLegalStatusLabel} (0%)`
      : `${activeLegalStatusLabel} · ${
          calculateFrenchVat({
            salePrice: simSale,
            purchasePrice: simPurchase,
            vatRegime: taxConfig.vatRegime,
            vatRatePercent: taxConfig.vatRatePercent,
          }).regimeShortLabel
        }`;

  const allSectionTabs: {
    id: PrimarySettingsTab | 'subscription';
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = isEmployee
    ? []
    : [
        ...primaryTabs,
        {
          id: 'subscription',
          label: L('Abonnement & Forfait', 'Подписка и тариф', 'Սակագին և բաժանորդագրություն', 'ტარიფი და გამოწერა'),
          icon: Crown,
        },
      ];

  const activeSectionMeta = allSectionTabs.find((item) => item.id === displayTab) || primaryTabs[0];

  const modalTabBar = (
    <div
      role="tablist"
      aria-label={L('Onglets des paramètres', 'Вкладки настроек', 'Կարգավորումների ներդիրներ', 'პარამეტრების ჩანართები')}
      data-testid="settings-tabs-bar"
      className="flex items-center gap-1.5 p-1 rounded-2xl bg-[var(--background)] border border-[var(--border)] overflow-x-auto no-scrollbar"
    >
      {primaryTabs.map((tab) => {
        const Icon = tab.icon;
        const active = displayTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            data-testid={`settings-tab-${tab.id}`}
            onClick={() => {
              setErrors({});
              setStatusMessage(null);
              setActiveTab(tab.id);
            }}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
              active
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                : 'text-[var(--secondary-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)]'
            }`}
          >
            <Icon className="w-3.5 h-3.5 shrink-0" />
            <span>{tab.label}</span>
          </button>
        );
      })}
    </div>
  );

  const mobileSectionSwitcher = !isEmployee && allSectionTabs.length > 0 && (
    <div
      data-testid="settings-mobile-section-switcher"
      className="lg:hidden pb-2 border-b border-[var(--border)]"
    >
      <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1.5">
        {L('Section des paramètres', 'Раздел настроек', 'Կարգավորումների բաժին', 'პარამეტრების განყოფილება')}
      </label>
      <ThemedSelect
        testId="settings-mobile-tab-select"
        ariaLabel={L('Section des paramètres', 'Раздел настроек', 'Կարգավորումների բաժին', 'პარამეტრების განყოფილება')}
        value={displayTab}
        onChange={(val) => {
          setErrors({});
          setStatusMessage(null);
          setActiveTab(val as SettingsTab);
        }}
        options={allSectionTabs.map((tab) => ({
          value: tab.id,
          label: tab.label,
        }))}
        triggerClassName="w-full h-10 bg-[var(--background)] border border-[var(--border)] rounded-xl px-3 text-sm font-bold text-[var(--foreground)]"
      />
    </div>
  );

  const mainContent = (
    <div className="space-y-4">
      {isPage ? (
        mobileSectionSwitcher
      ) : displayTab === 'subscription' ? (
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
          <button
            type="button"
            data-testid="settings-back-from-subscription"
            onClick={() => setActiveTab('company')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[var(--surface-muted)] text-[var(--secondary-foreground)] hover:text-[var(--foreground)] border border-[var(--border)] transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{L('Retour aux paramètres', 'Назад к настройкам', 'Վերադառնալ', 'უკან პარამეტრებში')}</span>
          </button>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--primary)]">
            <Crown className="w-3.5 h-3.5" />
            <span>{L('Abonnement & Forfait', 'Тариф и подписка', 'Սակագին', 'ტარიფი')}</span>
          </span>
        </div>
      ) : (
        modalTabBar
      )}

      {statusMessage && (
        <div
          role={statusMessage.type === 'error' ? 'alert' : 'status'}
          data-testid="settings-status-banner"
          className={`rounded-xl p-3.5 text-xs flex items-center gap-2.5 border ${
            statusMessage.type === 'success'
              ? 'bg-[var(--ag-profit-color)]/10 border-[var(--ag-profit-color)]/30 text-[var(--ag-profit-color)]'
              : 'bg-[var(--ag-expense-color)]/10 border-[var(--ag-expense-color)]/30 text-[var(--ag-expense-color)]'
          }`}
        >
          {statusMessage.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[var(--ag-profit-color)] shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-[var(--ag-expense-color)] shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* ============================================================
          TAB 1: ENTREPRISE / КОМПАНИЯ (Company Details & Banking)
      ============================================================ */}
      {displayTab === 'company' && (
        <form
          id="company-settings-form"
          data-testid="settings-panel-company"
          onSubmit={handleSaveSettings}
          {...FORM_NO_AUTOFILL_PROPS}
          className="space-y-3"
        >
          <div className="flex items-center gap-1.5">
            <h3 className="text-base font-bold text-[var(--foreground)]">
              {L(
                "Coordonnées de l'entreprise & Banque",
                'Реквизиты компании и банковский счёт',
                'Ընկերության տվյալներ և բանկային ռեկվիզիտներ',
                'კომპანიის რეკვიზიტები და საბანკო ანგარიში'
              )}
            </h3>
            <SectionInfoTooltip
              testId="settings-company-info-tooltip"
              text={L(
                'Ces informations pré-remplissent automatiquement vos factures, documents Factur-X et formulaires Cerfa 15776*02.',
                'Эти данные автоматически подставляются в счета-фактуры, Factur-X и бланки Cerfa 15776*02.',
                'Այս տվյալները ավտոմատ կիրառվում են հաշիվներում, Factur-X և Cerfa 15776*02 ձևաթղթերում։',
                'ეს მონაცემები ავტომატურად ივსება ინვოისებში, Factur-X-სა და Cerfa 15776*02 ფორმებში.'
              )}
            />
          </div>

          {/* Section 1: Business Profile(s) */}
          <div className="p-3.5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Building2 className="w-4 h-4 text-[var(--primary)] shrink-0" />
                <div className="flex items-center gap-1.5 min-w-0">
                  <h4 className="text-sm font-bold text-[var(--foreground)] leading-tight truncate">
                    {L(
                      'Profil professionnel (Micro-entreprise / Entreprise)',
                      'Профессиональный профиль (Компания / ИП)',
                      'Բիզնես պրոֆիլ (ԱՁ / Ընկերություն)',
                      'ბიზნეს პროფილი (კომპანია / ი/მ)'
                    )}
                  </h4>
                  <SectionInfoTooltip
                    testId="settings-business-profile-info-tooltip"
                    text={L(
                      'Utilisé pour les véhicules marqués « Activité pro » (SIRET, URSSAF et factures B2B/B2C).',
                      'Используется для авто с отметкой «Проф. деятельность» (SIRET, налоги URSSAF и счета).',
                      'Օգտագործվում է «Մասնագիտական» մեքենաների համար։',
                      'გამოიყენება «პროფ. საქმიანობა» ავტომობილებისთვის.'
                    )}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {businessProfilesList.length > 0 && (
                  <ThemedSelect
                    testId="settings-business-profile-select"
                    ariaLabel={L('Choisir une entreprise', 'Выбрать компанию', 'Ընտրել ընկերություն', 'აირჩიეთ კომპანია')}
                    value={activeBusinessProfile?.id || ''}
                    onChange={(val) => {
                      setErrors({});
                      resetSiretLookupState();
                      lastAutoLookupSiretRef.current = '';
                      setIsBusinessMenuOpen(false);
                      setSelectedBusinessId(val);
                    }}
                    options={businessProfilesList.map((b) => ({
                      value: b.id,
                      label: `${getSellerProfileDisplayName(b, 'micro') || L('Entreprise sans nom', 'Без названия', 'Անանուն', 'უსახელო')}${
                        b.isDefault ? L(' (par défaut)', ' (осн.)', ' (հիմն.)', ' (ძირ.)') : ''
                      }`,
                    }))}
                    triggerClassName="h-8 px-3 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)]"
                  />
                )}
                <button
                  type="button"
                  data-testid="settings-add-business-profile-btn"
                  onClick={handleAddBusinessProfile}
                  className="h-8 px-2.5 rounded-xl text-xs font-bold bg-[var(--primary)]/15 text-[var(--primary)] border border-[var(--primary)]/40 hover:bg-[var(--primary)]/25 transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{L('Ajouter', 'Добавить', 'Ավելացնել', 'დამატება')}</span>
                </button>
              </div>
            </div>

            {/* Compact Summary Card for Active Business Profile */}
            {(() => {
              const displayName =
                getSellerProfileDisplayName(activeBusinessFields, 'micro') ||
                L('Entreprise sans nom', 'Без названия', 'Անանուն ընկերություն', 'უსახელო კომპანია');
              const streetLine = [
                activeBusinessFields.streetNumber,
                activeBusinessFields.streetExtension,
                activeBusinessFields.streetType,
                activeBusinessFields.streetName,
              ]
                .filter(Boolean)
                .join(' ')
                .trim();
              const cityLine = [activeBusinessFields.postalCode, activeBusinessFields.city]
                .filter(Boolean)
                .join(' ')
                .trim();
              const fullAddress = [streetLine, cityLine].filter(Boolean).join(', ');
              const cleanSiret = (activeBusinessFields.siret || '').trim();
              const hasSummaryMeta = Boolean(cleanSiret || fullAddress);

              return (
                <div
                  data-testid="settings-business-profile-summary-card"
                  className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-[var(--background)] border border-[var(--border)]"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="text-sm font-semibold text-[var(--foreground)] truncate">
                        {displayName}
                      </span>
                      {activeBusinessProfile?.isDefault && (
                        <span
                          data-testid="settings-business-profile-default-badge"
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[var(--primary)]/12 text-[var(--primary)] border border-[var(--primary)]/25 shrink-0"
                        >
                          <Star className="w-2.5 h-2.5" />
                          <span>{L('Principal', 'Основной', 'Հիմնական', 'ძირითადი')}</span>
                        </span>
                      )}
                    </div>

                    {hasSummaryMeta ? (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[var(--muted-foreground)]">
                        {cleanSiret && (
                          <span className="font-mono tabular-nums">
                            SIRET : {cleanSiret}
                          </span>
                        )}
                        {fullAddress && (
                          <span className="inline-flex items-center gap-1 min-w-0">
                            <MapPin className="w-3 h-3 shrink-0 opacity-75" />
                            <span className="truncate">{fullAddress}</span>
                          </span>
                        )}
                      </div>
                    ) : (
                      <p className="text-[11px] italic text-[var(--muted-foreground)]">
                        {L(
                          'Coordonnées non renseignées — ouvrez « ⋮ → Modifier » pour compléter.',
                          'Реквизиты не заполнены — откройте «⋮ → Редактировать».',
                          'Տվյալները դեռ լրացված չեն։',
                          'რეკვიზიტები არ არის შევსებული.'
                        )}
                      </p>
                    )}
                  </div>

                  {/* Three-dots action menu */}
                  <div ref={businessMenuRef} className="relative shrink-0">
                    <button
                      type="button"
                      data-testid="settings-business-profile-menu-btn"
                      aria-haspopup="menu"
                      aria-expanded={isBusinessMenuOpen}
                      aria-label={L(
                        'Actions du profil',
                        'Действия с профилем',
                        'Պրոֆիլի գործողություններ',
                        'პროფილის მოქმედებები'
                      )}
                      onClick={() => setIsBusinessMenuOpen((prev) => !prev)}
                      className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--secondary-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--card)] border border-transparent hover:border-[var(--border)] transition cursor-pointer"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>

                    {isBusinessMenuOpen && (
                      <div
                        role="menu"
                        data-testid="settings-business-profile-menu"
                        className="absolute right-0 top-full mt-1 w-48 rounded-xl bg-[var(--card)] border border-[var(--border)] shadow-lg py-1 z-30"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          data-testid="settings-business-profile-edit-btn"
                          onClick={() => {
                            setIsBusinessMenuOpen(false);
                            setIsBusinessFormExpanded(true);
                          }}
                          className="w-full px-3 py-2 text-left text-xs font-medium text-[var(--foreground)] hover:bg-[var(--background)] inline-flex items-center gap-2 transition cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                          <span>{L('Modifier', 'Редактировать', 'Խմբագրել', 'რედაქტირება')}</span>
                        </button>

                        {activeBusinessProfile && !activeBusinessProfile.isDefault && (
                          <button
                            type="button"
                            role="menuitem"
                            data-testid="settings-business-profile-set-default-btn"
                            onClick={() => {
                              setIsBusinessMenuOpen(false);
                              void handleSetDefaultBusinessProfile(activeBusinessProfile.id);
                            }}
                            className="w-full px-3 py-2 text-left text-xs font-medium text-[var(--foreground)] hover:bg-[var(--background)] inline-flex items-center gap-2 transition cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                            <span>{L('Définir par défaut', 'Сделать основным', 'Դարձնել հիմնական', 'ძირითადად დაყენება')}</span>
                          </button>
                        )}

                        {activeBusinessProfile && businessProfilesList.length > 1 && (
                          <>
                            <div className="my-1 border-t border-[var(--border)]" />
                            <button
                              type="button"
                              role="menuitem"
                              data-testid="settings-business-profile-delete-btn"
                              onClick={() => {
                                setIsBusinessMenuOpen(false);
                                setIsBusinessFormExpanded(false);
                                void handleDeleteBusinessProfile(activeBusinessProfile.id);
                              }}
                              className="w-full px-3 py-2 text-left text-xs font-medium text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 inline-flex items-center gap-2 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" />
                              <span>{L('Supprimer', 'Удалить', 'Ջնջել', 'წაშლა')}</span>
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {isBusinessFormExpanded && (
              <div
                data-testid="settings-business-profile-form-fields"
                className="pt-2.5 border-t border-[var(--border)] space-y-2.5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="settings-company-name" className={labelClass}>
                  {L(
                    "Nom de l'entreprise / Garage *",
                    'Название компании / Автосалона *',
                    'Ընկերության անվանում *',
                    'კომპანიის დასახელება *'
                  )}
                </label>
                <div className="relative">
                  <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
                  <input
                    id="settings-company-name"
                    type="text"
                    {...getNoAutofillProps('settings-company-name', 'sensitive')}
                    value={activeBusinessFields.name || ''}
                    onChange={(e) => updateBusinessField({ name: e.target.value })}
                    placeholder="ex. Garage Prestige Lyon"
                    className={`${inputClass} pl-9`}
                  />
                </div>
                {errors.name && <p className="text-[11px] text-[var(--ag-expense-color)] mt-1">{errors.name}</p>}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="settings-siret" className="text-xs font-semibold text-[var(--secondary-foreground)]">
                    {L(
                      'Numéro SIRET (14 chiffres)',
                      'SIRET / Идентификатор (14 цифр)',
                      'SIRET համար (14 նիշ)',
                      'SIRET ნომერი (14 ციფრი)'
                    )}
                  </label>
                  {siretDigits.length > 0 && (
                    <span
                      className={`text-[10px] font-mono ${
                        siretDigits.length === 14 ? 'text-[var(--success)]' : 'text-[var(--primary)]'
                      }`}
                    >
                      {siretDigits.length}/14
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Hash className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
                    <input
                      id="settings-siret"
                      type="text"
                      {...getNoAutofillProps('settings-siret', 'sensitive')}
                      value={activeBusinessFields.siret || ''}
                      onChange={(e) => handleSiretInputChange(e.target.value)}
                      placeholder="ex. 123 456 789 00012"
                      className={`${inputClass} pl-9 font-mono`}
                    />
                  </div>
                  <button
                    type="button"
                    data-testid="settings-siret-lookup-btn"
                    onClick={handleManualSiretLookup}
                    disabled={isLookingUpSiret}
                    title={L(
                      'Rechercher et préremplir via API INSEE (SIRET 14 chiffres)',
                      'Найти и автозаполнить реквизиты по SIRET (INSEE)',
                      'Որոնել և լրացնել SIRET-ով',
                      'ძებნა და ავტოშევსება SIRET-ით'
                    )}
                    className="h-9 px-3 rounded-xl text-xs font-bold bg-[var(--primary)]/15 text-[var(--primary)] border border-[var(--primary)]/40 hover:bg-[var(--primary)]/25 disabled:opacity-60 transition inline-flex items-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    {isLookingUpSiret ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Search className="w-3.5 h-3.5" />
                    )}
                    <span className="hidden sm:inline">
                      {isLookingUpSiret
                        ? L('Recherche...', 'Поиск...', 'Որոնում...', 'ძებნა...')
                        : L('Remplir', 'Найти', 'Լրացնել', 'შევსება')}
                    </span>
                  </button>
                </div>
                {errors.siret && <p className="text-[11px] text-[var(--ag-expense-color)] mt-1">{errors.siret}</p>}
                {isLookingUpSiret && (
                  <p
                    data-testid="settings-siret-lookup-loading"
                    className="text-[11px] text-[var(--muted-foreground)] mt-1 flex items-center gap-1.5"
                  >
                    <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                    <span>
                      {L(
                        'Recherche des informations officielles (INSEE)...',
                        'Поиск официальных реквизитов по базе Франции...',
                        'Տվյալների որոնում...',
                        'ოფიციალური მონაცემების ძებნა...'
                      )}
                    </span>
                  </p>
                )}
                {!isLookingUpSiret && siretLookupStatus && (
                  <p
                    data-testid="settings-siret-lookup-status"
                    className={`text-[11px] mt-1 flex items-start gap-1.5 ${
                      siretLookupStatus.type === 'success'
                        ? 'text-[var(--ag-profit-color)]'
                        : siretLookupStatus.type === 'warning'
                          ? 'text-[var(--warning)]'
                          : 'text-[var(--ag-expense-color)]'
                    }`}
                  >
                    {siretLookupStatus.type === 'success' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    ) : siretLookupStatus.type === 'warning' ? (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    ) : (
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    )}
                    <span>{siretLookupStatus.text}</span>
                  </p>
                )}
              </div>
            </div>

            {/* Split Address Fields */}
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
              <div className="col-span-1">
                <label htmlFor="settings-street-num" className={labelClass}>
                  {L('N° de voie *', 'Дом № *', 'Շենք № *', 'ნომერი *')}
                </label>
                <input
                  id="settings-street-num"
                  type="text"
                  required
                  {...getNoAutofillProps('settings-street-num', 'sensitive')}
                  value={activeBusinessFields.streetNumber || ''}
                  onChange={(e) => updateBusinessField({ streetNumber: e.target.value })}
                  placeholder="ex. 24"
                  className={`${inputClass}${errors.streetNumber ? ' border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/20' : ''}`}
                />
                {errors.streetNumber && (
                  <p className="text-[11px] text-[var(--ag-expense-color)] mt-1">{errors.streetNumber}</p>
                )}
              </div>

              <div className="col-span-1">
                <label htmlFor="settings-street-ext" className={labelClass}>
                  {L('Extension', 'Корпус/лит.', 'Կցորդ', 'დამატება')}
                </label>
                <input
                  id="settings-street-ext"
                  type="text"
                  {...getNoAutofillProps('settings-street-ext', 'sensitive')}
                  value={activeBusinessFields.streetExtension || ''}
                  onChange={(e) => updateBusinessField({ streetExtension: e.target.value })}
                  placeholder="bis, ter"
                  className={inputClass}
                />
              </div>

              <div className="col-span-2 sm:col-span-1">
                <label htmlFor="settings-street-type" className={labelClass}>
                  {L('Type de voie', 'Тип улицы', 'Տեսակ', 'ქუჩის ტიპი')}
                </label>
                <ThemedSelect
                  id="settings-street-type"
                  testId="settings-street-type-select"
                  ariaLabel={L('Type de voie', 'Тип улицы', 'Տեսակ', 'ქუჩის ტიპი')}
                  value={activeBusinessFields.streetType || ''}
                  onChange={(val) => updateBusinessField({ streetType: val })}
                  options={[
                    { value: '', label: '—' },
                    ...STREET_TYPES.map((st) => ({ value: st, label: st })),
                  ]}
                  triggerClassName={inputClass}
                />
              </div>

              <div className="col-span-2 sm:col-span-3">
                <label htmlFor="settings-street-name" className={labelClass}>
                  {L('Adresse / Nom de la voie *', 'Улица / Адрес *', 'Փողոց / Հասցե *', 'ქუჩის დასახელება *')}
                </label>
                <div className="relative">
                  <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
                  <input
                    id="settings-street-name"
                    type="text"
                    required
                    {...getNoAutofillProps('settings-street-name', 'sensitive')}
                    value={activeBusinessFields.streetName || ''}
                    onChange={(e) => updateBusinessField({ streetName: e.target.value })}
                    placeholder="ex. de la République"
                    className={`${inputClass} pl-9${errors.streetName ? ' border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/20' : ''}`}
                  />
                </div>
                {errors.streetName && (
                  <p className="text-[11px] text-[var(--ag-expense-color)] mt-1">{errors.streetName}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="settings-postal-code" className={labelClass}>
                  {L('Code postal *', 'Индекс *', 'Փոստային ինդեքս *', 'საფოსტო კოდი *')}
                </label>
                <input
                  id="settings-postal-code"
                  type="text"
                  maxLength={5}
                  {...getNoAutofillProps('settings-postal-code', 'sensitive')}
                  value={activeBusinessFields.postalCode || ''}
                  onChange={(e) => updateBusinessField({ postalCode: e.target.value })}
                  placeholder="ex. 69007"
                  className={`${inputClass} font-mono`}
                />
                {errors.postalCode && <p className="text-[11px] text-[var(--ag-expense-color)] mt-1">{errors.postalCode}</p>}
              </div>

              <div>
                <label htmlFor="settings-city" className={labelClass}>
                  {L('Ville *', 'Город *', 'Քաղաք *', 'ქალაქი *')}
                </label>
                <input
                  id="settings-city"
                  type="text"
                  {...getNoAutofillProps('settings-city', 'sensitive')}
                  value={activeBusinessFields.city || ''}
                  onChange={(e) => updateBusinessField({ city: e.target.value })}
                  placeholder="ex. Lyon"
                  className={inputClass}
                />
                {errors.city && <p className="text-[11px] text-[var(--ag-expense-color)] mt-1">{errors.city}</p>}
              </div>

              <div>
                <label htmlFor="settings-country" className={labelClass}>
                  {L('Pays', 'Страна', 'Երկիր', 'ქვეყანა')}
                </label>
                <div className="relative">
                  <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
                  <input
                    id="settings-country"
                    type="text"
                    {...getNoAutofillProps('settings-country', 'sensitive')}
                    value={activeBusinessFields.country || ''}
                    onChange={(e) => updateBusinessField({ country: e.target.value })}
                    placeholder="ex. France"
                    className={`${inputClass} pl-9`}
                  />
                </div>
              </div>
            </div>

            {/* Contact Phone & Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="settings-phone" className={labelClass}>
                  {L('Téléphone', 'Телефон', 'Հեռախոս', 'ტელეფონი')}
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
                  <input
                    id="settings-phone"
                    type="tel"
                    {...getNoAutofillProps('settings-phone', 'sensitive')}
                    value={activeBusinessFields.phone || ''}
                    onChange={(e) => updateBusinessField({ phone: e.target.value })}
                    placeholder="ex. 06 12 34 56 78"
                    className={`${inputClass} pl-9`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="settings-email" className={labelClass}>
                  {L('E-mail professionnel *', 'Рабочий e-mail *', 'Աշխատանքային էլ․ փոստ *', 'სამუშაო ელფოსტა *')}
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
                  <input
                    id="settings-email"
                    type="email"
                    {...getNoAutofillProps('settings-email', 'sensitive')}
                    value={activeBusinessFields.email || ''}
                    onChange={(e) => updateBusinessField({ email: e.target.value })}
                    placeholder="ex. contact@mongarage.fr"
                    className={`${inputClass} pl-9`}
                  />
                </div>
                {errors.email && <p className="text-[11px] text-[var(--ag-expense-color)] mt-1">{errors.email}</p>}
              </div>
            </div>

            {/* VAT & Banking Details */}
            <div className="pt-2 border-t border-[var(--border)] space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--foreground)]">
                <Landmark className="w-4 h-4 text-[var(--primary)]" />
                <span>
                  {L(
                    'TVA & Coordonnées bancaires (Facturation)',
                    'НДС и банковские реквизиты (для счетов)',
                    'ԱԱՀ և բանկային տվյալներ',
                    'დღგ და საბანკო რეკვიზიტები'
                  )}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="settings-vat-number" className={labelClass}>
                    {L(
                      'N° TVA (optionnel)',
                      'НДС / N° TVA (опционально)',
                      'ԱԱՀ համար (ըստ ցանկության)',
                      'დღგ ნომერი (არასავალდებულო)'
                    )}
                  </label>
                  <div className="relative">
                    <Scale className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
                    <input
                      id="settings-vat-number"
                      type="text"
                      {...getNoAutofillProps('settings-vat-number', 'sensitive')}
                      value={activeBusinessFields.vatNumber || ''}
                      onChange={(e) => updateBusinessField({ vatNumber: e.target.value.toUpperCase() })}
                      placeholder="ex. FR12345678901"
                      className={`${inputClass} pl-9 font-mono`}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="settings-iban" className={labelClass}>
                    {L('IBAN / RIB', 'IBAN / RIB', 'IBAN / RIB', 'IBAN / RIB')}
                  </label>
                  <input
                    id="settings-iban"
                    type="text"
                    {...getNoAutofillProps('settings-iban', 'sensitive')}
                    value={activeBusinessFields.iban || ''}
                    onChange={(e) => updateBusinessField({ iban: e.target.value.toUpperCase() })}
                    placeholder="ex. FR76 3000 6000 0112 3456 7890 189"
                    className={`${inputClass} font-mono`}
                  />
                  {errors.iban && <p className="text-[11px] text-[var(--ag-expense-color)] mt-1">{errors.iban}</p>}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                data-testid="settings-collapse-company-btn"
                onClick={() => {
                  setErrors({});
                  setIsBusinessFormExpanded(false);
                }}
                className="h-8 px-3.5 rounded-xl text-xs font-semibold bg-[var(--background)] text-[var(--secondary-foreground)] border border-[var(--border)] hover:text-[var(--foreground)] transition cursor-pointer"
              >
                {L('Réduire', 'Свернуть', 'Փակել', 'ჩაკეცვა')}
              </button>
              <button
                type="submit"
                data-testid="settings-save-company-btn"
                className="h-8 px-4 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{L('Enregistrer l’entreprise', 'Сохранить компанию', 'Պահպանել ընկերությունը', 'კომპანიის შენახვა')}</span>
              </button>
            </div>
              </div>
            )}
          </div>

          {/* Section 2: Multiple Personal Profiles (Particulier) */}
          <div
            data-testid="settings-personal-profiles-section"
            className="p-3.5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <User className="w-4 h-4 text-[var(--primary)] shrink-0" />
                <div className="flex items-center gap-1.5 min-w-0">
                  <h4 className="text-sm font-bold text-[var(--foreground)] leading-tight truncate">
                    {L(
                      'Profils Particuliers',
                      'Профили частных лиц (Particulier)',
                      'Անհատ վաճառողների պրոֆիլներ',
                      'პირადი გამყიდველის პროფილები'
                    )}
                  </h4>
                  <SectionInfoTooltip
                    testId="settings-personal-profile-info-tooltip"
                    text={L(
                      'Enregistrez plusieurs personnes physiques (ex. gérant, conjoint, frère) pour les sélectionner par véhicule et pré-remplir le Cerfa sans SIRET.',
                      'Добавляйте одного или нескольких частных продавцов (владелец, брат, супруга) для выбора на конкретном авто и заполнения Cerfa без SIRET.',
                      'Ավելացրեք մեկ կամ մի քանի անհատ վաճառողների՝ մեքենաներին կցելու համար։',
                      'დაამატეთ ერთი ან მეტი კერძო გამყიდველი ავტომობილებზე ასარჩევად.'
                    )}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {personalProfilesList.length > 0 && (
                  <ThemedSelect
                    testId="settings-personal-profile-select"
                    ariaLabel={L(
                      'Choisir un profil particulier',
                      'Выбрать личный профиль',
                      'Ընտրել անհատական պրոֆիլ',
                      'აირჩიეთ პირადი პროფილი'
                    )}
                    value={activePersonalProfile?.id || ''}
                    onChange={(val) => {
                      setPersonalErrors({});
                      setOpenPersonalMenuId(null);
                      setConfirmDeletePersonalId(null);
                      setEditingPersonalDraft(null);
                      setSelectedPersonalId(val);
                    }}
                    options={personalProfilesList.map((p) => ({
                      value: p.id,
                      label: `${getSellerProfileDisplayName(p, 'particulier') || L('Profil sans nom', 'Без имени', 'Անանուն', 'უსახელო')}${
                        p.isDefault ? L(' (par défaut)', ' (осн.)', ' (հիմն.)', ' (ძირ.)') : ''
                      }`,
                    }))}
                    triggerClassName="h-8 px-3 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)]"
                  />
                )}
                <button
                  type="button"
                  data-testid="settings-add-personal-profile-btn"
                  onClick={() => {
                    setOpenPersonalMenuId(null);
                    setConfirmDeletePersonalId(null);
                    handleOpenNewPersonalDraft();
                  }}
                  className="h-8 px-2.5 rounded-xl text-xs font-bold bg-[var(--primary)]/15 text-[var(--primary)] border border-[var(--primary)]/40 hover:bg-[var(--primary)]/25 transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{L('Ajouter', 'Добавить', 'Ավելացնել', 'დამატება')}</span>
                </button>
              </div>
            </div>

            {!activePersonalProfile ? (
              <div className="px-3 py-2.5 rounded-xl bg-[var(--background)] border border-dashed border-[var(--border)] text-[11px] text-[var(--muted-foreground)]">
                {L(
                  'Aucun profil particulier enregistré pour le moment. Cliquez sur « Ajouter ».',
                  'Личные профили пока не добавлены. Нажмите «Добавить».',
                  'Անհատական պրոֆիլներ դեռ չկան։ Սեղմեք «Ավելացնել»։',
                  'პირადი პროფილები ჯერ არ არის დამატებული.'
                )}
              </div>
            ) : (
              (() => {
                const entry = activePersonalProfile;
                const fullAddress = [
                  [entry.streetNumber, entry.streetExtension, entry.streetType, entry.streetName]
                    .filter(Boolean)
                    .join(' '),
                  [entry.postalCode, entry.city, entry.country].filter(Boolean).join(' '),
                ]
                  .filter(Boolean)
                  .join(', ');
                const birthInfo = [
                  entry.birthDate ? formatFrenchDate(entry.birthDate) : '',
                  entry.birthPlace || '',
                ]
                  .filter(Boolean)
                  .join(' · ');
                const isMenuOpen = openPersonalMenuId === entry.id;
                const isConfirmingDelete = confirmDeletePersonalId === entry.id;
                return (
                  <div
                    key={entry.id}
                    data-testid={`settings-personal-profile-card-${entry.id}`}
                    className={`relative px-3 py-2.5 rounded-xl bg-[var(--background)] border border-[var(--border)] flex items-center justify-between gap-2.5 ${
                      isMenuOpen ? 'z-30' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="text-sm font-semibold text-[var(--foreground)] truncate">
                          {getSellerProfileDisplayName(entry, 'particulier') ||
                            L('Profil sans nom', 'Без имени', 'Անանուն', 'უსახელო')}
                        </span>
                        {entry.sex && (
                          <span className="px-1.5 py-0.5 rounded bg-[var(--surface-muted)] text-[10px] font-mono text-[var(--secondary-foreground)] shrink-0">
                            {entry.sex}
                          </span>
                        )}
                        {entry.isDefault && (
                          <span
                            data-testid="settings-personal-profile-default-badge"
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[var(--primary)]/12 text-[var(--primary)] border border-[var(--primary)]/25 shrink-0"
                          >
                            <Star className="w-2.5 h-2.5" />
                            <span>{L('Principal', 'Основной', 'Հիմնական', 'ძირითადი')}</span>
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[var(--muted-foreground)]">
                        {birthInfo && <span>{birthInfo}</span>}
                        {fullAddress ? (
                          <span className="inline-flex items-center gap-1 min-w-0">
                            <MapPin className="w-3 h-3 shrink-0 opacity-75" />
                            <span className="truncate">{fullAddress}</span>
                          </span>
                        ) : (
                          !birthInfo && (
                            <span className="italic">
                              {L(
                                'Adresse non renseignée',
                                'Адрес не указан',
                                'Հասցեն նշված չէ',
                                'მისამართი მითითებული არ არის'
                              )}
                            </span>
                          )
                        )}
                        {entry.phone && <span>{entry.phone}</span>}
                        {entry.email && <span>{entry.email}</span>}
                      </div>
                    </div>

                    <div
                      ref={isMenuOpen ? personalMenuRef : undefined}
                      className="relative shrink-0"
                    >
                        <button
                          type="button"
                          data-testid={`settings-personal-profile-menu-btn-${entry.id}`}
                          aria-haspopup="menu"
                          aria-expanded={isMenuOpen}
                          aria-label={L(
                            'Actions du profil',
                            'Действия с профилем',
                            'Պրոֆիլի գործողություններ',
                            'პროფილის მოქმედებები'
                          )}
                          onClick={() => {
                            if (isMenuOpen) {
                              setOpenPersonalMenuId(null);
                              setConfirmDeletePersonalId(null);
                            } else {
                              setIsBusinessMenuOpen(false);
                              setConfirmDeletePersonalId(null);
                              setOpenPersonalMenuId(entry.id);
                            }
                          }}
                          className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--secondary-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--card)] border border-transparent hover:border-[var(--border)] transition cursor-pointer"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>

                        {isMenuOpen && (
                          <div
                            role="menu"
                            data-testid={`settings-personal-profile-menu-${entry.id}`}
                            className="absolute right-0 top-full mt-1 w-48 rounded-xl bg-[var(--card)] border border-[var(--border)] shadow-lg py-1 z-40"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              data-testid={`settings-edit-personal-${entry.id}`}
                              onClick={() => {
                                setOpenPersonalMenuId(null);
                                setConfirmDeletePersonalId(null);
                                setPersonalErrors({});
                                setEditingPersonalDraft({ ...entry });
                              }}
                              className="w-full px-3 py-2 text-left text-xs font-medium text-[var(--foreground)] hover:bg-[var(--background)] inline-flex items-center gap-2 transition cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-[var(--ag-info-color)] shrink-0" />
                              <span>{L('Modifier', 'Редактировать', 'Խմբագրել', 'რედაქტირება')}</span>
                            </button>

                            {!entry.isDefault && (
                              <button
                                type="button"
                                role="menuitem"
                                data-testid={`settings-set-default-personal-${entry.id}`}
                                onClick={() => {
                                  setOpenPersonalMenuId(null);
                                  setConfirmDeletePersonalId(null);
                                  void handleSetDefaultPersonalProfile(entry.id);
                                }}
                                className="w-full px-3 py-2 text-left text-xs font-medium text-[var(--foreground)] hover:bg-[var(--background)] inline-flex items-center gap-2 transition cursor-pointer"
                              >
                                <Star className="w-3.5 h-3.5 text-[var(--ag-info-color)] shrink-0" />
                                <span>{L('Définir par défaut', 'Сделать основным', 'Դարձնել հիմնական', 'ძირითადად დაყენება')}</span>
                              </button>
                            )}

                            <div className="my-1 border-t border-[var(--border)]" />

                            {isConfirmingDelete ? (
                              <div className="px-2.5 py-1.5 space-y-1.5">
                                <div className="text-[11px] font-semibold text-[var(--foreground)]">
                                  {L('Supprimer ce profil ?', 'Удалить профиль?', 'Ջնջե՞լ պրոֆիլը', 'წაიშალოს პროფილი?')}
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    data-testid={`settings-cancel-delete-personal-${entry.id}`}
                                    onClick={() => setConfirmDeletePersonalId(null)}
                                    className="flex-1 h-7 px-2 rounded-lg text-[11px] font-medium bg-[var(--background)] text-[var(--secondary-foreground)] border border-[var(--border)] hover:text-[var(--foreground)] transition cursor-pointer"
                                  >
                                    {L('Annuler', 'Отмена', 'Չեղարկել', 'გაუქმება')}
                                  </button>
                                  <button
                                    type="button"
                                    data-testid={`settings-confirm-delete-personal-${entry.id}`}
                                    onClick={() => {
                                      setOpenPersonalMenuId(null);
                                      setConfirmDeletePersonalId(null);
                                      void handleDeletePersonalProfile(entry.id);
                                    }}
                                    className="flex-1 h-7 px-2 rounded-lg text-[11px] font-bold bg-[var(--ag-expense-color)] text-white hover:opacity-90 transition cursor-pointer"
                                  >
                                    {L('Supprimer', 'Да', 'Ջնջել', 'წაშლა')}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <button
                                type="button"
                                role="menuitem"
                                data-testid={`settings-delete-personal-${entry.id}`}
                                onClick={() => setConfirmDeletePersonalId(entry.id)}
                                className="w-full px-3 py-2 text-left text-xs font-medium text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 inline-flex items-center gap-2 transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                                <span>{L('Supprimer', 'Удалить', 'Ջնջել', 'წაშლა')}</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()
            )}

            {editingPersonalDraft && (
              <div
                data-testid="settings-personal-profile-editor"
                className="p-3.5 rounded-xl bg-[var(--background)] border border-[var(--ag-info-color)]/40 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[var(--ag-info-color)]">
                    {editingPersonalDraft.id
                      ? L('Modifier le profil particulier', 'Редактировать личный профиль', 'Խմբագրել անհատական պրոֆիլը', 'პირადი პროფილის რედაქტირება')
                      : L('Nouveau profil particulier', 'Новый личный профиль', 'Նոր անհատական պրոֆիլ', 'ახალი პირადი პროფილი')}
                  </span>
                </div>

                {Object.values(personalErrors).length > 0 && (
                  <p className="text-[11px] text-[var(--ag-expense-color)]">
                    {Object.values(personalErrors)[0]}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="personal-draft-lastname" className={labelClass}>
                      {L('Nom *', 'Фамилия (Nom) *', 'Ազգանուն *', 'გვარი *')}
                    </label>
                    <input
                      id="personal-draft-lastname"
                      data-testid="personal-draft-lastname"
                      type="text"
                      {...getNoAutofillProps('personal-draft-lastname', 'sensitive')}
                      value={editingPersonalDraft.lastName || ''}
                      onChange={(e) =>
                        setEditingPersonalDraft((prev) =>
                          prev ? { ...prev, lastName: e.target.value.toUpperCase() } : prev
                        )
                      }
                      placeholder="ex. MARTIN"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="personal-draft-firstname" className={labelClass}>
                      {L('Prénom *', 'Имя (Prénom) *', 'Անուն *', 'სახელი *')}
                    </label>
                    <input
                      id="personal-draft-firstname"
                      data-testid="personal-draft-firstname"
                      type="text"
                      {...getNoAutofillProps('personal-draft-firstname', 'sensitive')}
                      value={editingPersonalDraft.firstName || ''}
                      onChange={(e) =>
                        setEditingPersonalDraft((prev) =>
                          prev ? { ...prev, firstName: e.target.value } : prev
                        )
                      }
                      placeholder="ex. Luc"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <span className={labelClass}>{L('Sexe (M / F)', 'Пол (M / F)', 'Սեռ (M / F)', 'სქესი (M / F)')}</span>
                    <div className="grid grid-cols-2 gap-2" role="group" aria-label={L('Sexe (M / F)', 'Пол (M / F)', 'Սեռ (M / F)', 'სქესი (M / F)')}>
                      {(['M', 'F'] as const).map((sx) => (
                        <button
                          key={sx}
                          type="button"
                          data-testid={`personal-draft-sex-${sx}`}
                          aria-pressed={editingPersonalDraft.sex === sx}
                          onClick={() =>
                            setEditingPersonalDraft((prev) =>
                              prev ? { ...prev, sex: prev.sex === sx ? '' : sx } : prev
                            )
                          }
                          className={`h-9 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            editingPersonalDraft.sex === sx
                              ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] shadow-sm'
                              : 'bg-[var(--card)] text-[var(--muted-foreground)] border-[var(--border)] hover:text-[var(--foreground)]'
                          }`}
                        >
                          {sx === 'M'
                            ? `M · ${L('Homme', 'Муж.', 'Ար.', 'მამრ.')}`
                            : `F · ${L('Femme', 'Жен.', 'Իգ.', 'მდედ.')}`}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="personal-draft-birth-date" className={labelClass}>
                      {L('Date de naissance (Né(e) le)', 'Дата рождения', 'Ծննդյան ամսաթիվ', 'დაბადების თარიღი')}
                    </label>
                    <LocaleDateInput
                      id="personal-draft-birth-date"
                      testId="personal-draft-birth-date"
                      ariaLabel={L('Date de naissance', 'Дата рождения', 'Ծննդյան ամսաթիվ', 'დაბადების თარიღი')}
                      value={editingPersonalDraft.birthDate || ''}
                      onChange={(iso) =>
                        setEditingPersonalDraft((prev) =>
                          prev ? { ...prev, birthDate: iso } : prev
                        )
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="personal-draft-birth-place" className={labelClass}>
                      {L('Lieu de naissance (à)', 'Место рождения', 'Ծննդավայր', 'დაბადების ადგილი')}
                    </label>
                    <input
                      id="personal-draft-birth-place"
                      data-testid="personal-draft-birth-place"
                      type="text"
                      {...getNoAutofillProps('personal-draft-birth-place', 'sensitive')}
                      value={editingPersonalDraft.birthPlace || ''}
                      onChange={(e) =>
                        setEditingPersonalDraft((prev) =>
                          prev ? { ...prev, birthPlace: e.target.value } : prev
                        )
                      }
                      placeholder={L('ex. Lyon (69)', 'напр. Lyon (69)', 'օր.՝ Lyon (69)', 'მაგ. Lyon (69)')}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                  <div className="col-span-1">
                    <label className={labelClass}>{L('N° de voie', 'Дом №', 'Շենք №', '№')}</label>
                    <input
                      type="text"
                      data-testid="personal-draft-street-number"
                      {...getNoAutofillProps('personal-draft-street-number', 'sensitive')}
                      value={editingPersonalDraft.streetNumber || ''}
                      onChange={(e) =>
                        setEditingPersonalDraft((prev) =>
                          prev ? { ...prev, streetNumber: e.target.value } : prev
                        )
                      }
                      placeholder="15"
                      className={inputClass}
                    />
                  </div>
                  <div className="col-span-1">
                    <label className={labelClass}>{L('Type de voie', 'Тип', 'Տեսակ', 'ტიპი')}</label>
                    <ThemedSelect
                      ariaLabel={L('Type de voie', 'Тип улицы', 'Տեսակ', 'ქუჩის ტიპი')}
                      value={editingPersonalDraft.streetType || ''}
                      onChange={(val) =>
                        setEditingPersonalDraft((prev) =>
                          prev ? { ...prev, streetType: val } : prev
                        )
                      }
                      options={[
                        { value: '', label: '—' },
                        ...STREET_TYPES.map((st) => ({ value: st, label: st })),
                      ]}
                      triggerClassName={inputClass}
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-2">
                    <label className={labelClass}>{L('Nom de la voie', 'Улица', 'Փողոց', 'ქუჩა')}</label>
                    <input
                      type="text"
                      data-testid="personal-draft-street-name"
                      {...getNoAutofillProps('personal-draft-street-name', 'sensitive')}
                      value={editingPersonalDraft.streetName || ''}
                      onChange={(e) =>
                        setEditingPersonalDraft((prev) =>
                          prev ? { ...prev, streetName: e.target.value } : prev
                        )
                      }
                      placeholder="Victor Hugo"
                      className={inputClass}
                    />
                  </div>
                  <div className="col-span-1">
                    <label className={labelClass}>{L('Code postal', 'Индекс', 'Ինդեքս', 'ინდექსი')}</label>
                    <input
                      type="text"
                      maxLength={5}
                      data-testid="personal-draft-postal"
                      {...getNoAutofillProps('personal-draft-postal', 'sensitive')}
                      value={editingPersonalDraft.postalCode || ''}
                      onChange={(e) =>
                        setEditingPersonalDraft((prev) =>
                          prev ? { ...prev, postalCode: e.target.value } : prev
                        )
                      }
                      placeholder="69002"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                  <div className="col-span-1">
                    <label className={labelClass}>{L('Ville', 'Город', 'Քաղաք', 'ქალაქი')}</label>
                    <input
                      type="text"
                      data-testid="personal-draft-city"
                      {...getNoAutofillProps('personal-draft-city', 'sensitive')}
                      value={editingPersonalDraft.city || ''}
                      onChange={(e) =>
                        setEditingPersonalDraft((prev) =>
                          prev ? { ...prev, city: e.target.value } : prev
                        )
                      }
                      placeholder="Lyon"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>{L('Téléphone', 'Телефон', 'Հեռախոս', 'ტელეფონი')}</label>
                    <input
                      type="tel"
                      data-testid="personal-draft-phone"
                      {...getNoAutofillProps('personal-draft-phone', 'sensitive')}
                      value={editingPersonalDraft.phone || ''}
                      onChange={(e) =>
                        setEditingPersonalDraft((prev) =>
                          prev ? { ...prev, phone: e.target.value } : prev
                        )
                      }
                      placeholder="06 11 22 33 44"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>E-mail</label>
                    <input
                      type="email"
                      data-testid="personal-draft-email"
                      {...getNoAutofillProps('personal-draft-email', 'sensitive')}
                      value={editingPersonalDraft.email || ''}
                      onChange={(e) =>
                        setEditingPersonalDraft((prev) =>
                          prev ? { ...prev, email: e.target.value } : prev
                        )
                      }
                      placeholder="prenom@exemple.fr"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--secondary-foreground)] cursor-pointer">
                    <input
                      type="checkbox"
                      autoComplete="off"
                      checked={Boolean(editingPersonalDraft.isDefault)}
                      onChange={(e) =>
                        setEditingPersonalDraft((prev) =>
                          prev ? { ...prev, isDefault: e.target.checked } : prev
                        )
                      }
                      className="rounded border-[var(--border)] bg-[var(--card)] accent-[var(--primary)]"
                    />
                    <span>
                      {L(
                        'Définir comme profil particulier par défaut',
                        'Использовать как основной личный профиль по умолчанию',
                        'Օգտագործել որպես հիմնական անհատական պրոֆիլ',
                        'გამოყენება ძირითად პირად პროფილად'
                      )}
                    </span>
                  </label>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setPersonalErrors({});
                        setEditingPersonalDraft(null);
                      }}
                      className="h-8 px-3 rounded-xl text-xs font-semibold text-[var(--secondary-foreground)] hover:text-[var(--foreground)] border border-[var(--border)] transition cursor-pointer"
                    >
                      {L('Annuler', 'Отмена', 'Չեղարկել', 'გაუქმება')}
                    </button>
                    <button
                      type="button"
                      data-testid="personal-draft-save-btn"
                      disabled={isSavingPersonal}
                      onClick={handleSavePersonalDraft}
                      className="h-8 px-4 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{L('Enregistrer le profil', 'Сохранить профиль', 'Պահպանել պրոֆիլը', 'პროფილის შენახვა')}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </form>
      )}

      {/* ============================================================
          TAB 2: MARQUE & DOCUMENTS (Compact Logo, Colors & Preview)
      ============================================================ */}
      {displayTab === 'branding' && (
        <div data-testid="settings-panel-branding" className="space-y-3">
          <div className="flex items-center gap-1.5">
            <h3 className="text-base font-bold text-[var(--foreground)]">
              {L(
                'Marque & Documents',
                'Бренд и документы',
                'Բրենդ և փաստաթղթեր',
                'ბრենდი და დოკუმენტები'
              )}
            </h3>
            <SectionInfoTooltip
              testId="settings-branding-info-tooltip"
              text={L(
                'Logo et couleurs appliqués automatiquement à vos factures, bons de commande et documents PDF.',
                'Логотип и цвета автоматически применяются к счетам-фактурам, заказам и PDF-документам.',
                'Լոգոն և գույները ավտոմատ կիրառվում են հաշիվներում և PDF փաստաթղթերում։',
                'ლოგო და ფერები ავტომატურად გამოიყენება ინვოისებსა და PDF დოკუმენტებში.'
              )}
            />
          </div>

          <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3.5">
            {/* Compact Logo Row */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <ImagePlus className="w-4 h-4 text-[var(--primary)] shrink-0" />
                  <h4 className="text-sm font-bold text-[var(--foreground)] truncate">
                    {L("Logo de l'entreprise", 'Логотип компании', 'Ընկերության լոգո', 'კომპანიის ლოგო')}
                  </h4>
                  <SectionInfoTooltip
                    testId="settings-logo-info-tooltip"
                    text={L(
                      'Formats PNG, JPG ou WEBP — affiché en haut de vos factures et bilans PDF.',
                      'Форматы PNG, JPG или WEBP — отображается в шапке счетов-фактур и отчётов.',
                      'PNG, JPG կամ WEBP ձևաչափեր՝ հաշիվների վերնագրում։',
                      'PNG, JPG ან WEBP ფორმატები — აისახება ინვოისების თავსართში.'
                    )}
                  />
                </div>
                <input
                  ref={logoInputRef}
                  type="file"
                  autoComplete="off"
                  accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
                  data-testid="settings-logo-input"
                  onChange={handleLogoUpload}
                  className="hidden"
                />
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {settings.logoDataUrl ? (
                  <div className="h-14 px-3 rounded-xl bg-white border border-[var(--border)] flex items-center justify-center shrink-0">
                    <img
                      src={settings.logoDataUrl}
                      alt="Logo garage"
                      data-testid="settings-logo-preview"
                      className="max-h-11 max-w-[150px] object-contain"
                    />
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="h-14 px-4 rounded-xl border border-dashed border-[var(--border)] bg-[var(--background)] hover:border-[var(--primary)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition flex items-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4 text-[var(--primary)]" />
                    <span className="text-xs font-medium">
                      {L('Aucun logo', 'Нет логотипа', 'Լոգո չկա', 'ლოგო არ არის')}
                    </span>
                  </button>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    data-testid="settings-logo-upload-btn"
                    disabled={isProcessingLogo}
                    onClick={() => logoInputRef.current?.click()}
                    className="h-8 px-3 rounded-xl text-xs font-bold bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)]/80 text-[var(--foreground)] border border-[var(--border)] transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {settings.logoDataUrl ? (
                      <RefreshCw className="w-3.5 h-3.5 text-[var(--primary)]" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-[var(--primary)]" />
                    )}
                    <span>
                      {isProcessingLogo
                        ? L('Traitement...', 'Обработка...', 'Մշակում...', 'დამუშავება...')
                        : settings.logoDataUrl
                        ? L('Remplacer', 'Заменить', 'Փոխարինել', 'შეცვლა')
                        : L('Importer un logo', 'Загрузить логотип', 'Վերբեռնել լոգո', 'ლოგოს ატვირთვა')}
                    </span>
                  </button>

                  {settings.logoDataUrl && (
                    <button
                      type="button"
                      data-testid="settings-logo-remove-btn"
                      onClick={handleRemoveLogo}
                      className="h-8 px-3 rounded-xl text-xs font-semibold bg-[var(--ag-expense-color)]/10 hover:bg-[var(--ag-expense-color)]/20 text-[var(--ag-expense-color)] border border-[var(--ag-expense-color)]/30 transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{L('Supprimer', 'Удалить', 'Հեռացնել', 'წაშლა')}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="border-t border-[var(--border)]" />

            {/* Collapsible Color Presets & HEX Section */}
            <div data-testid="settings-custom-colors-block" className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Palette className="w-4 h-4 text-[var(--primary)] shrink-0" />
                  <h4 className="text-sm font-bold text-[var(--foreground)] truncate">
                    {L(
                      'Couleurs des documents',
                      'Цвета документов',
                      'Փաստաթղթերի գույներ',
                      'დოკუმენტების ფერები'
                    )}
                  </h4>
                  <SectionInfoTooltip
                    testId="settings-colors-info-tooltip"
                    text={L(
                      'Choisissez un préréglage ou saisissez un code HEX (#RRGGBB). L’aperçu se met à jour en direct.',
                      'Выберите готовый пресет или введите HEX-код (#RRGGBB). Предпросмотр обновляется сразу.',
                      'Ընտրեք պատրաստի տարբերակ կամ մուտքագրեք HEX կոդ (#RRGGBB)։',
                      'აირჩიეთ პრესეტი ან შეიყვანეთ HEX კოდი (#RRGGBB).'
                    )}
                  />
                </div>

                <button
                  type="button"
                  data-testid="settings-colors-collapse-btn"
                  aria-expanded={isDocumentColorsExpanded}
                  onClick={() => setIsDocumentColorsExpanded((prev) => !prev)}
                  className="h-7 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--surface-muted)] text-[11px] font-semibold text-[var(--foreground)] inline-flex items-center gap-2 transition cursor-pointer shrink-0"
                >
                  <span className="inline-flex items-center gap-1" aria-hidden="true">
                    <span
                      className="w-3 h-3 rounded-full border border-[var(--border)]"
                      style={{ backgroundColor: safePrimaryHex }}
                    />
                    <span
                      className="w-3 h-3 rounded-full border border-[var(--border)]"
                      style={{ backgroundColor: safeSecondaryHex }}
                    />
                  </span>
                  <span className="hidden sm:inline">
                    {isDocumentColorsExpanded
                      ? L('Réduire', 'Свернуть', 'Փակել', 'ჩაკეცვა')
                      : L('Personnaliser', 'Настроить', 'Կարգավորել', 'მორგება')}
                  </span>
                  {isDocumentColorsExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5 text-[var(--muted-foreground)]" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5 text-[var(--muted-foreground)]" />
                  )}
                </button>
              </div>

              {isDocumentColorsExpanded && (
                <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-3">
                  {/* Curated Presets */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {DOCUMENT_COLOR_PRESETS.map((preset) => {
                        const isActive =
                          safePrimaryHex.toLowerCase() === preset.primary.toLowerCase() &&
                          safeSecondaryHex.toLowerCase() === preset.secondary.toLowerCase();
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            data-testid={`settings-doc-preset-${preset.id}`}
                            onClick={() => {
                              setErrors((prev) => {
                                const next = { ...prev };
                                delete next.brandPrimaryColor;
                                delete next.brandSecondaryColor;
                                return next;
                              });
                              void persistImmediatePatch({
                                brandPrimaryColor: preset.primary,
                                brandSecondaryColor: preset.secondary,
                              });
                            }}
                            className={`h-7 px-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                              isActive
                                ? 'border-[var(--primary)] bg-[var(--surface-muted)] text-[var(--foreground)]'
                                : 'border-[var(--border)] bg-[var(--card)] text-[var(--secondary-foreground)] hover:text-[var(--foreground)]'
                            }`}
                          >
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                              style={{ backgroundColor: preset.primary }}
                            />
                            <span>{preset.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      data-testid="settings-brand-reset-btn"
                      onClick={() =>
                        void persistImmediatePatch({
                          brandPrimaryColor: DEFAULT_BRAND_PRIMARY_COLOR,
                          brandSecondaryColor: DEFAULT_BRAND_SECONDARY_COLOR,
                        })
                      }
                      className="text-[11px] font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition cursor-pointer"
                    >
                      {L('Réinitialiser', 'Сбросить', 'Վերականգնել', 'განულება')}
                    </button>
                  </div>

                  {/* HEX Pickers */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="settings-brand-primary-hex" className={labelClass}>
                        {L('Couleur principale', 'Основной цвет', 'Հիմնական գույն', 'ძირითადი ფერი')}
                      </label>
                      <div className="flex items-center gap-2">
                        <div
                          className="w-8 h-9 rounded-xl border border-[var(--border)] shrink-0 shadow-inner"
                          style={{ backgroundColor: safePrimaryHex }}
                          aria-hidden="true"
                        />
                        <input
                          type="color"
                          autoComplete="off"
                          aria-label={L('Sélecteur couleur principale', 'Выбор основного цвета', 'Հիմնական գույնի ընտրիչ', 'ძირითადი ფერის არჩევა')}
                          data-testid="settings-brand-primary-color"
                          value={safePrimaryHex}
                          onChange={(e) => {
                            const val = e.target.value;
                            setErrors((prev) => {
                              const next = { ...prev };
                              delete next.brandPrimaryColor;
                              return next;
                            });
                            void persistImmediatePatch({ brandPrimaryColor: val });
                          }}
                          className="w-10 h-9 rounded-xl bg-[var(--card)] border border-[var(--border)] p-1 cursor-pointer shrink-0"
                        />
                        <input
                          id="settings-brand-primary-hex"
                          data-testid="settings-brand-primary-hex"
                          type="text"
                          {...getNoAutofillProps('settings-brand-primary-hex', 'standard')}
                          value={settings.brandPrimaryColor || DEFAULT_BRAND_PRIMARY_COLOR}
                          onChange={(e) => {
                            const val = e.target.value;
                            setErrors((prev) => {
                              const next = { ...prev };
                              delete next.brandPrimaryColor;
                              return next;
                            });
                            updateSettingsField({ brandPrimaryColor: val });
                          }}
                          onBlur={(e) => {
                            if (validateHexColor(e.target.value)) {
                              void persistImmediatePatch({
                                brandPrimaryColor: normalizeHexColor(
                                  e.target.value,
                                  DEFAULT_BRAND_PRIMARY_COLOR
                                ),
                              });
                            }
                          }}
                          placeholder={DEFAULT_BRAND_PRIMARY_COLOR}
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                      {errors.brandPrimaryColor && (
                        <p className="text-[11px] text-[var(--ag-expense-color)] mt-1">{errors.brandPrimaryColor}</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="settings-brand-secondary-hex" className={labelClass}>
                        {L('Couleur secondaire', 'Вторичный цвет', 'Երկրորդային գույն', 'მეორადი ფერი')}
                      </label>
                      <div className="flex items-center gap-2">
                        <div
                          className="w-8 h-9 rounded-xl border border-[var(--border)] shrink-0 shadow-inner"
                          style={{ backgroundColor: safeSecondaryHex }}
                          aria-hidden="true"
                        />
                        <input
                          type="color"
                          autoComplete="off"
                          aria-label={L('Sélecteur couleur secondaire', 'Выбор вторичного цвета', 'Երկրորդային գույնի ընտրիչ', 'მეორადი ფერის არჩევა')}
                          data-testid="settings-brand-secondary-color"
                          value={safeSecondaryHex}
                          onChange={(e) => {
                            const val = e.target.value;
                            setErrors((prev) => {
                              const next = { ...prev };
                              delete next.brandSecondaryColor;
                              return next;
                            });
                            void persistImmediatePatch({ brandSecondaryColor: val });
                          }}
                          className="w-10 h-9 rounded-xl bg-[var(--card)] border border-[var(--border)] p-1 cursor-pointer shrink-0"
                        />
                        <input
                          id="settings-brand-secondary-hex"
                          data-testid="settings-brand-secondary-hex"
                          type="text"
                          {...getNoAutofillProps('settings-brand-secondary-hex', 'standard')}
                          value={settings.brandSecondaryColor || DEFAULT_BRAND_SECONDARY_COLOR}
                          onChange={(e) => {
                            const val = e.target.value;
                            setErrors((prev) => {
                              const next = { ...prev };
                              delete next.brandSecondaryColor;
                              return next;
                            });
                            updateSettingsField({ brandSecondaryColor: val });
                          }}
                          onBlur={(e) => {
                            if (validateHexColor(e.target.value)) {
                              void persistImmediatePatch({
                                brandSecondaryColor: normalizeHexColor(
                                  e.target.value,
                                  DEFAULT_BRAND_SECONDARY_COLOR
                                ),
                              });
                            }
                          }}
                          placeholder={DEFAULT_BRAND_SECONDARY_COLOR}
                          className={`${inputClass} font-mono`}
                        />
                      </div>
                      {errors.brandSecondaryColor && (
                        <p className="text-[11px] text-[var(--ag-expense-color)] mt-1">{errors.brandSecondaryColor}</p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Live Compact Document Preview */}
            <div
              data-testid="settings-brand-preview"
              className="rounded-xl overflow-hidden border border-[var(--border)] bg-white"
            >
              <div
                style={{
                  backgroundColor: safePrimaryHex,
                  color: isPrimaryLight ? '#0F172A' : '#FFFFFF',
                }}
                className="px-3.5 py-2.5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <span
                    style={{
                      color: isPrimaryLight ? '#334155' : 'rgba(255, 255, 255, 0.78)',
                    }}
                    className="block text-[9px] uppercase tracking-wider font-bold"
                  >
                    {L(
                      'Aperçu facture / bon de commande',
                      'Предпросмотр счёта / заказа',
                      'Հաշվի նախադիտում',
                      'ინვოისის წინასწარი ნახვა'
                    )}
                  </span>
                  <span
                    style={{
                      color: isPrimaryLight ? '#0F172A' : '#FFFFFF',
                    }}
                    className="block text-sm font-extrabold truncate"
                  >
                    {settings.name?.trim() || 'AutoGarage Manager'}
                  </span>
                </div>
                {settings.logoDataUrl && (
                  <img
                    src={settings.logoDataUrl}
                    alt="Aperçu logo"
                    className="h-8 w-auto max-w-[100px] object-contain bg-white/95 rounded px-1.5 py-0.5"
                  />
                )}
              </div>
              <div
                style={{
                  backgroundColor: safeSecondaryHex,
                  color: isSecondaryLight ? '#1E293B' : '#FFFFFF',
                }}
                className={`px-3.5 py-2 flex items-center justify-between gap-3 text-[11px] border-t ${
                  isSecondaryLight ? 'border-slate-200' : 'border-white/15'
                }`}
              >
                <span className="font-semibold truncate">
                  {L(
                    'Client & véhicule',
                    'Клиент и автомобиль',
                    'Հաճախորդ և մեքենա',
                    'კლიენტი და ავტომობილი'
                  )}
                </span>
                <span
                  style={{
                    backgroundColor: safePrimaryHex,
                    color: isPrimaryLight ? '#0F172A' : '#FFFFFF',
                  }}
                  className="px-2 py-0.5 rounded text-[10px] font-bold shrink-0"
                >
                  {safePrimaryHex.toUpperCase()} / {safeSecondaryHex.toUpperCase()}
                </span>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                data-testid="settings-save-branding-btn"
                onClick={() => handleSaveSettings()}
                className="h-8 px-4 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{L('Enregistrer', 'Сохранить', 'Պահպանել', 'შენახვა')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          TAB: STATUTS DU STOCK / СТАТУСЫ СКЛАДА
      ============================================================ */}
      {displayTab === 'stock_statuses' && (
        <div data-testid="settings-panel-stock-statuses" className="space-y-3">
          <div className="flex items-center gap-1.5">
            <h3 className="text-base font-bold text-[var(--foreground)]">
              {L(
                'Statuts du stock',
                'Статусы склада',
                'Պահեստի կարգավիճակներ',
                'საწყობის სტატუსები'
              )}
            </h3>
            <SectionInfoTooltip
              testId="settings-stock-statuses-info-tooltip"
              text={L(
                'Personnalisez les onglets du tableau de bord (visibilité, ordre, ajout). Les statuts fixes ne peuvent pas être supprimés. Limite : 10 statuts.',
                'Настройте вкладки на рабочем столе (видимость, порядок, добавление). Фиксированные статусы удалить нельзя. Лимит: 10 статусов.',
                'Կարգավորեք վահանակի ներդիրները։ Հաստատուն կարգավիճակները հնարավոր չէ ջնջել։ Սահմանաչափ՝ 10։',
                'მოარგეთ დაფის ჩანართები. ფიქსირებული სტატუსების წაშლა შეუძლებელია. ლიმიტი: 10 სტატუსი.'
              )}
            />
          </div>

          <div
            data-testid="settings-vo-statuses-block"
            className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-4"
          >
            {voStatusError && (
              <div
                role="alert"
                data-testid="vo-statuses-error"
                className="rounded-xl px-3.5 py-2.5 text-xs font-semibold bg-[var(--ag-expense-color)]/15 border border-[var(--ag-expense-color)]/45 text-[var(--ag-expense-color)] flex items-center gap-2 shadow-sm"
              >
                <AlertCircle className="w-4 h-4 text-[var(--ag-expense-color)] shrink-0" />
                <span>{voStatusError}</span>
              </div>
            )}

            {voStatusNotice && (
              <div
                role="status"
                data-testid="vo-statuses-notice"
                className="rounded-xl px-3 py-2 text-xs bg-[var(--ag-profit-color)]/10 border border-[var(--ag-profit-color)]/30 text-[var(--ag-profit-color)] flex items-center gap-2"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--ag-profit-color)] shrink-0" />
                <span>{voStatusNotice}</span>
              </div>
            )}

            <div className="rounded-xl border border-[var(--border)] bg-[var(--background)] overflow-x-auto">
              <table data-testid="vo-statuses-table" className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[10px] uppercase tracking-wider text-[var(--muted-foreground)] bg-[var(--surface-muted)]">
                    <th className="py-2.5 px-3 font-bold w-10">#</th>
                    <th className="py-2.5 px-3 font-bold">
                      {L('LIBELLÉ', 'НАЗВАНИЕ', 'ԱՆՎԱՆՈՒՄ', 'დასახელება')}
                    </th>
                    <th className="py-2.5 px-3 font-bold text-center w-24">
                      {L('VISIBLE', 'ВИДИМОСТЬ', 'ՏԵՍԱՆԵԼԻ', 'ხილული')}
                    </th>
                    <th className="py-2.5 px-3 font-bold text-center w-24">
                      {L('TYPE', 'ТИП', 'ՏԵՍԱԿ', 'ტიპი')}
                    </th>
                    <th className="py-2.5 px-3 font-bold text-right w-32">
                      {L('ACTIONS', 'ДЕЙСТВИЯ', 'ԳՈՐԾՈՂՈՒԹՅՈՒՆՆԵՐ', 'მოქმედებები')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {voDeskStatuses.map((item, idx) => {
                    const displayLabel = resolveVoStatusDisplayLabel(item, lang, (k) => t(k));
                    const isFixed = item.type === 'fixe';
                    return (
                      <tr
                        key={item.id}
                        data-testid={`vo-status-row-${item.id}`}
                        className="hover:bg-[var(--surface-muted)]/60 transition"
                      >
                        <td className="py-2.5 px-3 text-[var(--muted-foreground)] font-mono tabular-nums">
                          {idx + 1}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-[var(--foreground)]">
                          <span className={!item.visible ? 'opacity-50 line-through' : ''}>
                            {displayLabel}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            data-testid={`vo-status-toggle-${item.id}`}
                            aria-label={`${
                              item.visible
                                ? L('Masquer', 'Скрыть', 'Թաքցնել', 'დამალვა')
                                : L('Afficher', 'Показать', 'Ցուցադրել', 'ჩვენება')
                            } ${displayLabel}`}
                            title={
                              item.visible
                                ? L('Masquer cet onglet', 'Скрыть вкладку', 'Թաքցնել ներդիրը', 'ჩანართის დამალვა')
                                : L('Afficher cet onglet', 'Показать вкладку', 'Ցուցադրել ներդիրը', 'ჩანართის ჩვენება')
                            }
                            onClick={() => void handleToggleVoStatusVisibility(item.id)}
                            className={`inline-flex items-center justify-center w-8 h-8 rounded-lg border transition cursor-pointer ${
                              item.visible
                                ? 'bg-[var(--ag-profit-color)]/15 border-[var(--ag-profit-color)]/35 text-[var(--ag-profit-color)] hover:bg-[var(--ag-profit-color)]/25'
                                : 'bg-[var(--card)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                            }`}
                          >
                            {item.visible ? (
                              <Eye className="w-4 h-4" />
                            ) : (
                              <EyeOff className="w-4 h-4" />
                            )}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide border ${
                              isFixed
                                ? 'bg-[var(--surface-muted)] text-[var(--secondary-foreground)] border-[var(--border)]'
                                : 'bg-[var(--ag-info-color)]/15 text-[var(--ag-info-color)] border-[var(--ag-info-color)]/35 lowercase'
                            }`}
                          >
                            {isFixed
                              ? L('FIXE', 'ФИКС.', 'ՀԱՍՏԱՏՈՒՆ', 'ფიქს.')
                              : L('libre', 'своб.', 'ազատ', 'თავისუფ.')}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              data-testid={`vo-status-up-${item.id}`}
                              disabled={idx === 0}
                              aria-label={`${L('Monter', 'Переместить вверх', 'Վերև', 'ზემოთ')} ${displayLabel}`}
                              title={L('Monter', 'Вверх', 'Վերև', 'ზემოთ')}
                              onClick={() => void handleMoveVoStatus(item.id, 'up')}
                              className="w-7 h-7 rounded-lg bg-[var(--card)] hover:bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--secondary-foreground)] hover:text-[var(--foreground)] inline-flex items-center justify-center transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                            >
                              <ChevronUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              data-testid={`vo-status-down-${item.id}`}
                              disabled={idx === voDeskStatuses.length - 1}
                              aria-label={`${L('Descendre', 'Переместить вниз', 'Ներքև', 'ქვემოთ')} ${displayLabel}`}
                              title={L('Descendre', 'Вниз', 'Ներքև', 'ქვემოთ')}
                              onClick={() => void handleMoveVoStatus(item.id, 'down')}
                              className="w-7 h-7 rounded-lg bg-[var(--card)] hover:bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--secondary-foreground)] hover:text-[var(--foreground)] inline-flex items-center justify-center transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </button>
                            {!isFixed && (
                              <button
                                type="button"
                                data-testid={`vo-status-delete-${item.id}`}
                                aria-label={`${L('Supprimer', 'Удалить', 'Հեռացնել', 'წაშლა')} ${displayLabel}`}
                                title={L('Supprimer', 'Удалить', 'Հեռացնել', 'წაშლა')}
                                onClick={() => void handleRemoveVoStatus(item)}
                                className="w-7 h-7 rounded-lg bg-[var(--ag-expense-color)]/10 hover:bg-[var(--ag-expense-color)]/20 border border-[var(--ag-expense-color)]/30 text-[var(--ag-expense-color)] inline-flex items-center justify-center transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Sub-block: AJOUTER UN STATUT */}
            <div
              data-testid="vo-statuses-add-section"
              className="p-3.5 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--secondary-foreground)]">
                  {L('AJOUTER UN STATUT', 'ДОБАВИТЬ СТАТУС', 'ԱՎԵԼԱՑՆԵԼ ԿԱՐԳԱՎԻՃԱԿ', 'სტატუსის დამაտება')}
                </span>
                <span
                  data-testid="vo-statuses-counter"
                  className={`text-[11px] font-semibold tabular-nums ${
                    voDeskStatuses.length >= MAX_VO_DESK_STATUSES
                      ? 'text-[var(--primary)]'
                      : 'text-[var(--muted-foreground)]'
                  }`}
                >
                  {L(
                    `${voDeskStatuses.length} / ${MAX_VO_DESK_STATUSES} statuts utilisés`,
                    `${voDeskStatuses.length} / ${MAX_VO_DESK_STATUSES} статусов использовано`,
                    `${voDeskStatuses.length} / ${MAX_VO_DESK_STATUSES} կարգավիճակ օգտագործված`,
                    `${voDeskStatuses.length} / ${MAX_VO_DESK_STATUSES} სტატუსი გამოყენებული`
                  )}
                </span>
              </div>

              <div>
                <label htmlFor="vo-new-status-input" className={labelClass}>
                  {L('Libellé du nouveau statut', 'Название нового статуса', 'Նոր կարգավիճակի անվանում', 'ახალი სტატუსის დასახელება')}
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="vo-new-status-input"
                    data-testid="vo-new-status-input"
                    type="text"
                    {...getNoAutofillProps('vo-new-status-input', 'standard')}
                    value={newVoStatusLabel}
                    disabled={voDeskStatuses.length >= MAX_VO_DESK_STATUSES}
                    onChange={(e) => {
                      setNewVoStatusLabel(e.target.value);
                      if (voStatusError) setVoStatusError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleAddVoStatus();
                      }
                    }}
                    placeholder={L(
                      'ex: SAV, Réservé, Reprise...',
                      'напр. В сервисе, Бронь, Выкуп...',
                      'օր.՝ Սպասարկում, Ամրագրված...',
                      'მაგ. სერვისში, დაჯავშნილი...'
                    )}
                    maxLength={48}
                    className={`${inputClass} flex-1 disabled:opacity-50`}
                  />
                  <button
                    type="button"
                    data-testid="vo-add-status-btn"
                    disabled={
                      voDeskStatuses.length >= MAX_VO_DESK_STATUSES ||
                      !newVoStatusLabel.trim()
                    }
                    onClick={() => void handleAddVoStatus()}
                    className="h-9 px-4 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{L('Ajouter', 'Добавить', 'Ավելացնել', 'დამაտება')}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          TAB: DOCUMENTS & SIGNATURE / ДОКУМЕНТЫ И ПОДПИСЬ
      ============================================================ */}
      {displayTab === 'documents_signature' && (
        <div data-testid="settings-panel-documents-signature" className="space-y-3">
          <div className="flex items-center gap-1.5">
            <h3 className="text-base font-bold text-[var(--foreground)]">
              {L(
                'Documents & Signature',
                'Документы и подпись',
                'Փաստաթղթեր և ստորագրություն',
                'დოკუმენტები და ხელმოწერა'
              )}
            </h3>
            <SectionInfoTooltip
              testId="settings-docs-signature-info-tooltip"
              text={L(
                'Signature apposée automatiquement sur vos factures et formulaires Cerfa 15776*02.',
                'Подпись автоматически добавляется в счета-фактуры и формуляры Cerfa 15776*02.',
                'Ստորագրությունը ավտոմատ կիրառվում է հաշիվներում և Cerfa 15776*02 ձևաթղթերում։',
                'ხელმოწერა ავტომატურად ემატება ინვოისებსა და Cerfa 15776*02 ფორმებში.'
              )}
            />
          </div>

          <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3">
            <div className="flex items-center gap-1.5">
              <PenTool className="w-4 h-4 text-[var(--primary)] shrink-0" />
              <h4 className="text-sm font-bold text-[var(--foreground)]">
                {L(
                  'Signature numérique du gérant / vendeur',
                  'Цифровая подпись владельца / продавца',
                  'Վաճառողի թվային ստորագրություն',
                  'მფლობელის ციფრული ხელმოწერა'
                )}
              </h4>
              <SectionInfoTooltip
                testId="settings-signature-pad-info-tooltip"
                text={L(
                  'Signez dans le cadre ci-dessous. Votre signature est apposée automatiquement sur les factures et Cerfa 15776*02.',
                  'Распишитесь в поле ниже. Подпись автоматически добавляется в счета-фактуры и формуляры Cerfa 15776*02.',
                  'Ստորագրեք ստորև՝ հաշիվների և Cerfa ձևաթղթերի ավտոմատ լրացման համար։',
                  'მოაწერეთ ხელი ქვემოთ ინვოისებსა და Cerfa 15776*02-ზე ავტომატური დასმისთვის.'
                )}
              />
            </div>

            <SignaturePad
              value={settings.signatureDataUrl}
              onSave={handleSaveSignature}
              onClearSaved={handleRemoveSignature}
              isSaving={isSavingSignature}
            />
          </div>
        </div>
      )}

      {/* ============================================================
          TAB: MODÈLES DE FRAIS / ШАБЛОНЫ РАСХОДОВ
      ============================================================ */}
      {displayTab === 'templates' && (
        <div data-testid="settings-panel-templates" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[var(--foreground)]">
                {L(
                  'Base de modèles de dépenses (sans prix prédéfinis)',
                  'База шаблонов расходов (без готовых цен)',
                  'Ծախսերի շաբլոնների բազա',
                  'ხარჯების შაბლონების ბազա'
                )}
              </h3>
              <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                {L(
                  'Gérez vos modèles rapides pour l’onglet Dépenses des véhicules : ajout unitaire, suppression ou import en masse.',
                  'Управляйте базой шаблонов для вкладки «Расходы» в карточке авто: добавление, удаление и массовая загрузка списка.',
                  'Կառավարեք մեքենայի «Ծախսեր» ներդիրի շաբլոնները․ ավելացում, ջնջում և զանգվածային ներմուծում։',
                  'მართეთ ავტომობილის «ხარჯების» შაბლონები: დამატება, წაშლა და მასობრივი იმპորტი.'
                )}
              </p>
            </div>
            <button
              type="button"
              data-testid="templates-reset-defaults-btn"
              onClick={() => void handleResetDefaultTemplates()}
              className="h-8 px-3 rounded-xl text-xs font-bold bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)]/80 text-[var(--foreground)] border border-[var(--border)] transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>
                {L(
                  `Réinitialiser (${DEFAULT_EXPENSE_TEMPLATE_IDS.size} par défaut)`,
                  `Сбросить к стандартным (${DEFAULT_EXPENSE_TEMPLATE_IDS.size})`,
                  `Վերականգնել ստանդարտը (${DEFAULT_EXPENSE_TEMPLATE_IDS.size})`,
                  `სტანდარტულის აღდგენა (${DEFAULT_EXPENSE_TEMPLATE_IDS.size})`
                )}
              </span>
            </button>
          </div>

          {tplFeedback && (
            <div
              role="status"
              data-testid="settings-templates-feedback"
              className={`rounded-xl px-3.5 py-2.5 text-xs border flex items-center gap-2 ${
                tplFeedback.type === 'error'
                  ? 'bg-[var(--ag-expense-color)]/10 border-[var(--ag-expense-color)]/35 text-[var(--ag-expense-color)]'
                  : 'bg-[var(--ag-profit-color)]/10 border-[var(--ag-profit-color)]/35 text-[var(--ag-profit-color)]'
              }`}
            >
              {tplFeedback.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-[var(--ag-expense-color)] shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[var(--ag-profit-color)] shrink-0" />
              )}
              <span>{tplFeedback.text}</span>
            </div>
          )}

          {/* 1. Add Single Template (with Pre-Save Translation Review) */}
          <form
            onSubmit={handleApproveNewTemplate}
            {...FORM_NO_AUTOFILL_PROPS}
            className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
                {L(
                  'Ajouter un modèle',
                  'Добавить шаблон',
                  'Ավելացնել շաբլոն',
                  'შაბლონის დამატება'
                )}
              </h4>
              <span data-testid="settings-templates-count" className="text-[11px] text-[var(--muted-foreground)] tabular-nums">
                {expenseTemplatesList.length} / {MAX_EXPENSE_TEMPLATES}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-end">
              <div className="lg:col-span-5">
                <label htmlFor="settings-template-label-input" className={labelClass}>
                  {L(
                    'Libellé du modèle (dans n’importe quelle langue)',
                    'Название шаблона (на любом языке)',
                    'Շաբլոնի անվանումը (ցանկացած լեզվով)',
                    'შაბლონის დასახელება (ნებისმიერ ენაზე)'
                  )}
                </label>
                <input
                  id="settings-template-label-input"
                  data-testid="settings-template-label-input"
                  type="text"
                  {...getNoAutofillProps('settings-template-label-input', 'standard')}
                  value={newTplLabel}
                  onChange={(e) => {
                    setNewTplLabel(e.target.value);
                    if (newTplDraft) setNewTplDraft(null);
                    if (tplFeedback) setTplFeedback(null);
                  }}
                  placeholder={L(
                    'ex. Vidange boîte auto, Pneu, Pare-brise...',
                    'напр. Покрышка, Полировка фар, Замена свечей...',
                    'օր.՝ Անվադող, Լուսարձակների փայլեցում...',
                    'მაგ. საბურავი, ფარების პოლირება...'
                  )}
                  maxLength={140}
                  className={inputClass}
                />
              </div>

              <div className="lg:col-span-3">
                <label htmlFor="settings-template-category-select" className={labelClass}>
                  {L('Catégorie', 'Категория', 'Կատեգորիա', 'კატეგორია')}
                </label>
                <ThemedSelect
                  id="settings-template-category-select"
                  testId="settings-template-category-select"
                  ariaLabel={L('Catégorie', 'Категория', 'Կատեգորիա', 'კატეგორია')}
                  value={newTplCategory}
                  onChange={(val) => {
                    setNewTplCategory(val);
                    if (newTplDraft) {
                      setNewTplDraft((prev) => (prev ? { ...prev, category: val } : null));
                    }
                  }}
                  options={templateCategoryOptions}
                  triggerClassName={inputClass}
                />
              </div>

              <div className="lg:col-span-4 flex flex-wrap sm:flex-nowrap items-center gap-2">
                <button
                  type="button"
                  data-testid="settings-template-preview-btn"
                  disabled={
                    isSavingTpl ||
                    expenseTemplatesList.length >= MAX_EXPENSE_TEMPLATES
                  }
                  onClick={handlePreviewNewTemplate}
                  className={`flex-1 h-9 px-3 rounded-xl text-xs font-bold transition inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap ${
                    newTplDraft
                      ? 'bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)]/80 text-[var(--ag-info-color)] border border-[var(--ag-info-color)]/40'
                      : 'bg-[var(--ag-info-color)]/15 hover:bg-[var(--ag-info-color)]/25 text-[var(--ag-info-color)] border border-[var(--ag-info-color)]/35'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {L(
                      'Vérifier',
                      'Проверить',
                      'Ստուգել',
                      'შემოწმება'
                    )}
                  </span>
                </button>

                <button
                  type="submit"
                  data-testid="settings-template-add-btn"
                  disabled={
                    !(newTplDraft
                      ? TEMPLATE_TRANSLATION_LANGS.some((k) => Boolean(newTplDraft.labels[k]?.trim()))
                      : Boolean(newTplLabel.trim())) ||
                    isSavingTpl ||
                    expenseTemplatesList.length >= MAX_EXPENSE_TEMPLATES
                  }
                  className="h-9 px-4 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {L(
                      'Ajouter',
                      'Добавить',
                      'Ավելացնել',
                      'დამატება'
                    )}
                  </span>
                </button>
              </div>
            </div>

            {newTplDraft && (
              <div
                data-testid="settings-template-preview-panel"
                className="p-3.5 rounded-xl bg-[var(--background)] border border-[var(--ag-info-color)]/35 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Globe className="w-4 h-4 text-[var(--ag-info-color)] shrink-0" />
                    <span className="text-xs font-bold text-[var(--foreground)]">
                      {L(
                        'Libellés par langue et catégorie',
                        'Языковые поля и категория шаблона',
                        'Լեզուների դաշտերը և կատեգորիան',
                        'ენების ველები და კატეգორია'
                      )}
                    </span>
                  </div>

                  <div className="w-full sm:w-52">
                    <ThemedSelect
                      testId="settings-template-draft-category-select"
                      ariaLabel={L('Catégorie', 'Категория', 'Կատեգորիա', 'კატეգორია')}
                      value={newTplDraft.category}
                      onChange={(val) => {
                        setNewTplCategory(val);
                        setNewTplDraft((prev) => (prev ? { ...prev, category: val } : null));
                      }}
                      options={templateCategoryOptions}
                      triggerClassName="h-8 px-2.5 bg-[var(--card)] border border-[var(--border)] rounded-lg text-xs text-[var(--foreground)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                  {TEMPLATE_TRANSLATION_LANGS.map((langKey) => (
                    <div key={langKey}>
                      <label
                        htmlFor={`tpl-draft-${langKey}`}
                        className="flex items-center justify-between text-[10px] font-bold uppercase text-[var(--muted-foreground)] mb-1"
                      >
                        <span>{langKey.toUpperCase()}</span>
                        {newTplDraft.labels[langKey]?.trim() && newTplDraft.sourceLang === langKey && (
                          <span className="text-[9px] font-semibold text-[var(--ag-info-color)]">
                            {L('Saisi', 'Заполнено', 'Լրացված', 'შევსებული')}
                          </span>
                        )}
                      </label>
                      <input
                        id={`tpl-draft-${langKey}`}
                        data-testid={`settings-template-draft-input-${langKey}`}
                        type="text"
                        maxLength={140}
                        value={newTplDraft.labels[langKey]}
                        placeholder={L('Saisir...', 'Ввести вручную...', 'Մուտքագրել...', 'შეყვანა...')}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNewTplDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  labels: {
                                    ...prev.labels,
                                    [langKey]: val,
                                  },
                                }
                              : null
                          );
                        }}
                        className="w-full h-8 px-2.5 bg-[var(--card)] border border-[var(--border)] rounded-lg text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                      />
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border)]">
                  <span className="text-[11px] text-[var(--muted-foreground)]">
                    {L(
                      'Renseignez les langues souhaitées manuellement — sans prix prédéfini.',
                      'Впишите нужные языки вручную — шаблон сохранится без готовой цены.',
                      'Լրացրեք ցանկալի լեզուները ձեռքով (առանց գնի)։',
                      'შეიყვანეთ სასურველი ენები ხელით (ფასის გარეშե).'
                    )}
                  </span>
                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      data-testid="settings-template-preview-cancel-btn"
                      onClick={handleCancelNewTemplatePreview}
                      className="h-8 px-3 rounded-lg text-xs font-semibold bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)]/80 text-[var(--foreground)] border border-[var(--border)] transition inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>
                        {L('Annuler / Masquer', 'Отмена / Скрыть', 'Չեղարկել / Թաքցնել', 'გაუქმება / დამალვა')}
                      </span>
                    </button>
                    <button
                      type="button"
                      data-testid="settings-template-approve-btn"
                      disabled={
                        isSavingTpl ||
                        !TEMPLATE_TRANSLATION_LANGS.some((k) => Boolean(newTplDraft.labels[k]?.trim()))
                      }
                      onClick={() => void handleApproveNewTemplate()}
                      className="h-8 px-4 rounded-lg text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>
                        {L(
                          'Ajouter',
                          'Добавить',
                          'Ավելացնել',
                          'დამატება'
                        )}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </form>

          {/* 2. Bulk Upload / Import Templates */}
          <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--ag-info-color)]">
                  {L(
                    'Import en masse (.txt / .csv ou copier-coller)',
                    'Массовая загрузка списка шаблонов',
                    'Զանգվածային ներմուծում',
                    'მასობრივი იმპորტი'
                  )}
                </h4>
                <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                  {L(
                    '1 ligne = 1 modèle (format libre ou « Libellé ; catégorie », ex. « Carburant ; fuel »). Traduction automatique multilingue sans prix.',
                    '1 строка = 1 шаблон (название или «Название ; категория», напр. «Покрышка ; parts_labor»). Автоперевод на языки меню, без цен.',
                    '1 տող = 1 շաբլոն («Անվանում ; կատեգորիա»)։',
                    '1 სტრიქონი = 1 შაბლონი («დასახელება ; კატეგორია»).'
                  )}
                </p>
              </div>

              <div>
                <input
                  ref={bulkTplFileInputRef}
                  data-testid="templates-bulk-file-input"
                  type="file"
                  accept=".txt,.csv,text/plain,text/csv"
                  onChange={handleBulkTemplatesFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  data-testid="templates-bulk-upload-btn"
                  disabled={isSavingTpl || expenseTemplatesList.length >= MAX_EXPENSE_TEMPLATES}
                  onClick={() => bulkTplFileInputRef.current?.click()}
                  className="h-8 px-3 rounded-xl text-xs font-bold bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)]/80 text-[var(--foreground)] border border-[var(--border)] transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Upload className="w-3.5 h-3.5 text-[var(--ag-info-color)]" />
                  <span>{L('Importer fichier .txt / .csv', 'Загрузить файл (.txt / .csv)', 'Վերբեռնել ֆայլ', 'ფაილის ატვიրთვა')}</span>
                </button>
              </div>
            </div>

            <textarea
              data-testid="templates-bulk-textarea"
              rows={5}
              value={bulkTplText}
              onChange={(e) => setBulkTplText(e.target.value)}
              placeholder={L(
                'Filtre à huile ; parts_labor\nHuile moteur ; fluids\nPneus ; other',
                'Filtre à huile ; parts_labor\nHuile moteur ; fluids\nPneus ; other\nРазвал-схождение',
                'Սեղմակի փոխարինում ; parts_labor\nՎառելիք ; fuel',
                'გადაბმულობის შეცვლა ; parts_labor\nსაწვავი ; fuel'
              )}
              className="w-full px-3.5 py-2.5 bg-[var(--background)] border border-[var(--border)] rounded-xl text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)] font-mono"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-[220px]">
                <span className="text-[11px] text-[var(--muted-foreground)] whitespace-nowrap">
                  {L('Catégorie par défaut :', 'Категория по умолчанию:', 'Կատեգորիա՝', 'კატეգორია:')}
                </span>
                <ThemedSelect
                  testId="templates-bulk-category-select"
                  ariaLabel={L('Catégorie par défaut', 'Категория по умолчанию', 'Կատեգորիա', 'კატეგორია')}
                  value={bulkTplDefaultCategory}
                  onChange={(val) => setBulkTplDefaultCategory(val)}
                  options={templateCategoryOptions}
                  triggerClassName="h-8 px-3 bg-[var(--background)] border border-[var(--border)] rounded-xl text-xs text-[var(--foreground)]"
                />
              </div>

              <button
                type="button"
                data-testid="templates-bulk-import-btn"
                disabled={isSavingTpl || !bulkTplText.trim() || expenseTemplatesList.length >= MAX_EXPENSE_TEMPLATES}
                onClick={() => void handleBulkImportTemplates()}
                className="h-9 px-4 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{L('Importer la liste', 'Загрузить список в базу', 'Ներմուծել ցանկը', 'სიის იმპորტი')}</span>
              </button>
            </div>
          </div>

          {/* 3. Templates Database List */}
          <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--secondary-foreground)]">
                {L(
                  `Liste des modèles enregistrés (${expenseTemplatesList.length})`,
                  `Список шаблонов в базе (${expenseTemplatesList.length})`,
                  `Պահպանված շաբլոններ (${expenseTemplatesList.length})`,
                  `შენახული შაბლონები (${expenseTemplatesList.length})`
                )}
              </h4>
              <div className="relative w-full sm:w-72">
                <Search className="w-3.5 h-3.5 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  data-testid="settings-templates-search-input"
                  value={tplFilterQuery}
                  onChange={(e) => setTplFilterQuery(e.target.value)}
                  placeholder={L(
                    'Rechercher (FR, RU, translittération)...',
                    'Поиск (рус/лат: pokr, Покрышка, Pneu)...',
                    'Փնտրել...',
                    'ძებნა...'
                  )}
                  className="w-full h-8 pl-8 pr-8 bg-[var(--background)] border border-[var(--border)] rounded-xl text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                />
                {tplFilterQuery && (
                  <button
                    type="button"
                    aria-label={L('Effacer', 'Очистить', 'Մաքրել', 'გასუფთავება')}
                    onClick={() => setTplFilterQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {filteredSettingsTemplates.length > 0 ? (
              <div
                data-testid="settings-templates-list"
                className="rounded-xl border border-[var(--border)] bg-[var(--background)] max-h-[28rem] overflow-y-auto divide-y divide-[var(--border)]"
              >
                {filteredSettingsTemplates.map((tpl) => {
                  const displayTitle = getTemplateDisplayLabel(tpl, lang);
                  const isEditing = editingTplId === tpl.id;
                  const translationPreview = TEMPLATE_TRANSLATION_LANGS.filter(
                    (k) => k !== lang && tpl.labels?.[k]
                  )
                    .map((k) => `${k.toUpperCase()}: ${tpl.labels?.[k]}`)
                    .join(' · ');

                  return (
                    <div
                      key={tpl.id}
                      data-testid={`settings-template-row-${tpl.id}`}
                      className="px-3.5 py-2.5 text-xs hover:bg-[var(--surface-muted)]/60 transition space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center gap-2.5">
                            <span className="font-semibold text-[var(--foreground)] truncate">
                              {displayTitle}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] text-[10px] text-[var(--secondary-foreground)] shrink-0">
                              {resolveTemplateCategoryLabel(tpl.category)}
                            </span>
                          </div>
                          {translationPreview && (
                            <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                              {translationPreview}
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            data-testid={`settings-template-edit-${tpl.id}`}
                            aria-label={`${L('Modifier traductions', 'Редактировать переводы', 'Խմբագրել թարգմանությունները', 'თარგმანების რედაქტირება')} ${displayTitle}`}
                            onClick={() =>
                              isEditing ? setEditingTplId(null) : handleStartEditTemplate(tpl)
                            }
                            title={L(
                              'Modifier les traductions',
                              'Редактировать переводы',
                              'Խմբագրել թարգմանությունները',
                              'თარგმანების რედაქტირება'
                            )}
                            className={`w-7 h-7 rounded-lg border inline-flex items-center justify-center transition cursor-pointer ${
                              isEditing
                                ? 'bg-[var(--primary)]/20 border-[var(--primary)]/50 text-[var(--primary)]'
                                : 'bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)]/80 border-[var(--border)] text-[var(--secondary-foreground)] hover:text-[var(--foreground)]'
                            }`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            data-testid={`settings-template-delete-${tpl.id}`}
                            aria-label={`${L('Supprimer', 'Удалить', 'Հեռացնել', 'წაშლა')} ${displayTitle}`}
                            onClick={() => void handleDeleteExpenseTemplate(tpl)}
                            title={L('Supprimer', 'Удалить', 'Հեռացնել', 'წაშლა')}
                            className="w-7 h-7 rounded-lg bg-[var(--ag-expense-color)]/10 hover:bg-[var(--ag-expense-color)]/20 border border-[var(--ag-expense-color)]/30 text-[var(--ag-expense-color)] inline-flex items-center justify-center transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {isEditing && (
                        <div
                          data-testid={`settings-template-editor-${tpl.id}`}
                          className="p-3 rounded-xl bg-[var(--card)] border border-[var(--border)] space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--primary)] inline-flex items-center gap-1.5">
                              <Globe className="w-3.5 h-3.5" />
                              {L(
                                'Traductions et catégorie',
                                'Переводы шаблона и категория',
                                'Շաբլոնի թարգմանություններ',
                                'შაბლონის თარგმანები'
                              )}
                            </span>
                            <div className="w-48">
                              <ThemedSelect
                                testId={`settings-template-edit-cat-${tpl.id}`}
                                ariaLabel={L('Catégorie', 'Категория', 'Կատեգորիա', 'კატეგორია')}
                                value={editingTplCategory}
                                onChange={(val) => setEditingTplCategory(val)}
                                options={templateCategoryOptions}
                                triggerClassName="h-8 px-2.5 bg-[var(--background)] border border-[var(--border)] rounded-lg text-xs text-[var(--foreground)]"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                            {TEMPLATE_TRANSLATION_LANGS.map((langKey) => (
                              <div key={langKey}>
                                <label
                                  htmlFor={`tpl-edit-${tpl.id}-${langKey}`}
                                  className="block text-[10px] font-bold uppercase text-[var(--muted-foreground)] mb-1"
                                >
                                  {langKey.toUpperCase()}
                                </label>
                                <input
                                  id={`tpl-edit-${tpl.id}-${langKey}`}
                                  data-testid={`settings-template-edit-input-${tpl.id}-${langKey}`}
                                  type="text"
                                  maxLength={140}
                                  value={editingTplLabels[langKey]}
                                  onChange={(e) =>
                                    setEditingTplLabels((prev) => ({
                                      ...prev,
                                      [langKey]: e.target.value,
                                    }))
                                  }
                                  className="w-full h-8 px-2.5 bg-[var(--background)] border border-[var(--border)] rounded-lg text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                                />
                              </div>
                            ))}
                          </div>

                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingTplId(null)}
                              className="h-8 px-3 rounded-lg text-xs font-semibold bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)]/80 text-[var(--foreground)] border border-[var(--border)] transition cursor-pointer"
                            >
                              {L('Annuler', 'Отмена', 'Չեղարկել', 'გაუქმება')}
                            </button>
                            <button
                              type="button"
                              data-testid={`settings-template-save-${tpl.id}`}
                              disabled={isSavingTpl}
                              onClick={() => void handleSaveEditedTemplate(tpl)}
                              className="h-8 px-3.5 rounded-lg text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition cursor-pointer disabled:opacity-50"
                            >
                              {L('Enregistrer', 'Сохранить переводы', 'Պահպանել', 'შენახვა')}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[var(--muted-foreground)] text-center py-4">
                {L(
                  'Aucun modèle dans la base.',
                  'По этому запросу шаблоны не найдены.',
                  'Շաբլոնների ցանկը դատարկ է։',
                  'შაბლონების სია ცარიელია.'
                )}
              </p>
            )}
          </div>
        </div>
      )}

      {/* ============================================================
          TAB 3: COMPTABILITÉ & EXPORT (Accounting & Exports)
      ============================================================ */}
      {displayTab === 'accounting' && (
        <div data-testid="settings-panel-accounting" className="space-y-4">
          <div>
            <h3 className="text-base font-bold text-[var(--foreground)]">
              {L(
                'Comptabilité & Export expert-comptable',
                'Бухгалтерский учёт и экспорт CSV',
                'Հաշվապահություն և CSV արտահանում',
                'ბუღალტერია და CSV ექსპორტი'
              )}
            </h3>
            <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
              {L(
                'Générez vos journaux de ventes et de dépenses par période et préparez l’envoi à votre comptable.',
                'Выгружайте журналы продаж и расходов за период и отправляйте сводку вашему бухгалтеру.',
                'Արտահանեք վաճառքների և ծախսերի մատյանները և ուղարկեք հաշվապահին։',
                'გაიტანეთ გაყიდვებისა და ხარჯების ჟურნალები და მოამზადეთ წერილი ბუღალტრისთვის.'
              )}
            </p>
          </div>

          {/* 1. Accountant Email */}
          <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[220px]">
                <label htmlFor="settings-accountant-email" className={labelClass}>
                  {L(
                    "E-mail de l'expert-comptable",
                    'E-mail бухгалтера',
                    'Հաշվապահի էլ․ փոստ',
                    'ბუღალტრის ელფოსტა'
                  )}
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
                  <input
                    id="settings-accountant-email"
                    data-testid="settings-accountant-email-input"
                    type="email"
                    {...getNoAutofillProps('settings-accountant-email', 'sensitive')}
                    value={settings.accountantEmail || ''}
                    onChange={(e) => {
                      setErrors((prev) => {
                        const next = { ...prev };
                        delete next.accountantEmail;
                        return next;
                      });
                      updateSettingsField({ accountantEmail: e.target.value });
                    }}
                    placeholder="ex. cabinet@expert-comptable.fr"
                    className={`${inputClass} pl-9`}
                  />
                </div>
                {errors.accountantEmail && (
                  <p className="text-[11px] text-[var(--ag-expense-color)] mt-1">{errors.accountantEmail}</p>
                )}
              </div>

              <button
                type="button"
                data-testid="settings-save-accountant-btn"
                onClick={() => handleSaveSettings()}
                className="h-9 px-4 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{L('Enregistrer', 'Сохранить', 'Պահպանել', 'შენახვა')}</span>
              </button>
            </div>
          </div>

          {/* 2. Period Selector & CSV Export Cards */}
          <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[var(--foreground)]">
                <Calendar className="w-4 h-4 text-[var(--primary)]" />
                <span>{L("Période d'export", 'Период выгрузки', 'Արտահանման ժամկետ', 'ექსპორტის პერიოდი')}</span>
              </div>

              <div
                data-testid="settings-export-period-bar"
                className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--background)] border border-[var(--border)]"
              >
                {(['month', 'quarter', 'year', 'all', 'custom'] as const).map((rng) => {
                  const active = exportRange === rng;
                  return (
                    <button
                      key={rng}
                      type="button"
                      data-testid={`settings-export-period-${rng}`}
                      onClick={() => setExportRange(rng)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                        active
                          ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                          : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                      }`}
                    >
                      {periodLabels[rng]}
                    </button>
                  );
                })}
              </div>
            </div>

            {exportRange === 'custom' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-[var(--background)] border border-[var(--border)]">
                <div>
                  <label htmlFor="export-start-date" className={labelClass}>
                    {L('Date de début', 'Дата начала', 'Սկզբի ամսաթիվ', 'დაწყების თარიღი')}
                  </label>
                  <input
                    id="export-start-date"
                    type="date"
                    {...getNoAutofillProps('export-start-date', 'sensitive')}
                    value={customExportRange.startDate}
                    onChange={(e) =>
                      setCustomExportRange((prev) => ({ ...prev, startDate: e.target.value }))
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="export-end-date" className={labelClass}>
                    {L('Date de fin', 'Дата окончания', 'Ավարտի ամսաթիվ', 'დასრულების თარიღი')}
                  </label>
                  <input
                    id="export-end-date"
                    type="date"
                    {...getNoAutofillProps('export-end-date', 'sensitive')}
                    value={customExportRange.endDate}
                    onChange={(e) =>
                      setCustomExportRange((prev) => ({ ...prev, endDate: e.target.value }))
                    }
                    className={inputClass}
                  />
                </div>
              </div>
            )}

            {/* Two Journal Summary Cards + Quick Download Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-2.5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--foreground)]">
                      {L('Journal des ventes', 'Журнал продаж', 'Վաճառքների մատյան', 'გაყიდვების ჟურნალი')}
                    </span>
                    <span
                      data-testid="settings-sales-journal-count"
                      className="px-2 py-0.5 rounded-md bg-[var(--ag-profit-color)]/15 text-[var(--ag-profit-color)] border border-[var(--ag-profit-color)]/30 text-[10px] font-bold tabular-nums"
                    >
                      {salesJournalResult.count}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--muted-foreground)] mt-1 tabular-nums">
                    {L('CA encaissé', 'Выручка', 'Շրջանառություն', 'ბრუნვა')} :{' '}
                    <strong className="text-[var(--foreground)]">
                      {salesJournalResult.totalRevenue.toLocaleString(intlLocale)} €
                    </strong>{' '}
                    • {L('Marge brute', 'Валовая маржа', 'Համախառն մարժա', 'მთლიანი მარჟა')} :{' '}
                    <strong className="text-[var(--success)]">
                      {salesJournalResult.totalGrossProfit.toLocaleString(intlLocale)} €
                    </strong>
                  </p>
                </div>

                <button
                  type="button"
                  data-testid="settings-export-sales-csv-btn"
                  onClick={handleDownloadSalesJournal}
                  className="w-full h-9 px-3 rounded-xl text-xs font-bold bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)]/80 text-[var(--foreground)] border border-[var(--border)] transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4 text-[var(--success)] shrink-0" />
                  <span>
                    {L('Télécharger Journal des ventes (CSV)', 'Скачать Журнал продаж (CSV)', 'Ներբեռնել վաճառքները (CSV)', 'გაყიდვების ჟურნალი (CSV)')}
                  </span>
                </button>
              </div>

              <div className="p-3.5 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-2.5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[var(--foreground)]">
                      {L('Dépenses (Atelier, frais, achats)', 'Расходы (ремонт, траты, закупки)', 'Ծախսեր', 'ხარჯები')}
                    </span>
                    <span
                      data-testid="settings-expenses-journal-count"
                      className="px-2 py-0.5 rounded-md bg-[var(--primary)]/15 text-[var(--primary)] border border-[var(--primary)]/30 text-[10px] font-bold tabular-nums"
                    >
                      {expensesJournalResult.count}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--muted-foreground)] mt-1 tabular-nums">
                    {L('Total dépenses sur la période', 'Сумма расходов за период', 'Ընդամենը ծախսեր', 'სულ ხარჯები')} :{' '}
                    <strong className="text-[var(--primary)]">
                      {expensesJournalResult.totalAmount.toLocaleString(intlLocale)} €
                    </strong>
                  </p>
                </div>

                <button
                  type="button"
                  data-testid="settings-export-expenses-csv-btn"
                  onClick={handleDownloadExpensesJournal}
                  className="w-full h-9 px-3 rounded-xl text-xs font-bold bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)]/80 text-[var(--foreground)] border border-[var(--border)] transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[var(--primary)] shrink-0" />
                  <span>
                    {L('Télécharger Dépenses (CSV)', 'Скачать Расходы (CSV)', 'Ներբեռնել ծախսերը (CSV)', 'ხარჯების ჩამოტვირთვა (CSV)')}
                  </span>
                </button>
              </div>
            </div>

            {/* Email Accountant Action */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border)]">
              <p className="text-[11px] text-[var(--muted-foreground)]">
                {L(
                  'Télécharge les 2 fichiers CSV et ouvre votre messagerie avec le récapitulatif pré-rempli.',
                  'Скачивает оба CSV-файла и открывает письмо с готовой сводкой для бухгалтера.',
                  'Ներբեռնում է 2 CSV ֆայլերը և բացում է պատրաստի էլ․ նամակը։',
                  'ტვირთავს ორივე CSV-ს და ხსნის მზა წერილს ბუღალტრისთვის.'
                )}
              </p>

              <button
                type="button"
                data-testid="settings-send-accountant-btn"
                onClick={handleSendToAccountant}
                className="h-9 px-4 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition flex items-center gap-2 shadow-sm cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {L(
                    "Préparer l'e-mail & CSV comptable",
                    'Скачать CSV и открыть письмо бухгалтеру',
                    'Նամակ և CSV հաշվապահին',
                    'წერილი და CSV ბუღალტერს'
                  )}
                </span>
              </button>
            </div>
          </div>

          {/* 3. Mandatory Informational Disclaimer */}
          <div
            data-testid="settings-accounting-disclaimer"
            className="p-3.5 rounded-2xl bg-[var(--warning)]/10 border border-[var(--warning)]/30 flex items-start gap-2.5 text-xs text-[var(--foreground)]"
          >
            <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
            <p className="leading-relaxed text-[11px] text-[var(--secondary-foreground)]">
              {L(
                "Note informative : Ces exports CSV sont des récapitulatifs de gestion indicatifs destinés à faciliter la transmission à votre expert-comptable. Ils ne constituent pas un Fichier des Écritures Comptables (FEC) certifié et ne remplacent pas vos déclarations fiscales ou comptables officielles.",
                'Информационное примечание: экспортируемые CSV-журналы носят справочный характер для управленческого учёта и передачи бухгалтеру. Они не заменяют официальную бухгалтерскую и налоговую отчётность.',
                'Տեղեկատվական նշում․ Այս CSV արտահանումները տեղեկատվական ամփոփագրեր են և չեն փոխարինում պաշտոնական հաշվապահական կամ հարկային հայտարարագրերին։',
                'საინფორმაციო შენიშვნა: ეს CSV ექსპორტები წარმოადგენს საორიენტაციო მართვის შეჯამებას და არ ცვლის ოფიციალურ ბუღალტრულ ან საგადასახადო დეკლარაციებს.'
              )}
            </p>
          </div>
        </div>
      )}

      {/* ============================================================
          TAB 4: TAXES & SAUVEGARDE / НАЛОГИ И БЭКАП
      ============================================================ */}
      {displayTab === 'taxes_backup' && (
        <div data-testid="settings-panel-taxes-backup" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[var(--foreground)]">
                {L(
                  'Taxes, Sauvegarde JSON & Compte',
                  'Налоги, бэкап (JSON) и аккаунт',
                  'Հարկեր, պահուստավորում (JSON) և հաշիվ',
                  'გადასახადები, JSON ასლი და ანგარიში'
                )}
              </h3>
              <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                {L(
                  'Paramètres fiscaux URSSAF, simulateur de marge, sauvegarde complète JSON et gestion de session.',
                  'Ставки URSSAF, целевая маржа, симулятор сделки, экспорт/импорт JSON и безопасность аккаунта.',
                  'URSSAF դրույքներ, նպատակային մարժա, JSON պահուստավորում և անվտանգություն։',
                  'URSSAF განაკვეთები, სამიზნე მარჟა, JSON ასლი და ანგარიშის მართვა.'
                )}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] text-[11px] font-bold text-[var(--primary)]">
              {activeTaxHeaderBadge}
            </span>
          </div>

          {/* 1. Tax, Margin & Currency Card */}
          <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--primary)] flex items-center gap-1.5">
                <Coins className="w-3.5 h-3.5" />
                <span>
                  {L(
                    'Régime juridique, Fiscalité (URSSAF / IS / TVA), Marge & Devise',
                    'Юридический статус, налоги (URSSAF / IS / TVA), маржа и валюта',
                    'Իրավական կարգավիճակ, հարկեր (URSSAF / IS / TVA), մարժա և արժույթ',
                    'იურიდიული სტატუსი, გადასახადები (URSSAF / IS / TVA), მარჟა და ვალუტა'
                  )}
                </span>
              </h4>
              <button
                type="button"
                data-testid="settings-save-taxes-btn"
                onClick={() => handleSaveSettings()}
                className="h-8 px-3.5 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{L('Enregistrer', 'Сохранить', 'Պահպանել', 'შენახვა')}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="settings-default-margin" className={labelClass}>
                  {L('Marge cible indicative (%)', 'Целевая маржа (%)', 'Նպատակային մարժա (%)', 'სამიზნე მარჟა (%)')}
                </label>
                <input
                  id="settings-default-margin"
                  type="number"
                  min={0}
                  max={200}
                  step="any"
                  {...getNoAutofillProps('settings-default-margin', 'standard')}
                  value={settings.defaultMarginPercent ?? 20}
                  onChange={(e) =>
                    updateSettingsField({
                      defaultMarginPercent: Number(e.target.value) || 0,
                    })
                  }
                  className={`${inputClass} tabular-nums font-bold`}
                />
              </div>

              <div>
                <label htmlFor="settings-currency" className={labelClass}>
                  {L('Devise principale', 'Валюта расчётов', 'Արժույթ', 'ვალუტა')}
                </label>
                <ThemedSelect<NonNullable<GarageSettings['currency']>>
                  id="settings-currency"
                  testId="settings-currency-select"
                  ariaLabel={L('Devise principale', 'Валюта расчётов', 'Արժույթ', 'ვალუტა')}
                  value={settings.currency || 'EUR'}
                  onChange={(val) => updateSettingsField({ currency: val })}
                  options={[
                    { value: 'EUR', label: 'EUR (€) — Euro' },
                    { value: 'CHF', label: 'CHF — Franc suisse' },
                    { value: 'GBP', label: 'GBP (£) — Livre sterling' },
                    { value: 'USD', label: 'USD ($) — Dollar US' },
                  ]}
                  triggerClassName={inputClass}
                />
              </div>
            </div>

            {/* Legal Status, Tax Regime & VAT Regime Selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-[var(--background)] border border-[var(--border)]">
              <div>
                <label htmlFor="settings-legal-status" className={labelClass}>
                  {L('Statut juridique', 'Юридический статус', 'Իրավական կարգավիճակ', 'იურიდიული სტატუსი')}
                </label>
                <ThemedSelect<LegalStatus>
                  id="settings-legal-status"
                  testId="settings-legal-status-select"
                  ariaLabel={L('Statut juridique', 'Юридический статус', 'Իրավական կարգավիճակ', 'იურიდიული სტატუსი')}
                  value={taxConfig.legalStatus}
                  onChange={(val) =>
                    updateTaxConfig({
                      legalStatus: val,
                      businessTaxRegime: mapLegalStatusToTaxRegime(val),
                    })
                  }
                  options={[
                    { value: 'micro_entreprise', label: 'Micro-entreprise (Auto-entrepreneur)' },
                    { value: 'ei', label: 'EI (Entreprise Individuelle)' },
                    { value: 'sarl', label: 'SARL' },
                    { value: 'sas', label: 'SAS' },
                    { value: 'eurl', label: 'EURL' },
                    { value: 'sasu', label: 'SASU' },
                    { value: 'other', label: L('Autre société', 'Другая форма юрлица', 'Այլ', 'სხვა') },
                    { value: 'particulier', label: L('Particulier', 'Частное лицо', 'Ֆիզ. անձ', 'ფიზ. პირი') },
                  ]}
                  triggerClassName={inputClass}
                />
              </div>

              <div>
                <label htmlFor="settings-tax-regime" className={labelClass}>
                  {L('Régime fiscal', 'Налоговый режим', 'Հարկային ռեժիմ', 'საგადასახადო რეჟიმი')}
                </label>
                <ThemedSelect<TaxRegime>
                  id="settings-tax-regime"
                  testId="settings-tax-regime-select"
                  ariaLabel={L('Régime fiscal', 'Налоговый режим', 'Հարկային ռեժիմ', 'საგადასახადო რეჟიმი')}
                  value={taxConfig.businessTaxRegime}
                  onChange={(val) => updateTaxConfig({ businessTaxRegime: val })}
                  options={[
                    { value: 'micro', label: L('Micro-BIC (URSSAF sur CA)', 'Micro-BIC (URSSAF с оборота)', 'Micro-BIC', 'Micro-BIC') },
                    { value: 'sarl', label: L('IS Société (SARL / EURL)', 'Корп. налог IS (SARL / EURL)', 'IS (SARL)', 'IS (SARL)') },
                    { value: 'sas', label: L('IS Société (SAS / SASU)', 'Корп. налог IS (SAS / SASU)', 'IS (SAS)', 'IS (SAS)') },
                    { value: 'custom', label: L('Taux personnalisé', 'Своя ставка налога', 'Անհատական', 'ინდივიდუალური') },
                    { value: 'none', label: L('Sans fiscalité pro (0%)', 'Без проф. налогов (0%)', 'Առանց հարկի', 'გადასახადის გარეშე') },
                  ]}
                  triggerClassName={inputClass}
                />
              </div>

              <div>
                <label htmlFor="settings-vat-regime" className={labelClass}>
                  {L('Régime de TVA', 'Режим НДС (TVA)', 'ԱԱՀ ռեժիմ (TVA)', 'დღგ რეჟიმი (TVA)')}
                </label>
                <ThemedSelect<VatRegime>
                  id="settings-vat-regime"
                  testId="settings-vat-regime-select"
                  ariaLabel={L('Régime de TVA', 'Режим НДС (TVA)', 'ԱԱՀ ռեժիմ (TVA)', 'დღგ რეჟიმი (TVA)')}
                  value={taxConfig.vatRegime}
                  onChange={(val) =>
                    updateTaxConfig({
                      vatRegime: val,
                      vatRatePercent: val === 'franchise_base' ? 0 : taxConfig.vatRatePercent || 20,
                    })
                  }
                  disabled={
                    taxConfig.businessTaxRegime === 'micro' ||
                    taxConfig.businessTaxRegime === 'none'
                  }
                  options={[
                    { value: 'franchise_base', label: 'Franchise en base (Art. 293 B · 0%)' },
                    { value: 'tva_marge', label: 'TVA sur la marge (Art. 297 A)' },
                    { value: 'tva_total', label: 'TVA sur prix total (TTC)' },
                    { value: 'custom', label: L('TVA personnalisée', 'Другая ставка TVA', 'Այլ TVA', 'სხვა TVA') },
                  ]}
                  triggerClassName={inputClass}
                />
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-3.5">
              {taxConfig.businessTaxRegime === 'micro' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="settings-urssaf-rate" className={labelClass}>
                        {L('Cotisations URSSAF (%)', 'Соцвзносы URSSAF (%)', 'URSSAF (%)', 'URSSAF (%)')}
                      </label>
                      <input
                        id="settings-urssaf-rate"
                        data-testid="settings-urssaf-rate-input"
                        type="number"
                        min={0}
                        max={100}
                        step="0.1"
                        {...getNoAutofillProps('settings-urssaf-rate', 'standard')}
                        value={taxConfig.socialContributionRate}
                        onChange={(e) =>
                          updateTaxConfig({
                            socialContributionRate: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className={`${inputClass} tabular-nums font-bold`}
                      />
                    </div>

                    <div>
                      <span className={labelClass}>
                        {L('Versement libératoire', 'Налог VL (Versement libératoire)', 'VL հարկ', 'VL გადასახადი')}
                      </span>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          data-testid="settings-vl-yes"
                          onClick={() => updateTaxConfig({ versementLiberatoireEnabled: true })}
                          className={`h-9 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            taxConfig.versementLiberatoireEnabled
                              ? 'bg-[var(--ag-profit-color)]/20 text-[var(--ag-profit-color)] border-[var(--ag-profit-color)]/50'
                              : 'bg-[var(--card)] text-[var(--muted-foreground)] border-[var(--border)] hover:text-[var(--foreground)]'
                          }`}
                        >
                          {L('Oui', 'Да', 'Այո', 'დიახ')}
                        </button>
                        <button
                          type="button"
                          data-testid="settings-vl-no"
                          onClick={() => updateTaxConfig({ versementLiberatoireEnabled: false })}
                          className={`h-9 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            !taxConfig.versementLiberatoireEnabled
                              ? 'bg-[var(--primary)]/20 text-[var(--primary)] border-[var(--primary)]/50'
                              : 'bg-[var(--card)] text-[var(--muted-foreground)] border-[var(--border)] hover:text-[var(--foreground)]'
                          }`}
                        >
                          {L('Non', 'Нет', 'Ոչ', 'არა')}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="settings-vl-rate" className={labelClass}>
                        {L('Taux VL (%)', 'Ставка VL (%)', 'VL (%)', 'VL (%)')}
                      </label>
                      <input
                        id="settings-vl-rate"
                        data-testid="settings-vl-rate-input"
                        type="number"
                        min={0}
                        max={50}
                        step="0.1"
                        disabled={!taxConfig.versementLiberatoireEnabled}
                        {...getNoAutofillProps('settings-vl-rate', 'standard')}
                        value={taxConfig.versementLiberatoireRate}
                        onChange={(e) =>
                          updateTaxConfig({
                            versementLiberatoireRate: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className={`${inputClass} tabular-nums font-bold disabled:opacity-45`}
                      />
                    </div>
                  </div>

                  {!taxConfig.versementLiberatoireEnabled && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--border)]">
                      <div>
                        <label htmlFor="settings-micro-abattement" className={labelClass}>
                          {L('Abattement Micro-BIC (%)', 'Вычет Micro-BIC (%)', 'Micro-BIC (%)', 'Micro-BIC (%)')}
                        </label>
                        <input
                          id="settings-micro-abattement"
                          type="number"
                          min={0}
                          max={100}
                          step="1"
                          {...getNoAutofillProps('settings-micro-abattement', 'standard')}
                          value={taxConfig.microBicAbattementPercent}
                          onChange={(e) =>
                            updateTaxConfig({
                              microBicAbattementPercent: Math.min(
                                100,
                                Math.max(0, Number(e.target.value) || 0)
                              ),
                            })
                          }
                          className={`${inputClass} tabular-nums font-bold`}
                        />
                      </div>
                      <div>
                        <label htmlFor="settings-micro-ir-rate" className={labelClass}>
                          {L('Taux IR estimé (%)', 'Ставка IR (%)', 'IR (%)', 'IR (%)')}
                        </label>
                        <input
                          id="settings-micro-ir-rate"
                          type="number"
                          min={0}
                          max={60}
                          step="0.5"
                          {...getNoAutofillProps('settings-micro-ir-rate', 'standard')}
                          value={taxConfig.microBicIncomeTaxRate}
                          onChange={(e) =>
                            updateTaxConfig({
                              microBicIncomeTaxRate: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className={`${inputClass} tabular-nums font-bold`}
                        />
                      </div>
                    </div>
                  )}
                </>
              )}

              {(taxConfig.businessTaxRegime === 'sarl' ||
                taxConfig.businessTaxRegime === 'sas' ||
                taxConfig.businessTaxRegime === 'custom') && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="settings-vat-rate" className={labelClass}>
                        {L('Taux de TVA (%)', 'Ставка НДС (%)', 'TVA (%)', 'TVA (%)')}
                      </label>
                      <input
                        id="settings-vat-rate"
                        data-testid="settings-vat-rate-input"
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        disabled={taxConfig.vatRegime === 'franchise_base'}
                        {...getNoAutofillProps('settings-vat-rate', 'standard')}
                        value={taxConfig.vatRatePercent}
                        onChange={(e) =>
                          updateTaxConfig({
                            vatRatePercent: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className={`${inputClass} tabular-nums font-bold disabled:opacity-45`}
                      />
                    </div>

                    <div>
                      <label htmlFor="settings-is-mode" className={labelClass}>
                        {L("Mode d'imposition (IS)", 'Режим корпоративного налога IS', 'IS ռեժիմ', 'IS რეჟიმი')}
                      </label>
                      <ThemedSelect<IsRateMode>
                        id="settings-is-mode"
                        testId="settings-is-mode-select"
                        ariaLabel={L("Mode d'imposition (IS)", 'Режим IS', 'IS ռեժիմ', 'IS რეჟიმი')}
                        value={taxConfig.isRateMode}
                        onChange={(val) => updateTaxConfig({ isRateMode: val })}
                        options={[
                          { value: 'progressive_15_25', label: 'IS Progressif (15% ≤ 42 500 € / 25%)' },
                          { value: 'reduced_15', label: 'Taux réduit PME (15%)' },
                          { value: 'standard_25', label: 'Taux normal (25%)' },
                          { value: 'custom', label: L('Taux personnalisé', 'Своя ставка', 'Անհատական', 'სხვა') },
                        ]}
                        triggerClassName={inputClass}
                      />
                    </div>

                    {taxConfig.isRateMode === 'custom' || taxConfig.businessTaxRegime === 'custom' ? (
                      <div>
                        <label htmlFor="settings-custom-is-rate" className={labelClass}>
                          {L('Taux IS personnalisé (%)', 'Ставка налога (%)', 'Հարկի դրույք (%)', 'განაკვეთი (%)')}
                        </label>
                        <input
                          id="settings-custom-is-rate"
                          data-testid="settings-custom-is-rate-input"
                          type="number"
                          min={0}
                          max={100}
                          step="0.5"
                          {...getNoAutofillProps('settings-custom-is-rate', 'standard')}
                          value={taxConfig.corporateTaxCustomRate}
                          onChange={(e) =>
                            updateTaxConfig({
                              corporateTaxCustomRate: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className={`${inputClass} tabular-nums font-bold`}
                        />
                      </div>
                    ) : (
                      <div>
                        <span className={labelClass}>
                          {L('Éligible taux réduit 15%', 'Льготная ставка IS 15%', 'IS 15% արտոնություն', '15% შეღავათი')}
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => updateTaxConfig({ reducedIsEligible: true })}
                            className={`h-9 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                              taxConfig.reducedIsEligible
                                ? 'bg-[var(--ag-profit-color)]/20 text-[var(--ag-profit-color)] border-[var(--ag-profit-color)]/50'
                                : 'bg-[var(--card)] text-[var(--muted-foreground)] border-[var(--border)] hover:text-[var(--foreground)]'
                            }`}
                          >
                            {L('Oui', 'Да', 'Այո', 'დიახ')}
                          </button>
                          <button
                            type="button"
                            onClick={() => updateTaxConfig({ reducedIsEligible: false })}
                            className={`h-9 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                              !taxConfig.reducedIsEligible
                                ? 'bg-[var(--primary)]/20 text-[var(--primary)] border-[var(--primary)]/50'
                                : 'bg-[var(--card)] text-[var(--muted-foreground)] border-[var(--border)] hover:text-[var(--foreground)]'
                            }`}
                          >
                            {L('Non', 'Нет', 'Ոչ', 'არა')}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <p className="text-[11px] text-[var(--muted-foreground)] bg-[var(--card)] px-3 py-2 rounded-lg border border-[var(--border)]">
                    {simVat.legalMention}
                  </p>
                </div>
              )}

              {/* Compact Live Simulator with clear labels above every field */}
              <div
                data-testid="settings-tax-simulator"
                className="pt-3 border-t border-[var(--border)] space-y-3"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--foreground)]">
                  <Calculator className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>
                    {L(
                      `Simulateur rapide (${activeLegalStatusLabel})`,
                      `Быстрый симулятор (${activeLegalStatusLabel})`,
                      `Սիմուլյատոր (${activeLegalStatusLabel})`,
                      `სიმულატორი (${activeLegalStatusLabel})`
                    )}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="settings-sim-purchase" className={labelClass}>
                      {L("Prix d'achat (€)", 'Цена покупки (€)', 'Գնման գին (€)', 'შესყიდვის ფასი (€)')}
                    </label>
                    <input
                      id="settings-sim-purchase"
                      type="number"
                      data-testid="sim-purchase-input"
                      {...getNoAutofillProps('settings-sim-purchase', 'standard')}
                      value={simPurchase}
                      onChange={(e) => setSimPurchase(Math.max(0, Number(e.target.value) || 0))}
                      className={`${inputClass} tabular-nums font-bold`}
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-sim-repairs" className={labelClass}>
                      {L('Réparations / Frais (€)', 'Ремонт и расходы (€)', 'Վերանորոգում (€)', 'რემონტი და ხარჯი (€)')}
                    </label>
                    <input
                      id="settings-sim-repairs"
                      type="number"
                      data-testid="sim-repairs-input"
                      {...getNoAutofillProps('settings-sim-repairs', 'standard')}
                      value={simRepairs}
                      onChange={(e) => setSimRepairs(Math.max(0, Number(e.target.value) || 0))}
                      className={`${inputClass} tabular-nums font-bold`}
                    />
                  </div>
                  <div>
                    <label htmlFor="settings-sim-sale" className={labelClass}>
                      {L('Prix de vente (€)', 'Цена продажи (€)', 'Վաճառքի գին (€)', 'გაყიდვის ფასი (€)')}
                    </label>
                    <input
                      id="settings-sim-sale"
                      type="number"
                      data-testid="sim-sale-input"
                      {...getNoAutofillProps('settings-sim-sale', 'standard')}
                      value={simSale}
                      onChange={(e) => setSimSale(Math.max(0, Number(e.target.value) || 0))}
                      className={`${inputClass} tabular-nums font-bold`}
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--secondary-foreground)] bg-[var(--card)] px-3 py-2 rounded-lg border border-[var(--border)] tabular-nums">
                  {taxConfig.businessTaxRegime === 'micro' ? (
                    <span data-testid="sim-urssaf-amount">
                      URSSAF: {simMicro.urssafAmount.toLocaleString(intlLocale)} €
                    </span>
                  ) : taxConfig.businessTaxRegime === 'none' ? (
                    <span data-testid="sim-urssaf-amount">Taxes: 0 €</span>
                  ) : (
                    <span data-testid="sim-urssaf-amount">
                      TVA: {simVat.vatAmount.toLocaleString(intlLocale)} € · IS: {simCorporateIs.totalIsTax.toLocaleString(intlLocale)} €
                    </span>
                  )}
                  <span
                    data-testid="sim-net-after-tax"
                    className={`font-bold ${
                      simNetAfterTaxes >= 0 ? 'text-[var(--ag-profit-color)]' : 'text-[var(--ag-expense-color)]'
                    }`}
                  >
                    Net: {simNetAfterTaxes >= 0 ? '+' : ''}
                    {simNetAfterTaxes.toLocaleString(intlLocale)} €
                  </span>
                </div>
              </div>
            </div>

            {settings.taxAuditHistory && settings.taxAuditHistory.length > 0 && (
              <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--secondary-foreground)]">
                  <History className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>
                    {L('Dernières modifications fiscales', 'История изменений ставок', 'Վերջին փոփոխություններ', 'ბოლო ცვლილებები')}
                  </span>
                </div>
                {settings.taxAuditHistory.slice(0, 3).map((audit) => (
                  <p key={audit.id} className="text-[11px] text-[var(--muted-foreground)] truncate">
                    {audit.timestamp.slice(0, 16).replace('T', ' ')} — {audit.summary}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* 2. JSON Full Backup & Restore + Cerfa Alignment Preview */}
          <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--foreground)]">
                {L(
                  'Sauvegarde & Restauration des données (JSON / CSV)',
                  'Резервное копирование и восстановление (JSON / CSV)',
                  'Տվյալների պահուստավորում և վերականգնում (JSON / CSV)',
                  'მონაცემთა სარეზერვო ასლი და აღდგენა (JSON / CSV)'
                )}
              </h4>
              <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                {L(
                  'Exportez l’intégralité de votre parc et historique en JSON ou restaurez une sauvegarde précédente.',
                  'Сохраните полную резервную копию базы авто и настроек в JSON или восстановите данные из файла.',
                  'Արտահանեք կամ վերականգնեք ամբողջ տվյալների բազան JSON ձևաչափով։',
                  'შეინახეთ სრული ბაზა JSON ფორმატში ან აღადგინეთ არსებული ფაილიდან.'
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                data-testid="settings-export-json-btn"
                onClick={handleExportJson}
                className="h-9 px-3.5 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{L('Exporter Base (JSON)', 'Экспорт БД (JSON)', 'Արտահանել (JSON)', 'ექსპორტი (JSON)')}</span>
              </button>

              <button
                type="button"
                data-testid="settings-export-vehicles-csv-btn"
                onClick={handleExportCsv}
                className="h-9 px-3.5 rounded-xl text-xs font-bold bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)]/80 text-[var(--foreground)] border border-[var(--border)] transition flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--success)]" />
                <span>{L('Catalogue Véhicules (CSV)', 'Каталог авто (CSV)', 'Ավտոմեքենաներ (CSV)', 'ავტომობილები (CSV)')}</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                autoComplete="off"
                onChange={handleImportJson}
                className="hidden"
                id="settings-import-json-input"
              />
              <button
                type="button"
                data-testid="settings-import-json-btn"
                onClick={() => fileInputRef.current?.click()}
                className="h-9 px-3.5 rounded-xl text-xs font-bold bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)]/80 text-[var(--foreground)] border border-[var(--border)] transition flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[var(--primary)]" />
                <span>{L('Importer Base (JSON)', 'Импорт БД (JSON)', 'Ներմուծել (JSON)', 'იმპორტი (JSON)')}</span>
              </button>

              {onOpenAlignerMode && (
                <button
                  type="button"
                  data-testid="settings-open-cerfa-preview-btn"
                  onClick={() => {
                    onClose();
                    onOpenAlignerMode();
                  }}
                  className="h-9 px-3.5 rounded-xl text-xs font-bold bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)]/80 text-[var(--foreground)] border border-[var(--border)] transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>
                    {L('Aperçu Cerfa', 'Предпросмотр Cerfa', 'Cerfa նախադիտում', 'Cerfa ნახვა')} (X:{cerfaCalibration.cerfa_15776_02.offsets.offsetX})
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* 3. Account & Local Cache Card */}
          <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)]">
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <ShieldCheck className="w-4 h-4 text-[var(--success)] shrink-0" />
                <span className="text-[var(--foreground)] font-semibold truncate">{resolvedEmail}</span>
                <span className="px-2 py-0.5 rounded bg-[var(--surface-muted)] border border-[var(--border)] text-[10px] font-bold uppercase text-[var(--primary)] shrink-0">
                  {userRole === 'superadmin' ? 'SUPERADMIN' : activeLegalStatusLabel}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="settings-password-reset-btn"
                  onClick={handlePasswordReset}
                  className="h-8 px-3 rounded-lg text-xs font-semibold bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)]/80 text-[var(--foreground)] border border-[var(--border)] transition inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>{L('Mot de passe', 'Сброс пароля', 'Գաղտնաբառ', 'პაროლი')}</span>
                </button>

                {!confirmClearCache ? (
                  <button
                    type="button"
                    data-testid="settings-clear-cache-btn"
                    onClick={() => setConfirmClearCache(true)}
                    className="h-8 px-3 rounded-lg text-xs font-semibold bg-[var(--ag-expense-color)]/10 hover:bg-[var(--ag-expense-color)]/20 text-[var(--ag-expense-color)] border border-[var(--ag-expense-color)]/30 transition inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{L('Vider cache local', 'Сбросить кэш', 'Մաքրել քեշը', 'ქეშის წაშლა')}</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmClearCache(false)}
                      className="h-8 px-2.5 rounded-lg text-xs bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] cursor-pointer"
                    >
                      {L('Annuler', 'Отмена', 'Չեղարկել', 'გაუქმება')}
                    </button>
                    <button
                      type="button"
                      data-testid="settings-confirm-clear-cache-btn"
                      onClick={handleConfirmClearCache}
                      className="h-8 px-2.5 rounded-lg text-xs font-bold bg-red-600 text-white cursor-pointer"
                    >
                      {L('Confirmer', 'Очистить', 'Հաստատել', 'დადასტურება')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          TEAM / EMPLOYEE ACCESS TAB (Owner only)
      ============================================================ */}
      {displayTab === 'team' && !isEmployee && (
        <TeamAccessSection
          ownerUid={resolvedUserId}
          ownerEmail={resolvedEmail}
          ownerDisplayName={userProfile?.displayName || settings.name}
          garageId={targetGarageId}
          garageName={settings.name}
        />
      )}

      {/* ============================================================
          SUBSCRIPTION TAB (reachable from Upgrade Plan / profile badge)
      ============================================================ */}
      {displayTab === 'subscription' && !isEmployee && (
        <SubscriptionPlanTab
          userId={resolvedUserId}
          userProfile={userProfile}
          plans={subscriptionPlans}
          activeVehiclesCount={allVehiclesCount ?? vehicles.length}
          onPlanUpdated={(updated) => {
            onPlanUpdated?.(updated);
          }}
          onNotify={(type, text) => {
            setStatusMessage({ type, text });
            if (type === 'success') {
              onSubscriptionToast?.(text);
            }
          }}
        />
      )}

      {/* Standalone / Inventory Public Listing Editor Modal (rendered outside Settings form) */}
    </div>
  );

  if (isPage) {
    return (
      <div data-testid="settings-page-view" className="space-y-4">
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 text-[var(--primary)] flex items-center justify-center shrink-0">
              {activeSectionMeta ? (
                <activeSectionMeta.icon className="w-4 h-4" />
              ) : (
                <Building2 className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  data-testid="settings-active-section-heading"
                  className="text-base sm:text-lg font-extrabold text-[var(--foreground)]"
                >
                  {activeSectionMeta?.label ||
                    L('Paramètres & Profil', 'Настройки и профиль', 'Կարգավորումներ և պրոֆիլ', 'პარამეტრები და პროფილი')}
                </h2>
                {settings.name?.trim() && (
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--primary)] truncate max-w-[200px]">
                    {settings.name}
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                {L(
                  'Paramètres du garage et préférences de gestion',
                  'Настройки гаража и параметры работы',
                  'Ավտոսրահի կարգավորումներ և կառավարում',
                  'გარაჟის პარამეტრები და მართვა'
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="settings-page-close-btn"
            onClick={onClose}
            className="h-9 px-3.5 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)]/80 text-[var(--foreground)] border border-[var(--border)] transition flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{L('Retour au parc', 'Назад в парк', 'Վերադառնալ', 'უკან')}</span>
          </button>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4">
          {mainContent}
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="bg-[var(--ag-modal-bg)] border border-[var(--border)] rounded-3xl max-w-4xl w-full shadow-2xl overflow-hidden flex flex-col h-[92vh] max-h-[820px]">
        <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between bg-[var(--card)] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 text-[var(--primary)] flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h2 id="settings-modal-title" className="text-base sm:text-lg font-bold text-[var(--foreground)]">
                {L('Paramètres & Profil', 'Настройки и профиль', 'Կարգավորումներ և պրոֆիլ', 'პარამეტრები და პროფილი')}
              </h2>
              <p className="text-[11px] text-[var(--muted-foreground)] hidden sm:block">
                {L(
                  'Entreprise, Identité visuelle & Signature, Comptabilité & Export, Taxes & Sauvegarde',
                  'Компания, Брендинг и подпись, Учёт и экспорт, Налоги и бэкап',
                  'Ընկերություն, Բրենդինգ, Հաշվապահություն, Հարկեր և պահուստ',
                  'კომპანია, ბრენდინგი და ხელმოწერა, ბუღალტერია, გადასახადები'
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={L('Fermer', 'Закрыть', 'Փակել', 'დახურვა')}
            className="p-2 text-[var(--muted-foreground)] hover:text-[var(--foreground)] rounded-xl hover:bg-[var(--surface-muted)] transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 bg-[var(--background)]/40">
          {mainContent}
        </div>
      </div>
    </div>
  );
};
