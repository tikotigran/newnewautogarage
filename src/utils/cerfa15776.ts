import { AppUserProfileType, GarageSettings, StatusProfileData, Vehicle } from '../types/garage';
import { DEFAULT_GARAGE_SETTINGS } from '../services/garageService';
import { Language, pickLocalized } from './i18nUtils';
import { formatCerfaMissingToast, resolveTargetGarageId } from './vehicleFormUtils';
import {
  EMPTY_PARTICULIER_PROFILE,
  EMPTY_PRO_PROFILE,
  hasAnyIdentityOrContactData,
  pickStatusProfileFields,
  resolveSellerProfileForVehicle,
  resolveSeparatedProfiles,
} from './profileSeparationUtils';
import { CerfaTemplateKey } from './cerfaConfig';
export { CERFA_15776_CONFIG, normalizeCerfaTemplateId } from './cerfaConfig';

export interface Cerfa15776VehicleStep {
  registrationNumber: string; // (A) Numéro d'immatriculation
  vin: string;                // (E) Numéro d'identification (VIN)
  make: string;               // (D.1) Marque
  typeVariantVersion: string; // (D.2) Type, variante, version
  commercialDesignation: string; // (D.3) Dénomination commerciale
  firstRegistrationDate: string; // (B) Date de 1re immatriculation (YYYY-MM-DD or DD/MM/YYYY)
  nationalGenre: string;      // (J.1) Genre national (VP, CTTE, etc.)
  bodywork?: string;          // (J.3) Carrosserie (CI, BREAK, etc.)
  mileage: number | '';       // Kilométrage inscrit au compteur
  hasRegistrationCertificate: boolean | null; // Présence du certificat d'immatriculation (OUI / NON)
  formulaNumber: string;      // Numéro de formule (ex: 2019AB12345)
  certificateDate: string;    // ou (I) date du certificat d'immatriculation
  absenceReason: string;      // Motif d'absence si NON
}

export interface Cerfa15776SellerStep {
  entityType: 'physique' | 'morale';
  sex: 'M' | 'F' | '';
  nameOrCompany: string;      // Raison sociale ou Nom et Prénom
  siret: string;              // N° SIRET (14 chiffres)
  streetNumber: string;       // N° de la voie
  streetExtension: string;    // Extension (bis, ter, etc.)
  streetType: string;         // Type de voie (rue, avenue, etc.)
  streetName: string;         // Nom de la voie
  postalCode: string;         // Code postal
  city: string;               // Commune
  saleType: 'cession' | 'destruction';
  saleDate: string;           // Date de cession (YYYY-MM-DD)
  saleTime: string;           // Heure de cession (HH:MM)
  signingCity: string;        // Fait à ...
  signingDate: string;        // le ...
  certifyAdminSituation: boolean;
  certifyNoTransformation: boolean;
  certifyVhuDestruction: boolean;
  vhuAgreementNumber: string;
  opposeProspecting: boolean;
}

export interface Cerfa15776BuyerStep {
  entityType: 'physique' | 'morale';
  sex: 'M' | 'F' | '';
  nameOrCompany: string;      // Nom et Prénom ou Raison sociale
  siret: string;              // N° SIRET (si personne morale)
  birthDate: string;          // Né(e) le
  birthPlace: string;         // à
  streetNumber: string;       // N° de la voie
  streetExtension: string;    // Extension (bis, ter, etc.)
  streetType: string;         // Type de voie
  streetName: string;         // Nom de la voie
  postalCode: string;         // Code postal
  city: string;               // Commune
  signingCity: string;        // Fait à ...
  signingDate: string;        // le ...
  certifyAcquire: boolean;
  certifyInformedAdmin: boolean;
  opposeProspecting: boolean;
}

export interface Cerfa15776FormData {
  vehicle: Cerfa15776VehicleStep;
  seller: Cerfa15776SellerStep;
  buyer: Cerfa15776BuyerStep;
}

export const CERFA_STREET_TYPES = [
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
  'Passage',
  'Voie',
  'Quai',
  'Résidence',
] as const;

