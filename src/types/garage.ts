import type {
  CustomEquipmentOption,
  EquipmentTemplate,
} from '../utils/vehicleEquipmentCatalog';
import type { CompletedRepairTemplate } from '../utils/completedRepairsUtils';

export type SystemVehicleStatus = 'preparation' | 'repair' | 'for_sale' | 'sold';

export type VehicleStatus = SystemVehicleStatus | (string & {});

export type VoDeskStatusType = 'fixe' | 'libre';

export interface VoDeskStatusItem {
  id: string;
  label: string;
  visible: boolean;
  type: VoDeskStatusType;
}

export type RepairTaskStatus = 'todo' | 'in_progress' | 'done';

export type GeneralExpenseCategory =
  | 'transport'
  | 'controle_technique'
  | 'detailing'
  | 'admin'
  | 'fuel'
  | 'insurance'
  | 'other';

export interface VehicleDocument {
  id: string;
  name: string;
  url: string;
  date: string;
  type: string;
}

export type AppUserProfileType = 'particulier' | 'micro_entrepreneur';

export type VehiclePurchaseStatus = 'micro' | 'particulier';

export type VehiclePurchaseBasis = 'company' | 'private';

export type LegalStatus =
  | 'particulier'
  | 'micro_entreprise'
  | 'sarl'
  | 'sas'
  | 'eurl'
  | 'sasu'
  | 'ei'
  | 'other';

export type TaxRegime = 'sarl' | 'sas' | 'micro' | 'custom' | 'none';

export type VatRegime = 'tva_marge' | 'tva_total' | 'franchise_base' | 'custom';

export type IsRateMode = 'progressive_15_25' | 'standard_25' | 'reduced_15' | 'custom';

export interface TaxEffectiveDates {
  urssaf: string;
  is: string;
  vat: string;
}

export interface FrenchTaxConfiguration {
  legalStatus: LegalStatus;
  businessTaxRegime: TaxRegime;
  defaultProfileType?: AppUserProfileType;
  // Micro-entreprise (Achat / Revente & Services thresholds)
  socialContributionRate: number;          // Default: 12.3% (Achat / Revente)
  microSocialRateServices?: number;        // Default: 21.2% (Prestations de services BIC)
  microTurnoverLimitSales?: number;        // Default: 188700 € (Plafond CA vente de marchandises)
  microTurnoverLimitServices?: number;     // Default: 77700 € (Plafond CA prestations de services)
  versementLiberatoireEnabled: boolean;
  versementLiberatoireRate: number;        // Default: 1%
  microBicAbattementPercent: number;       // Default: 71% for achat/revente
  microBicIncomeTaxRate: number;           // Default: 11% estimated IR rate when VL is NO
  // Franchise en base de TVA thresholds (France)
  vatFranchiseThresholdSales?: number;     // Default: 85000 € (seuil de base ventes)
  vatFranchiseMajorThresholdSales?: number;// Default: 93500 € (seuil majoré ventes)
  vatFranchiseThresholdServices?: number;  // Default: 37500 € (seuil de base services)
  vatFranchiseMajorThresholdServices?: number;// Default: 41250 € (seuil majoré services)
  // SARL / SAS Corporate Tax (Impôt sur les Sociétés - IS)
  isRateMode: IsRateMode;                  // Default: 'progressive_15_25'
  corporateTaxRateReduced: number;         // Default: 15%
  corporateTaxRateStandard: number;        // Default: 25%
  corporateTaxCustomRate: number;          // Custom IS rate
  reducedIsEligible: boolean;              // Default: true (turnover < 10M€, etc.)
  reducedIsThreshold: number;              // Default: 42500 €
  annualTaxableProfit: number;             // Company annual taxable profit for IS calculation
  financialYear: number;                   // e.g. 2026
  // French VAT (TVA)
  vatRegime: VatRegime;                    // Default: 'tva_marge'
  vatRatePercent: number;                  // Default: 20%
  // Versioning / Effective Dates
  effectiveDates: TaxEffectiveDates;
  lastModifiedAt?: string;
  lastModifiedBy?: string;
}

export interface IsCalculationHistoryEntry {
  id: string;
  financialYear: number;
  legalStatus: LegalStatus;
  annualTaxableProfit: number;
  reducedIsEligible: boolean;
  isRateMode: IsRateMode;
  bracket15Base: number;
  bracket15Tax: number;
  bracket25Base: number;
  bracket25Tax: number;
  totalIsTax: number;
  effectiveRatePercent: number;
  calculatedAt: string;
  recordedBy?: string;
  notes?: string;
}

export interface TaxSettingsAuditEntry {
  id: string;
  timestamp: string;
  actorEmail: string;
  summary: string;
  changes: { field: string; oldValue: string; newValue: string }[];
}

export interface TransactionTaxSnapshot {
  legalStatus: LegalStatus;
  taxRegime: TaxRegime;
  taxLabel: string;
  vatRegime: VatRegime;
  vatRatePercent: number;
  vatBaseAmount: number;
  vatAmount: number;
  htAmount: number;
  ttcAmount: number;
  vatLegalMention: string;
  salePrice: number;
  purchasePrice: number;
  repairCostTotal: number;
  generalExpensesTotal: number;
  profitBeforeTaxes: number;
  urssafRate: number;
  urssafAmount: number;
  versementLiberatoireEnabled: boolean;
  versementLiberatoireRate: number;
  versementLiberatoireAmount: number;
  microBicEstimatedTax: number;
  corporateIsContextNote: string;
  corporateTaxEstimatedAmount: number;
  totalTaxAmount: number;
  netProfitAfterTax: number;
  effectiveDate: string;
  capturedAt: string;
  isHistoricalSnapshot: true;
  disclaimerNote: string;
}

