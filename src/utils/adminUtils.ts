import {
  BrandPaletteTemplate,
  CardPaddingDensity,
  PlanModulesConfig,
  SubscriptionPlan,
  SubscriptionPlanId,
  SystemThemeConfig,
  ThemePaletteTokens,
  UserProfile,
} from '../types/garage';
import { roundToTwo } from './finance';
import { Language } from './i18nUtils';

import type { BillingCycle } from '../types/garage';

export const SUPERADMIN_BOOTSTRAP_EMAIL = 'blackproduction999@gmail.com';
export const SUPERADMIN_BOOTSTRAP_EMAILS = [
  'blackproduction999@gmail.com',
  'victoria.leroy456@gmail.com',
  'tikjan1983@gmail.com',
] as const;

export function getDefaultPlanModules(planId: SubscriptionPlanId): PlanModulesConfig {
  if (planId === 'enterprise') {
    return {
      cerfaAutofill: true,
      suppliers: true,
      analytics: true,
      exportsBackup: true,
      multiGarage: true,
    };
  }
  if (planId === 'pro') {
    return {
      cerfaAutofill: true,
      suppliers: true,
      analytics: true,
      exportsBackup: true,
      multiGarage: false,
    };
  }
  return {
    cerfaAutofill: false,
    suppliers: false,
    analytics: false,
    exportsBackup: false,
    multiGarage: false,
  };
}

export const DEFAULT_SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'starter',
    name: 'Starter',
    nameFr: 'Starter',
    nameRu: 'Starter',
    nameHy: 'Starter',
    nameKa: 'Starter',
    priceMonthly: 0,
    vehicleLimit: 5,
    isPopular: false,
    modules: getDefaultPlanModules('starter'),
    taglineFr: 'Pour démarrer la gestion du parc',
    taglineRu: 'Для старта и небольшого автопарка',
    taglineHy: 'Սկսելու և փոքր ավտոպարկի համար',
    taglineKa: 'დასაწყებად და მცირე ავტოპარკისთვის',
    featuresFr: [
      'Gestion du parc (jusqu’à 5 véhicules)',
      'Calculateur P&L par véhicule',
      'Remplissage manuel Cerfa 15776*02',
    ],
    featuresRu: [
      'Базовый учёт автопарка (до 5 авто)',
      'Расчёт P&L',
      'Ручное заполнение Cerfa 15776*02',
    ],
    featuresHy: [
      'Ավտոպարկի բազային հաշվառում (մինչև 5 մեքենա)',
      'P&L շահույթի հաշվարկ',
      'Cerfa 15776*02-ի ձեռքով լրացում',
    ],
    featuresKa: [
      'ავტოპარკის საბაზისო აღრიცხვა (5 ავტომდე)',
      'P&L მოგების გათვლა',
      'Cerfa 15776*02-ის ხელით შევსება',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    nameFr: 'Pro',
    nameRu: 'Pro',
    nameHy: 'Pro',
    nameKa: 'Pro',
    priceMonthly: 39,
    vehicleLimit: null,
    isPopular: true,
    modules: getDefaultPlanModules('pro'),
    taglineFr: 'Idéal pour marchands et garages indépendants',
    taglineRu: 'Оптимально для автодилеров и СТО',
    taglineHy: 'Լավագույնը անկախ ավտոդիլերների համար',
    taglineKa: 'საუკეთესოა დამოუკიდებელი დილერებისთვის',
    featuresFr: [
      'Stock de véhicules illimité',
      'Auto-remplissage & export PDF Cerfa 15776*02 (cession officielle)',
      'Fournisseurs, achats & pièces détachées',
      'Analytique détaillée & exports cloud',
    ],
    featuresRu: [
      'Безлимитный склад авто',
      'Автозаполнение и PDF-экспорт Cerfa 15776*02 (акт передачи ТС)',
      'Учёт поставщиков и запчастей',
      'Аналитика P&L, экспорт и бэкап',
    ],
    featuresHy: [
      'Անսահմանափակ ավտոպարկ',
      'Cerfa 15776*02-ի ավտոլրացում և PDF արտահանում',
      'Մատակարարների և պահեստամասերի հաշվառում',
      'Վերլուծություն, արտահանում և պահուստավորում',
    ],
    featuresKa: [
      'ულიმიტო ავტომობილების საწყობი',
      'Cerfa 15776*02-ის ავტოშევსება და PDF ექსპორტი',
      'მომწოდებლებისა და ნაწილების აღრიცხვა',
      'ანალიტიკა, ექსპორტი და სარეზერვო ასლი',
    ],
  },
  {
    id: 'enterprise',
    name: 'Business',
    nameFr: 'Business',
    nameRu: 'Business',
    nameHy: 'Business',
    nameKa: 'Business',
    priceMonthly: 79,
    vehicleLimit: null,
    isPopular: false,
    modules: getDefaultPlanModules('enterprise'),
    taglineFr: 'Pour groupes automobiles multi-sites',
    taglineRu: 'Для сетей автосалонов и нескольких ЮЛ',
    taglineHy: 'Բազմամասնաճյուղ ավտոսրահների ցանցերի համար',
    taglineKa: 'მულტი-ფილიალიანი ავტოქსელებისთვის',
    featuresFr: [
      'Tout ce qui est inclus dans Pro',
      'Mode Multi-garages (plusieurs sites / sociétés)',
      'Analytique financière avancée',
      'Support prioritaire dédié',
    ],
    featuresRu: [
      'Всё из Pro',
      'Режим Мультигараж (несколько филиалов/ЮЛ)',
      'Расширенная аналитика',
      'Приоритетная поддержка',
    ],
    featuresHy: [
      'Ամենը Pro-ից',
      'Մուլտիգարաժ ռեժիմ (մի քանի մասնաճյուղ/ընկերություն)',
      'Ընդլայնված վերլուծություն',
      'Առաջնահերթ աջակցություն',
    ],
    featuresKa: [
      'ყველაფერი Pro-დან',
      'მულტი-გარაჟის რეჟიმი (რამდენიმე ფილიალი/იურ. პირი)',
      'გაფართოებული ანალიტიკა',
      'პრიორიტეტული მხარდაჭერა',
    ],
  },
];

export const ANNUAL_BILLING_DISCOUNT_RATE = 0.2;

export function getPlanRank(planId?: SubscriptionPlanId | null): number {
  if (planId === 'enterprise') return 2;
  if (planId === 'pro') return 1;
  return 0;
}

function normalizePlanModules(
  rawModules: Partial<PlanModulesConfig> | undefined,
  planId: SubscriptionPlanId
): PlanModulesConfig {
  const defaults = getDefaultPlanModules(planId);
  if (!rawModules || typeof rawModules !== 'object') {
    return { ...defaults };
  }
  return {
    cerfaAutofill:
      typeof rawModules.cerfaAutofill === 'boolean'
        ? rawModules.cerfaAutofill
        : defaults.cerfaAutofill,
    suppliers:
      typeof rawModules.suppliers === 'boolean'
        ? rawModules.suppliers
        : defaults.suppliers,
    analytics:
      typeof rawModules.analytics === 'boolean'
        ? rawModules.analytics
        : defaults.analytics,
    exportsBackup:
      typeof rawModules.exportsBackup === 'boolean'
        ? rawModules.exportsBackup
        : defaults.exportsBackup,
    multiGarage:
      typeof rawModules.multiGarage === 'boolean'
        ? rawModules.multiGarage
        : defaults.multiGarage,
  };
}

function normalizeVehicleLimit(
  rawLimit: unknown,
  fallbackLimit: number | null
): number | null {
  if (rawLimit === null) return null;
  if (typeof rawLimit === 'number' && !Number.isNaN(rawLimit)) {
    if (rawLimit >= 9999) return null;
    if (rawLimit >= 1) return Math.round(rawLimit);
  }
  return fallbackLimit;
}

export function normalizeSubscriptionPlans(raw?: unknown): SubscriptionPlan[] {
  const inputArray = Array.isArray(raw) ? (raw as (Partial<SubscriptionPlan> & { id?: string })[]) : [];
  const byId = new Map<SubscriptionPlanId, Partial<SubscriptionPlan>>();
  for (const item of inputArray) {
    if (!item) continue;
    const mappedId: SubscriptionPlanId | null =
      item.id === 'starter' || item.id === 'pro' || item.id === 'enterprise'
        ? item.id
        : item.id === 'business'
        ? 'enterprise'
        : null;
    if (mappedId) {
      byId.set(mappedId, item);
    }
  }
  return DEFAULT_SUBSCRIPTION_PLANS.map((def) => {
    const custom = byId.get(def.id);
    if (!custom) return def;
    const sanitizeFeatures = (
      list: unknown,
      fallback: string[] | undefined,
      legacyReplacement?: string
    ): string[] => {
      if (!Array.isArray(list)) return fallback ? [...fallback] : [];
      return list
        .map((s) => {
          const text = String(s ?? '').trim();
          if (!text) return '';
          if (legacyReplacement && (/13750|13751/i.test(text) || /,\s*DA\b/i.test(text))) {
            return legacyReplacement;
          }
          return text;
        })
        .filter(Boolean);
    };
    const fallbackName =
      typeof custom.name === 'string' && custom.name.trim() ? custom.name.trim() : def.name;
    const pickOptString = (val: unknown, fallback?: string): string | undefined => {
      if (typeof val !== 'string') return fallback;
      const trimmed = val.trim();
      return trimmed || fallback;
    };
    return {
      ...def,
      ...custom,
      id: def.id,
      name: fallbackName,
      nameFr: pickOptString(custom.nameFr, fallbackName),
      nameRu: pickOptString(custom.nameRu, fallbackName),
      nameHy: pickOptString(custom.nameHy, fallbackName),
      nameKa: pickOptString(custom.nameKa, fallbackName),
      taglineFr: typeof custom.taglineFr === 'string' ? custom.taglineFr.trim() : def.taglineFr,
      taglineRu: typeof custom.taglineRu === 'string' ? custom.taglineRu.trim() : def.taglineRu,
      taglineHy: typeof custom.taglineHy === 'string' ? custom.taglineHy.trim() : def.taglineHy,
      taglineKa: typeof custom.taglineKa === 'string' ? custom.taglineKa.trim() : def.taglineKa,
      priceMonthly:
        typeof custom.priceMonthly === 'number' && !Number.isNaN(custom.priceMonthly)
          ? Math.max(0, custom.priceMonthly)
          : def.priceMonthly,
      vehicleLimit: normalizeVehicleLimit(custom.vehicleLimit, def.vehicleLimit),
      isPopular: typeof custom.isPopular === 'boolean' ? custom.isPopular : Boolean(def.isPopular),
      modules: normalizePlanModules(custom.modules, def.id),
      featuresFr: sanitizeFeatures(custom.featuresFr, def.featuresFr, def.featuresFr[1]),
      featuresRu: sanitizeFeatures(custom.featuresRu, def.featuresRu, def.featuresRu[1]),
      featuresHy: sanitizeFeatures(custom.featuresHy, def.featuresHy, def.featuresHy?.[1]),
      featuresKa: sanitizeFeatures(custom.featuresKa, def.featuresKa, def.featuresKa?.[1]),
    };
  });
}