function normalizeStreetTypeKey(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Normalizes a raw street type string (e.g. "rue", "allee", "RESIDENCE")
 * to its canonical Cerfa dropdown label ("Rue", "Allée", "Résidence").
 */
export function matchCanonicalStreetType(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const key = normalizeStreetTypeKey(trimmed);
  const found = CERFA_STREET_TYPES.find((item) => normalizeStreetTypeKey(item) === key);
  return found || trimmed;
}

/**
 * Splits a street string like "Rue de l'Industrie" into { streetType: "Rue", streetName: "de l'Industrie" }
 */
export function splitStreetTypeAndName(fullStreet: string): { streetType: string; streetName: string } {
  const trimmed = (fullStreet || '').trim();
  if (!trimmed) return { streetType: '', streetName: '' };
  const knownTypes = [
    'rue', 'avenue', 'boulevard', 'impasse', 'allée', 'allee', 'chemin',
    'place', 'square', 'route', 'cours', 'passage', 'voie', 'quai', 'résidence', 'residence',
  ];
  const parts = trimmed.split(/\s+/);
  if (parts.length > 1 && knownTypes.includes(parts[0].toLowerCase())) {
    return {
      streetType: parts[0],
      streetName: parts.slice(1).join(' '),
    };
  }
  return { streetType: '', streetName: trimmed };
}

export interface SplitAddressInput {
  streetNumber?: string;
  streetExtension?: string;
  streetType?: string;
  streetName?: string;
  rawAddress?: string;
}

export interface SplitAddressParts {
  streetNumber: string;
  streetExtension: string;
  streetType: string;
  streetName: string;
}

const KNOWN_STREET_EXTENSIONS = ['bis', 'ter', 'quater', 'quinquies'];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Normalizes split French Cerfa address components (`N°`, `Extension`, `Type de voie`, `Nom de la voie`)
 * and strips any duplicated leading number, extension, or street type from `streetName`.
 */
export function normalizeSplitAddressParts(input: SplitAddressInput): SplitAddressParts {
  const rawAddr = (input.rawAddress || '').trim();
  const firstRawSegment = rawAddr ? rawAddr.split(',')[0].trim() : '';
  const addrNumMatch = firstRawSegment.match(/^\s*(\d+[a-zA-Z]?)\s+/);

  const streetNumber = (input.streetNumber || '').trim() || (addrNumMatch ? addrNumMatch[1] : '');
  let streetExtension = (input.streetExtension || '').trim();
  let streetType = (input.streetType || '').trim();
  let streetName =
    (input.streetName || '').trim() ||
    (firstRawSegment ? firstRawSegment.replace(/^\s*\d+[a-zA-Z]?\s+/, '').trim() : '');

  if (streetNumber && streetName) {
    const leadingNumPattern = new RegExp(`^${escapeRegExp(streetNumber)}(?:[\\s,]+|$)`, 'i');
    if (leadingNumPattern.test(streetName)) {
      streetName = streetName.replace(leadingNumPattern, '').trim();
    }
  }

  if (streetExtension && streetName) {
    const leadingExtPattern = new RegExp(`^${escapeRegExp(streetExtension)}\\b[\\s,]*`, 'i');
    if (leadingExtPattern.test(streetName)) {
      streetName = streetName.replace(leadingExtPattern, '').trim();
    }
  } else if (!streetExtension && streetName) {
    const extTokens = streetName.split(/\s+/);
    if (extTokens.length > 1 && KNOWN_STREET_EXTENSIONS.includes(extTokens[0].toLowerCase())) {
      streetExtension = extTokens[0].toLowerCase();
      streetName = extTokens.slice(1).join(' ').trim();
    }
  }

  if (!streetType && streetName) {
    const split = splitStreetTypeAndName(streetName);
    streetType = split.streetType;
    streetName = split.streetName;
  } else if (streetType && streetName) {
    const leadingTypePattern = new RegExp(`^${escapeRegExp(streetType)}\\b[\\s,]*`, 'i');
    if (leadingTypePattern.test(streetName)) {
      streetName = streetName.replace(leadingTypePattern, '').trim();
    }
  }

  return {
    streetNumber,
    streetExtension,
    streetType,
    streetName,
  };
}

/**
 * Formats YYYY-MM-DD, ISO timestamps, DD.MM.YYYY, DD-MM-YYYY, or DD/MM/YYYY to DD/MM/YYYY
 */
export function formatFrenchDate(dateStr?: string): string {
  if (!dateStr) return '';
  const trimmed = dateStr.trim();
  if (!trimmed) return '';
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const dmyMatch = trimmed.match(/^(\d{2})[/.-](\d{2})[/.-](\d{4})$/);
  if (dmyMatch) {
    return `${dmyMatch[1]}/${dmyMatch[2]}/${dmyMatch[3]}`;
  }
  return trimmed;
}

/**
 * Extracts DD, MM, YYYY from YYYY-MM-DD or DD/MM/YYYY
 */
export function splitFrenchDateDigits(dateStr?: string): { dd: string; mm: string; yyyy: string } {
  const fr = formatFrenchDate(dateStr);
  const match = fr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (match) {
    return { dd: match[1], mm: match[2], yyyy: match[3] };
  }
  return { dd: '', mm: '', yyyy: '' };
}

/**
 * Sanitizes text for pdf-lib StandardFonts (WinAnsi encoding) so special characters never throw.
 */
export function sanitizeWinAnsi(input: string): string {
  if (!input) return '';
  return input
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u00A0\u202F]/g, ' ')
    // Strip characters outside Latin-1 / WinAnsi safe range
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

export function resolveCerfaTargetGarageId(
  vehicle?: Pick<Vehicle, 'garageId'> | null,
  activeGarageId?: string | null
): string | undefined {
  return resolveTargetGarageId(vehicle, activeGarageId);
}