export interface StatusProfileData {
  name: string;
  lastName?: string;
  firstName?: string;
  sex?: 'M' | 'F' | '';
  birthDate?: string;
  birthPlace?: string;
  siret: string;
  streetNumber: string;
  streetExtension?: string;
  streetType?: string;
  streetName: string;
  postalCode: string;
  city: string;
  country?: string;
  phone: string;
  email: string;
  legalForm?: string;
  tvaMention?: string;
  vatNumber?: string;
  iban?: string;
}

export interface SellerProfileEntry extends StatusProfileData {
  id: string;
  label?: string;
  isDefault?: boolean;
  updatedAt?: string;
}

export type ExpenseTemplateLang = 'fr' | 'ru' | 'hy' | 'ka' | 'en';

export interface ExpenseTemplateTranslations {
  fr?: string;
  ru?: string;
  hy?: string;
  ka?: string;
  en?: string;
}

export interface ExpenseTemplateItem {
  id: string;
  userId?: string;
  label: string;
  labels?: ExpenseTemplateTranslations;
  category: string;
  sourceLang?: ExpenseTemplateLang;
  isDefault?: boolean;
  isDeleted?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface GarageSettings {
  garageId?: string;
  profileType?: AppUserProfileType;
  entityType?: 'morale' | 'physique';
  legalStatus?: LegalStatus;
  name: string;
  lastName?: string;
  firstName?: string;
  sex?: 'M' | 'F' | '';
  birthDate?: string;
  birthPlace?: string;
  siret: string;
  streetNumber: string;
  streetExtension?: string;
  streetType?: string;
  streetName: string;
  postalCode: string;
  city: string;
  country?: string;
  phone: string;
  email: string;
  legalForm?: string;
  tvaMention?: string;
  vatNumber?: string;
  iban?: string;
  logoDataUrl?: string;
  brandPrimaryColor?: string;
  brandSecondaryColor?: string;
  selectedBrandPaletteId?: string;
  voDeskStatuses?: VoDeskStatusItem[];
  signatureDataUrl?: string;
  accountantEmail?: string;
  particulierProfile?: StatusProfileData;
  proProfile?: StatusProfileData;
  businessProfiles?: SellerProfileEntry[];
  personalProfiles?: SellerProfileEntry[];
  defaultCerfaTemplate?: string;
  theme?: 'dark' | 'light';
  defaultMarginPercent?: number;
  taxRegime?: TaxRegime;
  taxRatePercent?: number;
  currency?: 'EUR' | 'USD' | 'CHF' | 'GBP';
  frenchTaxConfig?: FrenchTaxConfiguration;
  isCalculationHistory?: IsCalculationHistoryEntry[];
  taxAuditHistory?: TaxSettingsAuditEntry[];
  hideSensitivePrices?: boolean;
  billingRates?: BillingLaborRates;
  expenseTemplates?: ExpenseTemplateItem[];
  equipmentTemplates?: EquipmentTemplate[];
  customEquipments?: CustomEquipmentOption[];
  completedRepairTemplates?: CompletedRepairTemplate[];
  publicShowroom?: PublicShowroomSettings;
  updatedAt?: string;
}

export type SaleChannelId = 'leboncoin' | 'direct' | 'referral' | 'other';

export interface BuyerInfo {
  clientId?: string;
  fullName: string;
  isCompany?: boolean;
  sellerProfileType?: AppUserProfileType;
  sellerProfileId?: string;
  sellerOverride?: Partial<StatusProfileData>;
  siret?: string;
  sex?: 'M' | 'F' | '';
  birthDate?: string;      // Né(e) le ... for Cerfa 15776
  birthPlace?: string;     // à ... for Cerfa 15776
  streetNumber?: string;   // N° de la voie
  streetExtension?: string; // Extension (bis, ter, etc.)
  streetType?: string;     // Type de voie (Rue, Avenue, etc.)
  streetName?: string;     // Nom de la voie
  postalCode?: string;     // Code postal
  city?: string;           // Commune
  address: string;         // Full combined address
  phone?: string;
  email?: string;
  salePrice: number;
  saleDate: string;
  saleTime?: string;       // e.g. "14:30"
  saleChannel?: SaleChannelId | string;
  paymentMethod?: PurchasePaymentMethod;
  identityDocType?: SupplierIdentityDocType | string;
  identityDocNumber?: string;
  identityDocIssueDate?: string;
  identityDocIssuer?: string;
  vatRegime?: VatRegime;
  vatRatePercent?: number;
  taxSnapshot?: TransactionTaxSnapshot;
}

export interface Vehicle {
  id: string;
  userId: string;
  garageId?: string;
  make: string;
  model: string;
  trim: string;
  year: number;
  mileage: number;
  vin: string;
  registrationNumber?: string;
  fuelType?: string;
  gearbox?: string;
  typeVariantVersion?: string; // (D.2) Type, variante, version
  commercialDesignation?: string; // (D.3) Dénomination commerciale
  firstRegistrationDate?: string; // (B) Date de 1re immatriculation
  nationalGenre?: string;      // (J.1) Genre national
  bodyType?: string;           // (J.3) Carrosserie
  hasRegistrationCertificate?: boolean; // Présence du certificat d'immatriculation (OUI / NON)
  formulaNumber?: string;      // Numéro de formule
  certificateDate?: string;    // (I) Date du certificat d'immatriculation
  absenceReason?: string;      // Motif d'absence du certificat
  purchaseDate: string;
  purchasePrice: number;
  targetSalePrice: number;
  supplierId?: string;
  supplierName?: string;
  clientId?: string;
  status: VehicleStatus;
  purchaseStatus?: VehiclePurchaseStatus;
  purchaseBasis?: VehiclePurchaseBasis;
  excludedFromPoliceBook?: boolean;
  purchasePaymentMethod?: PurchasePaymentMethod;
  sellerProfileId?: string;
  photos: string[];
  documents: VehicleDocument[];
  buyerInfo?: BuyerInfo;
  repairCostTotal: number;
  generalExpensesTotal: number;
  totalExpenses: number;
  totalInvested: number;
  netProfit: number;
  marginPercentage: number;
  ctPassed?: boolean;
  ctExpiryDate?: string;
  docsCompleted?: boolean;
  createdByRole?: 'owner' | 'employee';
  createdByUserId?: string;
  createdByName?: string;
  createdByEmail?: string;
  publishedToPublic?: boolean;
  publicDescription?: string;
  versionConstructeur?: string;
  finitionConstructeur?: string;
  doors?: number;
  seats?: number;
  fiscalPowerCv?: number;
  critAir?: string;
  powerHp?: number;
  color?: string;
  exteriorColor?: string;
  paintType?: string;
  interiorColor?: string;
  seatMaterial?: string;
  vehicleCondition?: string;
  completedRepairs?: string[];
  equipments?: string[];
  warrantyMonths?: number;
  internalNotes?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RepairTask {
  id: string;
  vehicleId: string;
  userId: string;
  garageId?: string;
  title: string;
  status: RepairTaskStatus;
  partsCost: number;
  laborCost: number;
  totalCost: number;
  date?: string;
  categoryPreset?: string;
  notes?: string;
  supplierPurchaseId?: string;
  supplierName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GeneralExpense {
  id: string;
  vehicleId: string;
  userId: string;
  garageId?: string;
  category: GeneralExpenseCategory | string;
  description: string;
  amount: number;
  date: string;
  receiptUrl?: string;
  supplierPurchaseId?: string;
  createdByRole?: 'owner' | 'employee';
  createdByUserId?: string;
  createdByName?: string;
  createdByEmail?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskPreset {
  id: string;
  labelFr: string;
  labelRu: string;
  labelHy: string;
  labelKa: string;
  labelEn: string;
  defaultCategory: string;
  estimatedParts?: number;
  estimatedLabor?: number;
}

export const TASK_PRESETS: TaskPreset[] = [
  {
    id: 'oil_change',
    labelFr: 'Vidange & Filtres (Huile, Air, Habitacle)',
    labelRu: 'Замена масла и фильтров (масляный, воздушный, салонный)',
    labelHy: 'Յուղի և ֆիլտրերի փոխարինում (յուղի, օդի, սրահի)',
    labelKa: 'ზეთისა და ფილტრების შეცვლა (ზეთის, ჰაერის, სალონის)',
    labelEn: 'Oil & Filter Service',
    defaultCategory: 'Moteur',
  },
  {
    id: 'timing_belt',
    labelFr: 'Kit Distribution & Pompe à eau',
    labelRu: 'Комплект ремня ГРМ и водяной насос (помпа)',
    labelHy: 'ԳՐՄ գոտու հավաքածու և ջրի պոմպ',
    labelKa: 'ძრავის ღვედის (ГРМ) კომპლექტი და წყლის ტუმბო (პომპა)',
    labelEn: 'Timing Belt & Water Pump',
    defaultCategory: 'Moteur',
  },
  {
    id: 'clutch',
    labelFr: 'Remplacement Embrayage & Butée',
    labelRu: 'Замена сцепления и выжимного подшипника',
    labelHy: 'Կցորդման համակարգի և առանցքակալի փոխարինում',
    labelKa: 'გადაბმულობის კომპლექტის და საკისრის შეცვლა',
    labelEn: 'Clutch Replacement',
    defaultCategory: 'Transmission',
  },
  {
    id: 'brake_pads',
    labelFr: 'Disques & Plaquettes de frein avant/arrière',
    labelRu: 'Тормозные диски и колодки (перед / зад)',
    labelHy: 'Արգելակման սկավառակներ և կոճղակներ (առջև / հետև)',
    labelKa: 'სამუხრუჭე დისკები და ხუნდები (წინა / უკანა)',
    labelEn: 'Brake Discs & Pads',
    defaultCategory: 'Freinage',
  },
  {
    id: 'diagnostics',
    labelFr: 'Diagnostic valise OBD & Effacement défauts',
    labelRu: 'Компьютерная диагностика OBD и сброс ошибок',
    labelHy: 'Համակարգչային OBD ախտորոշում և սխալների մաքրում',
    labelKa: 'კომპიუტერული OBD დიაგნოსტიკა და შეცდომების წაშლა',
    labelEn: 'OBD Diagnostics Scan',
    defaultCategory: 'Électronique',
  },
  {
    id: 'controle_technique_prep',
    labelFr: 'Pré-Contrôle Technique & Réglage feux',
    labelRu: 'Подготовка к техосмотру и регулировка фар',
    labelHy: 'Նախապատրաստում տեխզննմանը և լուսարձակների կարգավորում',
    labelKa: 'ტექდათვალიერებისთვის მომზადება და ფარების რეგულირება',
    labelEn: 'Pre-MOT Inspection',
    defaultCategory: 'Contrôle',
  },
  {
    id: 'detailing',
    labelFr: 'Nettoyage Intérieur/Extérieur & Polissage carrosserie',
    labelRu: 'Химчистка салона, полировка и детейлинг кузова',
    labelHy: 'Սրահի քիմմաքրում, փայլեցում և թափքի դեթեյլինգ',
    labelKa: 'სალონის ქიმწმენდა, პოლირება და დეტეილინგი',
    labelEn: 'Detailing & Polish',
    defaultCategory: 'Esthétique',
  },
  {
    id: 'tires',
    labelFr: 'Remplacement Train de pneus & Géométrie',
    labelRu: 'Замена комплекта шин и сход-развал',
    labelHy: 'Անվադողերի փոխարինում և անվաբացքի կարգավորում',
    labelKa: 'საბურავების შეცვლა და თვლების გაწონასწორება/развал',
    labelEn: 'Tires & Alignment',
    defaultCategory: 'Châssis',
  },
  {
    id: 'battery',
    labelFr: 'Remplacement Batterie 12V & Test alternateur',
    labelRu: 'Замена аккумулятора 12V и проверка генератора',
    labelHy: '12V մարտկոցի փոխարինում և գեներատորի ստուգում',
    labelKa: '12V აკუმულატორის შეცვლა და გენერატორის შემოწმება',
    labelEn: 'Battery Replacement',
    defaultCategory: 'Électrique',
  },
];

export const EXPENSE_CATEGORIES: {
  id: GeneralExpenseCategory;
  labelFr: string;
  labelRu: string;
  labelHy: string;
  labelKa: string;
  icon: string;
}[] = [
  {
    id: 'transport',
    labelFr: 'Transport / Rapatriement',
    labelRu: 'Доставка / Эвакуатор',
    labelHy: 'Տեղափոխում / Էվակուատոր',
    labelKa: 'ტრანსპორტირება / ევაკუატორი',
    icon: 'Truck',
  },
  {
    id: 'fuel',
    labelFr: 'Carburant',
    labelRu: 'Топливо',
    labelHy: 'Վառելիք',
    labelKa: 'საწვავი',
    icon: 'Fuel',
  },
  {
    id: 'controle_technique',
    labelFr: 'Contrôle Technique',
    labelRu: 'Техосмотр (Contrôle Technique)',
    labelHy: 'Տեխզննում (Contrôle Technique)',
    labelKa: 'ტექდათვალიერება (Contrôle Technique)',
    icon: 'FileCheck',
  },
  {
    id: 'detailing',
    labelFr: 'Lavage / Detailing',
    labelRu: 'Мойка / Детейлинг',
    labelHy: 'Լվացում / Դեթեյլինգ',
    labelKa: 'რეცხვა / დეტეილინგი',
    icon: 'Sparkles',
  },
  {
    id: 'admin',
    labelFr: 'Frais Administratifs / Carte Grise',
    labelRu: 'Госпошлины / Оформление документов',
    labelHy: 'Պետտուրքեր / Փաստաթղթերի ձևակերպում',
    labelKa: 'ადმინისტრაციული ხარჯები / Carte Grise',
    icon: 'FileText',
  },
  {
    id: 'insurance',
    labelFr: 'Assurance garage / Flotte transit',
    labelRu: 'Страховка автопарка / Транзит',
    labelHy: 'Ավտոպարկի ապահովագրություն / Տրանզիտ',
    labelKa: 'ავტოპარკის დაზღვევა / ტრანზიტი',
    icon: 'ShieldCheck',
  },
  {
    id: 'other',
    labelFr: 'Autre dépense',
    labelRu: 'Прочие расходы',
    labelHy: 'Այլ ծախսեր',
    labelKa: 'სხვა ხარჯები',
    icon: 'Coins',
  },
];

export type UserRole = 'user' | 'superadmin' | 'platform_owner';
export type SubscriptionPlanId = 'starter' | 'pro' | 'enterprise';
export type SubscriptionStatus = 'active' | 'trial' | 'past_due' | 'canceled';
export type BillingCycle = 'monthly' | 'annual';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  garageName: string;
  profileType?: AppUserProfileType;
  role: UserRole;
  planId: SubscriptionPlanId;
  plan?: SubscriptionPlanId;
  subscriptionTier?: SubscriptionPlanId;
  billingCycle?: BillingCycle;
  vehicleLimit: number;
  activeVehiclesCount: number;
  subscriptionStatus: SubscriptionStatus;
  mrrAmount: number;
  lastPaymentDate?: string;
  nextRenewalDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlanModulesConfig {
  cerfaAutofill: boolean;
  suppliers: boolean;
  analytics: boolean;
  exportsBackup: boolean;
  multiGarage: boolean;
}

export interface SubscriptionPlan {
  id: SubscriptionPlanId;
  name: string;
  nameFr?: string;
  nameRu?: string;
  nameHy?: string;
  nameKa?: string;
  priceMonthly: number;
  vehicleLimit: number | null;
  isPopular?: boolean;
  modules?: PlanModulesConfig;
  taglineFr?: string;
  taglineRu?: string;
  taglineHy?: string;
  taglineKa?: string;
  featuresFr: string[];
  featuresRu: string[];
  featuresHy?: string[];
  featuresKa?: string[];
}

export interface CerfaGlobalAdjustments {
  offsetX: number;
  offsetY: number;
  fontSizeDelta: number;
  defaultTemplate: string;
}

export interface ThemePaletteTokens {
  background: string;
  card: string;
  surfaceMuted: string;
  primary: string;
  primaryForeground: string;
  foreground: string;
  secondaryForeground: string;
  mutedForeground: string;
  border: string;
  success: string;
  warning: string;
  // Section-by-section tokens
  headerBg?: string;
  headerText?: string;
  headerBorder?: string;
  sidebarBg?: string;
  sidebarText?: string;
  navActiveBg?: string;
  navActiveText?: string;
  detailContainerBg?: string;
  metricBoxBg?: string;
  saleReceiptBg?: string;
  detailHeadingColor?: string;
  profitColor?: string;
  expenseColor?: string;
  tableHeaderBg?: string;
  tableRowHover?: string;
  chartAccent?: string;
  modalBg?: string;
}

export type CardPaddingDensity = 'compact' | 'comfortable' | 'spacious';
export type ButtonBorderRadius = '6px' | '10px' | '12px' | '16px';
export type SectionGapSize = '16px' | '24px' | '32px';

export interface BrandPaletteTemplate {
  id: string;
  nameFr: string;
  nameRu: string;
  nameHy: string;
  nameKa: string;
  primaryHex: string;
  lightPalette: ThemePaletteTokens;
  darkPalette: ThemePaletteTokens;
  isCustom?: boolean;
  updatedAt?: string;
}

export interface SystemThemeConfig {
  primaryAccentColor: string;
  cardBorderRadius: '6px' | '12px' | '16px' | '24px';
  buttonBorderRadius?: ButtonBorderRadius;
  cardPadding?: CardPaddingDensity;
  sectionGap?: SectionGapSize;
  defaultInventoryViewMode: 'grid' | 'list';
  cerfaAdjustments: CerfaGlobalAdjustments;
  lightPalette?: ThemePaletteTokens;
  darkPalette?: ThemePaletteTokens;
  activePresetId?: string;
  brandPalettes?: BrandPaletteTemplate[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface GarageWorkspace {
  id: string;
  userId: string;
  name: string;
  profileType?: AppUserProfileType;
  entityType: 'morale' | 'physique';
  legalStatus?: LegalStatus;
  city?: string;
  siret?: string;
  taxRegime?: TaxRegime;
  taxRatePercent?: number;
  frenchTaxConfig?: FrenchTaxConfiguration;
  particulierProfile?: StatusProfileData;
  proProfile?: StatusProfileData;
  businessProfiles?: SellerProfileEntry[];
  personalProfiles?: SellerProfileEntry[];
  planId?: SubscriptionPlanId;
  plan?: SubscriptionPlanId;
  subscriptionTier?: SubscriptionPlanId;
  billingCycle?: BillingCycle;
  createdAt: string;
  updatedAt: string;
}

export interface DynamicExpenseCategory {
  id: string;
  labelFr: string;
  labelRu: string;
  labelHy?: string;
  labelKa?: string;
  icon: string;
  defaultAmount?: number;
  order: number;
}

export interface FeatureFlagsConfig {
  cerfaGenerator: boolean;
  pnlCalculator: boolean;
  expenseAnalytics: boolean;
  multiGarage: boolean;
  repairChecklist: boolean;
  suppliersModule: boolean;
  documentsModule: boolean;
  exportsBackup: boolean;
}

export type GlobalTextOverrides = Record<
  string,
  { fr?: string; ru?: string; hy?: string; ka?: string; color?: string }
>;

export type PlatformAuditSection = 'feature_flags' | 'tax_defaults';

export type PlatformAuditActionType =
  | 'feature_flag_updated'
  | 'feature_flags_bulk_saved'
  | 'feature_flags_updated'
  | 'feature_flags_reset'
  | 'tax_defaults_updated'
  | 'tax_defaults_reset';

export interface PlatformAuditChange {
  field: string;
  label: string;
  fieldLabel?: string;
  oldValue: string;
  newValue: string;
}

export interface PlatformAuditLogEntry {
  id: string;
  actionType: PlatformAuditActionType;
  section: PlatformAuditSection;
  actorUid: string;
  actorEmail: string;
  actorRole: UserRole;
  targetDoc: string;
  summary: string;
  changes: PlatformAuditChange[];
  timestamp: string;
}

export type SupplierType =
  | 'private_seller'
  | 'dealership'
  | 'auction'
  | 'parts_supplier'
  | 'workshop'
  | 'transport_company';

export type PurchasePaymentMethod =
  | 'bank_transfer'
  | 'card'
  | 'cash'
  | 'check'
  | 'financing'
  | 'other';

export type PurchaseCategory =
  | 'vehicle'
  | 'parts'
  | 'repair'
  | 'transport'
  | 'other';

export interface PurchaseDocument {
  id: string;
  name: string;
  url: string;
  date: string;
  kind: 'invoice' | 'vehicle_doc' | 'other';
}

export type SupplierCivility = 'M' | 'Mme' | '';

export type SupplierMode = 'individual' | 'professional';

export type ProfessionalOrigin = 'french' | 'foreign';

export type SupplierIdentityDocType =
  | 'cni'
  | 'passport'
  | 'driving_license'
  | 'residence_permit'
  | 'other';

export interface Supplier {
  id: string;
  userId: string;
  garageId?: string;
  name: string;
  type: SupplierType;
  supplierMode?: SupplierMode;
  professionalOrigin?: ProfessionalOrigin;
  contactPerson?: string;
  phone?: string;
  email?: string;
  city?: string;
  postalCode?: string;
  country?: string;
  address?: string;
  siret?: string;
  vatNumber?: string;
  notes?: string;
  civility?: SupplierCivility;
  lastName?: string;
  firstName?: string;
  professionOrQuality?: string;
  identityDocType?: SupplierIdentityDocType | string;
  identityDocNumber?: string;
  identityDocIssueDate?: string;
  identityDocIssuer?: string;
  repLastName?: string;
  repFirstName?: string;
  repAddress?: string;
  isConsignor?: boolean;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ClientType = 'individual' | 'company';

export interface Client {
  id: string;
  userId: string;
  garageId?: string;
  type: ClientType;
  name: string;
  // Individual (Particulier)
  civility?: SupplierCivility;
  lastName?: string;
  firstName?: string;
  birthDate?: string;
  birthPlace?: string;
  identityDocType?: SupplierIdentityDocType | string;
  identityDocNumber?: string;
  identityDocIssueDate?: string;
  identityDocIssuer?: string;
  // Company (Professionnel)
  companyName?: string;
  siret?: string;
  vatNumber?: string;
  repLastName?: string;
  repFirstName?: string;
  repRole?: string;
  contactPerson?: string;
  // Common Contact & Address
  phone?: string;
  email?: string;
  address?: string;
  postalCode?: string;
  city?: string;
  country?: string;
  // Optional Cerfa 15776 split address components
  streetNumber?: string;
  streetExtension?: string;
  streetType?: string;
  streetName?: string;
  notes?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Purchase {
  id: string;
  userId: string;
  garageId?: string;
  supplierId: string;
  supplierName: string;
  supplierType: SupplierType;
  vehicleId?: string;
  vehicleLabel?: string;
  category: PurchaseCategory;
  description: string;
  amount: number;
  date: string;
  paymentMethod: PurchasePaymentMethod;
  invoiceNumber?: string;
  invoiceProofName?: string;
  invoiceProofUrl?: string;
  vehicleDocuments: PurchaseDocument[];
  notes?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type GarageDocumentCategory =
  | 'carte_grise'
  | 'certificat_cession'
  | 'controle_technique'
  | 'facture_achat'
  | 'facture_reparation'
  | 'facture_vente'
  | 'photos_vehicule'
  | 'contrats'
  | 'justificatif_paiement'
  | 'documents_administratifs';

export type DocumentBindingType = 'vehicle' | 'client';

export type DocumentHistoryAction =
  | 'uploaded'
  | 'updated'
  | 'downloaded'
  | 'linked'
  | 'deleted';

export interface DocumentHistoryEvent {
  id: string;
  userId: string;
  garageId?: string;
  documentId: string;
  documentTitle: string;
  category: GarageDocumentCategory;
  action: DocumentHistoryAction;
  timestamp: string;
  actorEmail?: string;
  vehicleId?: string;
  vehicleLabel?: string;
  clientName?: string;
  details?: string;
}

export interface GarageDocument {
  id: string;
  userId: string;
  garageId?: string;
  title: string;
  category: GarageDocumentCategory;
  bindingType: DocumentBindingType;
  vehicleId?: string;
  vehicleLabel?: string;
  clientName?: string;
  clientEmail?: string;
  clientPhone?: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileUrl: string;
  documentDate: string;
  notes?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type UserActivityAction =
  | 'export_csv'
  | 'export_excel'
  | 'export_pdf'
  | 'export_facturx'
  | 'backup_created'
  | 'backup_restored'
  | 'vehicle_created'
  | 'vehicle_updated'
  | 'vehicle_sold'
  | 'vehicle_deleted'
  | 'supplier_created'
  | 'client_created'
  | 'purchase_created'
  | 'document_uploaded'
  | 'settings_updated'
  | 'tax_settings_updated'
  | 'is_calculation_recorded'
  | 'auth_login'
  | 'billing_doc_created'
  | 'billing_doc_updated';

export interface UserActivityLog {
  id: string;
  userId: string;
  garageId?: string;
  actorEmail: string;
  action: UserActivityAction;
  entityType?: ChangeLogEntityType;
  entityId?: string;
  targetLabel: string;
  details?: string;
  timestamp: string;
}

export type ChangeLogOperation = 'create' | 'update' | 'delete' | 'restore';

export type ChangeLogEntityType =
  | 'vehicle'
  | 'repair'
  | 'expense'
  | 'supplier'
  | 'client'
  | 'purchase'
  | 'document'
  | 'billing_document'
  | 'billing_catalog'
  | 'settings'
  | 'backup';

export interface ChangeLogFieldDiff {
  field: string;
  oldValue: string;
  newValue: string;
}

export interface ChangeLogEntry {
  id: string;
  userId: string;
  garageId?: string;
  actorEmail: string;
  operation: ChangeLogOperation;
  entityType: ChangeLogEntityType;
  entityId: string;
  entityLabel: string;
  changes: ChangeLogFieldDiff[];
  timestamp: string;
}

export type BackupRestoreMode = 'merge' | 'replace';

export interface FullGarageBackupV2 {
  version: 2;
  exportedAt: string;
  garageId?: string;
  actorEmail?: string;
  vehicles: Vehicle[];
  repairs: RepairTask[];
  expenses: GeneralExpense[];
  suppliers: Supplier[];
  purchases: Purchase[];
  documents: GarageDocument[];
  documentHistory: DocumentHistoryEvent[];
  settings: GarageSettings;
}

export interface BackupSnapshotCounts {
  vehicles: number;
  repairs: number;
  expenses: number;
  suppliers: number;
  purchases: number;
  documents: number;
}

export interface BackupSnapshotRecord {
  id: string;
  userId: string;
  garageId?: string;
  label: string;
  actorEmail: string;
  createdAt: string;
  sizeBytes: number;
  counts: BackupSnapshotCounts;
  payloadJson?: string;
}

// --- Devis & Facturation (Quotes, Invoices & Repair Orders) ---

export type BillingDocumentType = 'devis' | 'facture' | 'odr';

export type BillingDocumentStatus =
  | 'draft'
  | 'sent'
  | 'accepted'
  | 'refused'
  | 'converted'
  | 'signed'
  | 'issued'
  | 'pending'
  | 'paid';

export type BillingLineType = 'piece' | 'labor' | 'forfait' | 'tax_siv';

export type BillingCatalogType = 'piece' | 'labor' | 'forfait';

export type BillingLaborRateTier = 'T1' | 'T2' | 'T3';

export interface BillingLaborRates {
  t1: number;
  t2: number;
  t3: number;
  defaultVatRate?: number;
  defaultDueDays?: number;
}

export interface BillingDocumentLine {
  id: string;
  type: BillingLineType;
  ref?: string;
  designation: string;
  qty: number;
  hours?: number;
  unitPriceHt: number;
  vatRate: number;
  discountPercent: number;
  purchaseCostHt?: number;
  catalogItemId?: string;
  laborTier?: BillingLaborRateTier;
  totalHt: number;
  totalTtc: number;
}

export interface BillingEmitterSnapshot {
  garageId?: string;
  profileId?: string;
  name?: string;
  street?: string;
  postalCode?: string;
  city?: string;
  country?: string;
  phone?: string;
  email?: string;
  siret?: string;
  vatNumber?: string;
  tvaMention?: string;
}

export interface BillingDocument {
  id: string;
  userId: string;
  garageId?: string;
  emitterGarageId?: string;
  emitterProfileId?: string;
  emitterSnapshot?: BillingEmitterSnapshot;
  docNumber: string;
  type: BillingDocumentType;
  status: BillingDocumentStatus;
  issueDate: string;
  dueDate?: string;
  vehicleId?: string;
  vehicleLabel?: string;
  vehicleMake?: string;
  vehicleModel?: string;
  vehiclePlate?: string;
  vehicleVin?: string;
  vehicleMileage?: number;
  clientId?: string;
  clientType: ClientType;
  clientName: string;
  clientLastName?: string;
  clientFirstName?: string;
  clientCompanyName?: string;
  clientSiret?: string;
  clientPhone?: string;
  clientEmail?: string;
  clientAddress?: string;
  clientPostalCode?: string;
  clientCity?: string;
  clientCountry?: string;
  selectedLaborTier?: BillingLaborRateTier;
  appliedLaborRateHt?: number;
  lines: BillingDocumentLine[];
  partsHt: number;
  laborHt: number;
  forfaitsHt: number;
  sivTotal: number;
  totalHt: number;
  totalTva: number;
  totalTtc: number;
  paymentMethod?: PurchasePaymentMethod | '';
  paymentReference?: string;
  paymentStatus?: 'unpaid' | 'partial' | 'paid';
  notes?: string;
  convertedFromId?: string;
  convertedFromNumber?: string;
  convertedToId?: string;
  convertedToNumber?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BillingCatalogItem {
  id: string;
  userId: string;
  garageId?: string;
  type: BillingCatalogType;
  ref?: string;
  name: string;
  purchasePriceHt?: number;
  salePriceHt: number;
  vatRate: number;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

// --- Vehicle Warranty (Garantie Véhicule) ---

export type WarrantySourceMode = 'from_vehicle' | 'manual';

export type WarrantyDurationMonths = 3 | 6 | 12;

export type WarrantyCoveredComponentId =
  | 'moteur'
  | 'boite_vitesses'
  | 'turbo'
  | 'transmission_pont'
  | 'injection'
  | 'refroidissement'
  | 'alternateur_demarreur'
  | 'direction'
  | 'freinage_abs'
  | 'climatisation'
  | 'electronique';

export interface WarrantyRecord {
  id: string;
  userId: string;
  garageId?: string;
  sourceMode: WarrantySourceMode;
  docNumber: string;
  vehicleId?: string;
  vehiclePlate?: string;
  vehicleMake: string;
  vehicleModel: string;
  vehicleMileage?: number;
  vehicleVin?: string;
  buyerName: string;
  buyerPhone?: string;
  buyerAddress?: string;
  buyerEmail?: string;
  startDate: string;
  durationMonths: number;
  endDate: string;
  mileageLimitKm: number;
  coveredComponents: string[];
  conditionsText?: string;
  createdByRole?: 'owner' | 'employee';
  createdByUserId?: string;
  createdByName?: string;
  createdByEmail?: string;
  createdAt: string;
  updatedAt: string;
}

// --- Reminders & Calendar (Напоминания / Rappels) ---

export interface ReminderRecord {
  id: string;
  userId: string;
  garageId?: string;
  text: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm (optional)
  vehicleId?: string;
  vehicleLabel?: string;
  completed: boolean;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

// --- Two-Account Team Access & Employee Permissions ---

export type TeamAccountRole = 'owner' | 'employee';

export interface TeamPermissions {
  canAddVehicles: boolean;
  canEditAndSellVehicles: boolean;
  canDeleteVehicles: boolean;
  canCreateDocsAndWarranty: boolean;
  canUseChecklistAndReminders: boolean;
  canViewOwnerFinances: boolean;
}

export interface TeamMemberRecord {
  id: string;
  ownerUid: string;
  ownerEmail?: string;
  ownerDisplayName?: string;
  garageId: string;
  garageName?: string;
  email: string;
  displayName: string;
  role: 'employee';
  passwordHash: string;
  employeeFirebaseUid?: string;
  blocked: boolean;
  permissions: TeamPermissions;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActiveTeamSession {
  role: 'employee';
  memberId: string;
  ownerUid: string;
  ownerEmail?: string;
  ownerDisplayName?: string;
  garageId: string;
  garageName?: string;
  employeeEmail: string;
  employeeName: string;
  permissions: TeamPermissions;
  loggedInAt: string;
}

export type TeamActionNotificationType =
  | 'vehicle_added'
  | 'vehicle_status'
  | 'vehicle_sold'
  | 'expense_added'
  | 'billing_created'
  | 'warranty_created';

export interface TeamActionNotification {
  id: string;
  ownerUid: string;
  ownerUserId?: string;
  garageId: string;
  actorRole: 'employee';
  actorMemberId: string;
  actorName: string;
  actorEmail: string;
  actionType: TeamActionNotificationType;
  vehicleId?: string;
  vehicleLabel?: string;
  billingDocId?: string;
  warrantyId?: string;
  docNumber?: string;
  amount?: number;
  statusLabel?: string;
  details?: string;
  read?: boolean;
  createdAt: string;
}

// --- Public Garage Showroom (/v/:slug) & Global Marketplace (/catalogue) ---

export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface DaySchedule {
  isOpen: boolean;
  openTime: string;
  closeTime: string;
  hasLunchBreak?: boolean;
  lunchStart?: string;
  lunchEnd?: string;
}

export type WeeklySchedule = Record<WeekdayKey, DaySchedule>;

export interface PublicShowroomSettings {
  enabled: boolean;
  slug: string;
  showInGlobalMarketplace: boolean;
  title: string;
  description: string;
  city: string;
  postalCode: string;
  phone: string;
  email: string;
  whatsapp: string;
  accentColor?: string;
  tagline?: string;
  aboutText?: string;
  bannerImageUrl?: string;
  streetAddress?: string;
  showroomAddress?: string;
  legalName?: string;
  legalAddress?: string;
  openingHours?: string;
  weeklySchedule?: WeeklySchedule;
  siret?: string;
  services?: string[];
  repriseEnabled?: boolean;
  repriseEmail?: string;
}

export interface PublicGarageProfile {
  garageId: string;
  ownerId: string;
  slug: string;
  enabled: boolean;
  showInGlobalMarketplace: boolean;
  repriseEnabled?: boolean;
  repriseEmail?: string;
  title: string;
  description?: string;
  tagline?: string;
  aboutText?: string;
  bannerImageUrl?: string;
  streetAddress?: string;
  showroomAddress?: string;
  address?: string;
  legalName?: string;
  legalAddress?: string;
  city?: string;
  postalCode?: string;
  phone?: string;
  email?: string;
  whatsapp?: string;
  openingHours?: string;
  weeklySchedule?: WeeklySchedule;
  siret?: string;
  services?: string[];
  logoUrl?: string;
  accentColor?: string;
  lat?: number;
  lng?: number;
  updatedAt: string;
}

export type PublicListingSource = 'inventory' | 'standalone';

export interface PublicVehicleListing {
  id?: string;
  source?: PublicListingSource;
  garageId: string;
  garageSlug: string;
  garageTitle: string;
  garageCity?: string;
  garagePostalCode?: string;
  garagePhone?: string;
  garageWhatsapp?: string;
  garageEmail?: string;
  lat?: number;
  lng?: number;
  showInGlobalMarketplace: boolean;
  vehicleId: string | null;
  brand: string;
  model: string;
  commercialDesignation?: string;
  versionConstructeur?: string;
  finitionConstructeur?: string;
  year: number;
  firstRegistrationDate?: string;
  mileage: number;
  fuelType?: string;
  transmission?: string;
  bodyType?: string;
  doors?: number;
  seats?: number;
  fiscalPowerCv?: number;
  powerHp?: number;
  critAir?: string;
  color?: string;
  exteriorColor?: string;
  paintType?: string;
  interiorColor?: string;
  seatMaterial?: string;
  vehicleCondition?: string;
  completedRepairs?: string[];
  equipments?: string[];
  warrantyMonths?: number;
  sellingPrice: number;
  description?: string;
  photos: string[];
  status: string;
  updatedAt: string;
}

export interface PublicInquiryRecord {
  id: string;
  garageId: string;
  ownerId: string;
  garageSlug: string;
  garageTitle: string;
  listingId: string;
  vehicleId: string | null;
  brand: string;
  model: string;
  year: number;
  mileage: number;
  sellingPrice: number;
  vehicleTitle: string;
  vehiclePhoto?: string;
  vehicleUrl: string;
  firstName: string;
  lastName: string;
  phone: string;
  email?: string;
  message: string;
  read: boolean;
  createdAt: string;
}

export type RepriseCondition = 'excellent' | 'bon' | 'moyen' | 'a_reviser';

export type ReprisePreferredContact = 'phone' | 'email' | 'whatsapp';

export type RepriseStatus =
  | 'new'
  | 'waiting_call'
  | 'contacted'
  | 'thinking'
  | 'bought'
  | 'not_interested'
  | 'client_refused'
  // Legacy backward-compatible statuses preserved for existing records
  | 'quoted'
  | 'accepted'
  | 'rejected';

export type RepriseRequestStatus = RepriseStatus;

export interface RepriseRequest {
  id: string;
  garageId: string;
  garageSlug: string;
  ownerId?: string;
  licensePlate: string;
  brand: string;
  model: string;
  year: number;
  bodyType?: string;
  mileage: number;
  fuelType: string;
  transmission: string;
  doors?: string;
  version?: string;
  condition: RepriseCondition;
  sellTimeline?: string;
  notes?: string;
  internalNote?: string;
  photoUrls?: string[];
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  preferredContact: ReprisePreferredContact;
  status: RepriseRequestStatus;
  offeredPrice?: number;
  createdAt: string;
}
