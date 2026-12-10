import {
  AppUserProfileType,
  FeatureFlagsConfig,
  FrenchTaxConfiguration,
  PlatformAuditActionType,
  PlatformAuditChange,
  PlatformAuditLogEntry,
  PlatformAuditSection,
  UserProfile,
  VatRegime,
} from '../types/garage';
import {
  DEFAULT_FEATURE_FLAGS,
  isSuperAdminUser,
  normalizeFeatureFlags,
} from './adminUtils';
import {
  createDefaultFrenchTaxConfig,
  FRENCH_TAX_DEFAULTS,
  roundCurrency,
} from './frenchTaxEngine';
import { Language, pickLocalized } from './i18nUtils';

export type AdminTab =
  | 'dashboard'
  | 'users'
  | 'expenses'
  | 'features'
  | 'tax_defaults'
  | 'audit_log'
  | 'texts'
  | 'design'
  | 'billing'
  | 'cerfa';

export const ADMIN_ROUTE_PATHS: Record<AdminTab, string> = {
  dashboard: '/admin',
  users: '/admin/users',
  expenses: '/admin/expenses',
  features: '/admin/platform-settings/feature-flags',
  tax_defaults: '/admin/settings/tax_defaults',
  audit_log: '/admin/platform-settings/audit-log',
  texts: '/admin/ui-customization',
  design: '/admin/branding',
  billing: '/admin/billing',
  cerfa: '/admin/cerfa',
};

const TAB_PATH_ALIASES: Record<string, AdminTab> = {
  '/admin': 'dashboard',
  '/admin/dashboard': 'dashboard',
  '/admin/users': 'users',
  '/admin/expenses': 'expenses',
  '/admin/features': 'features',
  '/admin/feature-flags': 'features',
  '/admin/platform-settings': 'features',
  '/admin/platform-settings/feature-flags': 'features',
  '/admin/tax_defaults': 'tax_defaults',
  '/admin/tax-defaults': 'tax_defaults',
  '/admin/settings/tax_defaults': 'tax_defaults',
  '/admin/settings/tax-defaults': 'tax_defaults',
  '/admin/audit-log': 'audit_log',
  '/admin/audit_log': 'audit_log',
  '/admin/platform-settings/audit-log': 'audit_log',
  '/admin/texts': 'texts',
  '/admin/ui-customization': 'texts',
  '/admin/design': 'design',
  '/admin/branding': 'design',
  '/admin/billing': 'billing',
  '/admin/cerfa': 'cerfa',
};

const TAB_QUERY_ALIASES: Record<string, AdminTab> = {
  dashboard: 'dashboard',
  users: 'users',
  expenses: 'expenses',
  features: 'features',
  'feature-flags': 'features',
  feature_flags: 'features',
  tax_defaults: 'tax_defaults',
  'tax-defaults': 'tax_defaults',
  audit_log: 'audit_log',
  'audit-log': 'audit_log',
  texts: 'texts',
  design: 'design',
  billing: 'billing',
  cerfa: 'cerfa',
};

export function normalizeRoutePath(pathname: string): string {
  const clean = (pathname || '/').trim().replace(/\/+$/, '');
  return clean === '' ? '/' : clean.toLowerCase();
}

export function isAdminRoutePath(pathname: string, search: string = ''): boolean {
  const normalized = normalizeRoutePath(pathname);
  if (normalized === '/admin' || normalized.startsWith('/admin/')) {
    return true;
  }
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  return params.get('view') === 'admin' || params.get('mode') === 'admin';
}

export function resolveAdminTabFromLocation(
  pathname: string,
  search: string = ''
): AdminTab {
  const params = new URLSearchParams(search.startsWith('?') ? search : `?${search}`);
  const tabParam = (params.get('tab') || '').trim().toLowerCase();
  if (tabParam in TAB_QUERY_ALIASES) {
    return TAB_QUERY_ALIASES[tabParam];
  }
  const normalized = normalizeRoutePath(pathname);
  if (normalized in TAB_PATH_ALIASES) {
    return TAB_PATH_ALIASES[normalized];
  }
  return 'dashboard';
}

export function buildAdminUrlForTab(tab: AdminTab): string {
  return ADMIN_ROUTE_PATHS[tab] || '/admin';
}