/**
 * Resolves the seller profile mode (`'micro_entrepreneur'` | `'particulier'`) for Cerfa 15776*02
 * from a vehicle's `purchaseStatus` first, preventing a vehicle bought under one status from
 * accidentally defaulting to the workspace's opposite active profile.
 */
export function resolveCerfaSellerModeForVehicle(
  vehicle?: Pick<Vehicle, 'purchaseStatus' | 'buyerInfo'> | null,
  garageSettings?: Partial<GarageSettings> | null
): AppUserProfileType {
  if (vehicle?.purchaseStatus === 'particulier') {
    return 'particulier';
  }
  if (vehicle?.purchaseStatus === 'micro') {
    return 'micro_entrepreneur';
  }
  const explicitDealProfile = vehicle?.buyerInfo?.sellerProfileType;
  if (explicitDealProfile === 'particulier' || explicitDealProfile === 'micro_entrepreneur') {
    return explicitDealProfile;
  }
  if (
    garageSettings?.profileType === 'particulier' ||
    garageSettings?.legalStatus === 'particulier' ||
    garageSettings?.taxRegime === 'none'
  ) {
    return 'particulier';
  }
  if (garageSettings?.profileType === 'micro_entrepreneur') {
    return 'micro_entrepreneur';
  }
  return garageSettings?.entityType === 'physique' ? 'particulier' : 'micro_entrepreneur';
}

/**
 * Builds Step 2 (Seller / Cédant) fields directly from the garage's separated profile slots
 * (`proProfile` for Micro-entrepreneur vs `particulierProfile` for Particulier), ensuring zero
 * cross-status data bleed and clearing SIRET when Particulier is selected.
 */
export function buildCerfaSellerFromProfile(
  garageSettings: GarageSettings = DEFAULT_GARAGE_SETTINGS,
  targetMode: AppUserProfileType = 'micro_entrepreneur',
  baseSeller?: Partial<Cerfa15776SellerStep>,
  explicitProfileId?: string,
  sellerOverride?: Partial<StatusProfileData>
): Cerfa15776SellerStep {
  const isParticulier = targetMode === 'particulier';
  const hasExplicitMultiProfiles = isParticulier
    ? Array.isArray(garageSettings.personalProfiles) && garageSettings.personalProfiles.length > 0
    : Array.isArray(garageSettings.businessProfiles) && garageSettings.businessProfiles.length > 0;
  const hasSeparatedSlots = Boolean(
    garageSettings.particulierProfile || garageSettings.proProfile
  );

  let sourceSlot: Partial<StatusProfileData>;
  if (explicitProfileId?.trim() || hasExplicitMultiProfiles) {
    sourceSlot = resolveSellerProfileForVehicle({
      garageSettings,
      overrideMode: isParticulier ? 'particulier' : 'micro',
      overrideProfileId: explicitProfileId,
    }).profile;
  } else if (hasSeparatedSlots) {
    const { particulierProfile, proProfile } = resolveSeparatedProfiles(garageSettings);
    sourceSlot = isParticulier ? particulierProfile : proProfile;
  } else if (isParticulier) {
    const isFlatParticulier =
      garageSettings.profileType === 'particulier' ||
      garageSettings.legalStatus === 'particulier' ||
      garageSettings.taxRegime === 'none' ||
      garageSettings.entityType === 'physique';
    const hasPersonalName = Boolean(
      garageSettings.lastName?.trim() || garageSettings.firstName?.trim()
    );
    if (isFlatParticulier) {
      sourceSlot = pickStatusProfileFields(garageSettings, 'particulier');
    } else if (hasPersonalName) {
      sourceSlot = {
        ...pickStatusProfileFields(garageSettings, 'particulier'),
        name: '',
      };
    } else {
      sourceSlot = { ...EMPTY_PARTICULIER_PROFILE };
    }
  } else {
    const isExplicitParticulierOnly =
      (garageSettings.profileType === 'particulier' ||
        garageSettings.legalStatus === 'particulier' ||
        garageSettings.taxRegime === 'none') &&
      !garageSettings.siret?.trim();
    sourceSlot = isExplicitParticulierOnly
      ? { ...EMPTY_PRO_PROFILE }
      : pickStatusProfileFields(garageSettings, 'micro_entrepreneur');
  }

  if (sellerOverride) {
    sourceSlot = {
      ...sourceSlot,
      ...(sellerOverride.name !== undefined ? { name: sellerOverride.name } : {}),
      ...(sellerOverride.lastName !== undefined ? { lastName: sellerOverride.lastName } : {}),
      ...(sellerOverride.firstName !== undefined ? { firstName: sellerOverride.firstName } : {}),
      ...(sellerOverride.sex !== undefined ? { sex: sellerOverride.sex } : {}),
      ...(sellerOverride.siret !== undefined ? { siret: sellerOverride.siret } : {}),
      ...(sellerOverride.streetNumber !== undefined
        ? { streetNumber: sellerOverride.streetNumber }
        : {}),
      ...(sellerOverride.streetExtension !== undefined
        ? { streetExtension: sellerOverride.streetExtension }
        : {}),
      ...(sellerOverride.streetType !== undefined ? { streetType: sellerOverride.streetType } : {}),
      ...(sellerOverride.streetName !== undefined ? { streetName: sellerOverride.streetName } : {}),
      ...(sellerOverride.postalCode !== undefined ? { postalCode: sellerOverride.postalCode } : {}),
      ...(sellerOverride.city !== undefined ? { city: sellerOverride.city } : {}),
    };
  }

  const sellerAddress = normalizeSplitAddressParts({
    streetNumber: sourceSlot.streetNumber,
    streetExtension: sourceSlot.streetExtension,
    streetType: sourceSlot.streetType,
    streetName: sourceSlot.streetName,
  });

  const formattedPhysiqueName = [sourceSlot.lastName, sourceSlot.firstName]
    .filter(Boolean)
    .join(' ')
    .trim()
    .toUpperCase();

  const cleanSiret = isParticulier ? '' : (sourceSlot.siret || '').replace(/\s+/g, '');
  const cityVal = (sourceSlot.city || '').trim();
  const todayIso = new Date().toISOString().split('T')[0];
  const saleDate = baseSeller?.saleDate || todayIso;

  return {
    entityType: isParticulier ? 'physique' : 'morale',
    sex: isParticulier ? (sourceSlot.sex || '') : '',
    nameOrCompany: isParticulier
      ? formattedPhysiqueName || (sourceSlot.name || '').trim().toUpperCase()
      : (sourceSlot.name || '').trim() || formattedPhysiqueName,
    siret: cleanSiret,
    streetNumber: sellerAddress.streetNumber,
    streetExtension: sellerAddress.streetExtension,
    streetType: sellerAddress.streetType,
    streetName: sellerAddress.streetName,
    postalCode: (sourceSlot.postalCode || '').trim(),
    city: cityVal,
    saleType: baseSeller?.saleType || 'cession',
    saleDate,
    saleTime: baseSeller?.saleTime || '14:00',
    signingCity: cityVal,
    signingDate: baseSeller?.signingDate || saleDate,
    certifyAdminSituation: baseSeller?.certifyAdminSituation ?? true,
    certifyNoTransformation: baseSeller?.certifyNoTransformation ?? true,
    certifyVhuDestruction: baseSeller?.certifyVhuDestruction ?? false,
    vhuAgreementNumber: baseSeller?.vhuAgreementNumber || '',
    opposeProspecting: baseSeller?.opposeProspecting ?? false,
  };
}

