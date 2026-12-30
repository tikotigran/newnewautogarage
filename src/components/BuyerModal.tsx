import React, { useState, useEffect } from 'react';
import {
  X,
  CheckCircle2,
  User,
  MapPin,
  Calendar,
  AlertCircle,
  Sparkles,
  Building2,
  Clock,
  Car,
  ArrowRight,
  ArrowLeft,
  Users,
  UserPlus,
  Phone,
  Mail,
} from 'lucide-react';
import {
  AppUserProfileType,
  Client,
  Vehicle,
  BuyerInfo,
  GarageSettings,
  PurchasePaymentMethod,
  StatusProfileData,
  SupplierIdentityDocType,
  VatRegime,
} from '../types/garage';
import type { CreateClientInput } from '../services/garageService';
import {
  buildClientPayloadFromBuyer,
  findDuplicateClientBySiret,
  formatClientDisplayName,
  getClientTypeBadgeShort,
  mapClientToBuyerFields,
} from '../utils/clients';
import { getPaymentMethodLabel, PAYMENT_METHODS } from '../utils/suppliers';
import { getIdentityDocTypeLabel } from '../utils/policeBook';
import { CERFA_STREET_TYPES, matchCanonicalStreetType } from '../utils/cerfa15776';
import { formatEuro } from '../utils/finance';
import {
  buildTransactionTaxSnapshot,
  FRENCH_TAX_DEFAULTS,
  getLegalStatusShortLabel,
  normalizeFrenchTaxConfig,
  resolveEffectiveSettingsForDeal,
  resolveUserProfileType,
} from '../utils/frenchTaxEngine';
import { getGarageSettings } from '../services/garageService';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import { SellerProfileSelector } from './SellerProfileSelector';
import { ThemedSelect } from './ThemedSelect';
import {
  FORM_NO_AUTOFILL_PROPS,
  SELECT_NO_AUTOFILL_PROPS,
  getNoAutofillProps,
} from '../utils/formAutofillUtils';
import { normalizeSplitAddressParts } from '../utils/cerfa15776';
import { resolveSellerProfileForVehicle } from '../utils/profileSeparationUtils';
import {
  buildSaleWizardInitialState,
  formatBuyerFullAddress,
  formatCerfaMissingToast,
  resolveDefaultSellerProfileId,
  VIN_REGEX,
} from '../utils/vehicleFormUtils';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

export type SaleWizardStep = 1 | 2 | 3;

interface BuyerModalProps {
  isOpen: boolean;
  onClose: () => void;
  vehicle: Vehicle | null;
  garageSettings?: GarageSettings;
  profileType?: AppUserProfileType;
  clients?: Client[];
  preselectedClientId?: string | null;
  initialStep?: SaleWizardStep;
  onAddClient?: (input: CreateClientInput) => Promise<Client>;
  onRequestNewClient?: (vehicle: Vehicle) => void;
  onConfirmSale: (
    vehicleId: string,
    buyerInfo: BuyerInfo,
    vehicleUpdates?: Partial<Vehicle>
  ) => Promise<void>;
  onValidationToast?: (message: string) => void;
}

type BuyerFieldErrorKey =
  | 'make'
  | 'commercialDesignation'
  | 'firstRegistrationDate'
  | 'formulaOrCertificateDate'
  | 'absenceReason'
  | 'vin'
  | 'mileage'
  | 'salePrice'
  | 'saleDate'
  | 'fullName'
  | 'streetNumber'
  | 'streetName'
  | 'postalCode'
  | 'city';