export function canManagePlatformAdminSettings(params: {
  email?: string | null;
  emailVerified?: boolean;
  profile?: Pick<UserProfile, 'role'> | null;
  isEmployee?: boolean;
}): boolean {
  if (params.isEmployee) {
    return false;
  }
  return isSuperAdminUser({
    email: params.email,
    emailVerified: params.emailVerified,
    profile: params.profile,
  });
}

export interface FeatureFlagDescriptor {
  key: keyof FeatureFlagsConfig;
  moduleCode: string;
  category: 'modules' | 'financial' | 'documents';
  titleFr: string;
  titleRu: string;
  titleHy: string;
  titleKa: string;
  descFr: string;
  descRu: string;
  descHy: string;
  descKa: string;
}

export const FEATURE_FLAG_CATALOG: ReadonlyArray<FeatureFlagDescriptor> = [
  {
    key: 'multiGarage',
    moduleCode: 'module_multi_garage',
    category: 'modules',
    titleFr: 'Multi-Garage & Espaces de travail',
    titleRu: 'Мультигараж и переключатель пространств',
    titleHy: 'Բազմագարաժ և տարածքների ընտրիչ',
    titleKa: 'მრავალფარეხი და სივრცეების გადამრთველი',
    descFr: 'Masque la création/sélection multi-garages et charge directement le garage principal.',
    descRu: 'Скрывает создание и выбор нескольких гаражей, автоматически загружая основной гараж пользователя.',
    descHy: 'Թաքցնում է մի քանի գարաժների ստեղծումն ու ընտրությունը՝ բեռնելով հիմնական գարաժը։',
    descKa: 'მალავს რამდენიმე გარაჟის შექმნას და პირდაპირ ტვირთავს მთავარ გარაჟს.',
  },
  {
    key: 'expenseAnalytics',
    moduleCode: 'module_expense_analytics',
    category: 'financial',
    titleFr: 'Analytique détaillée & Graphiques P&L',
    titleRu: 'Аналитика и P&L (графики и расходы)',
    titleHy: 'Վերլուծություն և P&L գրաֆիկներ',
    titleKa: 'ანალიტიკა და P&L გრაფიკები',
    descFr: 'Masque l’onglet « Analytique & P&L » et bloque l’accès direct aux graphiques.',
    descRu: 'Скрывает раздел «Аналитика и P&L» в меню навигации и блокирует прямой доступ к графикам.',
    descHy: 'Թաքցնում է «Վերլուծություն և P&L» բաժինը և արգելափակում մուտքը գրաֆիկներին։',
    descKa: 'მალავს «ანალიტიკა და P&L» ჩანართს და ბლოკავს გრაფიკებზე წვდომას.',
  },
  {
    key: 'suppliersModule',
    moduleCode: 'module_suppliers_purchases',
    category: 'modules',
    titleFr: 'Fournisseurs & Achats',
    titleRu: 'Поставщики и закупки',
    titleHy: 'Մատակարարներ և գնումներ',
    titleKa: 'მომწოდებლები და შესყიდვები',
    descFr: 'Masque l’onglet « Fournisseurs & Achats » et bloque l’accès au module.',
    descRu: 'Скрывает раздел «Поставщики и закупки» в боковом меню и блокирует доступ к модулю.',
    descHy: 'Թաքցնում է «Մատակարարներ և գնումներ» բաժինը և արգելափակում մուտքը։',
    descKa: 'მალავს «მომწოდებლები და შესყიდვები» ჩანართს და ბლოკავს მოდულს.',
  },
  {
    key: 'documentsModule',
    moduleCode: 'module_documents_vault',
    category: 'documents',
    titleFr: 'Coffre-fort Documentaire',
    titleRu: 'Документы (хранилище досье и файлов)',
    titleHy: 'Փաստաթղթերի պահոց',
    titleKa: 'დოკუმენტების საცავი',
    descFr: 'Masque l’onglet « Documents » et bloque l’accès au coffre-fort.',
    descRu: 'Скрывает раздел «Документы» в боковом меню и блокирует доступ к хранилищу файлов.',
    descHy: 'Թաքցնում է «Փաստաթղթեր» բաժինը և արգելափակում պահոցի մուտքը։',
    descKa: 'მალავს «დოკუმენტები» ჩანართს და ბლოკავს საცავს.',
  },
  {
    key: 'cerfaGenerator',
    moduleCode: 'module_cerfa_generator',
    category: 'documents',
    titleFr: 'Générateur Cerfa 15776*02',
    titleRu: 'Генератор Cerfa 15776*02 и Aligner Mode',
    titleHy: 'Cerfa 15776*02 գեներատոր և Aligner Mode',
    titleKa: 'Cerfa 15776*02 გენერატორი და Aligner Mode',
    descFr: 'Masque la génération et les boutons Cerfa dans les fiches véhicules et Documents.',
    descRu: 'Отключает генерацию и кнопки Cerfa в карточке автомобиля и разделе Документы.',
    descHy: 'Անջատում է Cerfa կոճակներն ու գեներացումը մեքենայի քարտում և Փաստաթղթերում։',
    descKa: 'თიშავს Cerfa ღილაკებსა და გენერაციას მანქანის ბარათსა და დოკუმენტებში.',
  },
  {
    key: 'exportsBackup',
    moduleCode: 'module_exports_backup',
    category: 'documents',
    titleFr: 'Exports & Sauvegardes (CSV / Factur-X)',
    titleRu: 'Экспорт и Бэкап (CSV / Excel / Factur-X)',
    titleHy: 'Արտահանում և պահուստավորում (CSV / Excel / Factur-X)',
    titleKa: 'ექსპორტი და სარეზერვო ასლი (CSV / Excel / Factur-X)',
    descFr: 'Masque l’onglet « Exports & Sauvegardes » et bloque l’accès aux exports.',
    descRu: 'Скрывает раздел «Экспорт и Бэкап» в боковом меню и блокирует доступ к выгрузкам.',
    descHy: 'Թաքցնում է «Արտահանում և պահուստավորում» բաժինը և արգելափակում մուտքը։',
    descKa: 'მალავს «ექსპორტი და ბექაფი» ჩანართს და ბლოკავს ექსპორტს.',
  },
  {
    key: 'pnlCalculator',
    moduleCode: 'module_pnl_calculator',
    category: 'financial',
    titleFr: 'Calculateur P&L & Rentabilité',
    titleRu: 'Калькулятор маржи P&L в реальном времени',
    titleHy: 'P&L շահութաբերության հաշվիչ',
    titleKa: 'P&L მარჟის კალკულატორი',
    descFr: 'Masque la marge globale, les blocs P&L sur les cartes et le bandeau P&L.',
    descRu: 'Скрывает общую маржу в шапке, блоки прибыли на карточках и P&L баннер в досье.',
    descHy: 'Թաքցնում է ընդհանուր մարժան, շահույթի բլոկները և P&L վահանակը։',
    descKa: 'მალავს საერთო მარჟას, მოგების ბლოკებს და P&L ბანერს.',
  },
  {
    key: 'repairChecklist',
    moduleCode: 'module_repair_checklist',
    category: 'modules',
    titleFr: 'Checklist Réparations & Atelier',
    titleRu: 'Чек-лист ремонта и задач сервиса',
    titleHy: 'Վերանորոգման ստուգացանկ և սպասարկում',
    titleKa: 'შეკეთების ჩეკ-ლისტი და სერვისი',
    descFr: 'Masque l’onglet « Travaux & Réparations » et le widget d’avancement.',
    descRu: 'Скрывает вкладку «Ремонт и чек-лист» и виджет прогресса ремонта в досье авто.',
    descHy: 'Թաքցնում է «Վերանորոգում և ստուգացանկ» ներդիրը և առաջընթացի վիդջեթը։',
    descKa: 'მალავს «შეკეთება და ჩეკ-ლისტი» ჩანართს და პროგრესის ვიჯეტს.',
  },
];