/**
 * Builds Step 3 (Buyer / Nouveau propriétaire) fields from a saved `Particulier` profile
 * (e.g. when recording a vehicle purchase or personal transfer), propagating sex,
 * birthDate, birthPlace, normalized split address, and always leaving SIRET empty.
 */
export function buildCerfaBuyerFromParticulierProfile(
  profile: Partial<StatusProfileData>,
  baseBuyer?: Partial<Cerfa15776BuyerStep>
): Cerfa15776BuyerStep {
  const todayIso = new Date().toISOString().split('T')[0];
  const formattedName = [profile.lastName, profile.firstName]
    .filter(Boolean)
    .join(' ')
    .trim()
    .toUpperCase();
  const addr = normalizeSplitAddressParts({
    streetNumber: profile.streetNumber,
    streetExtension: profile.streetExtension,
    streetType: profile.streetType,
    streetName: profile.streetName,
  });
  const cityVal = (profile.city || '').trim();

  return {
    entityType: 'physique',
    sex: profile.sex === 'M' || profile.sex === 'F' ? profile.sex : '',
    nameOrCompany: formattedName || (profile.name || '').trim().toUpperCase(),
    siret: '',
    birthDate: (profile.birthDate || '').trim(),
    birthPlace: (profile.birthPlace || '').trim(),
    streetNumber: addr.streetNumber,
    streetExtension: addr.streetExtension,
    streetType: addr.streetType,
    streetName: addr.streetName,
    postalCode: (profile.postalCode || '').trim(),
    city: cityVal,
    signingCity: cityVal || baseBuyer?.signingCity || '',
    signingDate: baseBuyer?.signingDate || todayIso,
    certifyAcquire: baseBuyer?.certifyAcquire ?? true,
    certifyInformedAdmin: baseBuyer?.certifyInformedAdmin ?? true,
    opposeProspecting: baseBuyer?.opposeProspecting ?? false,
  };
}

/**
 * Builds pre-filled Cerfa 15776*02 form data from Vehicle + GarageSettings
 */