export const BuyerModal: React.FC<BuyerModalProps> = ({
  isOpen,
  onClose,
  vehicle,
  garageSettings: propGarageSettings,
  profileType: propProfileType,
  clients = [],
  preselectedClientId = null,
  initialStep = 1,
  onAddClient,
  onRequestNewClient,
  onConfirmSale,
  onValidationToast,
}) => {
  const { t, lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });

  useBodyScrollLock(isOpen && Boolean(vehicle));

  const [localSettings, setLocalSettings] = useState<GarageSettings>(() =>
    getGarageSettings(vehicle?.garageId)
  );

  useEffect(() => {
    const sync = () => setLocalSettings(getGarageSettings(vehicle?.garageId));
    if (isOpen) sync();
    window.addEventListener('autogarage_settings_updated', sync);
    return () => window.removeEventListener('autogarage_settings_updated', sync);
  }, [isOpen, vehicle?.garageId]);

  const resolvedSettings = propGarageSettings || localSettings;

  const resolveInitialSellerProfile = (
    targetVehicle: Vehicle | null,
    settings: GarageSettings
  ): AppUserProfileType => {
    if (
      targetVehicle?.status === 'sold' &&
      (targetVehicle?.buyerInfo?.sellerProfileType === 'particulier' ||
        targetVehicle?.buyerInfo?.sellerProfileType === 'micro_entrepreneur')
    ) {
      return targetVehicle.buyerInfo.sellerProfileType;
    }
    if (targetVehicle?.purchaseStatus === 'particulier') {
      return 'particulier';
    }
    if (targetVehicle?.purchaseStatus === 'micro') {
      return 'micro_entrepreneur';
    }
    const snap = targetVehicle?.status === 'sold' ? targetVehicle?.buyerInfo?.taxSnapshot : undefined;
    if (snap?.isHistoricalSnapshot) {
      if (snap.taxRegime === 'none' || snap.legalStatus === 'particulier') {
        return 'particulier';
      }
      if (snap.taxRegime === 'micro' || snap.legalStatus === 'micro_entreprise') {
        return 'micro_entrepreneur';
      }
    }
    return propProfileType === 'particulier'
      ? 'particulier'
      : resolveUserProfileType(settings);
  };

  const initialWizard = buildSaleWizardInitialState(vehicle);

  const [step, setStep] = useState<SaleWizardStep>(1);
  const [sellerProfileType, setSellerProfileType] = useState<AppUserProfileType>(() =>
    resolveInitialSellerProfile(vehicle, resolvedSettings)
  );
  const [sellerProfileId, setSellerProfileId] = useState<string | undefined>(() => {
    const mode =
      resolveInitialSellerProfile(vehicle, resolvedSettings) === 'particulier'
        ? 'particulier'
        : 'micro';
    return (
      vehicle?.sellerProfileId ||
      vehicle?.buyerInfo?.sellerProfileId ||
      resolveDefaultSellerProfileId(mode, resolvedSettings)
    );
  });
  const isParticulierSeller = sellerProfileType === 'particulier';
  const effectiveSettings = resolveEffectiveSettingsForDeal({
    vehicle: {
      purchaseStatus: isParticulierSeller ? 'particulier' : 'micro',
      buyerInfo: {
        ...(vehicle?.buyerInfo || ({} as BuyerInfo)),
        sellerProfileType,
      },
    },
    garageSettings: resolvedSettings,
  });
  const effectiveTaxConfig = normalizeFrenchTaxConfig(effectiveSettings);
  const isVatExemptSeller =
    isParticulierSeller ||
    effectiveTaxConfig.businessTaxRegime === 'micro' ||
    effectiveTaxConfig.businessTaxRegime === 'none';

  const [dealVatRegime, setDealVatRegime] = useState<VatRegime>(() =>
    isVatExemptSeller
      ? 'franchise_base'
      : vehicle?.buyerInfo?.vatRegime || effectiveTaxConfig.vatRegime || 'tva_marge'
  );
  const [dealVatRate, setDealVatRate] = useState<number>(() =>
    isVatExemptSeller
      ? 0
      : vehicle?.buyerInfo?.vatRatePercent ?? effectiveTaxConfig.vatRatePercent ?? 20
  );

  // Step 2: Editable seller fields (hydrated from selected profile, saved as buyerInfo.sellerOverride)
  const buildInitialSellerDraft = (
    targetMode: AppUserProfileType,
    targetProfileId: string | undefined,
    settings: GarageSettings,
    existingOverride?: Partial<StatusProfileData>
  ) => {
    const resolved = resolveSellerProfileForVehicle({
      garageSettings: settings,
      overrideMode: targetMode === 'particulier' ? 'particulier' : 'micro',
      overrideProfileId: targetProfileId,
    }).profile;
    const merged: StatusProfileData = existingOverride
      ? {
          ...resolved,
          ...(existingOverride.name !== undefined ? { name: existingOverride.name } : {}),
          ...(existingOverride.lastName !== undefined
            ? { lastName: existingOverride.lastName }
            : {}),
          ...(existingOverride.firstName !== undefined
            ? { firstName: existingOverride.firstName }
            : {}),
          ...(existingOverride.sex !== undefined ? { sex: existingOverride.sex } : {}),
          ...(existingOverride.siret !== undefined ? { siret: existingOverride.siret } : {}),
          ...(existingOverride.streetNumber !== undefined
            ? { streetNumber: existingOverride.streetNumber }
            : {}),
          ...(existingOverride.streetExtension !== undefined
            ? { streetExtension: existingOverride.streetExtension }
            : {}),
          ...(existingOverride.streetType !== undefined
            ? { streetType: existingOverride.streetType }
            : {}),
          ...(existingOverride.streetName !== undefined
            ? { streetName: existingOverride.streetName }
            : {}),
          ...(existingOverride.postalCode !== undefined
            ? { postalCode: existingOverride.postalCode }
            : {}),
          ...(existingOverride.city !== undefined ? { city: existingOverride.city } : {}),
        }
      : resolved;
    const addr = normalizeSplitAddressParts({
      streetNumber: merged.streetNumber,
      streetExtension: merged.streetExtension,
      streetType: merged.streetType,
      streetName: merged.streetName,
    });
    return {
      sex: (merged.sex === 'M' || merged.sex === 'F' ? merged.sex : '') as 'M' | 'F' | '',
      lastName: merged.lastName || '',
      firstName: merged.firstName || '',
      companyName:
        targetMode === 'particulier'
          ? ''
          : (merged.name || '').trim() ||
            [merged.lastName, merged.firstName].filter(Boolean).join(' ').trim(),
      siret: targetMode === 'particulier' ? '' : merged.siret || '',
      streetNumber: addr.streetNumber,
      streetExtension: addr.streetExtension,
      streetType: matchCanonicalStreetType(addr.streetType),
      streetName: addr.streetName,
      postalCode: merged.postalCode || '',
      city: merged.city || '',
    };
  };

  const initialSellerDraft = buildInitialSellerDraft(
    sellerProfileType,
    sellerProfileId,
    resolvedSettings,
    vehicle?.status === 'sold' ? vehicle?.buyerInfo?.sellerOverride : undefined
  );
  const [sellerSex, setSellerSex] = useState<'M' | 'F' | ''>(initialSellerDraft.sex);
  const [sellerLastName, setSellerLastName] = useState(initialSellerDraft.lastName);
  const [sellerFirstName, setSellerFirstName] = useState(initialSellerDraft.firstName);
  const [sellerCompanyName, setSellerCompanyName] = useState(initialSellerDraft.companyName);
  const [sellerSiret, setSellerSiret] = useState(initialSellerDraft.siret);
  const [sellerStreetNumber, setSellerStreetNumber] = useState(initialSellerDraft.streetNumber);
  const [sellerStreetExtension, setSellerStreetExtension] = useState(
    initialSellerDraft.streetExtension
  );
  const [sellerStreetType, setSellerStreetType] = useState(initialSellerDraft.streetType);
  const [sellerStreetName, setSellerStreetName] = useState(initialSellerDraft.streetName);
  const [sellerPostalCode, setSellerPostalCode] = useState(initialSellerDraft.postalCode);
  const [sellerCity, setSellerCity] = useState(initialSellerDraft.city);

  const loadSellerFieldsFromProfile = (
    targetMode: AppUserProfileType,
    targetProfileId: string | undefined,
    settings: GarageSettings,
    existingOverride?: Partial<StatusProfileData>
  ) => {
    const draft = buildInitialSellerDraft(targetMode, targetProfileId, settings, existingOverride);
    setSellerSex(draft.sex);
    setSellerLastName(draft.lastName);
    setSellerFirstName(draft.firstName);
    setSellerCompanyName(draft.companyName);
    setSellerSiret(draft.siret);
    setSellerStreetNumber(draft.streetNumber);
    setSellerStreetExtension(draft.streetExtension);
    setSellerStreetType(draft.streetType);
    setSellerStreetName(draft.streetName);
    setSellerPostalCode(draft.postalCode);
    setSellerCity(draft.city);
  };

  // Step 1: Vehicle technical details (Cerfa 15776*02 LE VÉHICULE)
  const [make, setMake] = useState(initialWizard.make);
  const [typeVariantVersion, setTypeVariantVersion] = useState(initialWizard.typeVariantVersion);
  const [commercialDesignation, setCommercialDesignation] = useState(
    initialWizard.commercialDesignation
  );
  const [nationalGenre, setNationalGenre] = useState(initialWizard.nationalGenre);
  const [registrationNumber, setRegistrationNumber] = useState(initialWizard.registrationNumber);
  const [vin, setVin] = useState(initialWizard.vin);
  const [mileage, setMileage] = useState<number | ''>(initialWizard.mileage);
  const [firstRegistrationDate, setFirstRegistrationDate] = useState(
    initialWizard.firstRegistrationDate
  );
  const [hasRegistrationCertificate, setHasRegistrationCertificate] = useState<boolean>(
    initialWizard.hasRegistrationCertificate
  );
  const [formulaNumber, setFormulaNumber] = useState(initialWizard.formulaNumber);
  const [certificateDate, setCertificateDate] = useState(initialWizard.certificateDate);
  const [absenceReason, setAbsenceReason] = useState(initialWizard.absenceReason);

  // Step 2: Seller & deal date/time
  const [saleDate, setSaleDate] = useState(initialWizard.saleDate);
  const [saleTime, setSaleTime] = useState(initialWizard.saleTime);

  // Step 3: Buyer & final price (strictly blank for unsold vehicles)
  const [isCompany, setIsCompany] = useState(initialWizard.isCompany);
  const [buyerSex, setBuyerSex] = useState<'M' | 'F' | ''>(initialWizard.sex);
  const [fullName, setFullName] = useState(initialWizard.fullName);
  const [siret, setSiret] = useState(initialWizard.siret);
  const [birthDate, setBirthDate] = useState(initialWizard.birthDate);
  const [birthPlace, setBirthPlace] = useState(initialWizard.birthPlace);
  const [streetNumber, setStreetNumber] = useState(initialWizard.streetNumber);
  const [streetExtension, setStreetExtension] = useState(initialWizard.streetExtension);
  const [streetType, setStreetType] = useState(initialWizard.streetType);
  const [streetName, setStreetName] = useState(initialWizard.streetName);
  const [postalCode, setPostalCode] = useState(initialWizard.postalCode);
  const [city, setCity] = useState(initialWizard.city);
  const [buyerPhone, setBuyerPhone] = useState(initialWizard.phone);
  const [buyerEmail, setBuyerEmail] = useState(initialWizard.email);
  const [selectedClientId, setSelectedClientId] = useState<string>('');
  const [saveToClientsDb, setSaveToClientsDb] = useState<boolean>(true);
  const [salePrice, setSalePrice] = useState<number | ''>(initialWizard.salePrice);
  const [saleChannel, setSaleChannel] = useState(initialWizard.saleChannel);
  const [salePaymentMethod, setSalePaymentMethod] = useState<PurchasePaymentMethod | ''>(
    initialWizard.paymentMethod
  );
  const [buyerIdDocType, setBuyerIdDocType] = useState<SupplierIdentityDocType | string>(
    initialWizard.identityDocType
  );
  const [buyerIdDocNumber, setBuyerIdDocNumber] = useState(initialWizard.identityDocNumber);
  const [buyerIdDocIssueDate, setBuyerIdDocIssueDate] = useState(
    initialWizard.identityDocIssueDate
  );
  const [buyerIdDocIssuer, setBuyerIdDocIssuer] = useState(initialWizard.identityDocIssuer);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<BuyerFieldErrorKey, string>>>({});

  const applyClientToForm = (client: Client) => {
    const mapped = mapClientToBuyerFields(client);
    setSelectedClientId(mapped.clientId);
    setIsCompany(mapped.isCompany);
    setBuyerSex(mapped.sex);
    setFullName(mapped.fullName);
    setSiret(mapped.siret);
    setBirthDate(mapped.birthDate);
    setBirthPlace(mapped.birthPlace);
    setStreetNumber(mapped.streetNumber);
    setStreetExtension(mapped.streetExtension);
    setStreetType(mapped.streetType);
    setStreetName(mapped.streetName);
    setPostalCode(mapped.postalCode);
    setCity(mapped.city);
    setBuyerPhone(mapped.phone);
    setBuyerEmail(mapped.email);
    setBuyerIdDocType(mapped.identityDocType);
    setBuyerIdDocNumber(mapped.identityDocNumber);
    setBuyerIdDocIssueDate(mapped.identityDocIssueDate);
    setBuyerIdDocIssuer(mapped.identityDocIssuer);
    setFieldErrors((prev) => ({
      ...prev,
      fullName: undefined,
      streetNumber: undefined,
      streetName: undefined,
      postalCode: undefined,
      city: undefined,
    }));
  };

  useEffect(() => {
    if (vehicle && isOpen) {
      const latestSettings = propGarageSettings || getGarageSettings(vehicle.garageId);
      const resetState = buildSaleWizardInitialState(vehicle);
      const nextSellerProfile = resolveInitialSellerProfile(vehicle, latestSettings);
      const nextSellerProfileId =
        vehicle.sellerProfileId ||
        vehicle.buyerInfo?.sellerProfileId ||
        resolveDefaultSellerProfileId(
          nextSellerProfile === 'particulier' ? 'particulier' : 'micro',
          latestSettings
        );
      setStep(initialStep || 1);
      setSellerProfileType(nextSellerProfile);
      setSellerProfileId(nextSellerProfileId);
      const savedMatchesMode =
        !vehicle.buyerInfo?.sellerProfileType ||
        vehicle.buyerInfo.sellerProfileType === nextSellerProfile;
      loadSellerFieldsFromProfile(
        nextSellerProfile,
        nextSellerProfileId,
        latestSettings,
        vehicle.status === 'sold' && savedMatchesMode
          ? vehicle.buyerInfo?.sellerOverride
          : undefined
      );
      const resetSettings = resolveEffectiveSettingsForDeal({
        vehicle: {
          purchaseStatus: nextSellerProfile === 'particulier' ? 'particulier' : 'micro',
          buyerInfo: {
            ...(vehicle.buyerInfo || ({} as BuyerInfo)),
            sellerProfileType: nextSellerProfile,
          },
        },
        garageSettings: latestSettings,
      });
      const resetTaxCfg = normalizeFrenchTaxConfig(resetSettings);
      const resetExempt =
        nextSellerProfile === 'particulier' ||
        resetTaxCfg.businessTaxRegime === 'micro' ||
        resetTaxCfg.businessTaxRegime === 'none';
      setDealVatRegime(
        resetExempt
          ? 'franchise_base'
          : vehicle.buyerInfo?.vatRegime || resetTaxCfg.vatRegime || 'tva_marge'
      );
      setDealVatRate(
        resetExempt
          ? 0
          : vehicle.buyerInfo?.vatRatePercent ?? resetTaxCfg.vatRatePercent ?? 20
      );
      setMake(resetState.make);
      setTypeVariantVersion(resetState.typeVariantVersion);
      setCommercialDesignation(resetState.commercialDesignation);
      setNationalGenre(resetState.nationalGenre);
      setRegistrationNumber(resetState.registrationNumber);
      setVin(resetState.vin);
      setMileage(resetState.mileage);
      setFirstRegistrationDate(resetState.firstRegistrationDate);
      setHasRegistrationCertificate(resetState.hasRegistrationCertificate);
      setFormulaNumber(resetState.formulaNumber);
      setCertificateDate(resetState.certificateDate);
      setAbsenceReason(resetState.absenceReason);
      setSaleDate(resetState.saleDate);
      setSaleTime(resetState.saleTime);
      setIsCompany(resetState.isCompany);
      setBuyerSex(resetState.sex);
      setFullName(resetState.fullName);
      setSiret(resetState.siret);
      setBirthDate(resetState.birthDate);
      setBirthPlace(resetState.birthPlace);
      setStreetNumber(resetState.streetNumber);
      setStreetExtension(resetState.streetExtension);
      setStreetType(resetState.streetType);
      setStreetName(resetState.streetName);
      setPostalCode(resetState.postalCode);
      setCity(resetState.city);
      setBuyerPhone(resetState.phone);
      setBuyerEmail(resetState.email);
      setSalePrice(resetState.salePrice);
      setSaleChannel(resetState.saleChannel);
      setSalePaymentMethod(resetState.paymentMethod);
      setBuyerIdDocType(resetState.identityDocType);
      setBuyerIdDocNumber(resetState.identityDocNumber);
      setBuyerIdDocIssueDate(resetState.identityDocIssueDate);
      setBuyerIdDocIssuer(resetState.identityDocIssuer);

      const preselected = preselectedClientId
        ? clients.find((c) => c.id === preselectedClientId)
        : undefined;
      if (preselected) {
        applyClientToForm(preselected);
        setSaveToClientsDb(false);
      } else {
        const existingLinkedId =
          vehicle.status === 'sold'
            ? vehicle.clientId || vehicle.buyerInfo?.clientId || ''
            : '';
        setSelectedClientId(existingLinkedId);
        setSaveToClientsDb(true);
      }
      setError(null);
      setFieldErrors({});
    }
    // Always reset when modal opens for a vehicle or returns from creating a client
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vehicle?.id, vehicle?.status, isOpen, preselectedClientId, initialStep]);

  if (!isOpen || !vehicle) return null;

  const numericSalePrice = Number(salePrice) || 0;
  const liveSnapshot = buildTransactionTaxSnapshot({
    salePrice: numericSalePrice,
    purchasePrice: vehicle.purchasePrice,
    repairCostTotal: vehicle.repairCostTotal || 0,
    generalExpensesTotal: vehicle.generalExpensesTotal || 0,
    settings: effectiveSettings,
    vatRegimeOverride: 'franchise_base',
    vatRateOverride: 0,
  });
  const computedTotalInvested =
    Math.round(
      ((Number(vehicle.purchasePrice) || 0) +
        (Number(vehicle.repairCostTotal) || 0) +
        (Number(vehicle.generalExpensesTotal) || 0) +
        Number.EPSILON) *
        100
    ) / 100;
  const projectedGrossMargin = liveSnapshot.profitBeforeTaxes;
  const projectedNetProfit = isParticulierSeller
    ? projectedGrossMargin
    : liveSnapshot.netProfitAfterTax;
  const projectedMargin = numericSalePrice > 0 ? (projectedNetProfit / numericSalePrice) * 100 : 0;

  const validateStep1 = (): boolean => {
    const nextErrors: Partial<Record<BuyerFieldErrorKey, string>> = {};
    const missingLabels: string[] = [];

    if (!make.trim()) {
      const lbl = L('(D.1) Marque', '(D.1) Марка', '(D.1) Մակնիշ', '(D.1) მარკა');
      nextErrors.make = lbl;
      missingLabels.push(lbl);
    }
    if (!commercialDesignation.trim()) {
      const lbl = L(
        '(D.3) Dénomination commerciale',
        '(D.3) Коммерческое наименование',
        '(D.3) Առևտրային անվանում',
        '(D.3) კომერციული დასახელება'
      );
      nextErrors.commercialDesignation = lbl;
      missingLabels.push(lbl);
    }
    if (!firstRegistrationDate.trim()) {
      const lbl = L(
        '(B) 1re immatriculation',
        '(B) Дата 1-й регистрации',
        '(B) Առաջին գրանցում',
        '(B) პირველი რეგისტრაცია'
      );
      nextErrors.firstRegistrationDate = lbl;
      missingLabels.push(lbl);
    }

    const cleanedVin = vin.replace(/\s+/g, '').toUpperCase();
    if (cleanedVin.length > 0 && !VIN_REGEX.test(cleanedVin)) {
      const msg = L(
        'Le VIN doit contenir exactement 17 caractères (hors I, O, Q).',
        'VIN должен содержать ровно 17 символов (без I, O, Q).',
        'VIN կոդը պետք է ունենա ուղիղ 17 նիշ (առանց I, O, Q)։',
        'VIN კოდი უნდა შეიცავდეს ზუსტად 17 სიმბოლოს (I, O, Q-ს გარეშე).'
      );
      setFieldErrors({ vin: msg });
      setError(msg);
      onValidationToast?.(msg);
      return false;
    }

    if (mileage !== '' && (Number.isNaN(Number(mileage)) || Number(mileage) < 0)) {
      const msg = L(
        'Le kilométrage doit être positif.',
        'Пробег не может быть отрицательным.',
        'Վազքը չի կարող բացասական լինել։',
        'გარბენი არ შეიძლება იყოს უარყოფითი.'
      );
      setFieldErrors({ mileage: msg });
      setError(msg);
      onValidationToast?.(msg);
      return false;
    }

    if (hasRegistrationCertificate) {
      if (!formulaNumber.trim() && !certificateDate.trim()) {
        const lbl = L(
          'Numéro de formule / (I) Date du certificat',
          'Номер формулы / (I) Дата СТС',
          'Ձևաթղթի համար / (I) Ամսաթիվ',
          'ფორმულის ნომერი / (I) მოწმობის თარიღი'
        );
        nextErrors.formulaOrCertificateDate = lbl;
        missingLabels.push(lbl);
      }
    } else if (!absenceReason.trim()) {
      const lbl = L(
        "Motif d'absence du certificat",
        'Причина отсутствия СТС',
        'Վկայականի բացակայության պատճառ',
        'მოწმობის არქონის მიზეზი'
      );
      nextErrors.absenceReason = lbl;
      missingLabels.push(lbl);
    }

    if (missingLabels.length > 0) {
      const toastMsg = formatCerfaMissingToast(missingLabels, lang);
      setFieldErrors(nextErrors);
      setError(toastMsg);
      onValidationToast?.(toastMsg);
      return false;
    }

    setError(null);
    setFieldErrors({});
    return true;
  };

  const validateStep2 = (): boolean => {
    if (!saleDate.trim()) {
      const lbl = L('Date de cession', 'Дата продажи', 'Վաճառքի ամսաթիվ', 'გაყიდვის თარიღი');
      const msg = formatCerfaMissingToast([lbl], lang);
      setFieldErrors({ saleDate: lbl });
      setError(msg);
      onValidationToast?.(msg);
      return false;
    }
    setError(null);
    setFieldErrors({});
    return true;
  };

  const handleNextStep = () => {
    if (step === 1) {
      if (!validateStep1()) return;
      setStep(2);
    } else if (step === 2) {
      if (!validateStep2()) return;
      setStep(3);
    }
  };

  const handlePrevStep = () => {
    setError(null);
    setFieldErrors({});
    if (step === 3) setStep(2);
    else if (step === 2) setStep(1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 3) {
      handleNextStep();
      return;
    }

    const nextFieldErrors: Partial<Record<BuyerFieldErrorKey, string>> = {};
    const missingLabels: string[] = [];

    if (salePrice === '' || Number.isNaN(Number(salePrice)) || Number(salePrice) <= 0) {
      const lbl = L('Prix de vente final', 'Итоговая цена продажи', 'Վաճառքի գին', 'საბოლოო ფასი');
      nextFieldErrors.salePrice = lbl;
      missingLabels.push(lbl);
    }
    if (!saleDate.trim()) {
      const lbl = L('Date de cession', 'Дата продажи', 'Վաճառքի ամսաթիվ', 'გაყიდვის თარიღი');
      nextFieldErrors.saleDate = lbl;
      missingLabels.push(lbl);
    }
    if (!fullName.trim()) {
      const lbl = isCompany
        ? L('Raison sociale', 'Название компании', 'Կազմակերպության անվանում', 'კომპანიის დასახელება')
        : L('Nom et Prénom', 'ФИО покупателя', 'Գնորդի անունը', 'მყიდველის სახელი');
      nextFieldErrors.fullName = lbl;
      missingLabels.push(lbl);
    }
    if (!streetNumber.trim()) {
      const lbl = L('N° de voie', 'Номер дома', 'Տան համար', 'ქუჩის ნომერი');
      nextFieldErrors.streetNumber = lbl;
      missingLabels.push(lbl);
    }
    if (!streetName.trim()) {
      const lbl = L('Nom de la voie', 'Улица', 'Փողոց', 'ქუჩის დასახელება');
      nextFieldErrors.streetName = lbl;
      missingLabels.push(lbl);
    }
    if (!postalCode.trim()) {
      const lbl = L('Code postal', 'Почтовый индекс', 'Փոստային ինդեքս', 'საფოსტო ინდექსი');
      nextFieldErrors.postalCode = lbl;
      missingLabels.push(lbl);
    }
    if (!city.trim()) {
      const lbl = L('Commune / Ville', 'Город', 'Քաղաք', 'ქალაქი');
      nextFieldErrors.city = lbl;
      missingLabels.push(lbl);
    }

    if (missingLabels.length > 0) {
      const toastMsg = formatCerfaMissingToast(missingLabels, lang);
      setFieldErrors(nextFieldErrors);
      setError(toastMsg);
      onValidationToast?.(toastMsg);
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      setFieldErrors({});

      const fullFormattedAddress = formatBuyerFullAddress({
        streetNumber,
        streetExtension,
        streetType,
        streetName,
        postalCode,
        city,
      });

      const existingSnapshot =
        vehicle.status === 'sold' ? vehicle.buyerInfo?.taxSnapshot : undefined;
      const existingSnapshotProfile: AppUserProfileType | null = existingSnapshot?.isHistoricalSnapshot
        ? existingSnapshot.taxRegime === 'none' || existingSnapshot.legalStatus === 'particulier'
          ? 'particulier'
          : 'micro_entrepreneur'
        : null;
      const shouldKeepExistingSnapshot =
        Boolean(existingSnapshot?.isHistoricalSnapshot) &&
        existingSnapshotProfile === sellerProfileType &&
        Number(existingSnapshot?.salePrice) === Number(salePrice) &&
        (isVatExemptSeller ||
          (existingSnapshot?.vatRegime === dealVatRegime &&
            Number(existingSnapshot?.vatRatePercent) === Number(dealVatRate)));

      const resolvedDealVatRegime: VatRegime = isVatExemptSeller
        ? 'franchise_base'
        : dealVatRegime;
      const resolvedDealVatRate = isVatExemptSeller
        ? 0
        : resolvedDealVatRegime === 'franchise_base'
        ? 0
        : Math.max(0, Number(dealVatRate) || 0);

      const frozenSnapshot =
        shouldKeepExistingSnapshot && existingSnapshot
          ? existingSnapshot
          : buildTransactionTaxSnapshot({
              salePrice: Number(salePrice),
              purchasePrice: vehicle.purchasePrice,
              repairCostTotal: vehicle.repairCostTotal || 0,
              generalExpensesTotal: vehicle.generalExpensesTotal || 0,
              settings: effectiveSettings,
              vatRegimeOverride: resolvedDealVatRegime,
              vatRateOverride: resolvedDealVatRate,
            });

      let finalClientId: string | undefined =
        selectedClientId ||
        (vehicle.status === 'sold' ? vehicle.clientId || vehicle.buyerInfo?.clientId : undefined) ||
        undefined;

      if (!selectedClientId && saveToClientsDb && onAddClient) {
        const existingBySiret = isCompany
          ? findDuplicateClientBySiret(siret, clients)
          : null;
        if (existingBySiret) {
          finalClientId = existingBySiret.id;
        } else {
          const createdClient = await onAddClient(
            buildClientPayloadFromBuyer({
              userId: vehicle.userId,
              garageId: vehicle.garageId,
              isCompany,
              sex: buyerSex,
              fullName,
              siret,
              birthDate,
              birthPlace,
              streetNumber,
              streetExtension,
              streetType,
              streetName,
              postalCode,
              city,
              phone: buyerPhone,
              email: buyerEmail,
              identityDocType: buyerIdDocType,
              identityDocNumber: buyerIdDocNumber,
              identityDocIssueDate: buyerIdDocIssueDate,
              identityDocIssuer: buyerIdDocIssuer,
              paymentMethod: salePaymentMethod,
            })
          );
          finalClientId = createdClient.id;
        }
      }

      const sellerOverride: Partial<StatusProfileData> = isParticulierSeller
        ? {
            sex: sellerSex,
            lastName: sellerLastName.trim(),
            firstName: sellerFirstName.trim(),
            name: [sellerLastName.trim(), sellerFirstName.trim()].filter(Boolean).join(' '),
            streetNumber: sellerStreetNumber.trim(),
            streetExtension: sellerStreetExtension.trim(),
            streetType: matchCanonicalStreetType(sellerStreetType.trim()),
            streetName: sellerStreetName.trim(),
            postalCode: sellerPostalCode.trim(),
            city: sellerCity.trim(),
          }
        : {
            name: sellerCompanyName.trim(),
            siret: sellerSiret.trim(),
            streetNumber: sellerStreetNumber.trim(),
            streetExtension: sellerStreetExtension.trim(),
            streetType: matchCanonicalStreetType(sellerStreetType.trim()),
            streetName: sellerStreetName.trim(),
            postalCode: sellerPostalCode.trim(),
            city: sellerCity.trim(),
          };

      const buyerData: BuyerInfo = {
        clientId: finalClientId,
        isCompany,
        sellerProfileType,
        sellerProfileId,
        sellerOverride,
        sex: isCompany ? undefined : buyerSex || undefined,
        fullName: fullName.trim(),
        siret: isCompany ? siret.trim() || undefined : undefined,
        birthDate: isCompany ? undefined : birthDate || undefined,
        birthPlace: isCompany ? undefined : birthPlace.trim() || undefined,
        streetNumber: streetNumber.trim(),
        streetExtension: streetExtension.trim() || undefined,
        streetType: streetType.trim() || undefined,
        streetName: streetName.trim(),
        postalCode: postalCode.trim(),
        city: city.trim(),
        address: fullFormattedAddress,
        phone: buyerPhone.trim(),
        email: buyerEmail.trim(),
        salePrice: Number(salePrice),
        saleDate,
        saleTime,
        saleChannel: saleChannel || undefined,
        paymentMethod: salePaymentMethod || undefined,
        identityDocType: buyerIdDocType || undefined,
        identityDocNumber: buyerIdDocNumber.trim() || undefined,
        identityDocIssueDate: buyerIdDocIssueDate.trim() || undefined,
        identityDocIssuer: buyerIdDocIssuer.trim() || undefined,
        vatRegime: frozenSnapshot.vatRegime,
        vatRatePercent: frozenSnapshot.vatRatePercent,
        taxSnapshot: frozenSnapshot,
      };

      const cleanedReg = registrationNumber.trim().toUpperCase();
      const cleanedVin = vin.replace(/\s+/g, '').toUpperCase();
      const cleanedFormula = formulaNumber.replace(/\s+/g, '').toUpperCase();
      const vehicleUpdates: Partial<Vehicle> = {
        clientId: finalClientId,
        make: make.trim(),
        typeVariantVersion: typeVariantVersion.trim(),
        commercialDesignation: commercialDesignation.trim().toUpperCase(),
        nationalGenre: nationalGenre.trim() || 'VP',
        registrationNumber: cleanedReg,
        vin: cleanedVin,
        mileage: mileage === '' ? vehicle.mileage : Math.max(0, Number(mileage)),
        firstRegistrationDate: firstRegistrationDate.trim(),
        hasRegistrationCertificate,
        formulaNumber: hasRegistrationCertificate ? cleanedFormula : '',
        certificateDate: hasRegistrationCertificate ? certificateDate.trim() : '',
        absenceReason: hasRegistrationCertificate ? '' : absenceReason.trim(),
        purchaseStatus: isParticulierSeller ? 'particulier' : 'micro',
        sellerProfileId,
      };

      await onConfirmSale(vehicle.id, buyerData, vehicleUpdates);
      onClose();
    } catch (err: any) {
      setError(
        err?.message ||
          L(
            'Erreur lors de l’enregistrement de la vente.',
            'Ошибка при сохранении продажи.',
            'Վաճառքը պահպանելիս սխալ տեղի ունեցավ։',
            'გაყიდვის შენახვის შეცდომა.'
          )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const stepsMeta: { id: SaleWizardStep; label: string }[] = [
    {
      id: 1,
      label: L('Véhicule', 'Данные авто', 'Ավտոմեքենա', 'ავტომობილი'),
    },
    {
      id: 2,
      label: L('Vendeur', 'Данные продавца', 'Վաճառող', 'გამყიდველი'),
    },
    {
      id: 3,
      label: L('Acquéreur & Prix', 'Покупатель и цена', 'Գնորդ և գին', 'მყიდველი და ფასი'),
    },
  ];

  const resolvedSellerInfo = resolveSellerProfileForVehicle({
    garageSettings: resolvedSettings,
    overrideMode: isParticulierSeller ? 'particulier' : 'micro',
    overrideProfileId: sellerProfileId,
  });

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[var(--ag-modal-bg)] border border-[var(--border)] rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[var(--border)] flex items-center justify-between bg-[var(--background)]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/12 border border-[var(--primary)]/25 text-[var(--primary)] flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-[var(--foreground)]">{t('closeSaleTitle')}</h2>
                <span
                  data-testid="sale-wizard-step-badge"
                  className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[var(--primary)]/15 text-[var(--primary)] border border-[var(--primary)]/30 tabular-nums"
                >
                  {L(`Étape ${step}/3`, `Шаг ${step} из 3`, `Քայլ ${step}/3`, `ნაბიჯი ${step}/3`)}
                </span>
              </div>
              <p className="text-xs text-[var(--muted-foreground)]">
                {vehicle.make} {vehicle.model} • {registrationNumber || vehicle.vin || '—'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('cancelBtn')}
            className="p-2 text-[var(--muted-foreground)] hover:text-[var(--foreground)] rounded-xl hover:bg-[var(--surface-muted)] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stepper Bar */}
        <div
          data-testid="sale-wizard-stepper"
          className="px-5 py-2.5 bg-[var(--background)] border-b border-[var(--border)] grid grid-cols-3 gap-2"
        >
          {stepsMeta.map((s) => {
            const isActive = step === s.id;
            const isCompleted = step > s.id;
            return (
              <button
                key={s.id}
                type="button"
                data-testid={`sale-wizard-step-${s.id}-tab`}
                onClick={() => {
                  if (s.id < step) {
                    setError(null);
                    setFieldErrors({});
                    setStep(s.id);
                  } else if (s.id === 2 && step === 1 && validateStep1()) {
                    setStep(2);
                  } else if (s.id === 3 && step === 2 && validateStep2()) {
                    setStep(3);
                  } else if (s.id === 3 && step === 1 && validateStep1() && validateStep2()) {
                    setStep(3);
                  }
                }}
                className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-left transition ${
                  isActive
                    ? 'bg-[var(--primary)]/15 border-[var(--primary)]/50 text-[var(--primary)]'
                    : isCompleted
                    ? 'bg-[var(--success)]/12 border-[var(--success)]/30 text-[var(--success)]'
                    : 'bg-[var(--card)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 ${
                    isActive
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                      : isCompleted
                      ? 'bg-[var(--primary)]/20 text-[var(--primary)] border border-[var(--primary)]/40'
                      : 'bg-[var(--surface-muted)] text-[var(--muted-foreground)]'
                  }`}
                >
                  {s.id}
                </span>
                <span className="text-[11px] font-bold truncate">{s.label}</span>
              </button>
            );
          })}
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} noValidate {...FORM_NO_AUTOFILL_PROPS} className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          {error && (
            <div
              role="alert"
              data-testid="buyer-modal-validation-error"
              className="p-3 bg-[var(--ag-expense-color)]/10 border border-[var(--ag-expense-color)]/40 rounded-xl text-xs text-[var(--ag-expense-color)] flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 text-[var(--ag-expense-color)] shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* STEP 1: VEHICLE TECHNICAL DATA (Cerfa 15776*02 LE VÉHICULE) */}
          {step === 1 && (
            <div data-testid="sale-wizard-step-1" className="space-y-3.5">
              <div className="p-3 rounded-2xl bg-[var(--background)] border border-[var(--border)] flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 text-[var(--primary)] flex items-center justify-center shrink-0">
                  <Car className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--primary)]">
                    {L(
                      'Étape 1 : Le Véhicule (Cerfa 15776*02)',
                      'Шаг 1: Данные автомобиля (Cerfa 15776*02)',
                      'Քայլ 1․ Ավտոմեքենա (Cerfa 15776*02)',
                      'ნაბიჯი 1: ავტომობილი (Cerfa 15776*02)'
                    )}
                  </h3>
                  <p className="text-[11px] text-[var(--muted-foreground)]">
                    {make || vehicle.make} {vehicle.model} ({vehicle.year})
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <label htmlFor="sale-step1-registration" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                    {L('Immatriculation (A)', 'Госномер (A)', 'Պետհամարանիշ (A)', 'სახელმწიფო ნომერი (A)')}
                  </label>
                  <input
                    id="sale-step1-registration"
                    type="text"
                    data-testid="sale-step1-registration"
                    {...getNoAutofillProps('sale-step1-registration', 'sensitive')}
                    value={registrationNumber}
                    onChange={(e) => setRegistrationNumber(e.target.value.toUpperCase())}
                    placeholder="AB-123-CD"
                    className="w-full h-[38px] px-3 bg-[var(--background)] border border-[var(--border)] rounded-xl text-sm font-mono uppercase text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>

                <div>
                  <label htmlFor="sale-step1-mileage" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                    {L('Kilométrage (km)', 'Пробег (км)', 'Վազք (կմ)', 'გარბენი (კმ)')}
                  </label>
                  <input
                    id="sale-step1-mileage"
                    type="number"
                    min={0}
                    data-testid="sale-step1-mileage"
                    {...getNoAutofillProps('sale-step1-mileage', 'standard')}
                    value={mileage}
                    onChange={(e) => {
                      setMileage(e.target.value === '' ? '' : Number(e.target.value));
                      setFieldErrors((prev) => ({ ...prev, mileage: undefined }));
                    }}
                    placeholder="84500"
                    className={`w-full h-[38px] px-3 bg-[var(--background)] border rounded-xl text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none ${
                      fieldErrors.mileage
                        ? 'border-[var(--ag-expense-color)] focus:border-[var(--ag-expense-color)]'
                        : 'border-[var(--border)] focus:border-[var(--primary)]'
                    }`}
                  />
                </div>

                <div>
                  <label htmlFor="sale-step1-first-reg-date" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                    {L(
                      '1re immatriculation (B) *',
                      '1-я регистрация (B) *',
                      '1-ին գրանցում (B) *',
                      '1-ლი რეგისტრაცია (B) *'
                    )}
                  </label>
                  <input
                    id="sale-step1-first-reg-date"
                    type="date"
                    required
                    data-testid="sale-step1-first-reg-date"
                    {...getNoAutofillProps('sale-step1-first-reg-date', 'sensitive')}
                    value={firstRegistrationDate}
                    onChange={(e) => {
                      setFirstRegistrationDate(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, firstRegistrationDate: undefined }));
                    }}
                    className={`w-full h-[38px] px-3 bg-[var(--background)] border rounded-xl text-xs text-[var(--foreground)] focus:outline-none ${
                      fieldErrors.firstRegistrationDate
                        ? 'border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/20 focus:border-[var(--ag-expense-color)]'
                        : 'border-[var(--border)] focus:border-[var(--primary)]'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="sale-step1-vin" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                  VIN (E)
                </label>
                <input
                  id="sale-step1-vin"
                  type="text"
                  maxLength={17}
                  data-testid="sale-step1-vin"
                  {...getNoAutofillProps('sale-step1-vin', 'sensitive')}
                  value={vin}
                  onChange={(e) => {
                    setVin(e.target.value.replace(/\s+/g, '').toUpperCase());
                    setFieldErrors((prev) => ({ ...prev, vin: undefined }));
                  }}
                  placeholder="VF3UPHNK0MT129841"
                  className={`w-full h-[38px] px-3 bg-[var(--background)] border rounded-xl text-sm font-mono uppercase text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none ${
                    fieldErrors.vin
                      ? 'border-[var(--ag-expense-color)] focus:border-[var(--ag-expense-color)]'
                      : 'border-[var(--border)] focus:border-[var(--primary)]'
                  }`}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label htmlFor="sale-step1-make" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                    {L('(D.1) Marque *', '(D.1) Марка *', '(D.1) Մակնիշ *', '(D.1) მარკა *')}
                  </label>
                  <input
                    id="sale-step1-make"
                    type="text"
                    required
                    data-testid="sale-step1-make"
                    {...getNoAutofillProps('sale-step1-make', 'standard')}
                    value={make}
                    onChange={(e) => {
                      setMake(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, make: undefined }));
                    }}
                    placeholder="PEUGEOT"
                    className={`w-full h-[38px] px-3 bg-[var(--background)] border rounded-xl text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none ${
                      fieldErrors.make
                        ? 'border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/20 focus:border-[var(--ag-expense-color)]'
                        : 'border-[var(--border)] focus:border-[var(--primary)]'
                    }`}
                  />
                </div>

                <div>
                  <label htmlFor="sale-step1-d2" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                    {L(
                      '(D.2) Type, variante, version',
                      '(D.2) Тип, вариант, версия',
                      '(D.2) Տիպ, տարբերակ',
                      '(D.2) ტიპი, ვარიანტი, ვერსია'
                    )}
                  </label>
                  <input
                    id="sale-step1-d2"
                    type="text"
                    data-testid="sale-step1-d2"
                    {...getNoAutofillProps('sale-step1-d2', 'standard')}
                    value={typeVariantVersion}
                    onChange={(e) => setTypeVariantVersion(e.target.value)}
                    placeholder="M10PGTVP000H451"
                    className="w-full h-[38px] px-3 bg-[var(--background)] border border-[var(--border)] rounded-xl text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label htmlFor="sale-step1-j1" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                    {L(
                      '(J.1) Genre national',
                      '(J.1) Категория ТС',
                      '(J.1) Տեսակ',
                      '(J.1) კატეგორია'
                    )}
                  </label>
                  <ThemedSelect
                    id="sale-step1-j1"
                    testId="sale-step1-j1"
                    ariaLabel={L(
                      '(J.1) Genre national',
                      '(J.1) Категория ТС',
                      '(J.1) Տեսակ',
                      '(J.1) კატეგორია'
                    )}
                    value={nationalGenre}
                    onChange={setNationalGenre}
                    options={[
                      {
                        value: 'VP',
                        label: L(
                          'VP (Voiture particulière)',
                          'VP (Легковой авто)',
                          'VP (Մարդատար ավտո)',
                          'VP (მსუბუქი ავტო)'
                        ),
                      },
                      {
                        value: 'CTTE',
                        label: L(
                          'CTTE (Camionnette)',
                          'CTTE (Фургон / LCV)',
                          'CTTE (Ֆուրգոն)',
                          'CTTE (ფურგონი)'
                        ),
                      },
                      {
                        value: 'MTT1',
                        label: L(
                          'MTT1 / MTT2 (Moto)',
                          'MTT1 / MTT2 (Мотоцикл)',
                          'MTT1 / MTT2 (Մոտոցիկլ)',
                          'MTT1 / MTT2 (მოტოციკლი)'
                        ),
                      },
                      {
                        value: 'CAM',
                        label: L('CAM (Camion)', 'CAM (Грузовик)', 'CAM (Բեռնատար)', 'CAM (სატვირთო)'),
                      },
                      {
                        value: 'VASP',
                        label: L(
                          'VASP (Véhicule spécialisé)',
                          'VASP (Спецтехника)',
                          'VASP (Հատուկ տեխնիկա)',
                          'VASP (სპეცტექნიკა)'
                        ),
                      },
                    ]}
                    triggerClassName="w-full h-[38px] px-3 bg-[var(--background)] border border-[var(--border)] rounded-xl text-sm text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>

                <div>
                  <label htmlFor="sale-step1-d3" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                    {L(
                      '(D.3) Dénomination commerciale *',
                      '(D.3) Коммерческое наименование *',
                      '(D.3) Առևտրային անվանում *',
                      '(D.3) კომერციული დასახელება *'
                    )}
                  </label>
                  <input
                    id="sale-step1-d3"
                    type="text"
                    required
                    data-testid="sale-step1-d3"
                    {...getNoAutofillProps('sale-step1-d3', 'standard')}
                    value={commercialDesignation}
                    onChange={(e) => {
                      setCommercialDesignation(e.target.value.toUpperCase());
                      setFieldErrors((prev) => ({ ...prev, commercialDesignation: undefined }));
                    }}
                    placeholder="208 GT LINE"
                    className={`w-full h-[38px] px-3 bg-[var(--background)] border rounded-xl text-sm uppercase text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none ${
                      fieldErrors.commercialDesignation
                        ? 'border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/20 focus:border-[var(--ag-expense-color)]'
                        : 'border-[var(--border)] focus:border-[var(--primary)]'
                    }`}
                  />
                </div>
              </div>

              {/* Présence du certificat d'immatriculation */}
              <div className="p-3 rounded-2xl bg-[var(--background)] border border-[var(--border)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--secondary-foreground)]">
                    {L(
                      "Présence du certificat d'immatriculation *",
                      'Наличие свидетельства о регистрации (Carte Grise) *',
                      'Գրանցման վկայականի առկայություն *',
                      'რეგისტრაციის მოწმობის არსებობა *'
                    )}
                  </span>
                  <div
                    role="group"
                    aria-label={L(
                      "Présence du certificat d'immatriculation",
                      'Наличие свидетельства о регистрации',
                      'Գրանցման վկայականի առկայություն',
                      'რეგისტრაციის მოწმობის არსებობა'
                    )}
                    className="inline-flex items-center gap-1.5"
                  >
                    <button
                      type="button"
                      data-testid="sale-step1-cert-yes"
                      aria-pressed={hasRegistrationCertificate}
                      onClick={() => {
                        setHasRegistrationCertificate(true);
                        setFieldErrors((prev) => ({
                          ...prev,
                          absenceReason: undefined,
                          formulaOrCertificateDate: undefined,
                        }));
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        hasRegistrationCertificate
                          ? 'bg-[var(--primary)]/15 border-[var(--primary)]/50 text-[var(--primary)]'
                          : 'bg-[var(--card)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                      }`}
                    >
                      {L('Oui', 'Да', 'Այո', 'დიახ')}
                    </button>
                    <button
                      type="button"
                      data-testid="sale-step1-cert-no"
                      aria-pressed={!hasRegistrationCertificate}
                      onClick={() => {
                        setHasRegistrationCertificate(false);
                        setFieldErrors((prev) => ({
                          ...prev,
                          absenceReason: undefined,
                          formulaOrCertificateDate: undefined,
                        }));
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                        !hasRegistrationCertificate
                          ? 'bg-[var(--primary)]/15 border-[var(--primary)]/50 text-[var(--primary)]'
                          : 'bg-[var(--card)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                      }`}
                    >
                      {L('Non', 'Нет', 'Ոչ', 'არა')}
                    </button>
                  </div>
                </div>

                {hasRegistrationCertificate ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div>
                      <label htmlFor="sale-step1-formula-number" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                        {L(
                          'N° de formule (Carte Grise) *',
                          'N° de formule (Номер формулы) *',
                          'Ձևաթղթի համար (N° de formule) *',
                          'ფორმულის ნომერი (N° de formule) *'
                        )}
                      </label>
                      <input
                        id="sale-step1-formula-number"
                        type="text"
                        data-testid="sale-step1-formula-number"
                        {...getNoAutofillProps('sale-step1-formula-number', 'sensitive')}
                        value={formulaNumber}
                        onChange={(e) => {
                          setFormulaNumber(e.target.value.toUpperCase());
                          setFieldErrors((prev) => ({ ...prev, formulaOrCertificateDate: undefined }));
                        }}
                        placeholder="2021AB12345"
                        className={`w-full h-[38px] px-3 bg-[var(--background)] border rounded-xl text-sm font-mono uppercase text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none ${
                          fieldErrors.formulaOrCertificateDate
                            ? 'border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/20 focus:border-[var(--ag-expense-color)]'
                            : 'border-[var(--border)] focus:border-[var(--primary)]'
                        }`}
                      />
                    </div>
                    <div>
                      <label htmlFor="sale-step1-cert-date" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                        {L(
                          'ou (I) Date du certificat (ancien format)',
                          'или (I) Дата выдачи СТС (старый формат)',
                          'կամ (I) Վկայականի ամսաթիվ (հին ձև)',
                          'ან (I) მოწმობის თარიღი (ძველი ფორმატი)'
                        )}
                      </label>
                      <input
                        id="sale-step1-cert-date"
                        type="date"
                        data-testid="sale-step1-cert-date"
                        {...getNoAutofillProps('sale-step1-cert-date', 'sensitive')}
                        value={certificateDate}
                        onChange={(e) => {
                          setCertificateDate(e.target.value);
                          setFieldErrors((prev) => ({ ...prev, formulaOrCertificateDate: undefined }));
                        }}
                        className={`w-full h-[38px] px-3 bg-[var(--background)] border rounded-xl text-xs text-[var(--foreground)] focus:outline-none ${
                          fieldErrors.formulaOrCertificateDate
                            ? 'border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/20 focus:border-[var(--ag-expense-color)]'
                            : 'border-[var(--border)] focus:border-[var(--primary)]'
                        }`}
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label htmlFor="sale-step1-absence-reason" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                      {L(
                        "Motif d'absence du certificat *",
                        'Причина отсутствия СТС *',
                        'Բացակայության պատճառ *',
                        'მოწმობის არქონის მიზეზი *'
                      )}
                    </label>
                    <input
                      id="sale-step1-absence-reason"
                      type="text"
                      data-testid="sale-step1-absence-reason"
                      {...getNoAutofillProps('sale-step1-absence-reason', 'sensitive')}
                      value={absenceReason}
                      onChange={(e) => {
                        setAbsenceReason(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, absenceReason: undefined }));
                      }}
                      placeholder={L(
                        'ex. Perte, vol, destruction...',
                        'напр. Утеря, кража, утилизация...',
                        'օր.՝ Կորուստ, գողություն...',
                        'მაგ. დაკარგვა, ქურდობა...'
                      )}
                      className={`w-full h-[38px] px-3 bg-[var(--background)] border rounded-xl text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none ${
                        fieldErrors.absenceReason
                          ? 'border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/20 focus:border-[var(--ag-expense-color)]'
                          : 'border-[var(--border)] focus:border-[var(--primary)]'
                      }`}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 2: SELLER DETAILS & TIMING */}
          {step === 2 && (
            <div data-testid="sale-wizard-step-2" className="space-y-3.5">
              {/* Seller Profile Regime Selector */}
              <div
                data-testid="buyer-modal-seller-regime"
                className="p-3 rounded-2xl bg-[var(--background)] border border-[var(--border)] space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--secondary-foreground)]">
                    {L(
                      'Statut du vendeur pour cette transaction',
                      'Статус продавца для этой сделки',
                      'Վաճառողի կարգավիճակը այս գործարքի համար',
                      'გამყიდველის სტატუსი ამ გარიგებისთვის'
                    )}
                  </span>
                  <span className="text-[10px] text-[var(--muted-foreground)]">
                    {(() => {
                      if (isParticulierSeller) {
                        return L(
                          'Particulier (0 € taxes)',
                          'Частное лицо (0 € налогов)',
                          'Անհատ (0 € հարկ)',
                          'ფიზიკური პირი (0 € გადასახადი)'
                        );
                      }
                      const proLbl = getLegalStatusShortLabel(
                        effectiveTaxConfig.legalStatus,
                        effectiveTaxConfig.businessTaxRegime
                      );
                      return L(
                        `Fiscalité ${proLbl} appliquée`,
                        `Применяется режим ${proLbl}`,
                        `Կիրառվում է ${proLbl} հարկում`,
                        `მოქმედებს ${proLbl} რეჟიმი`
                      );
                    })()}
                  </span>
                </div>
                {(() => {
                  const proDealSettings = resolveEffectiveSettingsForDeal({
                    vehicle: { purchaseStatus: 'micro' },
                    garageSettings: resolvedSettings,
                  });
                  const proDealCfg = normalizeFrenchTaxConfig(proDealSettings);
                  const proStatusLabel = getLegalStatusShortLabel(
                    proDealCfg.legalStatus,
                    proDealCfg.businessTaxRegime
                  );
                  const proSubLabel =
                    proDealCfg.businessTaxRegime === 'micro'
                      ? L('URSSAF + VL sur CA', 'URSSAF + VL с оборота', 'URSSAF + VL շրջանառությունից', 'URSSAF + VL ბრუნვიდან')
                      : proDealCfg.businessTaxRegime === 'sarl' || proDealCfg.businessTaxRegime === 'sas'
                      ? L('IS Société + TVA', 'Корп. IS + НДС (TVA)', 'IS + TVA', 'IS + TVA')
                      : L('Régime réel Pro', 'Профессиональный режим', 'Բիզնես ռեժիմ', 'ბიზნეს რეჟიმი');

                  return (
                    <div
                      className="grid grid-cols-2 gap-2"
                      role="group"
                      aria-label={L('Statut du vendeur', 'Статус продавца', 'Վաճառողի կարգավիճակ', 'გამყიდველის სტატუსი')}
                    >
                      <button
                        type="button"
                        data-testid="buyer-modal-seller-micro"
                        aria-pressed={sellerProfileType === 'micro_entrepreneur'}
                        onClick={() => {
                          const nextId = resolveDefaultSellerProfileId('micro', resolvedSettings);
                          setSellerProfileType('micro_entrepreneur');
                          setSellerProfileId(nextId);
                          loadSellerFieldsFromProfile('micro_entrepreneur', nextId, resolvedSettings);
                          if (proDealCfg.businessTaxRegime !== 'micro' && proDealCfg.businessTaxRegime !== 'none') {
                            setDealVatRegime(proDealCfg.vatRegime || 'tva_marge');
                            setDealVatRate(proDealCfg.vatRatePercent ?? 20);
                          }
                        }}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left transition ${
                          sellerProfileType === 'micro_entrepreneur'
                            ? 'bg-[var(--primary)]/15 border-[var(--primary)]/50 text-[var(--foreground)] shadow-sm'
                            : 'bg-[var(--card)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                        }`}
                      >
                        <Building2
                          className={`w-4 h-4 shrink-0 ${
                            sellerProfileType === 'micro_entrepreneur' ? 'text-[var(--primary)]' : 'text-[var(--muted-foreground)]'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold leading-tight">{proStatusLabel}</div>
                          <div className="text-[10px] opacity-75 truncate">{proSubLabel}</div>
                        </div>
                      </button>

                      <button
                        type="button"
                        data-testid="buyer-modal-seller-particulier"
                        aria-pressed={sellerProfileType === 'particulier'}
                        onClick={() => {
                          const nextId = resolveDefaultSellerProfileId('particulier', resolvedSettings);
                          setSellerProfileType('particulier');
                          setSellerProfileId(nextId);
                          loadSellerFieldsFromProfile('particulier', nextId, resolvedSettings);
                          setDealVatRegime('franchise_base');
                          setDealVatRate(0);
                        }}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left transition ${
                          sellerProfileType === 'particulier'
                            ? 'bg-[var(--primary)]/15 border-[var(--primary)]/50 text-[var(--foreground)] shadow-sm'
                            : 'bg-[var(--card)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                        }`}
                      >
                        <User
                          className={`w-4 h-4 shrink-0 ${
                            sellerProfileType === 'particulier' ? 'text-[var(--primary)]' : 'text-[var(--muted-foreground)]'
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold leading-tight">Particulier</div>
                          <div className="text-[10px] opacity-75 truncate">
                            {L('0 € taxes · Sans TVA', '0 € налогов · Частное лицо', '0 € հարկ · Անհատ', '0 € გადასახადი · ფიზიკური პირი')}
                          </div>
                        </div>
                      </button>
                    </div>
                  );
                })()}

                {!isVatExemptSeller && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[var(--border)]">
                    <div>
                      <label className="text-[10px] font-bold text-[var(--muted-foreground)] block mb-1">
                        {L('Régime TVA de la vente', 'Режим НДС (TVA) сделки', 'ԱԱՀ ռեժիմ', 'დღგ რეჟიმი')}
                      </label>
                      <ThemedSelect<VatRegime>
                        testId="buyer-modal-vat-regime"
                        ariaLabel={L('Régime TVA de la vente', 'Режим НДС сделки', 'ԱԱՀ ռեժիմ', 'დღგ რეჟიმი')}
                        value={dealVatRegime}
                        onChange={(val) => {
                          setDealVatRegime(val);
                          setDealVatRate(val === 'franchise_base' ? 0 : dealVatRate || effectiveTaxConfig.vatRatePercent || 20);
                        }}
                        options={[
                          { value: 'tva_marge', label: 'TVA sur la marge (Art. 297 A)' },
                          { value: 'tva_total', label: 'TVA sur prix total (TTC)' },
                          { value: 'franchise_base', label: 'Franchise en base (0%)' },
                          { value: 'custom', label: L('TVA personnalisée', 'Другая ставка', 'Այլ', 'სხვა') },
                        ]}
                        triggerClassName="w-full h-8 px-2.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs text-[var(--foreground)]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-[var(--muted-foreground)] block mb-1">
                        {L('Taux TVA (%)', 'Ставка TVA (%)', 'TVA (%)', 'TVA (%)')}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        disabled={dealVatRegime === 'franchise_base'}
                        value={dealVatRegime === 'franchise_base' ? 0 : dealVatRate}
                        onChange={(e) => setDealVatRate(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full h-8 px-2.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs text-[var(--foreground)] font-bold tabular-nums disabled:opacity-45"
                      />
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-[var(--border)]">
                  <SellerProfileSelector
                    compact
                    purchaseStatus={isParticulierSeller ? 'particulier' : 'micro'}
                    selectedProfileId={sellerProfileId}
                    garageSettings={resolvedSettings}
                    userId={vehicle.userId}
                    garageId={vehicle.garageId}
                    onSelectProfileId={(nextId) => {
                      setSellerProfileId(nextId);
                      loadSellerFieldsFromProfile(sellerProfileType, nextId, resolvedSettings);
                    }}
                    onSettingsUpdated={setLocalSettings}
                    testIdPrefix="buyer-modal-seller-profile"
                  />
                </div>
              </div>

              {/* Editable Seller Credentials (hydrated from selected profile, saved with deal) */}
              <div
                data-testid="sale-step2-seller-recap"
                className="p-3.5 rounded-2xl bg-[var(--background)] border border-[var(--border)] space-y-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold uppercase tracking-wider text-[var(--primary)] text-[11px]">
                    {L(
                      'COORDONNÉES DU VENDEUR (Cerfa 15776*02)',
                      'ДАННЫЕ ПРОДАВЦА (Cerfa 15776*02)',
                      'ՎԱՃԱՌՈՂԻ ՏՎՅԱԼՆԵՐ (Cerfa 15776*02)',
                      'გამყიდველის მონაცემები (Cerfa 15776*02)'
                    )}
                  </span>
                  <span className="text-[10px] font-semibold text-[var(--muted-foreground)]">
                    {isParticulierSeller
                      ? L('Personne physique', 'Физическое лицо', 'Ֆիզիկական անձ', 'ფიზიკური პირი')
                      : L('Personne morale', 'Юридическое лицо / ИП', 'Իրավաբանական անձ', 'იურიდიული პირი')}
                  </span>
                </div>

                {isParticulierSeller ? (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-3">
                      <span className="text-[10px] font-semibold text-[var(--muted-foreground)] block mb-1">
                        {L('Sexe', 'Пол (Sexe)', 'Սեռ (Sexe)', 'სქესი (Sexe)')}
                      </span>
                      <div
                        data-testid="sale-step2-seller-sex"
                        className="grid grid-cols-2 gap-1.5"
                        role="group"
                        aria-label={L('Sexe du vendeur', 'Пол продавца', 'Վաճառողի սեռ', 'გამყიდველის სქესი')}
                      >
                        {(['M', 'F'] as const).map((sexVal) => (
                          <button
                            key={sexVal}
                            type="button"
                            data-testid={`sale-step2-seller-sex-${sexVal.toLowerCase()}`}
                            aria-pressed={sellerSex === sexVal}
                            onClick={() => setSellerSex((prev) => (prev === sexVal ? '' : sexVal))}
                            className={`h-[34px] rounded-xl border text-xs font-bold transition cursor-pointer ${
                              sellerSex === sexVal
                                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                                : 'bg-[var(--card)] text-[var(--foreground)] border-[var(--border)] hover:border-[var(--primary)]/50'
                            }`}
                          >
                            {sexVal}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="sm:col-span-5">
                      <label
                        htmlFor="sale-step2-seller-lastname"
                        className="text-[10px] font-semibold text-[var(--muted-foreground)] block mb-1"
                      >
                        {L('Nom', 'Фамилия', 'Ազգանուն', 'გვარი')}
                      </label>
                      <input
                        id="sale-step2-seller-lastname"
                        data-testid="sale-step2-seller-lastname"
                        type="text"
                        {...getNoAutofillProps('sale-step2-seller-lastname', 'sensitive')}
                        value={sellerLastName}
                        onChange={(e) => setSellerLastName(e.target.value)}
                        placeholder={resolvedSellerInfo.profile.lastName || 'DUPONT'}
                        className="w-full h-[34px] px-2.5 bg-[var(--card)] border border-[var(--border)] rounded-xl text-xs font-semibold text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label
                        htmlFor="sale-step2-seller-firstname"
                        className="text-[10px] font-semibold text-[var(--muted-foreground)] block mb-1"
                      >
                        {L('Prénom', 'Имя', 'Անուն', 'სახელი')}
                      </label>
                      <input
                        id="sale-step2-seller-firstname"
                        data-testid="sale-step2-seller-firstname"
                        type="text"
                        {...getNoAutofillProps('sale-step2-seller-firstname', 'sensitive')}
                        value={sellerFirstName}
                        onChange={(e) => setSellerFirstName(e.target.value)}
                        placeholder={resolvedSellerInfo.profile.firstName || 'Jean'}
                        className="w-full h-[34px] px-2.5 bg-[var(--card)] border border-[var(--border)] rounded-xl text-xs font-semibold text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                    <div>
                      <label
                        htmlFor="sale-step2-seller-name"
                        className="text-[10px] font-semibold text-[var(--muted-foreground)] block mb-1"
                      >
                        {L('RAISON SOCIALE', 'НАЗВАНИЕ КОМПАНИИ (RAISON SOCIALE)', 'ԿԱԶՄԱԿԵՐՊՈՒԹՅԱՆ ԱՆՎԱՆՈՒՄ', 'კომპანიის დასახელება')}
                      </label>
                      <input
                        id="sale-step2-seller-name"
                        data-testid="sale-step2-seller-name"
                        type="text"
                        {...getNoAutofillProps('sale-step2-seller-name', 'sensitive')}
                        value={sellerCompanyName}
                        onChange={(e) => setSellerCompanyName(e.target.value)}
                        placeholder={resolvedSellerInfo.displayName || 'Garage / Entreprise'}
                        className="w-full h-[34px] px-2.5 bg-[var(--card)] border border-[var(--border)] rounded-xl text-xs font-semibold text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="sale-step2-seller-siret"
                        className="text-[10px] font-semibold text-[var(--muted-foreground)] block mb-1"
                      >
                        N° SIRET
                      </label>
                      <input
                        id="sale-step2-seller-siret"
                        data-testid="sale-step2-seller-siret"
                        type="text"
                        {...getNoAutofillProps('sale-step2-seller-siret', 'sensitive')}
                        value={sellerSiret}
                        onChange={(e) => setSellerSiret(e.target.value)}
                        placeholder="912 345 678 00019"
                        className="w-full h-[34px] px-2.5 bg-[var(--card)] border border-[var(--border)] rounded-xl text-xs font-mono text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                      />
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-[var(--border)] grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="sale-step2-seller-street-number"
                      className="text-[10px] font-semibold text-[var(--muted-foreground)] block mb-1"
                    >
                      {L('N° de la voie', 'Номер дома', 'Տան №', 'ქუჩის №')}
                    </label>
                    <input
                      id="sale-step2-seller-street-number"
                      data-testid="sale-step2-seller-street-number"
                      type="text"
                      {...getNoAutofillProps('sale-step2-seller-street-number', 'sensitive')}
                      value={sellerStreetNumber}
                      onChange={(e) => setSellerStreetNumber(e.target.value)}
                      placeholder="14"
                      className="w-full h-[34px] px-2.5 bg-[var(--card)] border border-[var(--border)] rounded-xl text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label
                      htmlFor="sale-step2-seller-street-extension"
                      className="text-[10px] font-semibold text-[var(--muted-foreground)] block mb-1"
                    >
                      {L('Extension', 'Корпус', 'Կցորդ', 'დამატ.')}
                    </label>
                    <input
                      id="sale-step2-seller-street-extension"
                      data-testid="sale-step2-seller-street-extension"
                      type="text"
                      {...getNoAutofillProps('sale-step2-seller-street-extension', 'sensitive')}
                      value={sellerStreetExtension}
                      onChange={(e) => setSellerStreetExtension(e.target.value)}
                      placeholder="bis"
                      className="w-full h-[34px] px-2.5 bg-[var(--card)] border border-[var(--border)] rounded-xl text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label
                      htmlFor="sale-step2-seller-street-type"
                      className="text-[10px] font-semibold text-[var(--muted-foreground)] block mb-1"
                    >
                      {L('Type de voie', 'Тип улицы', 'Փողոցի տիպ', 'ქუჩის ტიპი')}
                    </label>
                    <ThemedSelect
                      id="sale-step2-seller-street-type"
                      testId="sale-step2-seller-street-type"
                      ariaLabel={L('Type de voie', 'Тип улицы', 'Փողոցի տիպ', 'ქუჩის ტიპი')}
                      value={sellerStreetType}
                      onChange={setSellerStreetType}
                      options={[
                        { value: '', label: L('— Choisir —', '— Выбрать —', '— Ընտրել —', '— არჩევა —') },
                        ...CERFA_STREET_TYPES.map((st) => ({ value: st, label: st })),
                      ]}
                      triggerClassName="w-full h-[34px] px-2 bg-[var(--card)] border border-[var(--border)] rounded-xl text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-4">
                    <label
                      htmlFor="sale-step2-seller-street-name"
                      className="text-[10px] font-semibold text-[var(--muted-foreground)] block mb-1"
                    >
                      {L('Nom de la voie', 'Улица', 'Փողոց', 'ქუჩა')}
                    </label>
                    <input
                      id="sale-step2-seller-street-name"
                      data-testid="sale-step2-seller-street-name"
                      type="text"
                      {...getNoAutofillProps('sale-step2-seller-street-name', 'sensitive')}
                      value={sellerStreetName}
                      onChange={(e) => setSellerStreetName(e.target.value)}
                      placeholder={L('ex. des Lilas', 'напр. des Lilas', 'օր.՝ Աբովյան', 'მაგ. რუსთაველის')}
                      className="w-full h-[34px] px-2.5 bg-[var(--card)] border border-[var(--border)] rounded-xl text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label
                      htmlFor="sale-step2-seller-postal-code"
                      className="text-[10px] font-semibold text-[var(--muted-foreground)] block mb-1"
                    >
                      {L('Code postal', 'Почтовый индекс', 'Փոստային ինդեքս', 'საფოსტო ინდექსი')}
                    </label>
                    <input
                      id="sale-step2-seller-postal-code"
                      data-testid="sale-step2-seller-postal-code"
                      type="text"
                      {...getNoAutofillProps('sale-step2-seller-postal-code', 'sensitive')}
                      value={sellerPostalCode}
                      onChange={(e) => setSellerPostalCode(e.target.value)}
                      placeholder="35131"
                      className="w-full h-[34px] px-2.5 bg-[var(--card)] border border-[var(--border)] rounded-xl text-xs font-mono text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                  <div className="sm:col-span-8">
                    <label
                      htmlFor="sale-step2-seller-city"
                      className="text-[10px] font-semibold text-[var(--muted-foreground)] block mb-1"
                    >
                      {L('Commune', 'Город (Commune)', 'Քաղաք (Commune)', 'ქალაქი (Commune)')}
                    </label>
                    <input
                      id="sale-step2-seller-city"
                      data-testid="sale-step2-seller-city"
                      type="text"
                      {...getNoAutofillProps('sale-step2-seller-city', 'sensitive')}
                      value={sellerCity}
                      onChange={(e) => setSellerCity(e.target.value)}
                      placeholder="Rennes"
                      className="w-full h-[34px] px-2.5 bg-[var(--card)] border border-[var(--border)] rounded-xl text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                </div>
              </div>

              {/* Sale Date & Sale Time */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                    {t('saleDateLabel')}
                  </label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
                    <input
                      type="date"
                      required
                      data-testid="buyer-sale-date"
                      {...getNoAutofillProps('buyer-sale-date', 'sensitive')}
                      value={saleDate}
                      onChange={(e) => {
                        setSaleDate(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, saleDate: undefined }));
                      }}
                      className={`w-full pl-9 pr-3 py-2 bg-[var(--background)] border rounded-xl text-xs text-[var(--foreground)] focus:outline-none ${
                        fieldErrors.saleDate
                          ? 'border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/20 focus:border-[var(--ag-expense-color)]'
                          : 'border-[var(--border)] focus:border-[var(--primary)]'
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                    {t('saleTimeLabel')}
                  </label>
                  <div className="relative">
                    <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
                    <input
                      type="time"
                      required
                      {...getNoAutofillProps('buyer-sale-time', 'sensitive')}
                      value={saleTime}
                      onChange={(e) => setSaleTime(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: BUYER & FINAL PRICE */}
          {step === 3 && (
            <div data-testid="sale-wizard-step-3" className="space-y-3.5">
              {/* Sale Price */}
              <div>
                <label className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                  {t('finalSalePriceLabel')}
                </label>
                <div className="relative">
                  <input
                    type="number"
                    required
                    min={0}
                    step="any"
                    data-testid="buyer-sale-price"
                    {...getNoAutofillProps('buyer-sale-price', 'standard')}
                    value={salePrice}
                    onChange={(e) => {
                      setSalePrice(e.target.value === '' ? '' : Number(e.target.value));
                      setFieldErrors((prev) => ({ ...prev, salePrice: undefined }));
                    }}
                    className={`w-full pl-3 pr-8 py-2 bg-[var(--background)] border rounded-xl text-sm font-bold text-[var(--success)] focus:outline-none ${
                      fieldErrors.salePrice
                        ? 'border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/20 focus:border-[var(--ag-expense-color)]'
                        : 'border-[var(--border)] focus:border-[var(--primary)]'
                    }`}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--muted-foreground)] font-bold">
                    €
                  </span>
                </div>
              </div>

              {/* Real-time P&L & French Tax / VAT Outcome Preview Box */}
              <div
                data-testid="buyer-modal-tax-preview"
                className="p-3.5 rounded-2xl bg-[var(--background)] border border-[var(--border)] space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <span className="text-[var(--muted-foreground)] block">{t('totalCapitalInvestedLabel')} :</span>
                    <span className="text-[var(--foreground)] font-bold text-sm tabular-nums">
                      {formatEuro(computedTotalInvested)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-[var(--muted-foreground)] block">
                      {isParticulierSeller
                        ? L(
                            'Résultat financier',
                            'Финансовый результат',
                            'Ֆինանսական արդյունք',
                            'ფინანսური შედეგი'
                          )
                        : L(
                            'Marge brute (avant cotisations)',
                            'Валовая маржа (до взносов)',
                            'Համախառն մարժա (մինչև վճարները)',
                            'მთლიანი მარჟა (შენატანებამდე)'
                          )}
                    </span>
                    <span
                      data-testid="buyer-modal-gross-margin"
                      className={`text-base font-extrabold tabular-nums ${
                        (isParticulierSeller ? projectedNetProfit : projectedGrossMargin) >= 0
                          ? 'text-[var(--success)]'
                          : 'text-[var(--ag-expense-color)]'
                      }`}
                    >
                      {(isParticulierSeller ? projectedNetProfit : projectedGrossMargin) >= 0 ? '+' : ''}
                      {formatEuro(isParticulierSeller ? projectedNetProfit : projectedGrossMargin)}
                      {isParticulierSeller && (
                        <span className="text-xs ml-1 font-normal opacity-80">
                          ({projectedMargin.toFixed(1)}%)
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                {!isParticulierSeller && (
                  <div data-testid="buyer-modal-tax-breakdown" className="pt-2 border-t border-[var(--border)] space-y-1.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] tabular-nums">
                      <div className="bg-[var(--card)] px-2.5 py-1.5 rounded-lg border border-[var(--border)]">
                        <span className="text-[var(--muted-foreground)] block">
                          {L(
                            'URSSAF / VL (sur CA)',
                            'Взносы URSSAF / VL (на оборот)',
                            'URSSAF / VL (շրջանառությունից)',
                            'URSSAF / VL (ბრუნვიდან)'
                          )}
                        </span>
                        <span data-testid="buyer-modal-urssaf-vl" className="text-[var(--primary)] font-bold">
                          {formatEuro(liveSnapshot.urssafAmount)} URSSAF
                          {liveSnapshot.versementLiberatoireEnabled
                            ? ` + ${formatEuro(liveSnapshot.versementLiberatoireAmount)} VL`
                            : ` (${L('IR sép.', 'IR отд.', 'IR առանձ.', 'IR ცალკე')} ${formatEuro(liveSnapshot.microBicEstimatedTax)})`}
                        </span>
                      </div>
                      <div className="bg-[var(--card)] px-2.5 py-1.5 rounded-lg border border-[var(--border)]">
                        <span className="text-[var(--muted-foreground)] block">
                          {L(
                            'Net estimé après cotisations',
                            'Оценочный чистый результат',
                            'Գնահատված զուտ արդյունք',
                            'სავარაუდო წმინდა შედეგი'
                          )}
                        </span>
                        <span
                          data-testid="buyer-modal-net-profit"
                          className={`font-extrabold ${liveSnapshot.netProfitAfterTax >= 0 ? 'text-[var(--success)]' : 'text-[var(--ag-expense-color)]'}`}
                        >
                          {liveSnapshot.netProfitAfterTax >= 0 ? '+' : ''}
                          {formatEuro(liveSnapshot.netProfitAfterTax)}
                          <span className="text-[10px] ml-1 font-normal opacity-80">
                            ({projectedMargin.toFixed(1)}%)
                          </span>
                        </span>
                      </div>
                    </div>
                    <p className="text-[10px] text-[var(--primary)] flex items-center gap-1">
                      <span className="px-1.5 py-0.5 rounded bg-[var(--primary)]/15 border border-[var(--primary)]/30 font-bold uppercase tracking-wider text-[9px]">
                        {t('taxEstimateBadge')}
                      </span>
                      <span>{t('taxEstimateDisclaimerShort')}</span>
                    </p>
                  </div>
                )}
              </div>

              {/* Section: Nouveau Propriétaire (Clean blank form for fresh sales) */}
              <div className="pt-2 border-t border-[var(--border)]">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                  <label className="text-xs font-bold text-[var(--primary)] uppercase tracking-wider block">
                    {L(
                      'Section Cerfa 15776 : Nouveau Propriétaire (Acquéreur)',
                      'Раздел Cerfa 15776: Покупатель (Acquéreur)',
                      'Բաժին Cerfa 15776. Գնորդ (Acquéreur)',
                      'სექცია Cerfa 15776: მყიდველი (Acquéreur)'
                    )}
                  </label>
                  <div className="flex items-center gap-2 text-xs shrink-0">
                    <button
                      type="button"
                      onClick={() => setIsCompany(false)}
                      className={`px-2.5 py-1 rounded-lg border whitespace-nowrap transition ${
                        !isCompany
                          ? 'bg-[var(--primary)]/15 border-[var(--primary)]/40 text-[var(--primary)] font-bold'
                          : 'bg-[var(--background)] border-[var(--border)] text-[var(--muted-foreground)]'
                      }`}
                    >
                      {t('individualBuyer')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsCompany(true)}
                      className={`px-2.5 py-1 rounded-lg border whitespace-nowrap transition ${
                        isCompany
                          ? 'bg-[var(--primary)]/15 border-[var(--primary)]/40 text-[var(--primary)] font-bold'
                          : 'bg-[var(--background)] border-[var(--border)] text-[var(--muted-foreground)]'
                      }`}
                    >
                      {t('companyBuyer')}
                    </button>
                  </div>
                </div>

                {/* Existing Client Picker + Quick Create Client Redirect */}
                <div className="mb-3 p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="buyer-client-select"
                      className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--ag-info-color)] uppercase tracking-wider"
                    >
                      <Users className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {L(
                          'Choisir un client de la base',
                          'Выбрать клиента из базы',
                          'Ընտրել հաճախորդ բազայից',
                          'აირჩიეთ კლიენტი ბაზიდან'
                        )}
                      </span>
                    </label>
                    {onRequestNewClient && (
                      <button
                        type="button"
                        data-testid="buyer-new-client-btn"
                        onClick={() => onRequestNewClient(vehicle)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--ag-info-color)]/15 hover:bg-[var(--ag-info-color)]/25 border border-[var(--ag-info-color)]/35 text-[11px] font-bold text-[var(--ag-info-color)] transition cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>
                          {L('+ Nouveau client', '+ Новый клиент', '+ Նոր հաճախորդ', '+ ახალი კლიენტი')}
                        </span>
                      </button>
                    )}
                  </div>
                  <ThemedSelect
                    id="buyer-client-select"
                    testId="buyer-client-select"
                    ariaLabel={L(
                      'Choisir un client de la base',
                      'Выбрать клиента из базы',
                      'Ընտրել հաճախորդ բազայից',
                      'აირჩიეთ კლიენტი ბაზიდან'
                    )}
                    value={selectedClientId}
                    onChange={(val) => {
                      if (!val) {
                        setSelectedClientId('');
                        setSaveToClientsDb(true);
                        return;
                      }
                      const found = clients.find((c) => c.id === val);
                      if (found) {
                        applyClientToForm(found);
                      }
                    }}
                    options={[
                      {
                        value: '',
                        label: L(
                          '— Saisie manuelle (nouveau client) —',
                          '— Ввести вручную (новый клиент) —',
                          '— Ձեռքով մուտքագրում —',
                          '— ხელით შეყვანა —'
                        ),
                      },
                      ...clients.map((c) => ({
                        value: c.id,
                        label: `${formatClientDisplayName(c)} (${getClientTypeBadgeShort(c.type, lang)}${
                          c.city ? ` · ${c.city}` : ''
                        })`,
                      })),
                    ]}
                    triggerClassName="w-full h-[38px] px-3 bg-[var(--card)] border border-[var(--border)] rounded-xl text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>

                {/* Buyer Name, Sex (if Particulier), & SIRET / Birth */}
                {isCompany ? (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 mb-3 items-end">
                    <div className="sm:col-span-7">
                      <label htmlFor="buyer-full-name" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                        {L(
                          'Raison sociale *',
                          'Название компании *',
                          'Կազմակերպության անվանում *',
                          'კომპანიის დასახელება *'
                        )}
                      </label>
                      <div className="relative">
                        <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
                        <input
                          id="buyer-full-name"
                          type="text"
                          required
                          data-testid="buyer-full-name"
                          {...getNoAutofillProps('buyer-full-name', 'sensitive')}
                          value={fullName}
                          onChange={(e) => {
                            setFullName(e.target.value);
                            setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
                          }}
                          placeholder={L(
                            'ex. Entreprise Transport Express',
                            'напр. SARL Auto Express',
                            'օր.՝ Transport Express SARL',
                            'მაგ. Transport Express SARL'
                          )}
                          className={`w-full h-[38px] pl-9 pr-3 bg-[var(--background)] border rounded-xl text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/45 placeholder:font-normal focus:outline-none ${
                            fieldErrors.fullName
                              ? 'border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/20 focus:border-[var(--ag-expense-color)]'
                              : 'border-[var(--border)] focus:border-[var(--primary)]'
                          }`}
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-5">
                      <label htmlFor="buyer-siret" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                        {t('buyerSiretLabel')}
                      </label>
                      <div className="relative">
                        <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
                        <input
                          id="buyer-siret"
                          data-testid="buyer-siret"
                          type="text"
                          {...getNoAutofillProps('buyer-siret', 'sensitive')}
                          value={siret}
                          onChange={(e) => setSiret(e.target.value)}
                          placeholder={L(
                            'ex. 912 345 678 00019',
                            'напр. 912 345 678 00019',
                            'օր.՝ 912 345 678 00019',
                            'მაგ. 912 345 678 00019'
                          )}
                          className="w-full h-[38px] pl-9 pr-3 bg-[var(--background)] border border-[var(--border)] rounded-xl text-sm font-mono text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/45 placeholder:font-normal focus:outline-none focus:border-[var(--primary)]"
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 mb-3">
                    <div className="grid grid-cols-12 gap-3 items-end">
                      <div className="col-span-12 sm:col-span-9">
                        <label htmlFor="buyer-full-name" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                          {L(
                            'NOM et PRÉNOM *',
                            'ФИО покупателя *',
                            'ԱՆՈՒՆ, ԱԶԳԱՆՈՒՆ *',
                            'სახელი და გვარი *'
                          )}
                        </label>
                        <div className="relative">
                          <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
                          <input
                            id="buyer-full-name"
                            type="text"
                            required
                            data-testid="buyer-full-name"
                            {...getNoAutofillProps('buyer-full-name', 'sensitive')}
                            value={fullName}
                            onChange={(e) => {
                              setFullName(e.target.value);
                              setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
                            }}
                            placeholder={t('buyerFullNamePlaceholder')}
                            className={`w-full h-[38px] pl-9 pr-3 bg-[var(--background)] border rounded-xl text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/45 placeholder:font-normal focus:outline-none ${
                              fieldErrors.fullName
                                ? 'border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/20 focus:border-[var(--ag-expense-color)]'
                                : 'border-[var(--border)] focus:border-[var(--primary)]'
                            }`}
                          />
                        </div>
                      </div>
                      <div className="col-span-5 sm:col-span-3">
                        <span className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                          {L('Sexe', 'Пол', 'Սեռ', 'სქესი')}
                        </span>
                        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={L('Sexe', 'Пол', 'Սեռ', 'სქესი')}>
                          {(['M', 'F'] as const).map((sx) => (
                            <button
                              key={sx}
                              type="button"
                              data-testid={`buyer-sex-${sx.toLowerCase()}`}
                              aria-pressed={buyerSex === sx}
                              onClick={() => setBuyerSex((prev) => (prev === sx ? '' : sx))}
                              className={`h-[38px] rounded-xl text-xs font-bold border transition cursor-pointer ${
                                buyerSex === sx
                                  ? 'bg-[var(--primary)]/15 border-[var(--primary)]/50 text-[var(--primary)]'
                                  : 'bg-[var(--background)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                              }`}
                            >
                              {sx}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-5">
                        <label htmlFor="buyer-birth-date" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                          {L('Né(e) le', 'Дата рожд.', 'Ծննդ. ամսաթիվ', 'დაბად. თარიღი')}
                        </label>
                        <input
                          id="buyer-birth-date"
                          type="date"
                          data-testid="buyer-birth-date"
                          {...getNoAutofillProps('buyer-birth-date', 'sensitive')}
                          value={birthDate}
                          onChange={(e) => setBirthDate(e.target.value)}
                          className={`w-full h-[38px] px-3 bg-[var(--background)] border border-[var(--border)] rounded-xl text-sm focus:outline-none focus:border-[var(--primary)] ${
                            birthDate ? 'text-[var(--foreground)]' : 'text-[var(--muted-foreground)]/60'
                          }`}
                        />
                      </div>
                      <div className="sm:col-span-7">
                        <label htmlFor="buyer-birth-place" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                          {L('À (Lieu)', 'Место рожд.', 'Ծննդավայր', 'დაბ. ადგილი')}
                        </label>
                        <input
                          id="buyer-birth-place"
                          type="text"
                          data-testid="buyer-birth-place"
                          {...getNoAutofillProps('buyer-birth-place', 'sensitive')}
                          value={birthPlace}
                          onChange={(e) => setBirthPlace(e.target.value)}
                          placeholder={L('ex. Lyon', 'напр. Lyon', 'օր.՝ Lyon', 'მაგ. Lyon')}
                          className="w-full h-[38px] px-3 bg-[var(--background)] border border-[var(--border)] rounded-xl text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/45 placeholder:font-normal focus:outline-none focus:border-[var(--primary)]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Split Address fields matching Cerfa 15776*02 */}
                <div className="grid grid-cols-2 sm:grid-cols-12 gap-2.5 mb-3 items-end">
                  <div className="sm:col-span-2">
                    <label htmlFor="buyer-street-number" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                      {L('N° de voie *', 'Номер дома *', 'Տան № *', 'ქუჩის № *')}
                    </label>
                    <input
                      id="buyer-street-number"
                      data-testid="buyer-street-number"
                      type="text"
                      required
                      {...getNoAutofillProps('buyer-street-number', 'sensitive')}
                      value={streetNumber}
                      onChange={(e) => {
                        setStreetNumber(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, streetNumber: undefined }));
                      }}
                      placeholder="14"
                      className={`w-full h-[38px] px-3 bg-[var(--background)] border rounded-xl text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/45 placeholder:font-normal focus:outline-none ${
                        fieldErrors.streetNumber
                          ? 'border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/20 focus:border-[var(--ag-expense-color)]'
                          : 'border-[var(--border)] focus:border-[var(--primary)]'
                      }`}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label htmlFor="buyer-street-extension" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                      {L('Extension (bis, ter, .)', 'Корпус (bis, ter, .)', 'Կցորդ (bis, ter, .)', 'დამატ. (bis, ter, .)')}
                    </label>
                    <input
                      id="buyer-street-extension"
                      data-testid="buyer-street-extension"
                      type="text"
                      {...getNoAutofillProps('buyer-street-extension', 'sensitive')}
                      value={streetExtension}
                      onChange={(e) => setStreetExtension(e.target.value)}
                      placeholder="bis"
                      className="w-full h-[38px] px-3 bg-[var(--background)] border border-[var(--border)] rounded-xl text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/45 placeholder:font-normal focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label htmlFor="buyer-street-type" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                      {L('Type de voie', 'Тип улицы', 'Փողոցի տիպ', 'ქუჩის ტიპი')}
                    </label>
                    <ThemedSelect
                      id="buyer-street-type"
                      testId="buyer-street-type"
                      ariaLabel={L('Type de voie', 'Тип улицы', 'Փողոցի տիպ', 'ქუჩის ტიპი')}
                      value={streetType}
                      onChange={setStreetType}
                      options={[
                        { value: '', label: L('— Choisir —', '— Выбрать —', '— Ընտրել —', '— არჩევა —') },
                        ...CERFA_STREET_TYPES.map((st) => ({ value: st, label: st })),
                      ]}
                      triggerClassName="w-full h-[38px] px-2.5 bg-[var(--background)] border border-[var(--border)] rounded-xl text-sm text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-4">
                    <label htmlFor="buyer-street-name" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                      {L('Nom de la voie *', 'Улица *', 'Փողոցի անվանում *', 'ქუჩის დასახელება *')}
                    </label>
                    <div className="relative">
                      <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
                      <input
                        id="buyer-street-name"
                        data-testid="buyer-street-name"
                        type="text"
                        required
                        {...getNoAutofillProps('buyer-street-name', 'sensitive')}
                        value={streetName}
                        onChange={(e) => {
                          setStreetName(e.target.value);
                          setFieldErrors((prev) => ({ ...prev, streetName: undefined }));
                        }}
                        placeholder={L(
                          'ex. des Lilas',
                          'напр. des Lilas',
                          'օր.՝ Աբովյան',
                          'მაგ. რუსთაველის'
                        )}
                        className={`w-full h-[38px] pl-9 pr-3 bg-[var(--background)] border rounded-xl text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/45 placeholder:font-normal focus:outline-none ${
                          fieldErrors.streetName
                            ? 'border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/20 focus:border-[var(--ag-expense-color)]'
                            : 'border-[var(--border)] focus:border-[var(--primary)]'
                        }`}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 mb-3">
                  <div className="w-full sm:w-32 shrink-0">
                    <label htmlFor="buyer-postal-code" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                      {L('Code postal *', 'Почтовый индекс *', 'Փոստային ինդեքս *', 'საფოსტო ინდექსი *')}
                    </label>
                    <input
                      id="buyer-postal-code"
                      data-testid="buyer-postal-code"
                      type="text"
                      required
                      {...getNoAutofillProps('buyer-postal-code', 'sensitive')}
                      value={postalCode}
                      onChange={(e) => {
                        setPostalCode(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, postalCode: undefined }));
                      }}
                      placeholder="69003"
                      className={`w-full h-[38px] px-3 bg-[var(--background)] border rounded-xl text-sm font-mono tabular-nums text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/45 placeholder:font-normal focus:outline-none ${
                        fieldErrors.postalCode
                          ? 'border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/20 focus:border-[var(--ag-expense-color)]'
                          : 'border-[var(--border)] focus:border-[var(--primary)]'
                      }`}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <label htmlFor="buyer-city" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                      {L('Commune *', 'Город (Commune) *', 'Քաղաք (Commune) *', 'ქალაქი (Commune) *')}
                    </label>
                    <input
                      id="buyer-city"
                      data-testid="buyer-city"
                      type="text"
                      required
                      {...getNoAutofillProps('buyer-city', 'sensitive')}
                      value={city}
                      onChange={(e) => {
                        setCity(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, city: undefined }));
                      }}
                      placeholder={L('ex. Lyon', 'напр. Lyon', 'օր.՝ Երևան', 'მაგ. თბილისი')}
                      className={`w-full h-[38px] px-3 bg-[var(--background)] border rounded-xl text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/45 placeholder:font-normal focus:outline-none ${
                        fieldErrors.city
                          ? 'border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/20 focus:border-[var(--ag-expense-color)]'
                          : 'border-[var(--border)] focus:border-[var(--primary)]'
                      }`}
                    />
                  </div>
                </div>

                {/* Buyer Contact (Phone & Email) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
                  <div>
                    <label htmlFor="buyer-phone" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                      {L('Téléphone (optionnel)', 'Телефон (необязательно)', 'Հեռախոս', 'ტელეფონი')}
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--muted-foreground)]" />
                      <input
                        id="buyer-phone"
                        data-testid="buyer-phone"
                        type="tel"
                        {...getNoAutofillProps('buyer-phone', 'sensitive')}
                        value={buyerPhone}
                        onChange={(e) => setBuyerPhone(e.target.value)}
                        placeholder="+33 6 12 34 56 78"
                        className="w-full h-[38px] pl-9 pr-3 bg-[var(--background)] border border-[var(--border)] rounded-xl text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/45 placeholder:font-normal focus:outline-none focus:border-[var(--primary)]"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="buyer-email" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                      {L('Email (optionnel)', 'Email (необязательно)', 'Էլ. փոստ', 'Email')}
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--muted-foreground)]" />
                      <input
                        id="buyer-email"
                        data-testid="buyer-email"
                        type="email"
                        {...getNoAutofillProps('buyer-email', 'sensitive')}
                        value={buyerEmail}
                        onChange={(e) => setBuyerEmail(e.target.value)}
                        placeholder="client@example.fr"
                        className="w-full h-[38px] pl-9 pr-3 bg-[var(--background)] border border-[var(--border)] rounded-xl text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/45 placeholder:font-normal focus:outline-none focus:border-[var(--primary)]"
                      />
                    </div>
                  </div>
                </div>

                {/* Optional Sales Channel & Payment Method (Livre de police Sortie) */}
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="buyer-sale-channel" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                      {L('Canal de vente (optionnel)', 'Канал продажи (необязательно)', 'Վաճառքի աղբյուր (ոչ պարտադիր)', 'გაყიდვის არხი (არასავალდებულო)')}
                    </label>
                    <select
                      id="buyer-sale-channel"
                      data-testid="buyer-sale-channel"
                      {...SELECT_NO_AUTOFILL_PROPS}
                      value={saleChannel}
                      onChange={(e) => setSaleChannel(e.target.value)}
                      className="w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl text-sm text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                    >
                      <option value="">{L('Autre / Non précisé', 'Другое / Не указан', 'Այլ / Նշված չէ', 'სხვა / არ არის მითითებული')}</option>
                      <option value="leboncoin">Leboncoin</option>
                      <option value="direct">{L('Client direct', 'Прямой клиент', 'Ուղղակի հաճախորդ', 'პირდაპირი კლიენტი')}</option>
                      <option value="referral">{L('Recommandation', 'Рекомендация', 'Երաշխավորություն', 'რეკომენდაცია')}</option>
                      <option value="other">{L('Autre', 'Другое', 'Այլ', 'სხვა')}</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="buyer-payment-method" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                      {isParticulierSeller
                        ? L('Mode de règlement', 'Способ оплаты', 'Վճարման եղանակ', 'გადახდის მეთოდი')
                        : L('Mode de règlement (Livre de police)', 'Способ оплаты (Livre de police)', 'Վճարման եղանակ (Livre de police)', 'გადახდის მეთოდი (Livre de police)')}
                    </label>
                    <select
                      id="buyer-payment-method"
                      data-testid="buyer-payment-method"
                      {...SELECT_NO_AUTOFILL_PROPS}
                      value={salePaymentMethod}
                      onChange={(e) => setSalePaymentMethod(e.target.value as PurchasePaymentMethod | '')}
                      className="w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl text-sm text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                    >
                      <option value="">{L('— Non précisé —', '— Не указан —', '— Նշված չէ —', '— არ არის მითითებული —')}</option>
                      {PAYMENT_METHODS.map((pm) => (
                        <option key={pm.id} value={pm.id}>
                          {getPaymentMethodLabel(pm.id, lang)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Optional Buyer Identity Document for Livre de police (Pro / Micro-entrepreneur only) */}
                {!isParticulierSeller && (
                  <div
                    data-testid="buyer-id-doc-section"
                    className="mt-3 p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-2.5"
                  >
                    <span className="block text-[11px] font-bold text-[var(--secondary-foreground)]">
                      {L(
                        "Pièce d'identité de l'acquéreur (optionnel — Livre de police)",
                        'Удостоверение личности покупателя (опционально — для Livre de police)',
                        'Գնորդի անձը հաստատող փաստաթուղթ (ոչ պարտադիր — Livre de police)',
                        'მყიდველის პირადობის მოწმობა (არასავალდებულო — Livre de police)'
                      )}
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label htmlFor="buyer-id-doc-type" className="block text-[11px] text-[var(--muted-foreground)] mb-1">
                          {L('Nature du document', 'Тип документа', 'Փաստաթղթի տեսակ', 'დოკუმენტის ტიპი')}
                        </label>
                        <select
                          id="buyer-id-doc-type"
                          data-testid="buyer-id-doc-type"
                          {...SELECT_NO_AUTOFILL_PROPS}
                          value={buyerIdDocType}
                          onChange={(e) => setBuyerIdDocType(e.target.value)}
                          className="w-full px-2.5 py-1.5 bg-[var(--card)] border border-[var(--border)] rounded-lg text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                        >
                          <option value="">{L('— Non renseigné —', '— Не указан —', '— Նշված չէ —', '— არ არის მითითებული —')}</option>
                          {(['cni', 'passport', 'driving_license', 'residence_permit', 'other'] as SupplierIdentityDocType[]).map((dt) => (
                            <option key={dt} value={dt}>
                              {getIdentityDocTypeLabel(dt, lang)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="buyer-id-doc-number" className="block text-[11px] text-[var(--muted-foreground)] mb-1">
                          {L('Numéro de pièce', 'Номер документа', 'Փաստաթղթի համար', 'დოკუმენტის ნომერი')}
                        </label>
                        <input
                          id="buyer-id-doc-number"
                          data-testid="buyer-id-doc-number"
                          type="text"
                          {...getNoAutofillProps('buyer-id-doc-number', 'sensitive')}
                          value={buyerIdDocNumber}
                          onChange={(e) => setBuyerIdDocNumber(e.target.value)}
                          placeholder="ex. 200469..."
                          className="w-full px-2.5 py-1.5 bg-[var(--card)] border border-[var(--border)] rounded-lg text-xs font-mono text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/45 placeholder:font-normal focus:outline-none focus:border-[var(--primary)]"
                        />
                      </div>
                      <div>
                        <label htmlFor="buyer-id-doc-date" className="block text-[11px] text-[var(--muted-foreground)] mb-1">
                          {L('Date de délivrance', 'Дата выдачи', 'Տրման ամսաթիվ', 'გაცემის თარიღი')}
                        </label>
                        <input
                          id="buyer-id-doc-date"
                          data-testid="buyer-id-doc-date"
                          type="date"
                          {...getNoAutofillProps('buyer-id-doc-date', 'sensitive')}
                          value={buyerIdDocIssueDate}
                          onChange={(e) => setBuyerIdDocIssueDate(e.target.value)}
                          className={`w-full px-2.5 py-1.5 bg-[var(--card)] border border-[var(--border)] rounded-lg text-xs focus:outline-none focus:border-[var(--primary)] ${
                            buyerIdDocIssueDate ? 'text-[var(--foreground)]' : 'text-[var(--muted-foreground)]/60'
                          }`}
                        />
                      </div>
                      <div>
                        <label htmlFor="buyer-id-doc-issuer" className="block text-[11px] text-[var(--muted-foreground)] mb-1">
                          {L('Autorité de délivrance', 'Кем выдан', 'Ում կողմից է տրված', 'გამცემი ორგანო')}
                        </label>
                        <input
                          id="buyer-id-doc-issuer"
                          data-testid="buyer-id-doc-issuer"
                          type="text"
                          {...getNoAutofillProps('buyer-id-doc-issuer', 'sensitive')}
                          value={buyerIdDocIssuer}
                          onChange={(e) => setBuyerIdDocIssuer(e.target.value)}
                          placeholder={L('ex. Préfecture du Rhône', 'напр. Préfecture...', 'օր.՝ Préfecture...', 'მაგ. Préfecture...')}
                          className="w-full px-2.5 py-1.5 bg-[var(--card)] border border-[var(--border)] rounded-lg text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/45 placeholder:font-normal focus:outline-none focus:border-[var(--primary)]"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Auto-save new manual buyer to Clients DB */}
                {!selectedClientId && onAddClient && (
                  <label
                    htmlFor="buyer-save-to-clients"
                    className="mt-3 flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-[var(--ag-info-color)]/10 border border-[var(--ag-info-color)]/25 text-xs text-[var(--foreground)] cursor-pointer select-none"
                  >
                    <input
                      id="buyer-save-to-clients"
                      data-testid="buyer-save-to-clients"
                      type="checkbox"
                      checked={saveToClientsDb}
                      onChange={(e) => setSaveToClientsDb(e.target.checked)}
                      className="w-4 h-4 rounded accent-[var(--primary)] cursor-pointer"
                    />
                    <span className="font-semibold">
                      {L(
                        'Enregistrer cet acquéreur dans le répertoire Clients',
                        'Сохранить покупателя в базу клиентов',
                        'Պահպանել գնորդին հաճախորդների բազայում',
                        'შეინახეთ მყიდველი კლიენტების ბაზაში'
                      )}
                    </span>
                  </label>
                )}
              </div>

              {/* Document Auto-Generation & Fiscal Immutability Notice (Pro / Micro-entrepreneur only) */}
              {!isParticulierSeller && (
                <div
                  data-testid="buyer-auto-gen-notice"
                  className="p-3.5 rounded-2xl bg-gradient-to-r from-[var(--primary)]/10 to-[var(--ag-info-color)]/10 border border-[var(--primary)]/25 text-xs flex items-start gap-2.5"
                >
                  <Sparkles className="w-5 h-5 shrink-0 text-[var(--primary)] mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold text-[var(--primary)]">{t('autoGenNoticeTitle')}</p>
                    <p className="text-[var(--secondary-foreground)] text-[11px]">
                      {L(
                        'Dès validation, les 2 boutons « Télécharger / Imprimer la Facture » et « Télécharger / Imprimer le Cerfa 15776 » seront instantanément disponibles dans le dossier du véhicule.',
                        'После подтверждения в карточке авто сразу станут доступны кнопки «Скачать / распечатать счёт (Facture)» и «Скачать / распечатать Cerfa 15776».',
                        'Հաստատումից անմիջապես հետո ավտոմեքենայի քարտում հասանելի կդառնան «Ներբեռնել / տպել հաշիվ-ապրանքագիրը» և «Ներբեռնել / տպել Cerfa 15776» կոճակները։',
                        'დადასტურებისთანავე ავტომობილის ბარათში მომენტალურად ხელმისაწვდომი გახდება ღილაკები «ინვოისის ჩამოტვირთვა / ბეჭდვა» და «Cerfa 15776 ჩამოტვირთვა / ბეჭდვა».'
                      )}
                    </p>
                    <p className="text-[var(--muted-foreground)] text-[10px]">
                      {pickLocalized(lang, {
                        fr: FRENCH_TAX_DEFAULTS.DISCLAIMER_FR,
                        ru: FRENCH_TAX_DEFAULTS.DISCLAIMER_RU,
                        hy: FRENCH_TAX_DEFAULTS.DISCLAIMER_HY,
                        ka: FRENCH_TAX_DEFAULTS.DISCLAIMER_KA,
                      })}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between gap-3">
            <div>
              {step > 1 ? (
                <button
                  type="button"
                  data-testid="sale-wizard-prev-btn"
                  onClick={handlePrevStep}
                  className="px-4 py-2 text-xs font-semibold text-[var(--secondary-foreground)] hover:text-[var(--foreground)] bg-[var(--card)] border border-[var(--border)] rounded-xl transition inline-flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{L('Précédent', 'Назад', 'Հետ', 'უკან')}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] rounded-xl transition"
                >
                  {t('cancelBtn')}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              {step > 1 && (
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3 py-2 text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] rounded-xl transition"
                >
                  {t('cancelBtn')}
                </button>
              )}

              {step < 3 ? (
                <button
                  key="wizard-next-btn"
                  type="button"
                  data-testid="sale-wizard-next-btn"
                  onClick={handleNextStep}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] shadow-sm transition inline-flex items-center gap-1.5"
                >
                  <span>{L('Suivant', 'Далее', 'Առաջ', 'შემდეგი')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  key="wizard-submit-btn"
                  type="submit"
                  data-testid="buyer-modal-submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] shadow-sm transition flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{isSubmitting ? t('loading') : t('confirmSaleBtn')}</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