export function computeFeatureFlagDiffs(
  prevFlags: FeatureFlagsConfig,
  nextFlags: FeatureFlagsConfig,
  lang: Language = 'ru'
): PlatformAuditChange[] {
  const prev = normalizeFeatureFlags(prevFlags);
  const next = normalizeFeatureFlags(nextFlags);
  const diffs: PlatformAuditChange[] = [];

  for (const item of FEATURE_FLAG_CATALOG) {
    if (prev[item.key] !== next[item.key]) {
      const label = pickLocalized(lang, {
        fr: item.titleFr,
        ru: item.titleRu,
        hy: item.titleHy,
        ka: item.titleKa,
      });
      diffs.push({
        field: item.key,
        label: `${label} (${item.moduleCode})`,
        oldValue: prev[item.key] ? 'active' : 'disabled',
        newValue: next[item.key] ? 'active' : 'disabled',
      });
    }
  }

  return diffs;
}

export interface TaxDefaultsDraftStrings {
  socialContributionRate: string;
  microSocialRateServices: string;
  versementLiberatoireRate: string;
  microTurnoverLimitSales: string;
  microTurnoverLimitServices: string;
  vatFranchiseThresholdSales: string;
  vatFranchiseMajorThresholdSales: string;
  vatFranchiseThresholdServices: string;
  vatFranchiseMajorThresholdServices: string;
  microBicAbattementPercent: string;
  microBicIncomeTaxRate: string;
  corporateTaxRateReduced: string;
  corporateTaxRateStandard: string;
  reducedIsThreshold: string;
  vatRatePercent: string;
}