export function buildInitialCerfaData(
  vehicle: Vehicle,
  garageSettings: GarageSettings = DEFAULT_GARAGE_SETTINGS
): Cerfa15776FormData {
  const todayIso = new Date().toISOString().split('T')[0];
  const buyer = vehicle.buyerInfo;
  const rawAddress = buyer?.address || '';
  const addrZipMatch = rawAddress.match(/\b(\d{5})\b/);
  const parsedPostal = buyer?.postalCode || (addrZipMatch ? addrZipMatch[1] : '');
  const buyerAddress = normalizeSplitAddressParts({
    streetNumber: buyer?.streetNumber,
    streetExtension: buyer?.streetExtension,
    streetType: buyer?.streetType,
    streetName: buyer?.streetName,
    rawAddress,
  });
  const parsedCityFromAddr = rawAddress
    ? rawAddress
        .split(',')
        .pop()
        ?.replace(/\b\d{5}\b/, '')
        .trim() || ''
    : '';
  const buyerCity = buyer?.city || parsedCityFromAddr;

  const saleDate = buyer?.saleDate || todayIso;
  const saleTime = buyer?.saleTime || '14:00';

  const initialSellerMode = resolveCerfaSellerModeForVehicle(vehicle, garageSettings);
  const resolvedSellerProfileId =
    vehicle.sellerProfileId?.trim() || vehicle.buyerInfo?.sellerProfileId?.trim() || undefined;

  const sellerStep = buildCerfaSellerFromProfile(
    garageSettings,
    initialSellerMode,
    {
      saleDate,
      saleTime,
      signingDate: saleDate,
    },
    resolvedSellerProfileId,
    vehicle.buyerInfo?.sellerOverride
  );

  let buyerStep: Cerfa15776BuyerStep;
  if (buyer) {
    const buyerIsMorale = Boolean(buyer.isCompany);
    buyerStep = {
      entityType: buyerIsMorale ? 'morale' : 'physique',
      sex: !buyerIsMorale && (buyer.sex === 'M' || buyer.sex === 'F') ? buyer.sex : '',
      nameOrCompany: buyer.fullName || '',
      siret: buyerIsMorale ? (buyer.siret || '').replace(/\s+/g, '') : '',
      birthDate: buyerIsMorale ? '' : buyer.birthDate || '',
      birthPlace: buyerIsMorale ? '' : buyer.birthPlace || '',
      streetNumber: buyerAddress.streetNumber,
      streetExtension: buyerAddress.streetExtension,
      streetType: buyerAddress.streetType,
      streetName: buyerAddress.streetName,
      postalCode: parsedPostal,
      city: buyerCity,
      signingCity: buyerCity || sellerStep.city || garageSettings.city || '',
      signingDate: saleDate,
      certifyAcquire: true,
      certifyInformedAdmin: true,
      opposeProspecting: false,
    };
  } else if (vehicle.purchaseStatus === 'particulier' && vehicle.status !== 'sold') {
    const resolvedParticulierBuyer = resolveSellerProfileForVehicle({
      vehicle,
      garageSettings,
      overrideMode: 'particulier',
      overrideProfileId: resolvedSellerProfileId,
    });
    if (hasAnyIdentityOrContactData(resolvedParticulierBuyer.profile)) {
      buyerStep = buildCerfaBuyerFromParticulierProfile(resolvedParticulierBuyer.profile, {
        signingCity: resolvedParticulierBuyer.profile.city || sellerStep.city || garageSettings.city || '',
        signingDate: saleDate,
      });
    } else {
      buyerStep = {
        entityType: 'physique',
        sex: '',
        nameOrCompany: '',
        siret: '',
        birthDate: '',
        birthPlace: '',
        streetNumber: '',
        streetExtension: '',
        streetType: '',
        streetName: '',
        postalCode: '',
        city: '',
        signingCity: sellerStep.city || garageSettings.city || '',
        signingDate: saleDate,
        certifyAcquire: true,
        certifyInformedAdmin: true,
        opposeProspecting: false,
      };
    }
  } else {
    buyerStep = {
      entityType: 'physique',
      sex: '',
      nameOrCompany: '',
      siret: '',
      birthDate: '',
      birthPlace: '',
      streetNumber: '',
      streetExtension: '',
      streetType: '',
      streetName: '',
      postalCode: '',
      city: '',
      signingCity: sellerStep.city || garageSettings.city || '',
      signingDate: saleDate,
      certifyAcquire: true,
      certifyInformedAdmin: true,
      opposeProspecting: false,
    };
  }

  return {
    vehicle: {
      registrationNumber: (
        vehicle.registrationNumber ||
        (vehicle.vin && vehicle.vin.length <= 10 ? vehicle.vin : '')
      ).toUpperCase(),
      vin: (vehicle.vin || '').toUpperCase(),
      make: (vehicle.make || '').toUpperCase(),
      typeVariantVersion: vehicle.typeVariantVersion || vehicle.trim || vehicle.model || '',
      commercialDesignation: (vehicle.commercialDesignation || '').toUpperCase(),
      firstRegistrationDate: vehicle.firstRegistrationDate || '',
      nationalGenre: vehicle.nationalGenre || 'VP',
      bodywork: (vehicle.bodyType || 'CI').toUpperCase(),
      mileage: vehicle.mileage ?? 0,
      hasRegistrationCertificate:
        typeof vehicle.hasRegistrationCertificate === 'boolean'
          ? vehicle.hasRegistrationCertificate
          : null,
      formulaNumber: (vehicle.formulaNumber || '').toUpperCase(),
      certificateDate: vehicle.certificateDate || '',
      absenceReason: vehicle.absenceReason || '',
    },
    seller: sellerStep,
    buyer: buyerStep,
  };
}