export function computePlanPricing(
  priceMonthly: number,
  billingCycle: BillingCycle
): {
  effectiveMonthly: number;
  billedAmount: number;
  annualSavings: number;
  discountPercent: number;
} {
  const safeMonthly = Math.max(0, Number(priceMonthly) || 0);
  if (billingCycle === 'annual') {
    const effectiveMonthly = roundToTwo(safeMonthly * (1 - ANNUAL_BILLING_DISCOUNT_RATE));
    const billedAmount = roundToTwo(effectiveMonthly * 12);
    const annualSavings = roundToTwo(safeMonthly * 12 - billedAmount);
    return {
      effectiveMonthly,
      billedAmount,
      annualSavings,
      discountPercent: Math.round(ANNUAL_BILLING_DISCOUNT_RATE * 100),
    };
  }
  return {
    effectiveMonthly: roundToTwo(safeMonthly),
    billedAmount: roundToTwo(safeMonthly),
    annualSavings: 0,
    discountPercent: 0,
  };
}

export function getPlanDisplayName(
  plan: Pick<SubscriptionPlan, 'name' | 'nameFr' | 'nameRu' | 'nameHy' | 'nameKa'>,
  lang: Language
): string {
  const localized =
    lang === 'ru'
      ? plan.nameRu
      : lang === 'hy'
      ? plan.nameHy
      : lang === 'ka'
      ? plan.nameKa
      : plan.nameFr;
  return (localized && localized.trim()) || plan.name.trim();
}

export function getPlanBadgeLabel(
  planId: SubscriptionPlanId | undefined | null,
  lang: Language,
  plans?: SubscriptionPlan[]
): string {
  const resolvedId: SubscriptionPlanId =
    planId === 'enterprise' || planId === 'pro' ? planId : 'starter';
  if (plans && plans.length > 0) {
    const matched = plans.find((p) => p.id === resolvedId);
    if (matched) {
      return getPlanDisplayName(matched, lang).toUpperCase();
    }
  }
  if (resolvedId === 'enterprise') return 'BUSINESS';
  if (resolvedId === 'pro') return 'PRO';
  return 'STARTER';
}

export interface PlanCapabilities {
  planId: SubscriptionPlanId;
  vehicleLimit: number;
  rawVehicleLimit: number | null;
  isUnlimitedVehicles: boolean;
  canUseCerfaAutofillAll: boolean;
  canUseSuppliers: boolean;
  canUseDocumentsVault: boolean;
  canUseExportsBackup: boolean;
  canUseMultiGarage: boolean;
  canUseAdvancedAnalytics: boolean;
}

export function getPlanCapabilities(
  planId?: SubscriptionPlanId | null,
  plans: SubscriptionPlan[] = DEFAULT_SUBSCRIPTION_PLANS
): PlanCapabilities {
  const resolvedPlanId: SubscriptionPlanId =
    planId === 'enterprise' || planId === 'pro' ? planId : 'starter';
  const normalizedPlans = normalizeSubscriptionPlans(plans);
  const matched =
    normalizedPlans.find((p) => p.id === resolvedPlanId) ||
    DEFAULT_SUBSCRIPTION_PLANS.find((p) => p.id === resolvedPlanId)!;
  const modules = normalizePlanModules(matched.modules, resolvedPlanId);
  const isUnlimitedVehicles =
    matched.vehicleLimit === null ||
    (typeof matched.vehicleLimit === 'number' && matched.vehicleLimit >= 9999);
  const numericVehicleLimit = isUnlimitedVehicles
    ? 9999
    : Math.max(1, Number(matched.vehicleLimit) || 5);
  const rank = getPlanRank(resolvedPlanId);

  return {
    planId: resolvedPlanId,
    vehicleLimit: numericVehicleLimit,
    rawVehicleLimit: isUnlimitedVehicles ? null : numericVehicleLimit,
    isUnlimitedVehicles,
    canUseCerfaAutofillAll: modules.cerfaAutofill,
    canUseSuppliers: modules.suppliers,
    canUseDocumentsVault:
      rank >= 1 || modules.cerfaAutofill || modules.exportsBackup || modules.suppliers,
    canUseExportsBackup: modules.exportsBackup,
    canUseMultiGarage: modules.multiGarage,
    canUseAdvancedAnalytics: modules.analytics,
  };
}

export const DEFAULT_LIGHT_PALETTE: ThemePaletteTokens = {
  background: '#f1f5f9',
  card: '#ffffff',
  surfaceMuted: '#e2e8f0',
  primary: '#f59e0b',
  primaryForeground: '#0f172a',
  foreground: '#0f172a',
  secondaryForeground: '#334155',
  mutedForeground: '#64748b',
  border: '#cbd5e1',
  success: '#059669',
  warning: '#d97706',
  headerBg: '#ffffff',
  headerText: '#0f172a',
  headerBorder: '#cbd5e1',
  sidebarBg: '#f8fafc',
  sidebarText: '#0f172a',
  navActiveBg: '#f59e0b',
  navActiveText: '#0f172a',
  detailContainerBg: '#ffffff',
  metricBoxBg: '#e2e8f0',
  saleReceiptBg: '#f8fafc',
  detailHeadingColor: '#0f172a',
  profitColor: '#059669',
  expenseColor: '#dc2626',
  tableHeaderBg: '#e2e8f0',
  tableRowHover: '#f1f5f9',
  chartAccent: '#f59e0b',
  modalBg: '#ffffff',
};

export const DEFAULT_DARK_PALETTE: ThemePaletteTokens = {
  background: '#020617',
  card: '#0f172a',
  surfaceMuted: '#1e293b',
  primary: '#f59e0b',
  primaryForeground: '#020617',
  foreground: '#f8fafc',
  secondaryForeground: '#cbd5e1',
  mutedForeground: '#94a3b8',
  border: '#1e293b',
  success: '#34d399',
  warning: '#fbbf24',
  headerBg: '#0f172a',
  headerText: '#f8fafc',
  headerBorder: '#1e293b',
  sidebarBg: '#0a1814',
  sidebarText: '#f8fafc',
  navActiveBg: '#f59e0b',
  navActiveText: '#020617',
  detailContainerBg: '#0f172a',
  metricBoxBg: '#1e293b',
  saleReceiptBg: '#020617',
  detailHeadingColor: '#f59e0b',
  profitColor: '#34d399',
  expenseColor: '#f87171',
  tableHeaderBg: '#020617',
  tableRowHover: '#1e293b',
  chartAccent: '#f59e0b',
  modalBg: '#0f172a',
};

export const CARD_PADDING_VALUES: Record<CardPaddingDensity, string> = {
  compact: '12px',
  comfortable: '16px',
  spacious: '24px',
};

export const SIDEBAR_COLLAPSED_STORAGE_KEY = 'autogarage_sidebar_collapsed';

export const DEFAULT_SYSTEM_THEME_CONFIG: SystemThemeConfig = {
  primaryAccentColor: '#f59e0b',
  cardBorderRadius: '16px',
  buttonBorderRadius: '12px',
  cardPadding: 'comfortable',
  sectionGap: '16px',
  defaultInventoryViewMode: 'grid',
  cerfaAdjustments: {
    offsetX: 0,
    offsetY: 0,
    fontSizeDelta: 0,
    defaultTemplate: 'cerfa_15776_02',
  },
  lightPalette: DEFAULT_LIGHT_PALETTE,
  darkPalette: DEFAULT_DARK_PALETTE,
};

export const ACCENT_COLOR_PRESETS: { name: string; hex: string }[] = [
  { name: 'Amber Gold', hex: '#f59e0b' },
  { name: 'Emerald', hex: '#10b981' },
  { name: 'Cobalt Blue', hex: '#3b82f6' },
  { name: 'Crimson Rose', hex: '#f43f5e' },
  { name: 'Violet', hex: '#8b5cf6' },
];

export interface BrandThemePreset {
  id: string;
  nameFr: string;
  nameRu: string;
  nameHy: string;
  nameKa: string;
  primaryHex: string;
  lightPalette: ThemePaletteTokens;
  darkPalette: ThemePaletteTokens;
}

export const DEFAULT_BRAND_PRESET_ID = 'cobalt_executive';

export const RETIRED_BUILTIN_PRESET_IDS = new Set<string>([
  'stock_amber',
  'crimson_motorsport',
  'violet_studio',
]);