export type TaxDefaultsFieldKey = keyof TaxDefaultsDraftStrings;

export function taxConfigToDraftStrings(
  cfg: Partial<FrenchTaxConfiguration> | null | undefined
): TaxDefaultsDraftStrings {
  const microRef = createDefaultFrenchTaxConfig('micro_entreprise');
  const base = createDefaultFrenchTaxConfig('micro_entreprise', cfg || undefined);
  const pickMicroPercent = (val: unknown, fallback: number): string => {
    if (typeof val === 'number' && Number.isFinite(val)) {
      if (val === 0 && cfg?.legalStatus === 'particulier') {
        return String(fallback);
      }
      return String(val);
    }
    return String(fallback);
  };

  return {
    socialContributionRate: pickMicroPercent(
      cfg?.socialContributionRate,
      microRef.socialContributionRate
    ),
    microSocialRateServices: String(
      base.microSocialRateServices ?? FRENCH_TAX_DEFAULTS.MICRO_SOCIAL_RATE_SERVICES
    ),
    versementLiberatoireRate: pickMicroPercent(
      cfg?.versementLiberatoireRate,
      microRef.versementLiberatoireRate
    ),
    microTurnoverLimitSales: String(
      base.microTurnoverLimitSales ?? FRENCH_TAX_DEFAULTS.MICRO_TURNOVER_LIMIT_SALES
    ),
    microTurnoverLimitServices: String(
      base.microTurnoverLimitServices ?? FRENCH_TAX_DEFAULTS.MICRO_TURNOVER_LIMIT_SERVICES
    ),
    vatFranchiseThresholdSales: String(
      base.vatFranchiseThresholdSales ?? FRENCH_TAX_DEFAULTS.VAT_FRANCHISE_SALES
    ),
    vatFranchiseMajorThresholdSales: String(
      base.vatFranchiseMajorThresholdSales ?? FRENCH_TAX_DEFAULTS.VAT_FRANCHISE_MAJOR_SALES
    ),
    vatFranchiseThresholdServices: String(
      base.vatFranchiseThresholdServices ?? FRENCH_TAX_DEFAULTS.VAT_FRANCHISE_SERVICES
    ),
    vatFranchiseMajorThresholdServices: String(
      base.vatFranchiseMajorThresholdServices ?? FRENCH_TAX_DEFAULTS.VAT_FRANCHISE_MAJOR_SERVICES
    ),
    microBicAbattementPercent: pickMicroPercent(
      cfg?.microBicAbattementPercent,
      microRef.microBicAbattementPercent
    ),
    microBicIncomeTaxRate: pickMicroPercent(
      cfg?.microBicIncomeTaxRate,
      microRef.microBicIncomeTaxRate
    ),
    corporateTaxRateReduced: String(
      base.corporateTaxRateReduced ?? FRENCH_TAX_DEFAULTS.IS_REDUCED_RATE
    ),
    corporateTaxRateStandard: String(
      base.corporateTaxRateStandard ?? FRENCH_TAX_DEFAULTS.IS_STANDARD_RATE
    ),
    reducedIsThreshold: String(
      base.reducedIsThreshold ?? FRENCH_TAX_DEFAULTS.IS_REDUCED_THRESHOLD
    ),
    vatRatePercent: String(
      base.vatRatePercent ?? FRENCH_TAX_DEFAULTS.STANDARD_VAT_RATE
    ),
  };
}