/**
 * Validates a specific step of the Cerfa 15776*02 wizard.
 * Returns an object mapping field keys to validation labels/messages (empty object = valid).
 */
export function validateCerfaStep(
  step: 1 | 2 | 3,
  data: Cerfa15776FormData,
  lang: Language = 'fr'
): Record<string, string> {
  const L = (fr: string, ru: string, hy: string, ka: string) =>
    pickLocalized(lang, { fr, ru, hy, ka });
  const errors: Record<string, string> = {};

  if (step === 1) {
    if (!data.vehicle.registrationNumber.trim()) {
      errors.registrationNumber = L(
        "(A) N° d'immatriculation",
        '(A) Госномер',
        '(A) Պետհամարանիշ',
        '(A) სახელმწიფო ნომერი'
      );
    }
    if (!data.vehicle.vin.trim()) {
      errors.vin = 'VIN (E)';
    }
    if (!data.vehicle.firstRegistrationDate.trim()) {
      errors.firstRegistrationDate = L(
        '(B) 1re immatriculation',
        '(B) Дата 1-й регистрации',
        '(B) Առաջին գրանցման ամսաթիվ',
        '(B) პირველი რეგისტრაციის თარიღი'
      );
    }
    if (!data.vehicle.make.trim()) {
      errors.make = L('(D.1) Marque', '(D.1) Марка', '(D.1) Մակնիշ', '(D.1) მარკა');
    }
    if (!data.vehicle.commercialDesignation.trim()) {
      errors.commercialDesignation = L(
        '(D.3) Dénomination commerciale',
        '(D.3) Коммерческое наименование',
        '(D.3) Առևտրային անվանում',
        '(D.3) კომერციული დასახელება'
      );
    }
    if (data.vehicle.mileage === '' || Number(data.vehicle.mileage) < 0) {
      errors.mileage = L(
        'Kilométrage au compteur',
        'Пробег по одометру',
        'Վազքը (կմ)',
        'ოდომეტრის გარბენი'
      );
    }
    if (typeof data.vehicle.hasRegistrationCertificate !== 'boolean') {
      errors.hasRegistrationCertificate = L(
        "Présence du certificat d'immatriculation",
        'Наличие СТС (Carte Grise)',
        'Գրանցման վկայականի առկայություն',
        'სარეგისტრაციო მოწმობის არსებობა'
      );
    } else if (data.vehicle.hasRegistrationCertificate) {
      if (!data.vehicle.formulaNumber.trim() && !data.vehicle.certificateDate.trim()) {
        errors.formulaOrCertificateDate = L(
          'Numéro de formule ou (I) Date du certificat',
          'Номер формулы или (I) Дата выдачи СТС',
          'Ձևի համար կամ (I) Վկայականի ամսաթիվ',
          'ფორმულის ნომერი ან (I) მოწმობის თარიღი'
        );
      }
    } else if (!data.vehicle.absenceReason.trim()) {
      errors.absenceReason = L(
        "Motif d'absence du certificat",
        'Причина отсутствия СТС',
        'Վկայականի բացակայության պատճառ',
        'მოწმობის არქონის მიზეზი'
      );
    }
  }

  if (step === 2) {
    if (!data.seller.nameOrCompany.trim()) {
      errors.sellerName =
        data.seller.entityType === 'morale'
          ? L(
              'Raison sociale (cédant)',
              'Название компании (продавец)',
              'Կազմակերպության անվանում (վաճառող)',
              'კომპანიის დასახელება (გამყიდველი)'
            )
          : L(
              'Nom et Prénom (cédant)',
              'ФИО (продавец)',
              'Անուն, ազգանուն (վաճառող)',
              'სახელი და გვარი (გამყიდველი)'
            );
    }
    if (data.seller.entityType === 'morale' && !data.seller.siret.trim()) {
      errors.sellerSiret = L(
        'N° SIRET (cédant)',
        'SIRET (продавец)',
        'SIRET (վաճառող)',
        'SIRET (გამყიდველი)'
      );
    }
    if (!data.seller.streetNumber.trim()) {
      errors.sellerStreetNumber = L(
        'N° de voie (vendeur)',
        'Номер дома (продавец)',
        'Տան համար (վաճառող)',
        'ქუჩის ნომერი (გამყიდველი)'
      );
    }
    if (!data.seller.streetName.trim()) {
      errors.sellerStreetName = L(
        'Nom de la voie (vendeur)',
        'Улица (продавец)',
        'Փողոց (վաճառող)',
        'ქუჩის დასახელება (გამყიდველი)'
      );
    }
    if (!data.seller.postalCode.trim() || !data.seller.city.trim()) {
      errors.sellerCity = L(
        'Code postal et commune (cédant)',
        'Индекс и город (продавец)',
        'Ինդեքս և քաղաք (վաճառող)',
        'ინდექსი და ქალაქი (გამყიდველი)'
      );
    }
    if (!data.seller.saleDate.trim()) {
      errors.saleDate = L(
        'Date de cession',
        'Дата продажи',
        'Վաճառքի ամսաթիվ',
        'გაყიდვის თარიღი'
      );
    }
    if (!data.seller.signingCity.trim()) {
      errors.sellerSigningCity = L(
        'Lieu de signature (Fait à)',
        'Место подписания (Fait à)',
        'Ստորագրման վայր (Fait à)',
        'ხელმოწერის ადგილი (Fait à)'
      );
    }
  }

  if (step === 3) {
    if (!data.buyer.nameOrCompany.trim()) {
      errors.buyerName = L(
        'Nom ou raison sociale (acquéreur)',
        'ФИО или компания (покупатель)',
        'Անուն կամ կազմակերպություն (գնորդ)',
        'სახელი ან კომპანია (მყიდველი)'
      );
    }
    if (data.buyer.entityType === 'physique' && !data.buyer.birthDate.trim()) {
      errors.buyerBirthDate = L(
        'Date de naissance (acquéreur)',
        'Дата рождения (покупатель)',
        'Ծննդյան ամսաթիվ (գնորդ)',
        'დაბადების თარიღი (მყიდველი)'
      );
    }
    if (!data.buyer.streetNumber.trim()) {
      errors.buyerStreetNumber = L(
        'N° de voie (acheteur)',
        'Номер дома (покупатель)',
        'Տան համար (գնորդ)',
        'ქუჩის ნომერი (მყიდველი)'
      );
    }
    if (!data.buyer.streetName.trim()) {
      errors.buyerStreetName = L(
        'Nom de la voie (acheteur)',
        'Улица (покупатель)',
        'Փողոց (գնորդ)',
        'ქუჩის დასახელება (მყიდველი)'
      );
    }
    if (!data.buyer.postalCode.trim() || !data.buyer.city.trim()) {
      errors.buyerCity = L(
        'Code postal et commune (acquéreur)',
        'Индекс и город (покупатель)',
        'Ինդեքս և քաղաք (գնորդ)',
        'ინდექსი და ქალაქი (მყიდველი)'
      );
    }
  }

  return errors;
}