export const BRAND_THEME_PRESETS: BrandThemePreset[] = [
  {
    id: 'cobalt_executive',
    nameFr: 'Cobalt Executive',
    nameRu: 'Кобальт Бизнес',
    nameHy: 'Կոբալտ Բիզնես',
    nameKa: 'კობალტი ბიზნესი',
    primaryHex: '#2563eb',
    lightPalette: {
      ...DEFAULT_LIGHT_PALETTE,
      background: '#f4f6fb',
      card: '#ffffff',
      surfaceMuted: '#e5ebf5',
      primary: '#2563eb',
      primaryForeground: '#ffffff',
      border: '#d0d9e8',
      headerBg: '#ffffff',
      headerBorder: '#d0d9e8',
      sidebarBg: '#f8fafc',
      sidebarText: '#0f172a',
      navActiveBg: '#2563eb',
      navActiveText: '#ffffff',
      detailContainerBg: '#ffffff',
      metricBoxBg: '#e5ebf5',
      saleReceiptBg: '#f4f6fb',
      detailHeadingColor: '#1e40af',
      tableHeaderBg: '#e5ebf5',
      tableRowHover: '#eff4fc',
      chartAccent: '#2563eb',
      modalBg: '#ffffff',
    },
    darkPalette: {
      ...DEFAULT_DARK_PALETTE,
      background: '#060b19',
      card: '#0d152a',
      surfaceMuted: '#16223f',
      primary: '#3b82f6',
      primaryForeground: '#ffffff',
      border: '#1e2c4f',
      headerBg: '#0d152a',
      headerBorder: '#1e2c4f',
      sidebarBg: '#0d152a',
      sidebarText: '#f8fafc',
      navActiveBg: '#3b82f6',
      navActiveText: '#ffffff',
      detailContainerBg: '#0d152a',
      metricBoxBg: '#16223f',
      saleReceiptBg: '#060b19',
      detailHeadingColor: '#60a5fa',
      tableHeaderBg: '#060b19',
      tableRowHover: '#16223f',
      chartAccent: '#3b82f6',
      modalBg: '#0d152a',
    },
  },
  {
    id: 'emerald_atelier',
    nameFr: 'Emerald Atelier',
    nameRu: 'Изумрудный Сервис',
    nameHy: 'Զմրուխտյա Սերվիս',
    nameKa: 'ზურმუხტის სერვისი',
    primaryHex: '#10b981',
    lightPalette: {
      ...DEFAULT_LIGHT_PALETTE,
      background: '#f3f7f5',
      card: '#ffffff',
      surfaceMuted: '#e1ebe6',
      primary: '#059669',
      primaryForeground: '#ffffff',
      border: '#c7d9d0',
      success: '#047857',
      headerBg: '#ffffff',
      headerBorder: '#c7d9d0',
      sidebarBg: '#f8fafc',
      sidebarText: '#0f172a',
      navActiveBg: '#059669',
      navActiveText: '#ffffff',
      detailContainerBg: '#ffffff',
      metricBoxBg: '#e1ebe6',
      saleReceiptBg: '#f3f7f5',
      detailHeadingColor: '#065f46',
      profitColor: '#047857',
      tableHeaderBg: '#e1ebe6',
      tableRowHover: '#ecf4f0',
      chartAccent: '#059669',
      modalBg: '#ffffff',
    },
    darkPalette: {
      ...DEFAULT_DARK_PALETTE,
      background: '#030d0a',
      card: '#0a1814',
      surfaceMuted: '#132822',
      primary: '#10b981',
      primaryForeground: '#022c22',
      border: '#19352c',
      success: '#34d399',
      headerBg: '#0a1814',
      headerBorder: '#19352c',
      sidebarBg: '#0a1814',
      sidebarText: '#f8fafc',
      navActiveBg: '#10b981',
      navActiveText: '#022c22',
      detailContainerBg: '#0a1814',
      metricBoxBg: '#132822',
      saleReceiptBg: '#030d0a',
      detailHeadingColor: '#34d399',
      profitColor: '#34d399',
      tableHeaderBg: '#030d0a',
      tableRowHover: '#132822',
      chartAccent: '#10b981',
      modalBg: '#0a1814',
    },
  },
  {
    id: 'bordeaux_prestige',
    nameFr: 'Bordeaux Prestige',
    nameRu: 'Бордо Престиж',
    nameHy: 'Բորդո Պրեստիժ',
    nameKa: 'ბორდო პრესტიჟი',
    primaryHex: '#881337',
    lightPalette: {
      ...DEFAULT_LIGHT_PALETTE,
      background: '#faf7f8',
      card: '#ffffff',
      surfaceMuted: '#f2e8ec',
      primary: '#881337',
      primaryForeground: '#ffffff',
      foreground: '#1f1216',
      secondaryForeground: '#4a353c',
      mutedForeground: '#7c626a',
      border: '#e5d4da',
      success: '#059669',
      warning: '#d97706',
      headerBg: '#ffffff',
      headerText: '#1f1216',
      headerBorder: '#e5d4da',
      sidebarBg: '#1c0d12',
      sidebarText: '#f8fafc',
      navActiveBg: '#881337',
      navActiveText: '#ffffff',
      detailContainerBg: '#ffffff',
      metricBoxBg: '#f2e8ec',
      saleReceiptBg: '#faf7f8',
      detailHeadingColor: '#881337',
      profitColor: '#059669',
      expenseColor: '#dc2626',
      tableHeaderBg: '#f2e8ec',
      tableRowHover: '#f7eff2',
      chartAccent: '#881337',
      modalBg: '#ffffff',
    },
    darkPalette: {
      ...DEFAULT_DARK_PALETTE,
      background: '#0f080a',
      card: '#190d11',
      surfaceMuted: '#27151b',
      primary: '#be123c',
      primaryForeground: '#ffffff',
      foreground: '#fdf2f4',
      secondaryForeground: '#e2ccd2',
      mutedForeground: '#a88892',
      border: '#331c23',
      success: '#34d399',
      warning: '#fbbf24',
      headerBg: '#190d11',
      headerText: '#fdf2f4',
      headerBorder: '#331c23',
      sidebarBg: '#1c0d12',
      sidebarText: '#f8fafc',
      navActiveBg: '#be123c',
      navActiveText: '#ffffff',
      detailContainerBg: '#190d11',
      metricBoxBg: '#27151b',
      saleReceiptBg: '#0f080a',
      detailHeadingColor: '#fb7185',
      profitColor: '#34d399',
      expenseColor: '#f87171',
      tableHeaderBg: '#0f080a',
      tableRowHover: '#27151b',
      chartAccent: '#be123c',
      modalBg: '#190d11',
    },
  },
  {
    id: 'graphite_titanium',
    nameFr: 'Graphite Titane',
    nameRu: 'Графит Титан',
    nameHy: 'Գրաֆիտ Տիտան',
    nameKa: 'გრაფიტი ტიტანი',
    primaryHex: '#334155',
    lightPalette: {
      ...DEFAULT_LIGHT_PALETTE,
      background: '#f4f6f8',
      card: '#ffffff',
      surfaceMuted: '#e6eaef',
      primary: '#334155',
      primaryForeground: '#ffffff',
      foreground: '#0f172a',
      secondaryForeground: '#334155',
      mutedForeground: '#64748b',
      border: '#d5dce4',
      success: '#059669',
      warning: '#d97706',
      headerBg: '#ffffff',
      headerText: '#0f172a',
      headerBorder: '#d5dce4',
      sidebarBg: '#181b20',
      sidebarText: '#f8fafc',
      navActiveBg: '#334155',
      navActiveText: '#ffffff',
      detailContainerBg: '#ffffff',
      metricBoxBg: '#e6eaef',
      saleReceiptBg: '#f4f6f8',
      detailHeadingColor: '#334155',
      profitColor: '#059669',
      expenseColor: '#dc2626',
      tableHeaderBg: '#e6eaef',
      tableRowHover: '#eef1f5',
      chartAccent: '#334155',
      modalBg: '#ffffff',
    },
    darkPalette: {
      ...DEFAULT_DARK_PALETTE,
      background: '#0d0f12',
      card: '#16191e',
      surfaceMuted: '#22272f',
      primary: '#475569',
      primaryForeground: '#ffffff',
      foreground: '#f1f5f9',
      secondaryForeground: '#cbd5e1',
      mutedForeground: '#94a3b8',
      border: '#2b313b',
      success: '#34d399',
      warning: '#fbbf24',
      headerBg: '#16191e',
      headerText: '#f1f5f9',
      headerBorder: '#2b313b',
      sidebarBg: '#181b20',
      sidebarText: '#f8fafc',
      navActiveBg: '#475569',
      navActiveText: '#ffffff',
      detailContainerBg: '#16191e',
      metricBoxBg: '#22272f',
      saleReceiptBg: '#0d0f12',
      detailHeadingColor: '#94a3b8',
      profitColor: '#34d399',
      expenseColor: '#f87171',
      tableHeaderBg: '#0d0f12',
      tableRowHover: '#22272f',
      chartAccent: '#64748b',
      modalBg: '#16191e',
    },
  },
  {
    id: 'dark_amber',
    nameFr: 'Ambre Foncé',
    nameRu: 'Тёмный Янтарь',
    nameHy: 'Մուգ Սաթ',
    nameKa: 'მუქი ქარვა',
    primaryHex: '#c2410c',
    lightPalette: {
      ...DEFAULT_LIGHT_PALETTE,
      background: '#fbf8f6',
      card: '#ffffff',
      surfaceMuted: '#f3eae4',
      primary: '#c2410c',
      primaryForeground: '#ffffff',
      foreground: '#1c1410',
      secondaryForeground: '#4b382f',
      mutedForeground: '#7c655a',
      border: '#e7d8ce',
      success: '#059669',
      warning: '#d97706',
      headerBg: '#ffffff',
      headerText: '#1c1410',
      headerBorder: '#e7d8ce',
      sidebarBg: '#1a120e',
      sidebarText: '#f8fafc',
      navActiveBg: '#c2410c',
      navActiveText: '#ffffff',
      detailContainerBg: '#ffffff',
      metricBoxBg: '#f3eae4',
      saleReceiptBg: '#fbf8f6',
      detailHeadingColor: '#9a3412',
      profitColor: '#059669',
      expenseColor: '#dc2626',
      tableHeaderBg: '#f3eae4',
      tableRowHover: '#f7f1ed',
      chartAccent: '#c2410c',
      modalBg: '#ffffff',
    },
    darkPalette: {
      ...DEFAULT_DARK_PALETTE,
      background: '#100b08',
      card: '#1a120e',
      surfaceMuted: '#291d17',
      primary: '#ea580c',
      primaryForeground: '#ffffff',
      foreground: '#faf5f2',
      secondaryForeground: '#e2d2c8',
      mutedForeground: '#a89082',
      border: '#36261e',
      success: '#34d399',
      warning: '#fbbf24',
      headerBg: '#1a120e',
      headerText: '#faf5f2',
      headerBorder: '#36261e',
      sidebarBg: '#1a120e',
      sidebarText: '#f8fafc',
      navActiveBg: '#ea580c',
      navActiveText: '#ffffff',
      detailContainerBg: '#1a120e',
      metricBoxBg: '#291d17',
      saleReceiptBg: '#100b08',
      detailHeadingColor: '#fb923c',
      profitColor: '#34d399',
      expenseColor: '#f87171',
      tableHeaderBg: '#100b08',
      tableRowHover: '#291d17',
      chartAccent: '#ea580c',
      modalBg: '#1a120e',
    },
  },
];

function parseHexRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = (hex || '').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    return null;
  }
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((v) => v.toString(16).padStart(2, '0'))
    .join('')}`;
}

export function mixHexColors(hexA: string, hexB: string, weightB: number): string {
  const a = parseHexRgb(hexA);
  const b = parseHexRgb(hexB);
  if (!a || !b) return hexA || hexB || '#3b82f6';
  const t = Math.max(0, Math.min(1, weightB));
  return rgbToHex(
    a.r + (b.r - a.r) * t,
    a.g + (b.g - a.g) * t,
    a.b + (b.b - a.b) * t
  );
}

export function getRelativeLuminance(hex: string): number {
  const rgb = parseHexRgb(hex);
  if (!rgb) return 0;
  const linearize = (channel: number) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * linearize(rgb.r) + 0.7152 * linearize(rgb.g) + 0.0722 * linearize(rgb.b);
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const lumA = getRelativeLuminance(hexA);
  const lumB = getRelativeLuminance(hexB);
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

export function resolveContrastSafeAccent(
  accentHex: string,
  surfaceHex: string,
  minRatio: number = 4.5
): string {
  if (!parseHexRgb(accentHex) || !parseHexRgb(surfaceHex)) {
    return accentHex;
  }
  if (getContrastRatio(accentHex, surfaceHex) >= minRatio) {
    return accentHex;
  }
  const surfaceIsDark = getRelativeLuminance(surfaceHex) < 0.18;
  const targetHex = surfaceIsDark ? '#ffffff' : '#0f172a';
  for (let step = 1; step <= 20; step += 1) {
    const candidate = mixHexColors(accentHex, targetHex, step / 20);
    if (getContrastRatio(candidate, surfaceHex) >= minRatio) {
      return candidate;
    }
  }
  return surfaceIsDark ? '#f8fafc' : '#0f172a';
}

export function resolveSidebarBorderColor(
  sidebarBg: string,
  sidebarText: string,
  headerBg: string,
  headerBorder: string
): string {
  if (!parseHexRgb(sidebarBg) || !parseHexRgb(headerBg)) {
    return headerBorder;
  }
  const sidebarIsDark = getRelativeLuminance(sidebarBg) < 0.18;
  const headerIsDark = getRelativeLuminance(headerBg) < 0.18;
  if (sidebarIsDark !== headerIsDark) {
    return mixHexColors(sidebarBg, sidebarText, 0.14);
  }
  return headerBorder;
}

export function getContrastForeground(hex: string): string {
  const rgb = parseHexRgb(hex);
  if (!rgb) {
    return '#0f172a';
  }
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.52 ? '#0f172a' : '#ffffff';
}

function hydrateSectionTokens(
  baseDefaults: ThemePaletteTokens,
  rawPalette: Partial<ThemePaletteTokens> | undefined,
  mode: 'light' | 'dark',
  baseAccent: string
): ThemePaletteTokens {
  const primary = rawPalette?.primary || baseAccent;
  const primaryForeground =
    rawPalette?.primaryForeground || getContrastForeground(primary);
  const card = rawPalette?.card || baseDefaults.card;
  const background = rawPalette?.background || baseDefaults.background;
  const surfaceMuted = rawPalette?.surfaceMuted || baseDefaults.surfaceMuted;
  const foreground = rawPalette?.foreground || baseDefaults.foreground;
  const border = rawPalette?.border || baseDefaults.border;
  const success = rawPalette?.success || baseDefaults.success;

  return {
    ...baseDefaults,
    primary,
    primaryForeground,
    ...(rawPalette || {}),
    headerBg: rawPalette?.headerBg || card,
    headerText: rawPalette?.headerText || foreground,
    headerBorder: rawPalette?.headerBorder || border,
    sidebarBg: rawPalette?.sidebarBg || baseDefaults.sidebarBg || card,
    sidebarText: rawPalette?.sidebarText || baseDefaults.sidebarText || foreground,
    navActiveBg: rawPalette?.navActiveBg || primary,
    navActiveText:
      rawPalette?.navActiveText ||
      getContrastForeground(rawPalette?.navActiveBg || primary),
    detailContainerBg: rawPalette?.detailContainerBg || card,
    metricBoxBg: rawPalette?.metricBoxBg || surfaceMuted,
    saleReceiptBg:
      rawPalette?.saleReceiptBg ||
      (mode === 'light' ? '#f8fafc' : background),
    detailHeadingColor:
      rawPalette?.detailHeadingColor ||
      (mode === 'light' ? foreground : primary),
    profitColor: rawPalette?.profitColor || success,
    expenseColor: rawPalette?.expenseColor || baseDefaults.expenseColor || '#ef4444',
    tableHeaderBg:
      rawPalette?.tableHeaderBg ||
      (mode === 'light' ? surfaceMuted : background),
    tableRowHover:
      rawPalette?.tableRowHover ||
      (mode === 'light' ? background : surfaceMuted),
    chartAccent: rawPalette?.chartAccent || primary,
    modalBg: rawPalette?.modalBg || card,
  };
}

export function areThemePalettesEqual(
  a?: Partial<ThemePaletteTokens> | null,
  b?: Partial<ThemePaletteTokens> | null
): boolean {
  if (!a || !b) return false;
  const keys = new Set([
    ...(Object.keys(a) as (keyof ThemePaletteTokens)[]),
    ...(Object.keys(b) as (keyof ThemePaletteTokens)[]),
  ]);
  for (const key of keys) {
    const valA = (a[key] || '').trim().toLowerCase();
    const valB = (b[key] || '').trim().toLowerCase();
    if (valA !== valB) return false;
  }
  return true;
}

export function findMatchingBrandPresetId(
  lightPalette?: Partial<ThemePaletteTokens> | null,
  darkPalette?: Partial<ThemePaletteTokens> | null,
  palettes: BrandPaletteTemplate[] = BRAND_THEME_PRESETS
): string | null {
  if (!lightPalette || !darkPalette) return null;
  for (const preset of palettes) {
    if (
      areThemePalettesEqual(lightPalette, preset.lightPalette) &&
      areThemePalettesEqual(darkPalette, preset.darkPalette)
    ) {
      return preset.id;
    }
  }
  return null;
}

function hydrateBrandPaletteTemplate(
  raw: Partial<BrandPaletteTemplate>,
  fallbackPreset?: BrandPaletteTemplate
): BrandPaletteTemplate {
  const baseAccent =
    raw.primaryHex ||
    raw.lightPalette?.primary ||
    fallbackPreset?.primaryHex ||
    DEFAULT_SYSTEM_THEME_CONFIG.primaryAccentColor;

  const lightPalette = hydrateSectionTokens(
    fallbackPreset?.lightPalette || DEFAULT_LIGHT_PALETTE,
    raw.lightPalette,
    'light',
    baseAccent
  );
  const darkPalette = hydrateSectionTokens(
    fallbackPreset?.darkPalette || DEFAULT_DARK_PALETTE,
    raw.darkPalette,
    'dark',
    raw.darkPalette?.primary || fallbackPreset?.darkPalette.primary || baseAccent
  );

  const tpl: BrandPaletteTemplate = {
    id: (raw.id || fallbackPreset?.id || 'custom').trim(),
    nameFr: raw.nameFr || fallbackPreset?.nameFr || raw.nameRu || 'Palette',
    nameRu: raw.nameRu || fallbackPreset?.nameRu || raw.nameFr || 'Палитра',
    nameHy: raw.nameHy || fallbackPreset?.nameHy || raw.nameFr || raw.nameRu || 'Գունապնակ',
    nameKa: raw.nameKa || fallbackPreset?.nameKa || raw.nameFr || raw.nameRu || 'პალიტრა',
    primaryHex: lightPalette.primary || baseAccent,
    lightPalette,
    darkPalette,
  };
  if (raw.isCustom === true || (!fallbackPreset && raw.isCustom !== false)) {
    tpl.isCustom = true;
  }
  if (typeof raw.updatedAt === 'string' && raw.updatedAt) {
    tpl.updatedAt = raw.updatedAt;
  }
  return tpl;
}

export function resolveBrandPalettes(
  rawPalettes?: Partial<BrandPaletteTemplate>[] | null
): BrandPaletteTemplate[] {
  const factoryMap = new Map<string, BrandPaletteTemplate>(
    BRAND_THEME_PRESETS.map((p) => [p.id, p])
  );

  if (!Array.isArray(rawPalettes) || rawPalettes.length === 0) {
    return BRAND_THEME_PRESETS.map((p) => hydrateBrandPaletteTemplate(p, p));
  }

  const seenIds = new Set<string>();
  const resolved: BrandPaletteTemplate[] = [];

  for (const rawItem of rawPalettes) {
    if (!rawItem || typeof rawItem.id !== 'string' || !rawItem.id.trim()) continue;
    const cleanId = rawItem.id.trim();
    if (!rawItem.isCustom && RETIRED_BUILTIN_PRESET_IDS.has(cleanId)) continue;
    if (seenIds.has(cleanId)) continue;
    seenIds.add(cleanId);
    resolved.push(hydrateBrandPaletteTemplate(rawItem, factoryMap.get(cleanId)));
  }

  for (const factoryPreset of BRAND_THEME_PRESETS) {
    if (!seenIds.has(factoryPreset.id)) {
      resolved.push(hydrateBrandPaletteTemplate(factoryPreset, factoryPreset));
    }
  }

  return resolved;
}

export function resolveSystemThemeConfig(
  raw?: Partial<SystemThemeConfig> | null
): SystemThemeConfig {
  const baseAccent = raw?.primaryAccentColor || DEFAULT_SYSTEM_THEME_CONFIG.primaryAccentColor;
  const brandPalettes = resolveBrandPalettes(raw?.brandPalettes);
  const defaultPreset =
    brandPalettes.find((p) => p.id === DEFAULT_BRAND_PRESET_ID) || brandPalettes[0];

  const rawActiveId = typeof raw?.activePresetId === 'string' ? raw.activePresetId.trim() : '';
  const hasActiveInPalettes = Boolean(
    rawActiveId && brandPalettes.some((p) => p.id === rawActiveId)
  );
  const isRetiredActivePreset = Boolean(
    rawActiveId && !hasActiveInPalettes && RETIRED_BUILTIN_PRESET_IDS.has(rawActiveId)
  );
  const hasExplicitPaletteData = Boolean(
    raw?.lightPalette || raw?.darkPalette || raw?.primaryAccentColor
  );
  const matchedActivePreset = hasActiveInPalettes
    ? brandPalettes.find((p) => p.id === rawActiveId)
    : undefined;

  let lightPalette = hydrateSectionTokens(
    DEFAULT_LIGHT_PALETTE,
    raw?.lightPalette,
    'light',
    baseAccent
  );
  let darkPalette = hydrateSectionTokens(
    DEFAULT_DARK_PALETTE,
    raw?.darkPalette,
    'dark',
    baseAccent
  );
  let effectivePrimaryAccent = baseAccent;

  if (isRetiredActivePreset && defaultPreset) {
    lightPalette = { ...defaultPreset.lightPalette };
    darkPalette = { ...defaultPreset.darkPalette };
    effectivePrimaryAccent = defaultPreset.lightPalette.primary || defaultPreset.primaryHex;
  } else if (!hasExplicitPaletteData) {
    const seedPreset = matchedActivePreset || defaultPreset;
    if (seedPreset) {
      lightPalette = { ...seedPreset.lightPalette };
      darkPalette = { ...seedPreset.darkPalette };
      effectivePrimaryAccent = seedPreset.lightPalette.primary || seedPreset.primaryHex;
    }
  }

  const matchedPresetId = findMatchingBrandPresetId(lightPalette, darkPalette, brandPalettes);
  const activePresetId = hasActiveInPalettes
    ? rawActiveId
    : isRetiredActivePreset
    ? defaultPreset?.id || DEFAULT_BRAND_PRESET_ID
    : matchedPresetId || defaultPreset?.id || DEFAULT_BRAND_PRESET_ID;

  return {
    primaryAccentColor: effectivePrimaryAccent,
    cardBorderRadius: raw?.cardBorderRadius || DEFAULT_SYSTEM_THEME_CONFIG.cardBorderRadius,
    buttonBorderRadius: raw?.buttonBorderRadius || DEFAULT_SYSTEM_THEME_CONFIG.buttonBorderRadius,
    cardPadding: raw?.cardPadding || DEFAULT_SYSTEM_THEME_CONFIG.cardPadding,
    sectionGap: raw?.sectionGap || DEFAULT_SYSTEM_THEME_CONFIG.sectionGap,
    defaultInventoryViewMode:
      raw?.defaultInventoryViewMode || DEFAULT_SYSTEM_THEME_CONFIG.defaultInventoryViewMode,
    cerfaAdjustments: {
      ...DEFAULT_SYSTEM_THEME_CONFIG.cerfaAdjustments,
      ...(raw?.cerfaAdjustments || {}),
    },
    lightPalette,
    darkPalette,
    activePresetId,
    brandPalettes,
    ...(typeof raw?.updatedAt === 'string' && raw.updatedAt ? { updatedAt: raw.updatedAt } : {}),
    ...(typeof raw?.updatedBy === 'string' && raw.updatedBy ? { updatedBy: raw.updatedBy } : {}),
  };
}

export function updateDraftPaletteToken(
  config: Partial<SystemThemeConfig> | null | undefined,
  mode: 'light' | 'dark',
  token: keyof ThemePaletteTokens,
  rawHex: string,
  activeThemeMode: 'light' | 'dark'
): SystemThemeConfig {
  const resolved = resolveSystemThemeConfig(config);
  const targetKey = mode === 'light' ? 'lightPalette' : 'darkPalette';
  const currentPalette =
    resolved[targetKey] || (mode === 'light' ? DEFAULT_LIGHT_PALETTE : DEFAULT_DARK_PALETTE);
  const updatedPalette: ThemePaletteTokens = {
    ...currentPalette,
    [token]: rawHex,
  };
  if (token === 'primary') {
    updatedPalette.primaryForeground = getContrastForeground(rawHex);
  }

  return {
    ...resolved,
    primaryAccentColor:
      token === 'primary' && mode === activeThemeMode ? rawHex : resolved.primaryAccentColor,
    [targetKey]: updatedPalette,
  };
}

export function selectBrandPaletteInDraft(
  config: Partial<SystemThemeConfig> | null | undefined,
  paletteId: string
): SystemThemeConfig {
  const resolved = resolveSystemThemeConfig(config);
  const brandPalettes = resolved.brandPalettes || resolveBrandPalettes();
  const target = brandPalettes.find((p) => p.id === paletteId);
  if (!target) return resolved;

  return {
    ...resolved,
    primaryAccentColor: target.lightPalette.primary || target.primaryHex,
    lightPalette: { ...target.lightPalette },
    darkPalette: { ...target.darkPalette },
    activePresetId: target.id,
    brandPalettes,
  };
}

export function commitSelectedPaletteOnSave(
  config: Partial<SystemThemeConfig> | null | undefined,
  nowIso: string = new Date().toISOString()
): SystemThemeConfig {
  const resolved = resolveSystemThemeConfig(config);
  const brandPalettes = resolved.brandPalettes || resolveBrandPalettes();
  const targetId =
    resolved.activePresetId && brandPalettes.some((p) => p.id === resolved.activePresetId)
      ? resolved.activePresetId
      : brandPalettes[0]?.id || DEFAULT_BRAND_PRESET_ID;

  const lightPalette = resolved.lightPalette || DEFAULT_LIGHT_PALETTE;
  const darkPalette = resolved.darkPalette || DEFAULT_DARK_PALETTE;

  const updatedPalettes = brandPalettes.map((palette) =>
    palette.id === targetId
      ? {
          ...palette,
          primaryHex: lightPalette.primary || resolved.primaryAccentColor,
          lightPalette: { ...lightPalette },
          darkPalette: { ...darkPalette },
          updatedAt: nowIso,
        }
      : palette
  );

  return {
    ...resolved,
    activePresetId: targetId,
    brandPalettes: updatedPalettes,
  };
}

export function resetSelectedPaletteToFactory(
  config: Partial<SystemThemeConfig> | null | undefined
): SystemThemeConfig {
  const resolved = resolveSystemThemeConfig(config);
  const brandPalettes = resolved.brandPalettes || resolveBrandPalettes();
  const targetId =
    resolved.activePresetId && brandPalettes.some((p) => p.id === resolved.activePresetId)
      ? resolved.activePresetId
      : brandPalettes[0]?.id || DEFAULT_BRAND_PRESET_ID;

  const factoryPreset = BRAND_THEME_PRESETS.find((p) => p.id === targetId);
  const resetLight = { ...(factoryPreset?.lightPalette || DEFAULT_LIGHT_PALETTE) };
  const resetDark = { ...(factoryPreset?.darkPalette || DEFAULT_DARK_PALETTE) };
  const resetPrimaryHex = factoryPreset?.primaryHex || DEFAULT_SYSTEM_THEME_CONFIG.primaryAccentColor;

  const updatedPalettes = brandPalettes.map((palette) => {
    if (palette.id !== targetId) return palette;
    const next: BrandPaletteTemplate = {
      ...palette,
      primaryHex: resetPrimaryHex,
      lightPalette: resetLight,
      darkPalette: resetDark,
    };
    delete next.updatedAt;
    return next;
  });

  return {
    ...resolved,
    primaryAccentColor: resetPrimaryHex,
    lightPalette: resetLight,
    darkPalette: resetDark,
    activePresetId: targetId,
    brandPalettes: updatedPalettes,
  };
}

export function createBrandPaletteTemplate(
  config: Partial<SystemThemeConfig> | null | undefined,
  name: string,
  nowIso: string = new Date().toISOString()
): SystemThemeConfig {
  const resolved = resolveSystemThemeConfig(config);
  const trimmed = name.trim();
  if (!trimmed) return resolved;

  const brandPalettes = resolved.brandPalettes || resolveBrandPalettes();
  const slugBase = trimmed
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  const newId = `custom_${slugBase || 'palette'}_${Date.now().toString(36)}`;
  const lightPalette = { ...(resolved.lightPalette || DEFAULT_LIGHT_PALETTE) };
  const darkPalette = { ...(resolved.darkPalette || DEFAULT_DARK_PALETTE) };

  const newTemplate: BrandPaletteTemplate = {
    id: newId,
    nameFr: trimmed,
    nameRu: trimmed,
    nameHy: trimmed,
    nameKa: trimmed,
    primaryHex: lightPalette.primary || resolved.primaryAccentColor,
    lightPalette,
    darkPalette,
    isCustom: true,
    updatedAt: nowIso,
  };

  return {
    ...resolved,
    activePresetId: newId,
    brandPalettes: [...brandPalettes, newTemplate],
  };
}

export function renameBrandPaletteTemplate(
  config: Partial<SystemThemeConfig> | null | undefined,
  paletteId: string,
  newName: string,
  nowIso: string = new Date().toISOString()
): SystemThemeConfig {
  const resolved = resolveSystemThemeConfig(config);
  const trimmed = newName.trim();
  if (!trimmed) return resolved;

  const brandPalettes = (resolved.brandPalettes || resolveBrandPalettes()).map((p) =>
    p.id === paletteId
      ? {
          ...p,
          nameFr: trimmed,
          nameRu: trimmed,
          nameHy: trimmed,
          nameKa: trimmed,
          updatedAt: nowIso,
        }
      : p
  );

  return {
    ...resolved,
    brandPalettes,
  };
}

export function deleteCustomBrandPaletteTemplate(
  config: Partial<SystemThemeConfig> | null | undefined,
  paletteId: string
): SystemThemeConfig {
  const resolved = resolveSystemThemeConfig(config);
  const brandPalettes = resolved.brandPalettes || resolveBrandPalettes();
  const target = brandPalettes.find((p) => p.id === paletteId);
  if (!target || !target.isCustom) return resolved;

  const remaining = brandPalettes.filter((p) => p.id !== paletteId);
  const nextActive =
    resolved.activePresetId === paletteId
      ? remaining[0] || BRAND_THEME_PRESETS[0]
      : remaining.find((p) => p.id === resolved.activePresetId) || remaining[0];

  return {
    ...resolved,
    primaryAccentColor: nextActive.lightPalette.primary || nextActive.primaryHex,
    lightPalette: { ...nextActive.lightPalette },
    darkPalette: { ...nextActive.darkPalette },
    activePresetId: nextActive.id,
    brandPalettes: remaining,
  };
}

export function normalizeGarageBrandPaletteId(
  selectedBrandPaletteId?: string | null,
  brandPalettes: BrandPaletteTemplate[] = resolveBrandPalettes()
): string {
  const cleanId = (selectedBrandPaletteId || '').trim();
  if (!cleanId || cleanId === 'default') {
    return '';
  }
  if (brandPalettes.some((p) => p.id === cleanId)) {
    return cleanId;
  }
  const cobaltFallback = brandPalettes.find((p) => p.id === DEFAULT_BRAND_PRESET_ID);
  return cobaltFallback?.id || brandPalettes[0]?.id || DEFAULT_BRAND_PRESET_ID;
}

export function resolveEffectiveSystemThemeForGarage(
  systemConfig: Partial<SystemThemeConfig> | null | undefined,
  selectedBrandPaletteId?: string | null
): SystemThemeConfig {
  const resolved = resolveSystemThemeConfig(systemConfig);
  const brandPalettes = resolved.brandPalettes || resolveBrandPalettes();
  const normalizedId = normalizeGarageBrandPaletteId(selectedBrandPaletteId, brandPalettes);
  if (!normalizedId) {
    return resolved;
  }
  const chosen = brandPalettes.find((p) => p.id === normalizedId);
  if (!chosen) {
    return resolved;
  }
  return {
    ...resolved,
    primaryAccentColor: chosen.lightPalette.primary || chosen.primaryHex,
    lightPalette: { ...chosen.lightPalette },
    darkPalette: { ...chosen.darkPalette },
    activePresetId: chosen.id,
  };
}

export function isSuperAdminUser(params: {
  email?: string | null;
  emailVerified?: boolean;
  profile?: Pick<UserProfile, 'role'> | null;
}): boolean {
  if (params.profile?.role === 'superadmin' || params.profile?.role === 'platform_owner') {
    return true;
  }
  if (
    params.email &&
    SUPERADMIN_BOOTSTRAP_EMAILS.some(
      (e) => e.toLowerCase() === params.email!.toLowerCase()
    ) &&
    params.emailVerified !== false
  ) {
    return true;
  }
  return false;
}

export interface AdminDashboardMetrics {
  totalUsers: number;
  activeGarages: number;
  monthlyRevenueMRR: number;
  totalActiveVehicles: number;
  trialAccounts: number;
  pastDueAccounts: number;
  planCounts: Record<SubscriptionPlanId, number>;
}

export function computeAdminDashboardMetrics(
  accounts: UserProfile[],
  plans: SubscriptionPlan[] = DEFAULT_SUBSCRIPTION_PLANS
): AdminDashboardMetrics {
  const planPriceMap = new Map<SubscriptionPlanId, number>();
  for (const p of plans) {
    planPriceMap.set(p.id, p.priceMonthly);
  }

  let monthlyRevenueMRR = 0;
  let activeGarages = 0;
  let totalActiveVehicles = 0;
  let trialAccounts = 0;
  let pastDueAccounts = 0;

  const planCounts: Record<SubscriptionPlanId, number> = {
    starter: 0,
    pro: 0,
    enterprise: 0,
  };

  for (const acc of accounts) {
    planCounts[acc.planId] = (planCounts[acc.planId] || 0) + 1;
    totalActiveVehicles += Number(acc.activeVehiclesCount) || 0;

    if (acc.subscriptionStatus === 'active') {
      activeGarages += 1;
      const price = acc.mrrAmount > 0 ? acc.mrrAmount : (planPriceMap.get(acc.planId) ?? 0);
      monthlyRevenueMRR += price;
    } else if (acc.subscriptionStatus === 'trial') {
      activeGarages += 1;
      trialAccounts += 1;
    } else if (acc.subscriptionStatus === 'past_due') {
      pastDueAccounts += 1;
    }
  }

  return {
    totalUsers: accounts.length,
    activeGarages,
    monthlyRevenueMRR: roundToTwo(monthlyRevenueMRR),
    totalActiveVehicles,
    trialAccounts,
    pastDueAccounts,
    planCounts,
  };
}

export function getSystemThemeSignature(
  config: Partial<SystemThemeConfig> | null | undefined
): string {
  const resolved = resolveSystemThemeConfig(config);
  return JSON.stringify({
    primaryAccentColor: resolved.primaryAccentColor,
    cardBorderRadius: resolved.cardBorderRadius,
    buttonBorderRadius: resolved.buttonBorderRadius,
    cardPadding: resolved.cardPadding,
    sectionGap: resolved.sectionGap,
    defaultInventoryViewMode: resolved.defaultInventoryViewMode,
    activePresetId: resolved.activePresetId,
    lightPalette: resolved.lightPalette,
    darkPalette: resolved.darkPalette,
    brandPalettes: (resolved.brandPalettes || []).map((p) => ({
      id: p.id,
      nameFr: p.nameFr,
      nameRu: p.nameRu,
      nameHy: p.nameHy,
      nameKa: p.nameKa,
      primaryHex: p.primaryHex,
      isCustom: Boolean(p.isCustom),
      lightPalette: p.lightPalette,
      darkPalette: p.darkPalette,
    })),
  });
}

export function getAppliedThemeCssSignature(
  config: Partial<SystemThemeConfig> | null | undefined,
  themeMode: 'dark' | 'light'
): string {
  const resolved = resolveSystemThemeConfig(config);
  const palette =
    themeMode === 'light'
      ? resolved.lightPalette || DEFAULT_LIGHT_PALETTE
      : resolved.darkPalette || DEFAULT_DARK_PALETTE;
  return JSON.stringify({
    themeMode,
    cardBorderRadius: resolved.cardBorderRadius,
    buttonBorderRadius: resolved.buttonBorderRadius,
    cardPadding: resolved.cardPadding,
    sectionGap: resolved.sectionGap,
    palette,
  });
}

export function applySystemThemeVariables(
  config: SystemThemeConfig,
  themeMode?: 'dark' | 'light'
): void {
  if (typeof document === 'undefined') return;
  const resolved = resolveSystemThemeConfig(config);
  const root = document.documentElement;
  const mode: 'dark' | 'light' =
    themeMode || (root.classList.contains('theme-light') ? 'light' : 'dark');
  const palette =
    mode === 'light'
      ? resolved.lightPalette || DEFAULT_LIGHT_PALETTE
      : resolved.darkPalette || DEFAULT_DARK_PALETTE;

  const primaryFg = palette.primaryForeground || getContrastForeground(palette.primary);

  root.style.setProperty('--background', palette.background);
  root.style.setProperty('--card', palette.card);
  root.style.setProperty('--surface-muted', palette.surfaceMuted);
  root.style.setProperty('--primary', palette.primary);
  root.style.setProperty('--primary-foreground', primaryFg);
  root.style.setProperty('--foreground', palette.foreground);
  root.style.setProperty('--secondary-foreground', palette.secondaryForeground);
  root.style.setProperty('--muted-foreground', palette.mutedForeground);
  root.style.setProperty('--border', palette.border);
  root.style.setProperty('--success', palette.success);
  root.style.setProperty('--warning', palette.warning);

  root.style.setProperty('--ag-accent', palette.primary);
  root.style.setProperty('--ag-card-radius', resolved.cardBorderRadius || '16px');
  root.style.setProperty('--ag-button-radius', resolved.buttonBorderRadius || '12px');
  root.style.setProperty(
    '--ag-card-padding',
    CARD_PADDING_VALUES[resolved.cardPadding || 'comfortable'] || '16px'
  );
  root.style.setProperty('--ag-section-gap', resolved.sectionGap || '16px');

  // Section-by-section CSS custom properties
  const headerBg = palette.headerBg || palette.card;
  const headerBorder = palette.headerBorder || palette.border;
  const sidebarBg = palette.sidebarBg || headerBg;
  const sidebarText = palette.sidebarText || palette.headerText || palette.foreground;
  const sidebarBorder = resolveSidebarBorderColor(sidebarBg, sidebarText, headerBg, headerBorder);
  const sidebarAccent = resolveContrastSafeAccent(palette.primary, sidebarBg, 4.5);

  root.style.setProperty('--ag-header-bg', headerBg);
  root.style.setProperty('--ag-header-text', palette.headerText || palette.foreground);
  root.style.setProperty('--ag-header-border', headerBorder);
  root.style.setProperty('--ag-sidebar-bg', sidebarBg);
  root.style.setProperty('--ag-sidebar-text', sidebarText);
  root.style.setProperty('--ag-sidebar-border', sidebarBorder);
  root.style.setProperty('--ag-sidebar-accent', sidebarAccent);
  root.style.setProperty('--ag-info-color', mode === 'light' ? '#0284c7' : '#38bdf8');
  root.style.setProperty('--ag-nav-active-bg', palette.navActiveBg || palette.primary);
  root.style.setProperty(
    '--ag-nav-active-text',
    palette.navActiveText || getContrastForeground(palette.navActiveBg || palette.primary)
  );
  root.style.setProperty('--ag-detail-bg', palette.detailContainerBg || palette.card);
  root.style.setProperty('--ag-metric-bg', palette.metricBoxBg || palette.surfaceMuted);
  root.style.setProperty('--ag-receipt-bg', palette.saleReceiptBg || palette.background);
  root.style.setProperty(
    '--ag-detail-heading',
    palette.detailHeadingColor || (mode === 'light' ? palette.foreground : palette.primary)
  );
  root.style.setProperty('--ag-profit-color', palette.profitColor || palette.success);
  root.style.setProperty('--ag-expense-color', palette.expenseColor || '#ef4444');
  root.style.setProperty('--ag-table-header-bg', palette.tableHeaderBg || palette.background);
  root.style.setProperty('--ag-table-row-hover', palette.tableRowHover || palette.surfaceMuted);
  root.style.setProperty('--ag-chart-accent', palette.chartAccent || palette.primary);
  root.style.setProperty('--ag-modal-bg', palette.modalBg || palette.card);
}

import {
  DynamicExpenseCategory,
  FeatureFlagsConfig,
  GlobalTextOverrides,
} from '../types/garage';

export const DEFAULT_FEATURE_FLAGS: FeatureFlagsConfig = {
  cerfaGenerator: true,
  pnlCalculator: true,
  expenseAnalytics: true,
  multiGarage: true,
  repairChecklist: true,
  suppliersModule: true,
  documentsModule: true,
  exportsBackup: true,
};

export function normalizeFeatureFlags(
  raw?: Partial<FeatureFlagsConfig> | Record<string, unknown> | null
): FeatureFlagsConfig {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    cerfaGenerator:
      typeof source.cerfaGenerator === 'boolean'
        ? source.cerfaGenerator
        : DEFAULT_FEATURE_FLAGS.cerfaGenerator,
    pnlCalculator:
      typeof source.pnlCalculator === 'boolean'
        ? source.pnlCalculator
        : DEFAULT_FEATURE_FLAGS.pnlCalculator,
    expenseAnalytics:
      typeof source.expenseAnalytics === 'boolean'
        ? source.expenseAnalytics
        : DEFAULT_FEATURE_FLAGS.expenseAnalytics,
    multiGarage:
      typeof source.multiGarage === 'boolean'
        ? source.multiGarage
        : DEFAULT_FEATURE_FLAGS.multiGarage,
    repairChecklist:
      typeof source.repairChecklist === 'boolean'
        ? source.repairChecklist
        : DEFAULT_FEATURE_FLAGS.repairChecklist,
    suppliersModule:
      typeof source.suppliersModule === 'boolean'
        ? source.suppliersModule
        : DEFAULT_FEATURE_FLAGS.suppliersModule,
    documentsModule:
      typeof source.documentsModule === 'boolean'
        ? source.documentsModule
        : DEFAULT_FEATURE_FLAGS.documentsModule,
    exportsBackup:
      typeof source.exportsBackup === 'boolean'
        ? source.exportsBackup
        : DEFAULT_FEATURE_FLAGS.exportsBackup,
  };
}

export function isViewAllowedByFeatureFlags(
  view: string,
  flags: FeatureFlagsConfig
): boolean {
  switch (view) {
    case 'analytics':
      return flags.expenseAnalytics;
    case 'suppliers':
      return flags.suppliersModule;
    case 'documents':
      return flags.documentsModule;
    case 'exports':
      return flags.exportsBackup;
    default:
      return true;
  }
}

export function resolveEffectiveFeatureFlagsForPlan(
  globalFlags: FeatureFlagsConfig,
  planId?: SubscriptionPlanId | null,
  isSuperAdmin: boolean = false,
  plans: SubscriptionPlan[] = DEFAULT_SUBSCRIPTION_PLANS
): FeatureFlagsConfig {
  if (isSuperAdmin) {
    return globalFlags;
  }
  const caps = getPlanCapabilities(planId, plans);
  return {
    ...globalFlags,
    multiGarage: globalFlags.multiGarage && caps.canUseMultiGarage,
    suppliersModule: globalFlags.suppliersModule && caps.canUseSuppliers,
    exportsBackup: globalFlags.exportsBackup && caps.canUseExportsBackup,
    expenseAnalytics: globalFlags.expenseAnalytics && caps.canUseAdvancedAnalytics,
  };
}

export const EXPENSE_CATEGORY_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;

export const EXPENSE_CATEGORY_ICON_OPTIONS: {
  id: string;
  labelFr: string;
  labelRu: string;
  labelHy: string;
  labelKa: string;
}[] = [
  { id: 'Truck', labelFr: 'Transport / Plateau', labelRu: 'Эвакуатор / Доставка', labelHy: 'Տեղափոխում / Էվակուատոր', labelKa: 'ტრანსპორტირება / ევაკუატორი' },
  { id: 'Fuel', labelFr: 'Carburant', labelRu: 'Топливо', labelHy: 'Վառելիք', labelKa: 'საწვავი' },
  { id: 'Droplets', labelFr: 'Fluides & Huiles', labelRu: 'Жидкости и масла', labelHy: 'Հեղուկներ և յուղեր', labelKa: 'სითხეები და ზეთები' },
  { id: 'FileCheck', labelFr: 'Contrôle Technique', labelRu: 'Техосмотр / CT', labelHy: 'Տեխզննում / CT', labelKa: 'ტექდათვალიერება / CT' },
  { id: 'Sparkles', labelFr: 'Lavage / Detailing', labelRu: 'Мойка / Детейлинг', labelHy: 'Լվացում / Դեթեյլինգ', labelKa: 'რეცხვა / დეტეილინგი' },
  { id: 'FileText', labelFr: 'Carte Grise / Admin', labelRu: 'Документы / Carte Grise', labelHy: 'Փաստաթղթեր / Carte Grise', labelKa: 'დოკუმენტები / Carte Grise' },
  { id: 'ShieldCheck', labelFr: 'Assurance', labelRu: 'Страховка', labelHy: 'Ապահովագրություն', labelKa: 'დაზღვევა' },
  { id: 'Wrench', labelFr: 'Pièces / Mécanique', labelRu: 'Запчасти / Ремонт', labelHy: 'Պահեստամասեր / Վերանորոգում', labelKa: 'ნაწილები / შეკეთება' },
  { id: 'Activity', labelFr: 'Diagnostic / Expertise', labelRu: 'Диагностика', labelHy: 'Ախտորոշում / Փորձաքննություն', labelKa: 'დიაგნოსტიკა' },
  { id: 'Package', labelFr: 'Accessoires / Colis', labelRu: 'Комплектующие', labelHy: 'Պարագաներ', labelKa: 'აქსესუარები' },
  { id: 'Car', labelFr: 'Préparation véhicule', labelRu: 'Подготовка авто', labelHy: 'Մեքենայի նախապատրաստում', labelKa: 'ავტომობილის მომზადება' },
  { id: 'Tag', labelFr: 'Marketing / Annonce', labelRu: 'Реклама / Тег', labelHy: 'Գովազդ / Պիտակ', labelKa: 'მარკეტინგი / რეკლამა' },
  { id: 'Coins', labelFr: 'Autre dépense', labelRu: 'Прочее', labelHy: 'Այլ ծախսեր', labelKa: 'სხვა ხარჯები' },
];

export function normalizeExpenseCategorySlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .replace(/[\s]+/g, '_')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_{2,}/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 64);
}

export function resolveNewExpenseCategoryId(params: {
  rawId?: string;
  fallbackLabel: string;
  existingIds: string[];
  suffix?: string;
}): {
  id: string;
  error?: 'invalid_id' | 'too_long' | 'duplicate_id';
} {
  const trimmedInput = (params.rawId ?? '').trim();
  const existingSet = new Set(params.existingIds);

  if (trimmedInput) {
    if (trimmedInput.length > 64) {
      return { id: '', error: 'too_long' };
    }
    const normalized = normalizeExpenseCategorySlug(trimmedInput);
    if (!normalized || !EXPENSE_CATEGORY_ID_REGEX.test(normalized)) {
      return { id: '', error: 'invalid_id' };
    }
    if (existingSet.has(normalized)) {
      return { id: normalized, error: 'duplicate_id' };
    }
    return { id: normalized };
  }

  const baseRaw = normalizeExpenseCategorySlug(params.fallbackLabel.toLowerCase()) || 'cat';
  const suffix =
    (params.suffix || Date.now().toString().slice(-4)).replace(/[^a-zA-Z0-9_-]/g, '') || '1';
  const maxBaseLen = Math.max(1, 64 - suffix.length - 1);
  const base = baseRaw.slice(0, maxBaseLen).replace(/[_-]+$/g, '') || 'cat';
  let candidate = `${base}_${suffix}`.slice(0, 64);
  let counter = 1;
  while (existingSet.has(candidate)) {
    const extra = `_${counter}`;
    const trimmedBase =
      base.slice(0, Math.max(1, 64 - suffix.length - 1 - extra.length)).replace(/[_-]+$/g, '') ||
      'cat';
    candidate = `${trimmedBase}_${suffix}${extra}`;
    counter += 1;
  }
  return { id: candidate };
}

export const DEFAULT_DYNAMIC_EXPENSE_CATEGORIES: DynamicExpenseCategory[] = [
  { id: 'parts_labor', labelFr: 'Pièces & Réparations', labelRu: 'Запчасти и ремонт', labelHy: 'Պահեստամասեր և վերանորոգում', labelKa: 'ნაწილები და შეკეთება', icon: 'Wrench', defaultAmount: 0, order: 0 },
  { id: 'transport', labelFr: 'Transport / Rapatriement', labelRu: 'Доставка / Эвакуатор', labelHy: 'Տեղափոխում / Էվակուատոր', labelKa: 'ტრანსპორტირება / ევაკუატორი', icon: 'Truck', defaultAmount: 0, order: 1 },
  { id: 'fuel', labelFr: 'Carburant', labelRu: 'Топливо', labelHy: 'Վառելիք', labelKa: 'საწვავი', icon: 'Fuel', defaultAmount: 0, order: 2 },
  { id: 'fluids', labelFr: 'Fluides & Huiles', labelRu: 'Жидкости и масла', labelHy: 'Հեղուկներ և յուղեր', labelKa: 'სითხეები და ზეთები', icon: 'Droplets', defaultAmount: 0, order: 2.5 },
  { id: 'controle_technique', labelFr: 'Contrôle Technique', labelRu: 'Техосмотр (Contrôle Technique)', labelHy: 'Տեխզննում (Contrôle Technique)', labelKa: 'ტექდათვალიერება (Contrôle Technique)', icon: 'FileCheck', defaultAmount: 0, order: 3 },
  { id: 'detailing', labelFr: 'Lavage / Detailing', labelRu: 'Мойка / Детейлинг', labelHy: 'Լվացում / Դեթեյլինգ', labelKa: 'რეცხვა / დეტეილინგი', icon: 'Sparkles', defaultAmount: 0, order: 4 },
  { id: 'admin', labelFr: 'Frais Administratifs / Carte Grise', labelRu: 'Оформление и Carte Grise', labelHy: 'Պետտուրքեր և Carte Grise', labelKa: 'ადმინისტრაციული ხარჯები და Carte Grise', icon: 'FileText', defaultAmount: 0, order: 5 },
  { id: 'insurance', labelFr: 'Assurance garage / Flotte transit', labelRu: 'Страховка автопарка / Транзит', labelHy: 'Ավտոպարկի ապահովագրություն / Տրանզիտ', labelKa: 'ავტოპარკის დაზღვევა / ტრანზიტი', icon: 'ShieldCheck', defaultAmount: 0, order: 6 },
  { id: 'other', labelFr: 'Autre dépense', labelRu: 'Прочие расходы', labelHy: 'Այլ ծախսեր', labelKa: 'სხვა ხარჯები', icon: 'Coins', defaultAmount: 0, order: 7 },
];

export function sortExpenseCategories(
  categories: DynamicExpenseCategory[]
): DynamicExpenseCategory[] {
  return [...categories].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
}

export function resolveLocalizedLabel(
  key: string,
  lang: Language,
  baseText: string,
  overrides: GlobalTextOverrides
): string {
  const entry = overrides[key];
  if (entry) {
    const custom = entry[lang];
    if (custom !== undefined && custom.trim() !== '') {
      return custom;
    }
  }
  return baseText;
}

export function cleanGlobalTextOverrides(raw: GlobalTextOverrides): GlobalTextOverrides {
  const cleaned: GlobalTextOverrides = {};
  for (const [k, v] of Object.entries(raw || {})) {
    if (!v || typeof v !== 'object') continue;
    const fr = v.fr || '';
    const ru = v.ru || '';
    const hy = v.hy || '';
    const ka = v.ka || '';
    const color = v.color?.trim() || '';
    if (
      fr.trim() !== '' ||
      ru.trim() !== '' ||
      hy.trim() !== '' ||
      ka.trim() !== '' ||
      color !== ''
    ) {
      cleaned[k] = {
        fr,
        ru,
        hy,
        ka,
        ...(color ? { color } : {}),
      };
    }
  }
  return cleaned;
}

export function resolveLocalizedColor(
  key: string,
  overrides: GlobalTextOverrides
): string | undefined {
  const entry = overrides[key];
  const color = entry?.color?.trim();
  if (!color) return undefined;
  return color;
}

export type TranslationCategoryId =
  | 'all'
  | 'navigation'
  | 'inventory'
  | 'vehicle_detail'
  | 'sale_report'
  | 'statuses'
  | 'analytics'
  | 'forms';

export const TRANSLATION_CATEGORIES: {
  id: TranslationCategoryId;
  labelFr: string;
  labelRu: string;
  labelHy: string;
  labelKa: string;
}[] = [
  { id: 'all', labelFr: 'Tout', labelRu: 'Все', labelHy: 'Բոլորը', labelKa: 'ყველა' },
  { id: 'navigation', labelFr: 'Navigation & En-tête', labelRu: 'Навигация и шапка', labelHy: 'Նավիգացիա', labelKa: 'ნავიგაცია' },
  { id: 'inventory', labelFr: 'Inventaire & Garages', labelRu: 'Инвентарь и гаражи', labelHy: 'Ավտոպարկ և սրահներ', labelKa: 'ინვენტარი და გარაჟები' },
  { id: 'vehicle_detail', labelFr: 'Fiche Véhicule & P&L', labelRu: 'Карточка авто и P&L', labelHy: 'Ավտոմեքենայի քարտ և P&L', labelKa: 'ავტომობილის ბარათი და P&L' },
  { id: 'sale_report', labelFr: 'Rapport Financier', labelRu: 'Финансовый отчёт', labelHy: 'Ֆինանսական հաշվետվություն', labelKa: 'ფინანსური ანგარიში' },
  { id: 'statuses', labelFr: 'Statuts', labelRu: 'Статусы', labelHy: 'Կարգավիճակներ', labelKa: 'სტატუსები' },
  { id: 'analytics', labelFr: 'Analytique', labelRu: 'Аналитика', labelHy: 'Վերլուծություն', labelKa: 'ანალიტიკა' },
  { id: 'forms', labelFr: 'Formulaires & Docs', labelRu: 'Формы и документы', labelHy: 'Ձևաթղթեր և փաստաթղթեր', labelKa: 'ფორმები და დოკუმენტები' },
];

export function getTranslationKeyCategory(key: string): Exclude<TranslationCategoryId, 'all'> {
  if (key.startsWith('saleReport')) return 'sale_report';
  if (key.startsWith('analytics')) return 'analytics';
  if (key.startsWith('status') && key !== 'statusLabel') return 'statuses';
  if (
    [
      'appName',
      'appSubtitle',
      'proDealer',
      'studioView',
      'mobileView',
      'newVehicle',
      'openNewTab',
      'demoFleet',
      'loading',
      'signIn',
      'signOut',
      'allGarages',
      'headerTotalInStock',
      'headerPrepRepair',
      'headerForSale',
      'settingsLabel',
      'liveSync',
      'totalFleet',
      'inStockLabel',
      'vehiclesCount',
      'activeStock',
      'capitalInvested',
      'globalMargin',
      'realizedProfit',
    ].includes(key)
  ) {
    return 'navigation';
  }
  if (
    key.startsWith('search') ||
    key.startsWith('clear') ||
    key.startsWith('sort') ||
    key.startsWith('view') ||
    key.startsWith('empty') ||
    key.startsWith('card') ||
    key.startsWith('selectGarage') ||
    key.startsWith('createGarage') ||
    key.startsWith('enterGarage') ||
    key.startsWith('garagePrep') ||
    [
      'boughtOn',
      'purchaseAndExpenses',
      'realizedSalePrice',
      'targetSalePrice',
      'netMargin',
      'marginPercent',
      'roiPercent',
      'manageDossier',
      'addVehicleBtn',
      'loadDemoBtn',
      'thVehicleYear',
      'thPlate',
      'thMileage',
      'thPurchasePrice',
      'thSalePrice',
      'dossierBtn',
    ].includes(key)
  ) {
    return 'inventory';
  }
  if (
    key.startsWith('tab') ||
    key.startsWith('pnl') ||
    key.startsWith('repair') ||
    key.startsWith('generalExpense') ||
    key.startsWith('techSpec') ||
    key.startsWith('commercialStatus') ||
    [
      'backToFleet',
      'recordSaleBtn',
      'invoicePdfBtn',
      'editVehicleTitle',
      'deleteVehicleTitle',
      'confirmDelete',
      'statusLabel',
      'purchasePriceLabel',
      'acquiredOn',
      'workshopRepairsLabel',
      'partsAndLaborBreakdown',
      'generalExpensesLabel',
      'expensesCount',
      'totalCapitalInvestedLabel',
      'expensesSum',
      'soldTo',
      'inListing',
      'netProfitLabel',
      'netProfitPendingHint',
      'make',
      'model',
      'trimVersion',
      'year',
      'mileage',
      'vinOrPlate',
      'vinFieldLabel',
      'plateFieldLabel',
      'purchaseDate',
      'targetSalePriceInput',
      'saleValidated',
      'buyer',
      'phone',
      'email',
      'billingAddress',
      'netSalePrice',
      'downloadInvoicePdf',
      'inStockNotice',
      'recordSaleAndDetails',
      'completedCount',
      'manageAllRepairs',
      'newRepairBtn',
      'newExpenseBtn',
      'totalCumulativeRepairs',
      'totalCumulativeExpenses',
      'thTaskDesc',
      'thStatus',
      'thPartsCost',
      'thLaborCost',
      'thTotalTask',
      'thActions',
      'thCategory',
      'thDescription',
      'thDate',
      'thAmount',
    ].includes(key)
  ) {
    return 'vehicle_detail';
  }
  return 'forms';
}