function parseStrictFiniteNumber(raw: string): number | null {
  const trimmed = (raw ?? '').trim().replace(/\s+/g, '').replace(',', '.');
  if (!trimmed) return null;
  if (!/^[+-]?\d+(\.\d+)?$/.test(trimmed)) {
    return null;
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return null;
  return num;
}

export interface TaxDefaultsValidationResult {
  isValid: boolean;
  errors: Partial<Record<TaxDefaultsFieldKey, string>>;
  config: FrenchTaxConfiguration | null;
}

export function validateFrenchTaxDefaultsDraft(params: {
  draft: TaxDefaultsDraftStrings;
  defaultProfileType: AppUserProfileType;
  versementLiberatoireEnabled: boolean;
  vatRegime?: VatRegime;
  previousConfig?: FrenchTaxConfiguration;
  lang?: Language;
}): TaxDefaultsValidationResult {
  const {
    draft,
    defaultProfileType,
    versementLiberatoireEnabled,
    vatRegime = 'franchise_base',
    previousConfig,
    lang = 'ru',
  } = params;

  const errors: Partial<Record<TaxDefaultsFieldKey, string>> = {};
  const errRequired = pickLocalized(lang, {
    fr: 'Valeur numérique requise',
    ru: 'Введите корректное число',
    hy: 'Մուտքագրեք վավեր թիվ',
    ka: 'შეიყვანეთ სწორი რიცხვი',
  });
  const errNegative = pickLocalized(lang, {
    fr: 'La valeur ne peut pas être négative',
    ru: 'Значение не может быть отрицательным',
    hy: 'Արժեքը չի կարող բացասական լինել',
    ka: 'მნიშვნელობა არ შეიძლება იყოს უარყოფითი',
  });
  const errPercentRange = pickLocalized(lang, {
    fr: 'Le pourcentage doit être compris entre 0 et 100 %',
    ru: 'Процент должен быть в диапазоне от 0 до 100%',
    hy: 'Տոկոսը պետք է լինի 0-ից 100% միջակայքում',
    ka: 'პროცენტი უნდა იყოს 0-დან 100%-მდე დიაპაზონში',
  });
  const errMaxAmount = pickLocalized(lang, {
    fr: 'Montant maximum autorisé : 100 000 000 €',
    ru: 'Максимально допустимый порог: 100 000 000 €',
    hy: 'Առավելագույն թույլատրելի գումարը՝ 100 000 000 €',
    ka: 'მაქსიმალური დასაშვები ლიმიტი: 100 000 000 €',
  });
  const errMajorBelowBase = pickLocalized(lang, {
    fr: 'Le seuil majoré doit être supérieur ou égal au seuil de base',
    ru: 'Повышенный порог (majoré) должен быть ≥ базового порога',
    hy: 'Բարձրացված շեմը պետք է լինի >= բազային շեմից',
    ka: 'გაზრდილი ზღვარი უნდა იყოს >= საბაზისო ზღვარზე',
  });

  const validatePercent = (key: TaxDefaultsFieldKey, skip = false): number => {
    if (skip) return 0;
    const parsed = parseStrictFiniteNumber(draft[key]);
    if (parsed === null) {
      errors[key] = errRequired;
      return 0;
    }
    if (parsed < 0) {
      errors[key] = errNegative;
      return 0;
    }
    if (parsed > 100) {
      errors[key] = errPercentRange;
      return 0;
    }
    return roundCurrency(parsed);
  };

  const validateMoney = (key: TaxDefaultsFieldKey, minPositive = false): number => {
    const parsed = parseStrictFiniteNumber(draft[key]);
    if (parsed === null) {
      errors[key] = errRequired;
      return 0;
    }
    if (parsed < 0) {
      errors[key] = errNegative;
      return 0;
    }
    if (minPositive && parsed === 0) {
      errors[key] = pickLocalized(lang, {
        fr: 'Le seuil doit être supérieur à 0 €',
        ru: 'Порог должен быть больше 0 €',
        hy: 'Շեմը պետք է մեծ լինի 0 €-ից',
        ka: 'ზღვარი უნდა აღემატებოდეს 0 €-ს',
      });
      return 0;
    }
    if (parsed > 100_000_000) {
      errors[key] = errMaxAmount;
      return 0;
    }
    return roundCurrency(parsed);
  };

  const socialContributionRate = validatePercent('socialContributionRate', false);
  const microSocialRateServices = validatePercent('microSocialRateServices', false);
  const versementLiberatoireRate = validatePercent(
    'versementLiberatoireRate',
    !versementLiberatoireEnabled
  );
  const microBicAbattementPercent = validatePercent('microBicAbattementPercent', false);
  const microBicIncomeTaxRate = validatePercent('microBicIncomeTaxRate', false);

  const microTurnoverLimitSales = validateMoney('microTurnoverLimitSales', true);
  const microTurnoverLimitServices = validateMoney('microTurnoverLimitServices', true);
  const vatFranchiseThresholdSales = validateMoney('vatFranchiseThresholdSales', false);
  const vatFranchiseMajorThresholdSales = validateMoney('vatFranchiseMajorThresholdSales', false);
  const vatFranchiseThresholdServices = validateMoney('vatFranchiseThresholdServices', false);
  const vatFranchiseMajorThresholdServices = validateMoney(
    'vatFranchiseMajorThresholdServices',
    false
  );

  if (
    !errors.vatFranchiseThresholdSales &&
    !errors.vatFranchiseMajorThresholdSales &&
    vatFranchiseMajorThresholdSales < vatFranchiseThresholdSales
  ) {
    errors.vatFranchiseMajorThresholdSales = errMajorBelowBase;
  }

  if (
    !errors.vatFranchiseThresholdServices &&
    !errors.vatFranchiseMajorThresholdServices &&
    vatFranchiseMajorThresholdServices < vatFranchiseThresholdServices
  ) {
    errors.vatFranchiseMajorThresholdServices = errMajorBelowBase;
  }

  const corporateTaxRateReduced = validatePercent('corporateTaxRateReduced', false);
  const corporateTaxRateStandard = validatePercent('corporateTaxRateStandard', false);
  const reducedIsThreshold = validateMoney('reducedIsThreshold', true);
  const vatRatePercent = validatePercent('vatRatePercent', vatRegime === 'franchise_base');

  if (Object.keys(errors).length > 0) {
    return { isValid: false, errors, config: null };
  }

  const base = createDefaultFrenchTaxConfig('micro_entreprise', {
    effectiveDates: previousConfig?.effectiveDates,
  });

  const config: FrenchTaxConfiguration = {
    ...base,
    legalStatus: 'micro_entreprise',
    businessTaxRegime: 'micro',
    defaultProfileType,
    socialContributionRate,
    microSocialRateServices,
    microTurnoverLimitSales,
    microTurnoverLimitServices,
    versementLiberatoireEnabled,
    versementLiberatoireRate: versementLiberatoireEnabled ? versementLiberatoireRate : 0,
    microBicAbattementPercent,
    microBicIncomeTaxRate,
    vatFranchiseThresholdSales,
    vatFranchiseMajorThresholdSales,
    vatFranchiseThresholdServices,
    vatFranchiseMajorThresholdServices,
    corporateTaxRateReduced,
    corporateTaxRateStandard,
    corporateTaxCustomRate: corporateTaxRateStandard,
    reducedIsThreshold,
    vatRegime,
    vatRatePercent: vatRegime === 'franchise_base' ? 0 : vatRatePercent,
  };

  return { isValid: true, errors: {}, config };
}

interface TaxAuditFieldMeta {
  key: keyof FrenchTaxConfiguration;
  label: string;
  suffix?: string;
}

const TAX_AUDIT_FIELDS: ReadonlyArray<TaxAuditFieldMeta> = [
  { key: 'defaultProfileType', label: 'Default Profile Mode' },
  { key: 'legalStatus', label: 'Default Legal Status' },
  { key: 'socialContributionRate', label: 'URSSAF Micro (Ventes)', suffix: '%' },
  { key: 'microSocialRateServices', label: 'URSSAF Micro (Services)', suffix: '%' },
  { key: 'versementLiberatoireEnabled', label: 'Versement Libératoire' },
  { key: 'versementLiberatoireRate', label: 'Versement Libératoire Rate', suffix: '%' },
  { key: 'microTurnoverLimitSales', label: 'Plafond CA Ventes', suffix: '€' },
  { key: 'microTurnoverLimitServices', label: 'Plafond CA Services', suffix: '€' },
  { key: 'vatFranchiseThresholdSales', label: 'Franchise TVA Ventes (Base)', suffix: '€' },
  { key: 'vatFranchiseMajorThresholdSales', label: 'Franchise TVA Ventes (Majoré)', suffix: '€' },
  { key: 'vatFranchiseThresholdServices', label: 'Franchise TVA Services (Base)', suffix: '€' },
  { key: 'vatFranchiseMajorThresholdServices', label: 'Franchise TVA Services (Majoré)', suffix: '€' },
  { key: 'microBicAbattementPercent', label: 'Abattement Micro-BIC', suffix: '%' },
  { key: 'microBicIncomeTaxRate', label: 'IR Micro-BIC estimé', suffix: '%' },
  { key: 'corporateTaxRateReduced', label: 'IS Taux Réduit', suffix: '%' },
  { key: 'corporateTaxRateStandard', label: 'IS Taux Normal', suffix: '%' },
  { key: 'reducedIsThreshold', label: 'Plafond IS Réduit', suffix: '€' },
  { key: 'vatRegime', label: 'Régime TVA par défaut' },
  { key: 'vatRatePercent', label: 'Taux TVA standard', suffix: '%' },
];

function formatAuditScalar(value: unknown, suffix?: string): string {
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (value === undefined || value === null || value === '') return '—';
  return suffix ? `${String(value)} ${suffix}` : String(value);
}

export function computeTaxDefaultsDiffs(
  prevConfig: FrenchTaxConfiguration,
  nextConfig: FrenchTaxConfiguration
): PlatformAuditChange[] {
  const diffs: PlatformAuditChange[] = [];
  for (const meta of TAX_AUDIT_FIELDS) {
    const oldRaw = prevConfig[meta.key];
    const newRaw = nextConfig[meta.key];
    if (oldRaw !== newRaw) {
      diffs.push({
        field: String(meta.key),
        label: meta.label,
        oldValue: formatAuditScalar(oldRaw, meta.suffix),
        newValue: formatAuditScalar(newRaw, meta.suffix),
      });
    }
  }
  return diffs;
}

export function buildPlatformAuditEntry(params: {
  id?: string;
  section: PlatformAuditSection;
  actionType: PlatformAuditActionType;
  actorUid: string;
  actorEmail: string;
  actorRole: 'superadmin' | 'platform_owner';
  targetDoc: string;
  summary: string;
  changes: PlatformAuditChange[];
  timestamp?: string;
}): PlatformAuditLogEntry {
  const timestamp = params.timestamp || new Date().toISOString();
  const id =
    params.id ||
    `audit_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

  return {
    id,
    section: params.section,
    actionType: params.actionType,
    actorUid: (params.actorUid || 'superadmin').slice(0, 128),
    actorEmail: (params.actorEmail || 'admin@platform').slice(0, 160),
    actorRole: params.actorRole,
    targetDoc: params.targetDoc.slice(0, 160),
    summary: params.summary.slice(0, 240),
    changes: params.changes.slice(0, 40),
    timestamp,
  };
}

export function getFeatureFlagsSummaryCounts(flags: FeatureFlagsConfig): {
  active: number;
  disabled: number;
  total: number;
} {
  const normalized = normalizeFeatureFlags(flags);
  const keys = Object.keys(DEFAULT_FEATURE_FLAGS) as (keyof FeatureFlagsConfig)[];
  const active = keys.filter((k) => Boolean(normalized[k])).length;
  return {
    active,
    disabled: keys.length - active,
    total: keys.length,
  };
}