export interface CerfaFullValidationResult {
  firstInvalidStep: 1 | 2 | 3 | null;
  errors: Record<string, string>;
  missingLabels: string[];
  toastMessage: string | null;
}

export function validateAllCerfaSteps(
  data: Cerfa15776FormData,
  lang: Language = 'ru'
): CerfaFullValidationResult {
  const s1 = validateCerfaStep(1, data, lang);
  const s2 = validateCerfaStep(2, data, lang);
  const s3 = validateCerfaStep(3, data, lang);
  const combined: Record<string, string> = { ...s1, ...s2, ...s3 };
  const missingLabels = Object.values(combined);

  let firstInvalidStep: 1 | 2 | 3 | null = null;
  if (Object.keys(s1).length > 0) firstInvalidStep = 1;
  else if (Object.keys(s2).length > 0) firstInvalidStep = 2;
  else if (Object.keys(s3).length > 0) firstInvalidStep = 3;

  return {
    firstInvalidStep,
    errors: combined,
    missingLabels,
    toastMessage: missingLabels.length > 0 ? formatCerfaMissingToast(missingLabels, lang) : null,
  };
}

export interface CerfaTemplateOption {
  id: CerfaTemplateKey;
  code: string;
  labelFr: string;
  labelRu: string;
  labelHy: string;
  labelKa: string;
  descriptionFr: string;
  descriptionRu: string;
  descriptionHy: string;
  descriptionKa: string;
}

export const CERFA_TEMPLATE_OPTIONS: CerfaTemplateOption[] = [
  {
    id: 'cerfa_15776_02',
    code: '15776*02',
    labelFr: 'Cerfa N° 15776*02 — Certificat de cession',
    labelRu: 'Cerfa N° 15776*02 — Акт передачи ТС (Cession)',
    labelHy: 'Cerfa N° 15776*02 — Փոխանցման վկայագիր (Cession)',
    labelKa: 'Cerfa N° 15776*02 — გადაცემის სერტიფიკატი (Cession)',
    descriptionFr: 'Formulaire officiel ANTS / SIV (Exemplaires 1 & 2 pré-remplis)',
    descriptionRu: 'Официальный бланк ANTS / SIV (экземпляры 1 и 2 с автозаполнением)',
    descriptionHy: 'Պաշտոնական ձևաթուղթ ANTS / SIV (1-ին և 2-րդ օրինակների ավտոլրացում)',
    descriptionKa: 'ოფიციალური ბლანკი ANTS / SIV (1-ლი და მე-2 ეგზემპლარის ავტოშევსება)',
  },
];

export function createDemoCerfaVehicle(userId: string = 'garage_pro_dealer'): Vehicle {
  return {
    id: 'demo_aligner',
    userId,
    make: 'PEUGEOT',
    model: '208 GT LINE',
    commercialDesignation: '208 GT LINE',
    firstRegistrationDate: '2020-06-15',
    trim: 'UPHNK0MT129841',
    typeVariantVersion: 'UPHNK0MT129841',
    nationalGenre: 'VP',
    bodyType: 'CI',
    hasRegistrationCertificate: true,
    formulaNumber: '2021AB12345',
    certificateDate: '2021-09-20',
    year: 2020,
    mileage: 84500,
    vin: 'VF3UPHNK0MT129841',
    registrationNumber: 'AB-123-CD',
    purchaseDate: '2026-08-10',
    purchasePrice: 10400,
    targetSalePrice: 13990,
    status: 'for_sale',
    photos: [],
    documents: [],
    repairCostTotal: 0,
    generalExpensesTotal: 0,
    totalExpenses: 0,
    totalInvested: 10400,
    netProfit: 3590,
    marginPercentage: 25.66,
    createdAt: '',
    updatedAt: '',
  };
}

/**
 * Complete, deterministic French dummy/test dataset for Superadmin Cerfa calibration.
 * Strictly independent of any garage inventory or user profile data.
 */
export function createCalibrationDummyCerfaData(): Cerfa15776FormData {
  return {
    vehicle: {
      registrationNumber: 'AB-123-CD',
      vin: 'VF3UPHNK0MT129841',
      make: 'PEUGEOT',
      typeVariantVersion: 'UPHNK0MT129841',
      commercialDesignation: '208 GT LINE',
      firstRegistrationDate: '2020-06-15',
      nationalGenre: 'VP',
      bodywork: 'CI',
      mileage: 84500,
      hasRegistrationCertificate: true,
      formulaNumber: '2021AB12345',
      certificateDate: '2021-09-20',
      absenceReason: '',
    },
    seller: {
      entityType: 'morale',
      sex: '',
      nameOrCompany: 'MON GARAGE AUTO',
      siret: '89412345600012',
      streetNumber: '12',
      streetExtension: '',
      streetType: 'RUE',
      streetName: "DE L'INDUSTRIE",
      postalCode: '75011',
      city: 'PARIS',
      saleType: 'cession',
      saleDate: '2026-11-17',
      saleTime: '14:30',
      signingCity: 'PARIS',
      signingDate: '2026-11-17',
      certifyAdminSituation: true,
      certifyNoTransformation: true,
      certifyVhuDestruction: false,
      vhuAgreementNumber: '',
      opposeProspecting: false,
    },
    buyer: {
      entityType: 'physique',
      sex: 'M',
      nameOrCompany: 'DUPONT JEAN-MARC',
      siret: '',
      birthDate: '1985-04-12',
      birthPlace: 'LYON',
      streetNumber: '45',
      streetExtension: '',
      streetType: 'AVENUE',
      streetName: 'DE LA RÉPUBLIQUE',
      postalCode: '69003',
      city: 'LYON',
      signingCity: 'PARIS',
      signingDate: '2026-11-17',
      certifyAcquire: true,
      certifyInformedAdmin: true,
      opposeProspecting: false,
    },
  };
}

export function pickCerfaTargetVehicle(params: {
  preferredVehicleId?: string | null;
  selectedVehicle?: Vehicle | null;
  vehicles?: Vehicle[];
  userId?: string;
}): { vehicle: Vehicle; isDemo: boolean } {
  const list = params.vehicles || [];
  if (params.preferredVehicleId) {
    const byId = list.find((v) => v.id === params.preferredVehicleId);
    if (byId) return { vehicle: byId, isDemo: false };
  }
  if (params.selectedVehicle) {
    const matching = list.find((v) => v.id === params.selectedVehicle?.id);
    return { vehicle: matching || params.selectedVehicle, isDemo: false };
  }
  if (list.length > 0) {
    return { vehicle: list[0], isDemo: false };
  }
  return { vehicle: createDemoCerfaVehicle(params.userId), isDemo: true };
}

export function buildVehicleCerfaPatch(
  vehicle: Vehicle,
  step1: Cerfa15776VehicleStep
): Partial<Pick<Vehicle, 'registrationNumber' | 'vin' | 'mileage'>> | null {
  const nextReg = step1.registrationNumber.trim().toUpperCase();
  const nextVin = step1.vin.trim().toUpperCase();
  const nextMileage =
    step1.mileage === '' || Number.isNaN(Number(step1.mileage))
      ? vehicle.mileage
      : Math.max(0, Number(step1.mileage));

  const patch: Partial<Pick<Vehicle, 'registrationNumber' | 'vin' | 'mileage'>> = {};
  if (nextReg !== (vehicle.registrationNumber || '').toUpperCase()) {
    patch.registrationNumber = nextReg;
  }
  if (nextVin && nextVin !== (vehicle.vin || '').toUpperCase()) {
    patch.vin = nextVin;
  }
  if (nextMileage !== vehicle.mileage) {
    patch.mileage = nextMileage;
  }

  return Object.keys(patch).length > 0 ? patch : null;
}

