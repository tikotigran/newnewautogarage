import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRightLeft,
  Building2,
  CarFront,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Globe,
  ImagePlus,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Store,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { auth } from '../services/firebase';
import { ShowroomRepriseSection } from './ShowroomRepriseSection';
import { VehicleSpecsAndRepairsFields } from './VehicleSpecsAndRepairsFields';
import {
  DEFAULT_GARAGE_SETTINGS,
  fetchGarageSettingsFromCloud,
  getGarageSettings,
  saveGarageSettings,
  updateVehicle,
} from '../services/garageService';
import {
  checkPublicSlugAvailability,
  deleteRepriseRequest,
  deleteStandalonePublicListing,
  fetchAllGaragePublicListingsWithSyncState,
  GaragePublicListingsFetchResult,
  removePublicListing,
  saveStandalonePublicListing,
  subscribeGarageRepriseRequests,
  syncAllGaragePublicListings,
  syncVehicleToPublicListing,
  updateRepriseRequest,
} from '../services/publicShowroomService';
import {
  GarageSettings,
  PublicShowroomSettings,
  PublicVehicleListing,
  RepriseRequest,
  RepriseRequestStatus,
  Vehicle,
} from '../types/garage';
import { useI18n } from '../i18n/I18nContext';
import { getIntlLocale, pickLocalized } from '../utils/i18nUtils';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';
import { DEFAULT_BRAND_PRIMARY_COLOR } from '../utils/voStatusUtils';
import { compressImageFileToDataUrl } from '../utils/documentFileHelpers';
import { getNoAutofillProps } from '../utils/formAutofillUtils';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import {
  arePublicListingsEqualForSync,
  areShowroomSettingsEqual,
  buildPublicGaragePayload,
  buildPublicListingPayload,
  buildRepriseClientReplyMailtoUrl,
  buildRepriseClientWhatsappUrl,
  countUnprocessedRepriseRequests,
  createDefaultWeeklySchedule,
  formatSettingsStreetAddress,
  formatWeeklyScheduleSummaryFr,
  getEligibleGarageVehiclesForShowroom,
  getPublicListingId,
  getRepriseConditionLabel,
  getReprisePreferredContactLabel,
  isValidPublicSlug,
  mapVehicleBodyTypeToPublic,
  PUBLIC_BODY_TYPE_OPTIONS,
  PUBLIC_CRIT_AIR_LEVELS,
  PUBLIC_DOORS_OPTIONS,
  PUBLIC_FUEL_TYPE_SUGGESTIONS,
  PUBLIC_GARAGE_SERVICE_OPTIONS,
  PUBLIC_SEATS_OPTIONS,
  PUBLIC_TRANSMISSION_SUGGESTIONS,
  PUBLIC_WARRANTY_MONTHS_OPTIONS,
  REPRISE_STATUS_OPTIONS,
  resolveCompanyLegalInfoFromSettings,
  resolveShowroomSettingsFromGarage,
  sanitizeBoundedInt,
  sanitizePublicBannerUrl,
  sanitizePublicGarageServices,
  sanitizePublicPhotos,
  sanitizeWeeklySchedule,
  slugifyGarageSlug,
  StandaloneListingValidationErrors,
  validateStandaloneListingInput,
} from '../utils/publicShowroomUtils';
import { ShowroomScheduleBuilder } from './ShowroomScheduleBuilder';

interface ShowroomManagerViewProps {
  userId?: string;
  activeGarageId?: string | null;
  vehicles: Vehicle[];
  isEmployee?: boolean;
  onSettingsSaved?: (newSettings: GarageSettings) => void;
  onOpenPublicShowroom?: (slug: string) => void;
  onOpenGlobalMarketplace?: () => void;
}

export const ShowroomManagerView: React.FC<ShowroomManagerViewProps> = ({
  userId,
  activeGarageId,
  vehicles,
  isEmployee = false,
  onSettingsSaved,
  onOpenPublicShowroom,
  onOpenGlobalMarketplace,
}) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });
  const intlLocale = getIntlLocale(lang);

  const targetGarageId = activeGarageId || DEFAULT_GARAGE_ID;
  const resolvedUserId = userId || auth.currentUser?.uid || 'garage_pro_dealer';

  const [settings, setSettings] = useState<GarageSettings>(() =>
    getGarageSettings(targetGarageId) || DEFAULT_GARAGE_SETTINGS
  );
  const previousSavedSlugRef = useRef<string>('');
  const savedShowroomSnapshotRef = useRef<PublicShowroomSettings | null>(null);
  const hasSettingsEditsRef = useRef(false);
  const isSavingRef = useRef(false);
  const showroomListingsRef = useRef<PublicVehicleListing[]>([]);

  const [settingsExpanded, setSettingsExpanded] = useState(false);
  const [slugCheckStatus, setSlugCheckStatus] = useState<{
    state: 'idle' | 'checking' | 'available' | 'taken' | 'invalid';
    checkedSlug: string;
  }>({ state: 'idle', checkedSlug: '' });
  const [isSyncingShowroom, setIsSyncingShowroom] = useState(false);
  const [showroomFeedback, setShowroomFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [showroomCopied, setShowroomCopied] = useState(false);

  const [showroomListings, setShowroomListings] = useState<PublicVehicleListing[]>([]);
  const [cloudListingIds, setCloudListingIds] = useState<string[]>([]);
  const [hasVerifiedCloudListings, setHasVerifiedCloudListings] = useState(false);
  const [showroomSyncErrors, setShowroomSyncErrors] = useState<Record<string, string>>({});
  const [retryingListingId, setRetryingListingId] = useState<string | null>(null);
  const [isLoadingShowroomListings, setIsLoadingShowroomListings] = useState(false);
  const [confirmDeleteListingId, setConfirmDeleteListingId] = useState<string | null>(null);

  // Sub-tabs & Reprise requests management
  const [activeTab, setActiveTab] = useState<'listings' | 'reprise'>('listings');
  const [repriseRequests, setRepriseRequests] = useState<RepriseRequest[]>([]);
  const [offerPriceDrafts, setOfferPriceDrafts] = useState<Record<string, string>>({});
  const [internalNoteDrafts, setInternalNoteDrafts] = useState<Record<string, string>>({});
  const [savingRepriseId, setSavingRepriseId] = useState<string | null>(null);
  const [confirmDeleteRepriseId, setConfirmDeleteRepriseId] = useState<string | null>(null);

  // Garage vehicle picker modal state
  const [isGaragePickerOpen, setIsGaragePickerOpen] = useState(false);
  const [garagePickerSearch, setGaragePickerSearch] = useState('');
  const [selectedGarageVehicle, setSelectedGarageVehicle] = useState<Vehicle | null>(null);
  const [garagePublishForm, setGaragePublishForm] = useState<{
    sellingPrice: string;
    versionConstructeur: string;
    finitionConstructeur: string;
    firstRegistrationDate: string;
    bodyType: string;
    doors: string;
    seats: string;
    fiscalPowerCv: string;
    powerHp: string;
    critAir: string;
    color: string;
    paintType: string;
    interiorColor: string;
    seatMaterial: string;
    vehicleCondition: string;
    completedRepairs: string[];
    equipments: string[];
    warrantyMonths: string;
    description: string;
  }>({
    sellingPrice: '',
    versionConstructeur: '',
    finitionConstructeur: '',
    firstRegistrationDate: '',
    bodyType: '',
    doors: '',
    seats: '',
    fiscalPowerCv: '',
    powerHp: '',
    critAir: '',
    color: '',
    paintType: '',
    interiorColor: '',
    seatMaterial: '',
    vehicleCondition: '',
    completedRepairs: [],
    equipments: [],
    warrantyMonths: '',
    description: '',
  });
  const [garagePublishError, setGaragePublishError] = useState<string | null>(null);
  const [isPublishingFromGarage, setIsPublishingFromGarage] = useState(false);

  // Listing editor modal state (create standalone / edit standalone / edit inventory)
  const [listingEditor, setListingEditor] = useState<{
    isOpen: boolean;
    mode: 'create_standalone' | 'edit_standalone' | 'edit_inventory';
    listingId?: string;
    vehicleId?: string | null;
    brand: string;
    model: string;
    commercialDesignation: string;
    versionConstructeur: string;
    finitionConstructeur: string;
    year: string;
    firstRegistrationDate: string;
    mileage: string;
    fuelType: string;
    transmission: string;
    bodyType: string;
    doors: string;
    seats: string;
    fiscalPowerCv: string;
    powerHp: string;
    critAir: string;
    color: string;
    paintType: string;
    interiorColor: string;
    seatMaterial: string;
    vehicleCondition: string;
    completedRepairs: string[];
    equipments: string[];
    warrantyMonths: string;
    sellingPrice: string;
    description: string;
    photos: string[];
    showInGlobalMarketplace: boolean;
  }>({
    isOpen: false,
    mode: 'create_standalone',
    brand: '',
    model: '',
    commercialDesignation: '',
    versionConstructeur: '',
    finitionConstructeur: '',
    year: String(new Date().getFullYear()),
    firstRegistrationDate: '',
    mileage: '',
    fuelType: '',
    transmission: '',
    bodyType: '',
    doors: '',
    seats: '',
    fiscalPowerCv: '',
    powerHp: '',
    critAir: '',
    color: '',
    paintType: '',
    interiorColor: '',
    seatMaterial: '',
    vehicleCondition: '',
    completedRepairs: [],
    equipments: [],
    warrantyMonths: '',
    sellingPrice: '',
    description: '',
    photos: [],
    showInGlobalMarketplace: true,
  });
  const [listingFormErrors, setListingFormErrors] = useState<StandaloneListingValidationErrors>({});
  const [listingEditorError, setListingEditorError] = useState<string | null>(null);
  const [isSavingListing, setIsSavingListing] = useState(false);
  const [isUploadingListingPhotos, setIsUploadingListingPhotos] = useState(false);
  const listingPhotoInputRef = useRef<HTMLInputElement | null>(null);

  useBodyScrollLock(isGaragePickerOpen || listingEditor.isOpen);
  const bannerUploadInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);

  // Load local + cloud garage settings for this garage
  useEffect(() => {
    let isCancelled = false;
    hasSettingsEditsRef.current = false;
    const localSettings = getGarageSettings(targetGarageId) || DEFAULT_GARAGE_SETTINGS;
    setSettings(localSettings);
    const localShowroom = resolveShowroomSettingsFromGarage(localSettings, targetGarageId);
    const localSlug = localShowroom.slug;
    previousSavedSlugRef.current = localSlug;
    savedShowroomSnapshotRef.current = localSettings.publicShowroom?.slug
      ? {
          ...buildNormalizedShowroom(localShowroom, localSettings),
          legalName: localSettings.publicShowroom.legalName || '',
          legalAddress: localSettings.publicShowroom.legalAddress || '',
        }
      : null;
    setSlugCheckStatus({ state: 'idle', checkedSlug: localSlug });
    setShowroomFeedback(null);

    if (userId) {
      void fetchGarageSettingsFromCloud(userId, targetGarageId).then((cloudSettings) => {
        if (isCancelled || hasSettingsEditsRef.current || isSavingRef.current) return;
        setSettings((prev) => ({
          ...prev,
          ...cloudSettings,
        }));
        const cloudShowroom = resolveShowroomSettingsFromGarage(cloudSettings, targetGarageId);
        const cloudSlug = cloudShowroom.slug;
        if (cloudSettings.publicShowroom?.slug) {
          savedShowroomSnapshotRef.current = {
            ...buildNormalizedShowroom(cloudShowroom, cloudSettings),
            legalName: cloudSettings.publicShowroom.legalName || '',
            legalAddress: cloudSettings.publicShowroom.legalAddress || '',
          };
        }
        if (cloudSlug) {
          const prevSlug = previousSavedSlugRef.current;
          previousSavedSlugRef.current = cloudSlug;
          if (cloudSlug !== prevSlug) {
            void loadShowroomListings(cloudSlug, { silent: true });
          }
        }
      });
    }

    const onSettingsUpdated = () => {
      if (hasSettingsEditsRef.current || isSavingRef.current) return;
      const latest = getGarageSettings(targetGarageId);
      if (latest) {
        setSettings(latest);
        if (latest.publicShowroom?.slug) {
          savedShowroomSnapshotRef.current = {
            ...buildNormalizedShowroom(
              resolveShowroomSettingsFromGarage(latest, targetGarageId),
              latest
            ),
            legalName: latest.publicShowroom.legalName || '',
            legalAddress: latest.publicShowroom.legalAddress || '',
          };
        }
      }
    };
    window.addEventListener('autogarage_settings_updated', onSettingsUpdated);
    return () => {
      isCancelled = true;
      window.removeEventListener('autogarage_settings_updated', onSettingsUpdated);
    };
  }, [userId, targetGarageId]);

  const currentShowroom: PublicShowroomSettings = useMemo(
    () => resolveShowroomSettingsFromGarage(settings, targetGarageId),
    [settings, targetGarageId]
  );

  const companyLegal = useMemo(
    () => resolveCompanyLegalInfoFromSettings(settings),
    [settings]
  );

  const loadShowroomListings = async (
    slugOverride?: string,
    options?: { silent?: boolean }
  ) => {
    const showLoader = !options?.silent && showroomListingsRef.current.length === 0;
    if (showLoader) {
      setIsLoadingShowroomListings(true);
    }
    try {
      const slugToUse =
        slugOverride || previousSavedSlugRef.current || currentShowroom.slug;
      const result = await fetchAllGaragePublicListingsWithSyncState(targetGarageId, slugToUse);
      showroomListingsRef.current = result.listings;
      setShowroomListings(result.listings);
      setCloudListingIds(result.cloudIds);
      setHasVerifiedCloudListings(result.cloudCheckSucceeded);
    } finally {
      if (showLoader) {
        setIsLoadingShowroomListings(false);
      }
    }
  };

  useEffect(() => {
    void loadShowroomListings(previousSavedSlugRef.current || undefined);
    const onShowroomUpdated = () => {
      if (isSavingRef.current) return;
      void loadShowroomListings(previousSavedSlugRef.current || undefined, { silent: true });
    };
    window.addEventListener('autogarage_public_showroom_updated', onShowroomUpdated);
    return () => {
      window.removeEventListener('autogarage_public_showroom_updated', onShowroomUpdated);
    };
  }, [targetGarageId, vehicles.length]);

  useEffect(() => {
    const includeDemo = !userId || resolvedUserId === 'garage_pro_dealer';
    const unsubscribe = subscribeGarageRepriseRequests({
      ownerId: resolvedUserId,
      garageId: targetGarageId,
      includeDemoLocal: includeDemo,
      onData: (items) => {
        setRepriseRequests(items);
        setOfferPriceDrafts((prev) => {
          const next = { ...prev };
          for (const item of items) {
            if (next[item.id] === undefined) {
              next[item.id] =
                typeof item.offeredPrice === 'number' && Number.isFinite(item.offeredPrice)
                  ? String(item.offeredPrice)
                  : '';
            }
          }
          return next;
        });
        setInternalNoteDrafts((prev) => {
          const next = { ...prev };
          for (const item of items) {
            if (next[item.id] === undefined) {
              next[item.id] = item.internalNote || '';
            }
          }
          return next;
        });
      },
    });
    return () => unsubscribe();
  }, [userId, resolvedUserId, targetGarageId]);

  const buildNormalizedShowroom = (
    base: PublicShowroomSettings,
    sourceSettings: GarageSettings = settings
  ): PublicShowroomSettings => {
    const cleanedSlug = slugifyGarageSlug(base.slug || base.title || sourceSettings.name || targetGarageId);
    const resolvedLegal = resolveCompanyLegalInfoFromSettings(sourceSettings);
    const normalizedWeeklySchedule =
      sanitizeWeeklySchedule(base.weeklySchedule) ??
      (!(base.openingHours || '').trim() ? createDefaultWeeklySchedule() : undefined);
    const normalizedOpeningHours = normalizedWeeklySchedule
      ? formatWeeklyScheduleSummaryFr(normalizedWeeklySchedule)
      : (base.openingHours || '').trim().slice(0, 300);
    const showroomAddress = (base.showroomAddress || '').trim().slice(0, 300);
    const legalName = (resolvedLegal.legalName || base.legalName || '').trim().slice(0, 140);
    const legalAddress = (resolvedLegal.legalAddress || base.legalAddress || '').trim().slice(0, 300);
    return {
      ...base,
      slug: cleanedSlug,
      title: (base.title || sourceSettings.name || 'Garage').trim(),
      city: (base.city || sourceSettings.city || '').trim(),
      postalCode: (base.postalCode || sourceSettings.postalCode || '').trim(),
      phone: (base.phone || sourceSettings.phone || '').trim(),
      whatsapp: (base.whatsapp || base.phone || sourceSettings.phone || '').trim(),
      email: (base.email || sourceSettings.email || '').trim(),
      accentColor: base.accentColor || sourceSettings.brandPrimaryColor || DEFAULT_BRAND_PRIMARY_COLOR,
      tagline: (base.tagline || '').trim().slice(0, 200),
      aboutText: (base.aboutText || '').trim().slice(0, 4000),
      bannerImageUrl: sanitizePublicBannerUrl(base.bannerImageUrl),
      streetAddress: (base.streetAddress || '').trim().slice(0, 240),
      showroomAddress,
      legalName,
      legalAddress,
      openingHours: normalizedOpeningHours,
      ...(normalizedWeeklySchedule ? { weeklySchedule: normalizedWeeklySchedule } : {}),
      siret: (base.siret || resolvedLegal.siret || '').trim().slice(0, 40),
      services: sanitizePublicGarageServices(base.services),
      repriseEnabled: base.repriseEnabled ?? true,
      repriseEmail: (base.repriseEmail || '').trim().slice(0, 160),
    };
  };

  const updateShowroomField = (patch: Partial<PublicShowroomSettings>) => {
    if (isEmployee) return;
    hasSettingsEditsRef.current = true;
    setShowroomFeedback(null);
    setSettings((prev) => {
      const base = resolveShowroomSettingsFromGarage(prev, targetGarageId);
      return {
        ...prev,
        publicShowroom: {
          ...base,
          ...patch,
        },
      };
    });
  };

  const handleBannerFileUpload = async (files: FileList | null) => {
    const file = files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    setIsUploadingBanner(true);
    setShowroomFeedback(null);
    try {
      const compressed = await compressImageFileToDataUrl(file);
      const safeBanner = sanitizePublicBannerUrl(compressed.dataUrl);
      if (!safeBanner) {
        setShowroomFeedback({
          type: 'error',
          text: L(
            'Image de bannière trop volumineuse (max 500 Ko après compression).',
            'Изображение обложки слишком большое (макс. 500 КБ после сжатия).',
            'Նկարի չափը չափազանց մեծ է։',
            'ბანერის სურათი ძალიან დიდია.'
          ),
        });
        return;
      }
      updateShowroomField({ bannerImageUrl: safeBanner });
    } catch {
      setShowroomFeedback({
        type: 'error',
        text: L(
          'Impossible de charger l’image de couverture.',
          'Не удалось обработать изображение обложки.',
          'Չհաջողվեց բեռնել նկարը։',
          'სურათის ჩატვირთვა ვერ მოხერხდა.'
        ),
      });
    } finally {
      setIsUploadingBanner(false);
      if (bannerUploadInputRef.current) {
        bannerUploadInputRef.current.value = '';
      }
    }
  };

  const handleCheckSlugAvailability = async (slugToCheck?: string) => {
    const candidate = slugifyGarageSlug(slugToCheck ?? currentShowroom.slug);
    if (!isValidPublicSlug(candidate)) {
      setSlugCheckStatus({ state: 'invalid', checkedSlug: candidate });
      return false;
    }
    setSlugCheckStatus({ state: 'checking', checkedSlug: candidate });
    const res = await checkPublicSlugAvailability(candidate, targetGarageId, resolvedUserId);
    if (res.available) {
      setSlugCheckStatus({ state: 'available', checkedSlug: res.normalizedSlug });
      return true;
    }
    setSlugCheckStatus({
      state: res.reason === 'invalid' ? 'invalid' : 'taken',
      checkedSlug: res.normalizedSlug,
    });
    return false;
  };

  const persistAndSyncShowroomSettings = async (overrideShowroom?: PublicShowroomSettings) => {
    if (isEmployee || isSavingRef.current || isSyncingShowroom) return;

    const normalizedShowroom = buildNormalizedShowroom(overrideShowroom ?? currentShowroom);
    const cleanedSlug = normalizedShowroom.slug;

    if (!isValidPublicSlug(cleanedSlug)) {
      setSlugCheckStatus({ state: 'invalid', checkedSlug: cleanedSlug });
      setSettingsExpanded(true);
      setShowroomFeedback({
        type: 'error',
        text: L(
          'Slug invalide (utilisez au moins 2 lettres/chiffres, ex. mon-garage-lyon).',
          'Некорректный URL-адрес (используйте минимум 2 латинских символа/цифры, например mon-garage-lyon).',
          'Անվավեր URL-հասցե (օգտագործեք առնվազն 2 լատինատառ կամ թվանշան)։',
          'არასწორი URL მისამართი (გამოიყენეთ მინიმუმ 2 ლათინური სიმბოლო/ციფრი).'
        ),
      });
      return;
    }

    const savedSnapshot = savedShowroomSnapshotRef.current;
    const slugChanged = cleanedSlug !== previousSavedSlugRef.current;
    const profileChanged =
      !savedSnapshot || slugChanged || !areShowroomSettingsEqual(normalizedShowroom, savedSnapshot);

    const existingCloudById = new Map<string, PublicVehicleListing>();
    for (const item of showroomListings) {
      const lid = getPublicListingId(item);
      if (lid) existingCloudById.set(lid, item);
    }
    const existingCloudIdSet = new Set(cloudListingIds);
    const authoritativeOwnerUid = (!isEmployee
      ? (auth.currentUser?.uid || resolvedUserId)
      : (resolvedUserId || auth.currentUser?.uid)) || '';

    const hasPendingOrErrorListings = (() => {
      if (Object.keys(showroomSyncErrors).length > 0 || isLoadingShowroomListings) {
        return true;
      }
      if (!auth.currentUser) {
        return false;
      }
      if (!hasVerifiedCloudListings) {
        return true;
      }
      if (!normalizedShowroom.enabled) {
        return existingCloudIdSet.size > 0;
      }
      const previewGarage = buildPublicGaragePayload({
        garageId: targetGarageId,
        ownerId: authoritativeOwnerUid,
        showroom: normalizedShowroom,
        logoUrl: settings.logoDataUrl || '',
      });
      for (const v of vehicles) {
        if (v.garageId && v.garageId !== targetGarageId) continue;
        if (v.publishedToPublic && v.status !== 'sold') {
          if (!existingCloudIdSet.has(v.id)) return true;
          const existing = existingCloudById.get(v.id);
          if (!existing) return true;
          const candidate = buildPublicListingPayload({
            vehicle: v,
            garage: {
              ...previewGarage,
              lat: existing.lat ?? previewGarage.lat,
              lng: existing.lng ?? previewGarage.lng,
            },
          });
          if (!arePublicListingsEqualForSync(candidate, existing)) {
            return true;
          }
        } else if (existingCloudIdSet.has(v.id)) {
          return true;
        }
      }
      return false;
    })();

    // Fast 0ms path: nothing changed and all listings are already synced cleanly
    if (!profileChanged && !hasPendingOrErrorListings) {
      hasSettingsEditsRef.current = false;
      setSlugCheckStatus({ state: 'available', checkedSlug: cleanedSlug });
      setShowroomFeedback({
        type: 'success',
        text: L(
          'Paramètres à jour (aucune modification).',
          'Настройки актуальны (изменений нет).',
          'Կարգավորումները թարմ են (փոփոխություն չկա)։',
          'პარამეტრები აქტუალურია (ცვლილებები არ არის).'
        ),
      });
      return;
    }

    isSavingRef.current = true;
    setIsSyncingShowroom(true);

    let nextSettingsToCommit: GarageSettings | null = null;
    let nextSlugStatusToCommit: {
      state: 'idle' | 'checking' | 'available' | 'taken' | 'invalid';
      checkedSlug: string;
    } | null = null;
    let shouldExpandSettings = false;
    let nextSyncErrorsToCommit: Record<string, string> | null = null;
    let nextListingsToCommit: GaragePublicListingsFetchResult | null = null;
    let nextFeedbackToCommit: { type: 'success' | 'error'; text: string } | null = null;
    let nextSavedSlugToCommit: string | null = null;
    let nextSavedShowroomToCommit: PublicShowroomSettings | null = null;

    try {
      // Only check slug availability when slug changed or was not previously saved
      if (slugChanged || !savedSnapshot) {
        const slugCheck = await checkPublicSlugAvailability(
          cleanedSlug,
          targetGarageId,
          authoritativeOwnerUid
        );
        if (!slugCheck.available) {
          nextSlugStatusToCommit = {
            state: slugCheck.reason === 'invalid' ? 'invalid' : 'taken',
            checkedSlug: slugCheck.normalizedSlug,
          };
          shouldExpandSettings = true;
          nextFeedbackToCommit = {
            type: 'error',
            text: L(
              'Ce lien de vitrine est déjà utilisé par un autre garage. Choisissez un autre slug.',
              'Этот адрес витрины уже занят другим гаражом. Выберите другой адрес.',
              'Այս հղումն արդեն զբաղված է այլ ավտոսրահի կողմից։',
              'ეს მისამართი უკვე დაკავებულია სხვა გარაჟის მიერ.'
            ),
          };
          return;
        }
      }

      nextSlugStatusToCommit = { state: 'available', checkedSlug: cleanedSlug };
      const nextSettings: GarageSettings = {
        ...settings,
        garageId: targetGarageId,
        publicShowroom: normalizedShowroom,
      };

      const syncParams = {
        vehicles,
        settings: nextSettings,
        ownerId: authoritativeOwnerUid,
        garageId: targetGarageId,
        previousSlug: previousSavedSlugRef.current,
        silentLocalEvents: true,
        skipProfileWrite: !profileChanged,
        skipUnchanged: true,
        knownCloudListings: showroomListings,
        knownCloudListingIds: cloudListingIds,
        hasVerifiedCloudListings,
        syncErrorVehicleIds: Object.keys(showroomSyncErrors),
      };

      // Run independent settings write & showroom/listings sync in parallel when profile changed
      const [, syncResult] = await Promise.all([
        profileChanged ? saveGarageSettings(nextSettings, userId, targetGarageId) : Promise.resolve(),
        syncAllGaragePublicListings(syncParams),
      ]);

      // Construct updated listings state in memory when cloud state was already verified (0 extra getDocs)
      const listingsResult: GaragePublicListingsFetchResult = hasVerifiedCloudListings
        ? (() => {
            const nextCloudIdSet = new Set(cloudListingIds);
            for (const id of syncResult.syncedVehicleIds) {
              nextCloudIdSet.add(id);
            }
            for (const id of syncResult.removedVehicleIds) {
              nextCloudIdSet.delete(id);
            }
            for (const id of syncResult.failedVehicleIds) {
              nextCloudIdSet.delete(id);
            }

            const mergedMap = new Map<string, PublicVehicleListing>();
            for (const item of showroomListings) {
              const lid = getPublicListingId(item);
              if (lid) mergedMap.set(lid, item);
            }
            for (const id of syncResult.removedVehicleIds) {
              mergedMap.delete(id);
            }
            for (const [id, listing] of Object.entries(syncResult.updatedListingsById)) {
              mergedMap.set(id, listing);
            }
            const sorted = Array.from(mergedMap.values()).sort(
              (a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
            );
            return {
              listings: sorted,
              cloudIds: Array.from(nextCloudIdSet),
              cloudCheckSucceeded: true,
            };
          })()
        : await fetchAllGaragePublicListingsWithSyncState(targetGarageId, cleanedSlug);

      nextSettingsToCommit = nextSettings;
      if (syncResult.profileSynced) {
        nextSavedSlugToCommit = cleanedSlug;
        nextSavedShowroomToCommit = normalizedShowroom;
      }
      nextSyncErrorsToCommit = syncResult.errorsByVehicleId;
      nextListingsToCommit = listingsResult;

      if (!syncResult.profileSynced || syncResult.failedCount > 0) {
        const firstListingError = Object.values(syncResult.errorsByVehicleId)[0];
        const baseErrorMsg =
          syncResult.profileError ||
          L(
            `Vitrine enregistrée (/v/${cleanedSlug}), mais ${syncResult.failedCount} annonce(s) n'ont pas pu être synchronisées (${syncResult.syncedCount} OK).`,
            `Витрина сохранена (/v/${cleanedSlug}), но ${syncResult.failedCount} авто не удалось синхронизировать с базой (успешно: ${syncResult.syncedCount}).`,
            `Ցուցափեղկը պահպանված է (/v/${cleanedSlug}), բայց ${syncResult.failedCount} հայտարարություն չհաջողվեց համաժամեցնել։`,
            `ვიტრინა შენახულია (/v/${cleanedSlug}), მაგრამ ${syncResult.failedCount} განცხადების სინქრონიზაცია ვერ მოხერხდა.`
          );
        nextFeedbackToCommit = {
          type: 'error',
          text:
            !syncResult.profileError && firstListingError
              ? `${baseErrorMsg} (${firstListingError})`
              : baseErrorMsg,
        };
      } else {
        nextFeedbackToCommit = {
          type: 'success',
          text: normalizedShowroom.enabled
            ? L(
                `Site vitrine actif (/v/${cleanedSlug}) · ${syncResult.syncedCount} annonce(s) synchronisée(s).`,
                `Сайт-витрина включён (/v/${cleanedSlug}) · активных объявлений: ${syncResult.syncedCount}.`,
                `Ցուցափեղկ կայքը միացված է (/v/${cleanedSlug}) · ${syncResult.syncedCount} հայտարարություն։`,
                `ვიტრინა ჩართულია (/v/${cleanedSlug}) · ${syncResult.syncedCount} განცხადება.`
              )
            : L(
                'Site vitrine désactivé et annonces retirées du catalogue public.',
                'Сайт-витрина выключен, объявления сняты с публичного доступа.',
                'Ցուցափեղկ կայքը անջատված է, հայտարարությունները հանված են։',
                'ვიტრინა გამორთულია და განცხადებები მოხსნილია.'
              ),
        };
      }
    } catch (err) {
      nextFeedbackToCommit = {
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : L('Erreur de synchronisation.', 'Ошибка синхронизации.', 'Համաժամեցման սխալ։', 'სინქრონიზაციის შეცდომა.'),
      };
    } finally {
      if (nextSavedSlugToCommit !== null) {
        previousSavedSlugRef.current = nextSavedSlugToCommit;
      }
      if (nextSavedShowroomToCommit) {
        savedShowroomSnapshotRef.current = nextSavedShowroomToCommit;
      }
      if (nextSettingsToCommit) {
        hasSettingsEditsRef.current = false;
        setSettings(nextSettingsToCommit);
        onSettingsSaved?.(nextSettingsToCommit);
      }
      if (nextSlugStatusToCommit) {
        setSlugCheckStatus(nextSlugStatusToCommit);
      }
      if (shouldExpandSettings) {
        setSettingsExpanded(true);
      }
      if (nextSyncErrorsToCommit !== null) {
        setShowroomSyncErrors(nextSyncErrorsToCommit);
      }
      if (nextListingsToCommit) {
        showroomListingsRef.current = nextListingsToCommit.listings;
        setShowroomListings(nextListingsToCommit.listings);
        setCloudListingIds(nextListingsToCommit.cloudIds);
        setHasVerifiedCloudListings(nextListingsToCommit.cloudCheckSucceeded);
      }
      if (nextFeedbackToCommit) {
        setShowroomFeedback(nextFeedbackToCommit);
      }
      isSavingRef.current = false;
      setIsSyncingShowroom(false);
    }
  };

  // Merge cloud/local listings with any local vehicles flagged publishedToPublic
  const mergedShowroomRows: PublicVehicleListing[] = useMemo(() => {
    const seenIds = new Set<string>();
    const rows: PublicVehicleListing[] = [];

    for (const item of showroomListings) {
      const lid = getPublicListingId(item);
      if (lid && !seenIds.has(lid)) {
        seenIds.add(lid);
        rows.push(item);
      }
    }

    const fallbackProfile = buildPublicGaragePayload({
      garageId: targetGarageId,
      ownerId: resolvedUserId || auth.currentUser?.uid || 'garage_pro_dealer',
      showroom: currentShowroom,
      logoUrl: settings.logoDataUrl || '',
    });

    for (const v of vehicles) {
      if (v.garageId && v.garageId !== targetGarageId) continue;
      if (!v.publishedToPublic || v.status === 'sold') continue;
      if (seenIds.has(v.id)) continue;
      seenIds.add(v.id);
      rows.push(
        buildPublicListingPayload({
          vehicle: v,
          garage: fallbackProfile,
        })
      );
    }

    return rows;
  }, [showroomListings, targetGarageId, resolvedUserId, currentShowroom, settings.logoDataUrl, vehicles]);

  const eligibleGarageVehicles = useMemo(
    () => getEligibleGarageVehiclesForShowroom(vehicles, targetGarageId, mergedShowroomRows),
    [vehicles, targetGarageId, mergedShowroomRows]
  );

  const filteredEligibleVehicles = useMemo(() => {
    const query = garagePickerSearch.trim().toLowerCase();
    if (!query) return eligibleGarageVehicles;
    return eligibleGarageVehicles.filter((v) =>
      `${v.make} ${v.model} ${v.commercialDesignation || ''} ${v.registrationNumber || ''} ${v.year}`
        .toLowerCase()
        .includes(query)
    );
  }, [eligibleGarageVehicles, garagePickerSearch]);

  // Garage Picker Modal Handlers
  const openGaragePicker = () => {
    setGaragePickerSearch('');
    setSelectedGarageVehicle(null);
    setGaragePublishError(null);
    setIsGaragePickerOpen(true);
  };

  const handleSelectGarageVehicleForPublish = (v: Vehicle) => {
    setSelectedGarageVehicle(v);
    setGaragePublishError(null);
    setGaragePublishForm({
      sellingPrice: v.targetSalePrice ? String(v.targetSalePrice) : '',
      versionConstructeur: v.versionConstructeur || v.commercialDesignation || '',
      finitionConstructeur: v.finitionConstructeur || v.trim || '',
      firstRegistrationDate: v.firstRegistrationDate || '',
      bodyType: mapVehicleBodyTypeToPublic(v.bodyType),
      doors: v.doors ? String(v.doors) : '',
      seats: v.seats ? String(v.seats) : '',
      fiscalPowerCv: v.fiscalPowerCv ? String(v.fiscalPowerCv) : '',
      powerHp: v.powerHp ? String(v.powerHp) : '',
      critAir: v.critAir !== undefined && v.critAir !== null ? String(v.critAir) : '',
      color: v.exteriorColor || v.color || '',
      paintType: v.paintType || '',
      interiorColor: v.interiorColor || '',
      seatMaterial: v.seatMaterial || '',
      vehicleCondition: v.vehicleCondition || '',
      completedRepairs: Array.isArray(v.completedRepairs) ? [...v.completedRepairs] : [],
      equipments: Array.isArray(v.equipments) ? [...v.equipments] : [],
      warrantyMonths: v.warrantyMonths ? String(v.warrantyMonths) : '',
      description: v.publicDescription || '',
    });
  };

  const handleConfirmPublishFromGarage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGarageVehicle || isPublishingFromGarage) return;
    setGaragePublishError(null);
    isSavingRef.current = true;
    setIsPublishingFromGarage(true);

    try {
      const normalizedShowroom = buildNormalizedShowroom(currentShowroom);
      if (!isValidPublicSlug(normalizedShowroom.slug)) {
        setGaragePublishError(
          L(
            'Veuillez d’abord définir un slug valide dans les paramètres du site (ex. mon-garage).',
            'Сначала задайте корректный URL-адрес сайта в настройках витрины (например mon-garage).',
            'Նախ սահմանեք կայքի հասցեն կարգավորումներում։',
            'ჯერ მიუთითეთ საიტის მისამართი პარამეტრებში.'
          )
        );
        return;
      }

      const parsedPrice = Number(garagePublishForm.sellingPrice);
      const parsedPower = sanitizeBoundedInt(garagePublishForm.powerHp, 1, 5000);
      const parsedFiscal = sanitizeBoundedInt(garagePublishForm.fiscalPowerCv, 1, 200);
      const parsedDoors = sanitizeBoundedInt(garagePublishForm.doors, 2, 9);
      const parsedSeats = sanitizeBoundedInt(garagePublishForm.seats, 1, 15);
      const parsedWarranty = sanitizeBoundedInt(garagePublishForm.warrantyMonths, 1, 120);
      const trimmedVersion = garagePublishForm.versionConstructeur.trim();
      const trimmedFinition = garagePublishForm.finitionConstructeur.trim();
      const trimmedFirstReg = garagePublishForm.firstRegistrationDate.trim();
      const trimmedBodyType = garagePublishForm.bodyType.trim();
      const trimmedCritAir = garagePublishForm.critAir.trim();

      const updates: Partial<Vehicle> = {
        publishedToPublic: true,
        ...(garagePublishForm.sellingPrice.trim() !== '' &&
        Number.isFinite(parsedPrice) &&
        parsedPrice >= 0
          ? { targetSalePrice: parsedPrice }
          : {}),
        versionConstructeur: trimmedVersion,
        finitionConstructeur: trimmedFinition,
        ...(trimmedVersion ? { commercialDesignation: trimmedVersion } : {}),
        firstRegistrationDate: trimmedFirstReg,
        bodyType: trimmedBodyType,
        ...(parsedDoors !== undefined ? { doors: parsedDoors } : {}),
        ...(parsedSeats !== undefined ? { seats: parsedSeats } : {}),
        ...(parsedFiscal !== undefined ? { fiscalPowerCv: parsedFiscal } : {}),
        ...(parsedPower !== undefined ? { powerHp: parsedPower } : {}),
        critAir: trimmedCritAir,
        color: garagePublishForm.color.trim(),
        exteriorColor: garagePublishForm.color.trim(),
        paintType: garagePublishForm.paintType.trim(),
        interiorColor: garagePublishForm.interiorColor.trim(),
        seatMaterial: garagePublishForm.seatMaterial.trim(),
        vehicleCondition: garagePublishForm.vehicleCondition.trim(),
        completedRepairs: garagePublishForm.completedRepairs,
        equipments: garagePublishForm.equipments,
        ...(parsedWarranty !== undefined ? { warrantyMonths: parsedWarranty } : {}),
        publicDescription: garagePublishForm.description.trim(),
      };

      const shouldAutoEnableForOwner =
        !isEmployee && (!currentShowroom.enabled || currentShowroom.slug !== normalizedShowroom.slug);

      const effectiveShowroom: PublicShowroomSettings = {
        ...normalizedShowroom,
        enabled: !isEmployee ? true : normalizedShowroom.enabled,
      };
      const effectiveSettings: GarageSettings = {
        ...settings,
        garageId: targetGarageId,
        publicShowroom: effectiveShowroom,
      };

      if (shouldAutoEnableForOwner) {
        await saveGarageSettings(effectiveSettings, userId, targetGarageId);
        previousSavedSlugRef.current = effectiveShowroom.slug;
      }

      await updateVehicle(selectedGarageVehicle.id, updates);
      const updatedVehicle: Vehicle = {
        ...selectedGarageVehicle,
        ...updates,
        ...(parsedDoors === undefined ? { doors: undefined } : {}),
        ...(parsedSeats === undefined ? { seats: undefined } : {}),
        ...(parsedFiscal === undefined ? { fiscalPowerCv: undefined } : {}),
        ...(parsedPower === undefined ? { powerHp: undefined } : {}),
        ...(parsedWarranty === undefined ? { warrantyMonths: undefined } : {}),
      };

      await syncVehicleToPublicListing({
        vehicle: updatedVehicle,
        settings: effectiveSettings,
        ownerId: !isEmployee
          ? (auth.currentUser?.uid || selectedGarageVehicle.userId || resolvedUserId)
          : (selectedGarageVehicle.userId || resolvedUserId || auth.currentUser?.uid),
        garageId: targetGarageId,
      });

      await loadShowroomListings(effectiveShowroom.slug, { silent: true });
      if (shouldAutoEnableForOwner) {
        hasSettingsEditsRef.current = false;
        savedShowroomSnapshotRef.current = effectiveShowroom;
        setSettings(effectiveSettings);
        onSettingsSaved?.(effectiveSettings);
      }
      setShowroomSyncErrors((prev) => {
        const next = { ...prev };
        delete next[selectedGarageVehicle.id];
        return next;
      });
      setIsGaragePickerOpen(false);
      setSelectedGarageVehicle(null);
      setShowroomFeedback({
        type: 'success',
        text: effectiveShowroom.enabled
          ? L(
              `${updatedVehicle.make} ${updatedVehicle.model} publié sur /v/${effectiveShowroom.slug}.`,
              `${updatedVehicle.make} ${updatedVehicle.model} опубликован на /v/${effectiveShowroom.slug}.`,
              `${updatedVehicle.make} ${updatedVehicle.model}-ը հրապարակվեց /v/${effectiveShowroom.slug} էջում։`,
              `${updatedVehicle.make} ${updatedVehicle.model} გამოქვეყნდა /v/${effectiveShowroom.slug}-ზე.`
            )
          : L(
              `${updatedVehicle.make} ${updatedVehicle.model} ajouté aux annonces (activez la vitrine pour ouvrir l'accès public).`,
              `${updatedVehicle.make} ${updatedVehicle.model} добавлен к объявлениям (включите витрину, чтобы открыть доступ покупателям).`,
              `${updatedVehicle.make} ${updatedVehicle.model}-ը ավելացվեց (միացրեք կայքը)։`,
              `${updatedVehicle.make} ${updatedVehicle.model} დაემატა (ჩართეთ ვიტრინა).`
            ),
      });
    } catch (err) {
      setGaragePublishError(
        err instanceof Error
          ? err.message
          : L(
              'Impossible de publier ce véhicule.',
              'Не удалось опубликовать автомобиль.',
              'Չհաջողվեց հրապարակել մեքենան։',
              'ავტომობილის გამოქვეყნება ვერ მოხერხდა.'
            )
      );
    } finally {
      isSavingRef.current = false;
      setIsPublishingFromGarage(false);
    }
  };

  // Standalone / Edit Listing Modal Handlers
  const openCreateStandaloneEditor = () => {
    setListingFormErrors({});
    setListingEditorError(null);
    setListingEditor({
      isOpen: true,
      mode: 'create_standalone',
      listingId: undefined,
      vehicleId: null,
      brand: '',
      model: '',
      commercialDesignation: '',
      versionConstructeur: '',
      finitionConstructeur: '',
      year: String(new Date().getFullYear()),
      firstRegistrationDate: '',
      mileage: '',
      fuelType: '',
      transmission: '',
      bodyType: '',
      doors: '',
      seats: '',
      fiscalPowerCv: '',
      powerHp: '',
      critAir: '',
      color: '',
      paintType: '',
      interiorColor: '',
      seatMaterial: '',
      vehicleCondition: '',
      completedRepairs: [],
      equipments: [],
      warrantyMonths: '',
      sellingPrice: '',
      description: '',
      photos: [],
      showInGlobalMarketplace: currentShowroom.showInGlobalMarketplace,
    });
  };

  const openEditListingEditor = (item: PublicVehicleListing) => {
    const isStandalone = item.source === 'standalone' || item.vehicleId === null;
    const id = getPublicListingId(item);
    setListingFormErrors({});
    setListingEditorError(null);
    setListingEditor({
      isOpen: true,
      mode: isStandalone ? 'edit_standalone' : 'edit_inventory',
      listingId: id,
      vehicleId: item.vehicleId,
      brand: item.brand || '',
      model: item.model || '',
      commercialDesignation: item.commercialDesignation || '',
      versionConstructeur: item.versionConstructeur || item.commercialDesignation || '',
      finitionConstructeur: item.finitionConstructeur || '',
      year: String(item.year || new Date().getFullYear()),
      firstRegistrationDate: item.firstRegistrationDate || '',
      mileage: String(item.mileage ?? ''),
      fuelType: item.fuelType || '',
      transmission: item.transmission || '',
      bodyType: item.bodyType || '',
      doors: item.doors ? String(item.doors) : '',
      seats: item.seats ? String(item.seats) : '',
      fiscalPowerCv: item.fiscalPowerCv ? String(item.fiscalPowerCv) : '',
      powerHp: item.powerHp ? String(item.powerHp) : '',
      critAir: item.critAir !== undefined && item.critAir !== null ? String(item.critAir) : '',
      color: item.exteriorColor || item.color || '',
      paintType: item.paintType || '',
      interiorColor: item.interiorColor || '',
      seatMaterial: item.seatMaterial || '',
      vehicleCondition: item.vehicleCondition || '',
      completedRepairs: Array.isArray(item.completedRepairs) ? [...item.completedRepairs] : [],
      equipments: Array.isArray(item.equipments) ? [...item.equipments] : [],
      warrantyMonths: item.warrantyMonths ? String(item.warrantyMonths) : '',
      sellingPrice: String(item.sellingPrice ?? ''),
      description: item.description || '',
      photos: Array.isArray(item.photos) ? [...item.photos] : [],
      showInGlobalMarketplace:
        item.showInGlobalMarketplace ?? currentShowroom.showInGlobalMarketplace,
    });
  };

  const handleListingPhotoFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsUploadingListingPhotos(true);
    setListingEditorError(null);
    try {
      const nextPhotos: string[] = [...listingEditor.photos];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) continue;
        if (nextPhotos.length >= 12) break;
        const compressed = await compressImageFileToDataUrl(file);
        if (compressed.dataUrl) {
          nextPhotos.push(compressed.dataUrl);
        }
      }
      const sanitized = sanitizePublicPhotos(nextPhotos);
      if (sanitized.length < nextPhotos.length) {
        setListingEditorError(
          L(
            'Limite de taille/nombre atteinte (max 12 photos optimisées).',
            'Достигнут лимит размера или количества фото (макс. 12 сжатых фото).',
            'Ֆոտոների չափի կամ քանակի սահմանաչափը լրացել է։',
            'ფოტოების ზომის ან რაოდენობის ლიმიტი ამოიწურა.'
          )
        );
      }
      setListingEditor((prev) => ({ ...prev, photos: sanitized }));
    } catch {
      setListingEditorError(
        L(
          'Impossible de traiter une ou plusieurs photos.',
          'Не удалось обработать одно или несколько изображений.',
          'Չհաջողվեց մշակել նկարը։',
          'სურათის დამუშავება ვერ მოხერხდა.'
        )
      );
    } finally {
      setIsUploadingListingPhotos(false);
      if (listingPhotoInputRef.current) {
        listingPhotoInputRef.current.value = '';
      }
    }
  };

  const handleSaveListingEditor = async () => {
    if (isSavingListing) return;
    const resolvedCommercial =
      listingEditor.versionConstructeur.trim() || listingEditor.commercialDesignation.trim();
    const inputPayload = {
      brand: listingEditor.brand,
      model: listingEditor.model,
      commercialDesignation: resolvedCommercial,
      versionConstructeur: listingEditor.versionConstructeur,
      finitionConstructeur: listingEditor.finitionConstructeur,
      year: listingEditor.year,
      firstRegistrationDate: listingEditor.firstRegistrationDate,
      mileage: listingEditor.mileage,
      fuelType: listingEditor.fuelType,
      transmission: listingEditor.transmission,
      bodyType: listingEditor.bodyType,
      doors: listingEditor.doors,
      seats: listingEditor.seats,
      fiscalPowerCv: listingEditor.fiscalPowerCv,
      powerHp: listingEditor.powerHp,
      critAir: listingEditor.critAir,
      color: listingEditor.color,
      exteriorColor: listingEditor.color,
      paintType: listingEditor.paintType,
      interiorColor: listingEditor.interiorColor,
      seatMaterial: listingEditor.seatMaterial,
      vehicleCondition: listingEditor.vehicleCondition,
      completedRepairs: listingEditor.completedRepairs,
      equipments: listingEditor.equipments,
      warrantyMonths: listingEditor.warrantyMonths,
      sellingPrice: listingEditor.sellingPrice,
      description: listingEditor.description,
      photos: listingEditor.photos,
      showInGlobalMarketplace: listingEditor.showInGlobalMarketplace,
    };
    const errs = validateStandaloneListingInput(inputPayload);
    setListingFormErrors(errs);
    setListingEditorError(null);
    if (Object.keys(errs).length > 0) return;

    isSavingRef.current = true;
    setIsSavingListing(true);
    try {
      const normalizedShowroom = buildNormalizedShowroom(currentShowroom);
      const cleanedSlug = normalizedShowroom.slug;
      if (!isValidPublicSlug(cleanedSlug)) {
        setListingEditorError(
          L(
            'Veuillez d’abord définir un slug valide pour votre site vitrine (ex. mon-garage).',
            'Сначала задайте корректный URL-адрес витрины (slug, например mon-garage).',
            'Նախ սահմանեք ցուցափեղկի հասցեն (slug)։',
            'ჯერ მიუთითეთ ვიტრინის მისამართი (slug).'
          )
        );
        return;
      }

      const effectiveShowroom: PublicShowroomSettings = {
        ...normalizedShowroom,
        enabled: !isEmployee ? true : normalizedShowroom.enabled,
      };
      const nextSettings: GarageSettings = {
        ...settings,
        garageId: targetGarageId,
        publicShowroom: effectiveShowroom,
      };

      const shouldSaveEnabledSettings =
        !isEmployee && (!currentShowroom.enabled || currentShowroom.slug !== cleanedSlug);
      if (shouldSaveEnabledSettings) {
        await saveGarageSettings(nextSettings, userId, targetGarageId);
        previousSavedSlugRef.current = cleanedSlug;
      }

      let clearedErrorId = '';
      if (listingEditor.mode === 'edit_inventory' && listingEditor.vehicleId) {
        const parsedDoors = sanitizeBoundedInt(listingEditor.doors, 2, 9);
        const parsedSeats = sanitizeBoundedInt(listingEditor.seats, 1, 15);
        const parsedFiscal = sanitizeBoundedInt(listingEditor.fiscalPowerCv, 1, 200);
        const parsedPower = sanitizeBoundedInt(listingEditor.powerHp, 1, 5000);
        const parsedWarranty = sanitizeBoundedInt(listingEditor.warrantyMonths, 1, 120);

        const vehiclePatch: Partial<Vehicle> = {
          make: listingEditor.brand.trim(),
          model: listingEditor.model.trim(),
          commercialDesignation: resolvedCommercial,
          versionConstructeur: listingEditor.versionConstructeur.trim(),
          finitionConstructeur: listingEditor.finitionConstructeur.trim(),
          year: Number(listingEditor.year),
          firstRegistrationDate: listingEditor.firstRegistrationDate.trim(),
          mileage: Number(listingEditor.mileage),
          fuelType: listingEditor.fuelType.trim(),
          gearbox: listingEditor.transmission.trim(),
          bodyType: listingEditor.bodyType.trim(),
          ...(parsedDoors !== undefined ? { doors: parsedDoors } : {}),
          ...(parsedSeats !== undefined ? { seats: parsedSeats } : {}),
          ...(parsedFiscal !== undefined ? { fiscalPowerCv: parsedFiscal } : {}),
          ...(parsedPower !== undefined ? { powerHp: parsedPower } : {}),
          critAir: listingEditor.critAir.trim(),
          color: listingEditor.color.trim(),
          exteriorColor: listingEditor.color.trim(),
          paintType: listingEditor.paintType.trim(),
          interiorColor: listingEditor.interiorColor.trim(),
          seatMaterial: listingEditor.seatMaterial.trim(),
          vehicleCondition: listingEditor.vehicleCondition.trim(),
          completedRepairs: listingEditor.completedRepairs,
          equipments: listingEditor.equipments,
          ...(parsedWarranty !== undefined ? { warrantyMonths: parsedWarranty } : {}),
          targetSalePrice: Number(listingEditor.sellingPrice),
          publicDescription: listingEditor.description.trim(),
          photos: sanitizePublicPhotos(listingEditor.photos),
          publishedToPublic: true,
        };
        await updateVehicle(listingEditor.vehicleId, vehiclePatch);
        const existingVeh = vehicles.find((v) => v.id === listingEditor.vehicleId);
        if (existingVeh) {
          const syncedVehicle: Vehicle = {
            ...existingVeh,
            ...vehiclePatch,
            ...(parsedDoors === undefined ? { doors: undefined } : {}),
            ...(parsedSeats === undefined ? { seats: undefined } : {}),
            ...(parsedFiscal === undefined ? { fiscalPowerCv: undefined } : {}),
            ...(parsedPower === undefined ? { powerHp: undefined } : {}),
            ...(parsedWarranty === undefined ? { warrantyMonths: undefined } : {}),
          };
          await syncVehicleToPublicListing({
            vehicle: syncedVehicle,
            settings: nextSettings,
            ownerId: !isEmployee
              ? (auth.currentUser?.uid || existingVeh.userId || resolvedUserId)
              : (existingVeh.userId || resolvedUserId || auth.currentUser?.uid),
            garageId: targetGarageId,
          });
        }
        clearedErrorId = listingEditor.vehicleId;
      } else {
        const savedStandalone = await saveStandalonePublicListing({
          garageId: targetGarageId,
          ownerId: !isEmployee
            ? (auth.currentUser?.uid || resolvedUserId)
            : (resolvedUserId || auth.currentUser?.uid),
          settings: nextSettings,
          listingId: listingEditor.mode === 'edit_standalone' ? listingEditor.listingId : undefined,
          input: inputPayload,
        });
        clearedErrorId = getPublicListingId(savedStandalone);
      }

      await loadShowroomListings(cleanedSlug, { silent: true });
      if (shouldSaveEnabledSettings) {
        hasSettingsEditsRef.current = false;
        savedShowroomSnapshotRef.current = effectiveShowroom;
        setSettings(nextSettings);
        onSettingsSaved?.(nextSettings);
      }
      if (clearedErrorId) {
        setShowroomSyncErrors((prev) => {
          const next = { ...prev };
          delete next[clearedErrorId];
          return next;
        });
      }
      setListingEditor((prev) => ({ ...prev, isOpen: false }));
      setShowroomFeedback({
        type: 'success',
        text:
          listingEditor.mode === 'create_standalone'
            ? L(
                'Annonce ajoutée à votre site vitrine (sans modification du stock interne).',
                'Отдельное объявление добавлено на сайт-витрину (без добавления на внутренний склад).',
                'Հայտարարությունը ավելացվեց կայքում։',
                'განცხადება დაემატა ვიტრინაზე.'
              )
            : L(
                'Annonce mise à jour sur le site vitrine.',
                'Объявление на сайте обновлено.',
                'Հայտարարությունը թարմացվեց։',
                'განცხადება განახლდა.'
              ),
      });
    } catch (err) {
      setListingEditorError(
        err instanceof Error
          ? err.message
          : L(
              'Erreur lors de l’enregistrement.',
              'Ошибка сохранения объявления.',
              'Պահպանման սխալ։',
              'შენახვის შეცდომა.'
            )
      );
    } finally {
      isSavingRef.current = false;
      setIsSavingListing(false);
    }
  };

  const handleRetrySyncListing = async (item: PublicVehicleListing) => {
    const id = getPublicListingId(item);
    if (!id || retryingListingId) return;
    isSavingRef.current = true;
    setRetryingListingId(id);
    try {
      const normalizedShowroom = buildNormalizedShowroom(currentShowroom);
      const effectiveSettings: GarageSettings = {
        ...settings,
        garageId: targetGarageId,
        publicShowroom: {
          ...normalizedShowroom,
          enabled: true,
        },
      };
      const isStandalone = item.source === 'standalone' || item.vehicleId === null;
      if (!isStandalone) {
        const matchedVeh = vehicles.find((v) => v.id === (item.vehicleId || id));
        if (matchedVeh) {
          await syncVehicleToPublicListing({
            vehicle: matchedVeh,
            settings: effectiveSettings,
            ownerId: !isEmployee
              ? (auth.currentUser?.uid || matchedVeh.userId || resolvedUserId)
              : (matchedVeh.userId || resolvedUserId || auth.currentUser?.uid),
            garageId: targetGarageId,
          });
        }
      } else {
        await saveStandalonePublicListing({
          garageId: targetGarageId,
          ownerId: !isEmployee
            ? (auth.currentUser?.uid || resolvedUserId)
            : (resolvedUserId || auth.currentUser?.uid),
          settings: effectiveSettings,
          listingId: id,
          input: {
            brand: item.brand,
            model: item.model,
            commercialDesignation: item.commercialDesignation,
            versionConstructeur: item.versionConstructeur,
            finitionConstructeur: item.finitionConstructeur,
            year: item.year,
            firstRegistrationDate: item.firstRegistrationDate,
            mileage: item.mileage,
            fuelType: item.fuelType,
            transmission: item.transmission,
            bodyType: item.bodyType,
            doors: item.doors,
            seats: item.seats,
            fiscalPowerCv: item.fiscalPowerCv,
            powerHp: item.powerHp,
            critAir: item.critAir,
            color: item.color,
            warrantyMonths: item.warrantyMonths,
            sellingPrice: item.sellingPrice,
            description: item.description,
            photos: item.photos,
            showInGlobalMarketplace: item.showInGlobalMarketplace,
          },
        });
      }
      await loadShowroomListings(normalizedShowroom.slug, { silent: true });
      setShowroomSyncErrors((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    } catch (err) {
      setShowroomSyncErrors((prev) => ({
        ...prev,
        [id]: err instanceof Error ? err.message : 'Erreur de synchronisation',
      }));
    } finally {
      isSavingRef.current = false;
      setRetryingListingId(null);
    }
  };

  const handleDeleteShowroomListing = async (item: PublicVehicleListing) => {
    const id = getPublicListingId(item);
    if (!id) return;
    isSavingRef.current = true;
    try {
      const isStandalone = item.source === 'standalone' || item.vehicleId === null;
      if (isStandalone) {
        await deleteStandalonePublicListing(id);
      } else if (item.vehicleId) {
        await updateVehicle(item.vehicleId, { publishedToPublic: false });
        await removePublicListing(id);
      }
      await loadShowroomListings(undefined, { silent: true });
      setConfirmDeleteListingId(null);
    } finally {
      isSavingRef.current = false;
    }
  };

  const handleSaveRepriseOfferPrice = async (req: RepriseRequest) => {
    const raw = (offerPriceDrafts[req.id] ?? '').trim();
    const parsed = raw === '' ? null : Number(raw);
    if (raw !== '' && (!Number.isFinite(parsed) || (parsed as number) < 0)) {
      return;
    }
    const nextOfferedPrice = parsed === null ? undefined : Math.round(parsed);
    setRepriseRequests((prev) =>
      prev.map((item) => {
        if (item.id !== req.id) return item;
        const copy: RepriseRequest = { ...item };
        if (nextOfferedPrice === undefined) {
          delete copy.offeredPrice;
        } else {
          copy.offeredPrice = nextOfferedPrice;
        }
        return copy;
      })
    );
    setSavingRepriseId(req.id);
    try {
      await updateRepriseRequest(req.id, {
        offeredPrice: parsed === null ? null : Math.round(parsed),
      });
    } finally {
      setSavingRepriseId(null);
    }
  };

  const handleUpdateRepriseStatus = async (req: RepriseRequest, nextStatus: RepriseRequestStatus) => {
    setRepriseRequests((prev) =>
      prev.map((item) => (item.id === req.id ? { ...item, status: nextStatus } : item))
    );
    setSavingRepriseId(req.id);
    try {
      await updateRepriseRequest(req.id, { status: nextStatus });
    } finally {
      setSavingRepriseId(null);
    }
  };

  const handleSaveRepriseInternalNote = async (req: RepriseRequest) => {
    const raw = (internalNoteDrafts[req.id] ?? '').trim().slice(0, 2000);
    setRepriseRequests((prev) =>
      prev.map((item) => {
        if (item.id !== req.id) return item;
        const copy: RepriseRequest = { ...item };
        if (raw) {
          copy.internalNote = raw;
        } else {
          delete copy.internalNote;
        }
        return copy;
      })
    );
    setSavingRepriseId(req.id);
    try {
      await updateRepriseRequest(req.id, {
        internalNote: raw || null,
      });
    } finally {
      setSavingRepriseId(null);
    }
  };

  const handleDeleteReprise = async (requestId: string) => {
    setSavingRepriseId(requestId);
    try {
      await deleteRepriseRequest(requestId);
      setRepriseRequests((prev) => prev.filter((item) => item.id !== requestId));
      setConfirmDeleteRepriseId(null);
    } finally {
      setSavingRepriseId(null);
    }
  };

  const getRepriseStatusLabel = (status: RepriseRequestStatus): string => {
    switch (status) {
      case 'new':
        return L('Nouvelle', 'Новая', 'Նոր', 'ახალი');
      case 'waiting_call':
        return L('À appeler', 'Ждёт звонка', 'Սպասում է զանգի', 'ელოდება ზარს');
      case 'contacted':
        return L('Contacté', 'Связались', 'Կապ հաստատված է', 'დაკავშირებულია');
      case 'thinking':
        return L('Réfléchit', 'Думает', 'Մտածում է', 'ფიქრობს');
      case 'bought':
      case 'accepted':
        return L('Rachetée', 'Выкуплена', 'Գնված է', 'გამოსყიდულია');
      case 'not_interested':
        return L('Pas intéressé', 'Не интересно', 'Հետաքրքիր չէ', 'არ არის საინტერեսო');
      case 'client_refused':
        return L('Refus client', 'Отказ клиента', 'Հաճախորդի մերժում', 'კლიენტის უარი');
      case 'quoted':
        return L('Offre envoyée', 'Цена отправлена', 'Գինն ուղարկված է', 'ფასი გაგზავნილია');
      case 'rejected':
        return L('Refusée', 'Отказ', 'Մերժված է', 'უარი');
      default:
        return status;
    }
  };

  const getRepriseStatusBadgeClass = (status: RepriseRequestStatus): string => {
    switch (status) {
      case 'new':
        return 'bg-[var(--warning)]/15 text-[var(--warning)] border-[var(--warning)]/35';
      case 'waiting_call':
        return 'bg-[var(--warning)]/15 text-[var(--warning)] border-[var(--warning)]/35';
      case 'contacted':
        return 'bg-[var(--ag-info-color)]/15 text-[var(--ag-info-color)] border-[var(--ag-info-color)]/35';
      case 'thinking':
        return 'bg-[var(--primary)]/15 text-[var(--primary)] border-[var(--primary)]/35';
      case 'bought':
      case 'accepted':
        return 'bg-[var(--ag-profit-color)]/15 text-[var(--ag-profit-color)] border-[var(--ag-profit-color)]/35';
      case 'not_interested':
        return 'bg-[var(--surface-muted)] text-[var(--muted-foreground)] border-[var(--border)]';
      case 'client_refused':
      case 'rejected':
        return 'bg-[var(--ag-expense-color)]/15 text-[var(--ag-expense-color)] border-[var(--ag-expense-color)]/35';
      case 'quoted':
        return 'bg-[var(--ag-info-color)]/15 text-[var(--ag-info-color)] border-[var(--ag-info-color)]/35';
      default:
        return 'bg-[var(--surface-muted)] text-[var(--muted-foreground)] border-[var(--border)]';
    }
  };

  const unprocessedRepriseCount = useMemo(
    () => countUnprocessedRepriseRequests(repriseRequests),
    [repriseRequests]
  );

  const normalizedDisplaySlug = slugifyGarageSlug(currentShowroom.slug);
  const isShowroomLive = currentShowroom.enabled && isValidPublicSlug(normalizedDisplaySlug);
  const cloudIdSet = new Set(cloudListingIds);

  const labelClass = 'block text-xs font-semibold text-[var(--secondary-foreground)] mb-1';
  const inputClass =
    'w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-xl text-sm text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]';

  return (
    <div data-testid="showroom-manager-view" className="space-y-4 pb-8">
      {/* Top Site Status Panel */}
      <div
        data-testid="showroom-status-panel"
        className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--ag-profit-color)]/15 border border-[var(--ag-profit-color)]/30 text-[var(--ag-profit-color)] flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold text-[var(--foreground)]">
                  {L('Site Vitrine', 'Сайт-витрина', 'Ցուցափեղկ կայք', 'ვიტრინა საიტი')}
                </h1>
                <span
                  data-testid="showroom-live-status-badge"
                  className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
                    isShowroomLive
                      ? 'bg-[var(--ag-profit-color)]/15 text-[var(--ag-profit-color)] border-[var(--ag-profit-color)]/30'
                      : 'bg-[var(--warning)]/10 text-[var(--warning)] border-[var(--warning)]/30'
                  }`}
                >
                  {isShowroomLive
                    ? L('En ligne', 'Сайт включён', 'Միացված է', 'ჩართულია')
                    : L('Désactivée', 'Сайт выключен', 'Անջատված է', 'გამორთულია')}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-[var(--muted-foreground)]">
                <span>
                  {L('Adresse :', 'Адрес сайта:', 'Հասցե՝', 'მისამართი:')}
                </span>
                <code
                  data-testid="showroom-slug-display"
                  className="px-2 py-0.5 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] font-mono text-[var(--foreground)]"
                >
                  /v/{normalizedDisplaySlug || 'mon-garage'}
                </code>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isEmployee && (
              <button
                type="button"
                role="switch"
                aria-checked={currentShowroom.enabled}
                data-testid="showroom-enabled-toggle"
                disabled={isSyncingShowroom}
                onClick={() => {
                  const nextEnabled = !currentShowroom.enabled;
                  updateShowroomField({ enabled: nextEnabled });
                  void persistAndSyncShowroomSettings({
                    ...currentShowroom,
                    enabled: nextEnabled,
                  });
                }}
                className={`h-9 px-3 rounded-[var(--ag-button-radius)] text-xs font-bold border inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-60 ${
                  currentShowroom.enabled
                    ? 'bg-[var(--primary)]/15 border-[var(--primary)]/40 text-[var(--primary)]'
                    : 'bg-[var(--background)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                }`}
              >
                <span
                  className={`w-7 h-4 rounded-full relative transition-colors ${
                    currentShowroom.enabled ? 'bg-[var(--primary)]' : 'bg-[var(--border)]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-transform ${
                      currentShowroom.enabled ? 'left-3.5' : 'left-0.5'
                    }`}
                  />
                </span>
                <span>
                  {currentShowroom.enabled
                    ? L('Vitrine active', 'Витрина включена', 'Կայքը միացված է', 'ჩართულია')
                    : L('Activer le site', 'Включить сайт', 'Միացնել կայքը', 'ჩართვა')}
                </span>
              </button>
            )}

            {isValidPublicSlug(normalizedDisplaySlug) && (
              <button
                type="button"
                data-testid="showroom-copylink-btn"
                onClick={() => {
                  const fullUrl =
                    typeof window !== 'undefined'
                      ? `${window.location.origin}/v/${normalizedDisplaySlug}`
                      : `/v/${normalizedDisplaySlug}`;
                  void navigator.clipboard?.writeText(fullUrl).catch(() => {});
                  setShowroomCopied(true);
                  window.setTimeout(() => setShowroomCopied(false), 2000);
                }}
                className="h-9 px-3 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>
                  {showroomCopied
                    ? L('Copié', 'Скопировано', 'Պատճենված է', 'დაკოპირდა')
                    : L('Copier le lien', 'Скопировать ссылку', 'Պատճենել հղումը', 'ბმულის კოպირება')}
                </span>
              </button>
            )}

            {onOpenPublicShowroom && isValidPublicSlug(normalizedDisplaySlug) && (
              <button
                type="button"
                data-testid="showroom-open-site-btn"
                onClick={() => onOpenPublicShowroom(normalizedDisplaySlug)}
                className="h-9 px-3.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{L('Ouvrir le site', 'Открыть сайт', 'Բացել կայքը', 'საიტის გახსნა')}</span>
              </button>
            )}

            {onOpenGlobalMarketplace && (
              <button
                type="button"
                data-testid="showroom-open-catalogue-btn"
                onClick={onOpenGlobalMarketplace}
                className="h-9 px-3 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--background)] border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-[var(--ag-profit-color)]" />
                <span>{L('Catalogue global', 'Общий каталог', 'Ընդհանուր կատալոգ', 'საერთო კატალոგი')}</span>
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Showroom Settings & Contacts */}
        <div className="border-t border-[var(--border)] pt-3">
          <button
            type="button"
            data-testid="showroom-settings-toggle-btn"
            aria-expanded={settingsExpanded}
            onClick={() => setSettingsExpanded((prev) => !prev)}
            className="w-full flex items-center justify-between gap-2 text-left text-xs font-bold text-[var(--foreground)] hover:text-[var(--primary)] transition cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-[var(--primary)]" />
              <span>
                {L(
                  'Paramètres du site, adresse URL et coordonnées publiques',
                  'Настройки сайта, URL-адрес и контакты для покупателей',
                  'Կայքի կարգավորումներ, հղում և կոնտակտներ',
                  'საიტის პარამეტრები, მისამართი და კონტակტები'
                )}
              </span>
            </span>
            {settingsExpanded ? (
              <ChevronUp className="w-4 h-4 text-[var(--muted-foreground)]" />
            ) : (
              <ChevronDown className="w-4 h-4 text-[var(--muted-foreground)]" />
            )}
          </button>

          {settingsExpanded && (
            <div
              data-testid="showroom-settings-panel"
              className="mt-4 space-y-4 pt-3 border-t border-[var(--border)]/60"
            >
              {isEmployee ? (
                <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--muted-foreground)] space-y-1">
                  <p className="font-semibold text-[var(--foreground)]">
                    {currentShowroom.title || settings.name || targetGarageId} · /v/{normalizedDisplaySlug}
                  </p>
                  <p>
                    {currentShowroom.city} {currentShowroom.postalCode}
                    {currentShowroom.phone ? ` · ${currentShowroom.phone}` : ''}
                    {currentShowroom.email ? ` · ${currentShowroom.email}` : ''}
                  </p>
                  <p className="text-[11px] opacity-80">
                    {L(
                      'Seul le propriétaire peut modifier les paramètres du site. Vous pouvez gérer les annonces ci-dessous.',
                      'Изменение настроек сайта и контактов доступно только владельцу гаража. Вы можете добавлять и редактировать объявления ниже.',
                      'Կայքի կարգավորումները կարող է փոխել միայն սեփականատերը։',
                      'საიტის პარამეტრების შეცვლა მხოლოდ მფლობელს შეუძლია.'
                    )}
                  </p>
                </div>
              ) : (
                <>
                  {/* Global marketplace checkbox */}
                  <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] cursor-pointer">
                    <div className="min-w-0">
                      <span className="text-xs font-bold text-[var(--foreground)] block">
                        {L(
                          'Publier aussi sur le catalogue global (/catalogue)',
                          'Показывать в общем каталоге (/catalogue)',
                          'Հրապարակել նաև ընդհանուր կատալոգում (/catalogue)',
                          'გამოქვეყნება საერთო კატალოგში (/catalogue)'
                        )}
                      </span>
                      <span className="text-[11px] text-[var(--muted-foreground)] block mt-0.5">
                        {L(
                          'Vos annonces actives apparaissent dans la recherche publique de tous les garages.',
                          'Ваши активные объявления будут видны в общем поиске всех подключённых гаражей.',
                          'Ձեր հայտարարությունները տեսանելի կլինեն ընդհանուր կատալոգում։',
                          'თქვენი განცხადებები გამოჩნდება საერთო კატალოგში.'
                        )}
                      </span>
                    </div>
                    <input
                      type="checkbox"
                      data-testid="showroom-marketplace-toggle"
                      checked={currentShowroom.showInGlobalMarketplace}
                      onChange={(e) =>
                        updateShowroomField({ showInGlobalMarketplace: e.target.checked })
                      }
                      className="w-4 h-4 rounded border-[var(--border)] accent-[var(--primary)] shrink-0"
                    />
                  </label>

                  {/* Slug editor */}
                  <div className="p-3.5 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label htmlFor="showroom-slug-input" className="text-xs font-bold text-[var(--foreground)]">
                        {L(
                          'Adresse unique de la vitrine (Slug URL)',
                          'Уникальный адрес сайта (Slug URL)',
                          'Ցուցափեղկի հղում (Slug URL)',
                          'საიტის მისამართი (Slug URL)'
                        )}
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          data-testid="showroom-autoslug-btn"
                          onClick={() => {
                            const generated = slugifyGarageSlug(
                              currentShowroom.title || settings.name || targetGarageId
                            );
                            updateShowroomField({ slug: generated });
                            void handleCheckSlugAvailability(generated);
                          }}
                          className="h-7 px-2.5 rounded-lg text-[11px] font-semibold bg-[var(--card)] border border-[var(--border)] text-[var(--secondary-foreground)] hover:text-[var(--foreground)] transition cursor-pointer"
                        >
                          {L('Générer depuis le nom', 'Из названия', 'Ստեղծել անունից', 'სახელიდან გენერირება')}
                        </button>
                        <button
                          type="button"
                          data-testid="showroom-checkslug-btn"
                          onClick={() => void handleCheckSlugAvailability()}
                          className="h-7 px-2.5 rounded-lg text-[11px] font-semibold bg-[var(--card)] border border-[var(--border)] text-[var(--primary)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
                        >
                          {L('Vérifier disponibilité', 'Проверить адрес', 'Ստուգել հասանելիությունը', 'შემოწმება')}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center rounded-xl border border-[var(--border)] bg-[var(--card)] overflow-hidden">
                      <span className="px-3 py-2 text-xs font-mono text-[var(--muted-foreground)] bg-[var(--surface-muted)] border-r border-[var(--border)] shrink-0">
                        /v/
                      </span>
                      <input
                        id="showroom-slug-input"
                        data-testid="showroom-slug-input"
                        type="text"
                        {...getNoAutofillProps('showroom-slug-input', 'standard')}
                        value={currentShowroom.slug}
                        onChange={(e) => {
                          const cleaned = e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
                          updateShowroomField({ slug: cleaned });
                        }}
                        onBlur={() => {
                          const normalized = slugifyGarageSlug(currentShowroom.slug);
                          if (normalized !== currentShowroom.slug) {
                            updateShowroomField({ slug: normalized });
                          }
                        }}
                        placeholder="mon-garage-lyon"
                        className="w-full px-3 py-2 text-xs font-mono bg-transparent text-[var(--foreground)] focus:outline-none"
                      />
                    </div>

                    {slugCheckStatus.state !== 'idle' && (
                      <p
                        data-testid="showroom-slug-status"
                        className={`text-[11px] font-semibold ${
                          slugCheckStatus.state === 'available'
                            ? 'text-[var(--ag-profit-color)]'
                            : slugCheckStatus.state === 'checking'
                            ? 'text-[var(--muted-foreground)]'
                            : 'text-[var(--ag-expense-color)]'
                        }`}
                      >
                        {slugCheckStatus.state === 'checking' &&
                          L('Vérification...', 'Проверка доступности...', 'Ստուգվում է...', 'მოწმდება...')}
                        {slugCheckStatus.state === 'available' &&
                          L(
                            `Disponible : /v/${slugCheckStatus.checkedSlug}`,
                            `Адрес свободен: /v/${slugCheckStatus.checkedSlug}`,
                            `Հասանելի է՝ /v/${slugCheckStatus.checkedSlug}`,
                            `თავისუფალია: /v/${slugCheckStatus.checkedSlug}`
                          )}
                        {slugCheckStatus.state === 'taken' &&
                          L(
                            'Ce slug est déjà pris par un autre garage.',
                            'Этот адрес уже занят другим гаражом.',
                            'Այս հասցեն արդեն զբաղված է։',
                            'ეს მისამართი უკვე დაკავებულია.'
                          )}
                        {slugCheckStatus.state === 'invalid' &&
                          L(
                            'Slug invalide (lettres minuscules, chiffres et tirets uniquement, min 2 caractères).',
                            'Недопустимый адрес (латинские буквы, цифры и дефис, минимум 2 символа).',
                            'Անվավեր հղում (առնվազն 2 նշան)։',
                            'არასწორი ფორმატი (მინ. 2 სიმბოლო).'
                          )}
                      </p>
                    )}
                  </div>

                  {/* Public Contacts */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--foreground)]">
                        {L(
                          'Coordonnées affichées sur le site',
                          'Контакты для покупателей на сайте',
                          'Կայքում ցուցադրվող կոնտակտներ',
                          'საიტზე ხილული კონტակტები'
                        )}
                      </span>
                      <button
                        type="button"
                        data-testid="showroom-prefill-btn"
                        onClick={() => {
                          const streetFromCompany = formatSettingsStreetAddress(settings);
                          const legalFromCompany = resolveCompanyLegalInfoFromSettings(settings);
                          updateShowroomField({
                            title: settings.name || '',
                            streetAddress: streetFromCompany || currentShowroom.streetAddress || '',
                            showroomAddress:
                              legalFromCompany.legalAddress || currentShowroom.showroomAddress || '',
                            city: settings.city || '',
                            postalCode: settings.postalCode || '',
                            phone: settings.phone || '',
                            whatsapp: settings.phone || '',
                            email: settings.email || '',
                            siret: legalFromCompany.siret || settings.siret || currentShowroom.siret || '',
                            legalName: legalFromCompany.legalName || currentShowroom.legalName || '',
                            legalAddress:
                              legalFromCompany.legalAddress || currentShowroom.legalAddress || '',
                          });
                        }}
                        className="text-[11px] font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                      >
                        {L(
                          'Copier depuis la fiche entreprise',
                          'Заполнить из данных компании',
                          'Լրացնել ընկերության տվյալներից',
                          'კომპანიის მონაცემებიდან შევსება'
                        )}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label htmlFor="showroom-title-input" className={labelClass}>
                          {L('Nom sur la vitrine', 'Название на сайте', 'Կայքի անվանում', 'საიტის სახელი')}
                        </label>
                        <input
                          id="showroom-title-input"
                          data-testid="showroom-title-input"
                          type="text"
                          {...getNoAutofillProps('showroom-title', 'standard')}
                          value={currentShowroom.title}
                          onChange={(e) => updateShowroomField({ title: e.target.value })}
                          placeholder="Garage Prestige Lyon"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="showroom-city-input" className={labelClass}>
                          {L('Ville', 'Город', 'Քաղաք', 'ქალაქი')}
                        </label>
                        <input
                          id="showroom-city-input"
                          data-testid="showroom-city-input"
                          type="text"
                          {...getNoAutofillProps('showroom-city', 'standard')}
                          value={currentShowroom.city}
                          onChange={(e) => updateShowroomField({ city: e.target.value })}
                          placeholder="Lyon"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="showroom-postal-input" className={labelClass}>
                          {L('Code postal', 'Индекс', 'Փոստային ինդեքս', 'საფოსტო კოდი')}
                        </label>
                        <input
                          id="showroom-postal-input"
                          data-testid="showroom-postal-input"
                          type="text"
                          {...getNoAutofillProps('showroom-postal', 'standard')}
                          value={currentShowroom.postalCode}
                          onChange={(e) => updateShowroomField({ postalCode: e.target.value })}
                          placeholder="69007"
                          className={inputClass}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label htmlFor="showroom-phone-input" className={labelClass}>
                          {L('Téléphone public', 'Телефон', 'Հեռախոս', 'ტელეფონი')}
                        </label>
                        <input
                          id="showroom-phone-input"
                          data-testid="showroom-phone-input"
                          type="tel"
                          {...getNoAutofillProps('showroom-phone', 'standard')}
                          value={currentShowroom.phone}
                          onChange={(e) => updateShowroomField({ phone: e.target.value })}
                          placeholder="+33 6 12 34 56 78"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="showroom-whatsapp-input" className={labelClass}>
                          WhatsApp
                        </label>
                        <input
                          id="showroom-whatsapp-input"
                          data-testid="showroom-whatsapp-input"
                          type="tel"
                          {...getNoAutofillProps('showroom-whatsapp', 'standard')}
                          value={currentShowroom.whatsapp}
                          onChange={(e) => updateShowroomField({ whatsapp: e.target.value })}
                          placeholder="+33 6 12 34 56 78"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="showroom-email-input" className={labelClass}>
                          {L('E-mail public', 'Публичный e-mail', 'Կոնտակտային էլ․ փոստ', 'საკონტაქტო ელფოსტა')}
                        </label>
                        <input
                          id="showroom-email-input"
                          data-testid="showroom-email-input"
                          type="email"
                          {...getNoAutofillProps('showroom-email', 'standard')}
                          value={currentShowroom.email}
                          onChange={(e) => updateShowroomField({ email: e.target.value })}
                          placeholder="contact@mon-garage.fr"
                          className={inputClass}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="showroom-desc-input" className={labelClass}>
                        {L('Présentation du garage', 'Краткое описание гаража', 'Կարճ նկարագրություն', 'გარაჟის მოკლე აღწერა')}
                      </label>
                      <textarea
                        id="showroom-desc-input"
                        data-testid="showroom-desc-input"
                        rows={2}
                        value={currentShowroom.description}
                        onChange={(e) => updateShowroomField({ description: e.target.value })}
                        placeholder={L(
                          'Véhicules révisés, garantis, livraison possible dans toute la France.',
                          'Проверенные авто с гарантией, оформление на месте, доставка.',
                          'Ստուգված մեքենաներ երաշխիքով, փաստաթղթավորում տեղում։',
                          'შემოწმებული ავტომობილები გარანტიით.'
                        )}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  {/* Official Website Info Section */}
                  <div
                    data-testid="showroom-official-website-section"
                    className="p-3.5 sm:p-4 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-3.5"
                  >
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-[var(--primary)] shrink-0" />
                      <div>
                        <h3 className="text-xs font-bold text-[var(--foreground)]">
                          {L(
                            'Informations pour le site officiel du garage',
                            'Информация для официального сайта гаража',
                            'Պաշտոնական կայքի տեղեկություններ',
                            'ოფიციალური საიტის ინფორმაცია'
                          )}
                        </h3>
                        <p className="text-[11px] text-[var(--muted-foreground)]">
                          {L(
                            'Slogan, section À propos, horaires, adresse sur carte et services affichés sur /v/' + (normalizedDisplaySlug || 'mon-garage'),
                            'Слоган, раздел «О нас», режим работы, точный адрес на карте и услуги на /v/' + (normalizedDisplaySlug || 'mon-garage'),
                            'Կարգախոս, «Մեր մասին», աշխատանքային ժամեր, հասցե քարտեզի վրա և ծառայություններ։',
                            'სლოგანი, «ჩვენს შესახებ», სამუშაო საათები, მისამართი რუკაზე და სერვისები.'
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="showroom-tagline-input" className={labelClass}>
                          {L('Slogan (Hero)', 'Слоган в шапке сайта', 'Կարգախոս', 'სლოგანი')}
                        </label>
                        <input
                          id="showroom-tagline-input"
                          data-testid="showroom-tagline-input"
                          type="text"
                          {...getNoAutofillProps('showroom-tagline', 'standard')}
                          value={currentShowroom.tagline || ''}
                          onChange={(e) => updateShowroomField({ tagline: e.target.value })}
                          placeholder="Achat, vente et reprise de véhicules d'occasion révisés et garantis"
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label htmlFor="showroom-street-input" className={labelClass}>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-[var(--muted-foreground)]" />
                            <span>
                              {L(
                                'Adresse exacte (carte & Waze)',
                                'Точный адрес улицы (для карты и Waze)',
                                'Ճշգրիտ փողոցային հասցե',
                                'ზუსტი მისამართი (რუკა და Waze)'
                              )}
                            </span>
                          </span>
                        </label>
                        <input
                          id="showroom-street-input"
                          data-testid="showroom-street-input"
                          type="text"
                          {...getNoAutofillProps('showroom-street', 'standard')}
                          value={currentShowroom.streetAddress || ''}
                          onChange={(e) => updateShowroomField({ streetAddress: e.target.value })}
                          placeholder="12 Rue de l'Industrie"
                          className={inputClass}
                        />
                      </div>
                    </div>

                    <div className="p-3 rounded-lg bg-[var(--card)] border border-[var(--border)] space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor="showroom-physical-address-input" className={`${labelClass} mb-0`}>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-[var(--primary)]" />
                            <span>
                              {L(
                                'Adresse physique du garage / parc (pour les clients et la carte)',
                                'Фактический адрес гаража / площадки (для клиентов и карты)',
                                'Ավտոսրահի / հրապարակի փաստացի հասցեն (հաճախորդների և քարտեզի համար)',
                                'გარაჟის / მოედნის ფაქტობრივი მისამართი (კლიენტებისა და რუკისთვის)'
                              )}
                            </span>
                          </span>
                        </label>
                        <button
                          type="button"
                          data-testid="showroom-copy-legal-address-btn"
                          disabled={!companyLegal.legalAddress}
                          onClick={() => {
                            if (!companyLegal.legalAddress) return;
                            updateShowroomField({ showroomAddress: companyLegal.legalAddress });
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary)] hover:underline disabled:opacity-40 disabled:no-underline cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>
                            {L(
                              'Copier depuis les coordonnées entreprise',
                              'Скопировать из реквизитов компании',
                              'Պատճենել ընկերության տվյալներից',
                              'კომპანიის რეკვიზიტებიდან კოპირება'
                            )}
                          </span>
                        </button>
                      </div>
                      <input
                        id="showroom-physical-address-input"
                        data-testid="showroom-physical-address-input"
                        type="text"
                        {...getNoAutofillProps('showroom-physical-address', 'standard')}
                        value={currentShowroom.showroomAddress || ''}
                        onChange={(e) => updateShowroomField({ showroomAddress: e.target.value })}
                        placeholder={companyLegal.legalAddress || '25 Avenue de la Gare, 35000 Rennes'}
                        className={inputClass}
                      />
                      <p className="text-[11px] text-[var(--muted-foreground)] leading-relaxed">
                        {L(
                          'Si votre parc ou lieu de visite est différent du siège social SIRET, saisissez ici l’adresse complète où viennent les clients (utilisée pour la carte Google Maps et Waze).',
                          'Если ваша стоянка или площадка осмотра находится не по юридическому адресу SIRET, укажите здесь полный адрес, куда приезжают покупатели (используется для карты Google Maps и Waze).',
                          'Եթե կայանատեղին տարբերվում է SIRET իրավաբանական հասցեից, նշեք հաճախորդների այցելության ամբողջական հասցեն։',
                          'თუ ავტოსადგომი განსხვავდება SIRET-ის იურიდიული მისამართისგან, მიუთითეთ მომხმარებლების ვიზიტის სრული მისამართი.'
                        )}
                      </p>
                      {(companyLegal.legalAddress || companyLegal.siret) && (
                        <p className="text-[11px] text-[var(--muted-foreground)]">
                          {L(
                            'Siège social (SIRET)',
                            'Юридический адрес (SIRET)',
                            'Իրավաբանական հասցե (SIRET)',
                            'იურიდიული მისამართი (SIRET)'
                          )}
                          :{' '}
                          <span className="font-medium text-[var(--foreground)]">
                            {[
                              companyLegal.legalName,
                              companyLegal.legalAddress,
                              companyLegal.siret ? `SIRET ${companyLegal.siret}` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="showroom-siret-input" className={labelClass}>
                        <span className="inline-flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3 text-[var(--ag-profit-color)]" />
                          <span>
                            {L(
                              'SIRET (badge Professionnel vérifié)',
                              'SIRET (значок проверенного дилера)',
                              'SIRET (ստուգված դիլեր)',
                              'SIRET (დამოწმებული დილერი)'
                            )}
                          </span>
                        </span>
                      </label>
                      <input
                        id="showroom-siret-input"
                        data-testid="showroom-siret-input"
                        type="text"
                        {...getNoAutofillProps('showroom-siret', 'standard')}
                        value={currentShowroom.siret || ''}
                        onChange={(e) => updateShowroomField({ siret: e.target.value })}
                        placeholder="842 910 331 00018"
                        className={inputClass}
                      />
                    </div>

                    <ShowroomScheduleBuilder
                      schedule={currentShowroom.weeklySchedule}
                      legacyOpeningHours={currentShowroom.openingHours}
                      lang={lang}
                      disabled={isEmployee}
                      onChange={(nextSchedule, nextOpeningHoursSummary) =>
                        updateShowroomField({
                          weeklySchedule: nextSchedule,
                          openingHours: nextOpeningHoursSummary,
                        })
                      }
                    />

                    <div>
                      <label htmlFor="showroom-about-input" className={labelClass}>
                        {L(
                          'Texte détaillé « À propos » (histoire, contrôle, garantie)',
                          'Подробный текст «О гараже» (история, диагностика, гарантия)',
                          'Մանրամասն տեքստ «Մեր մասին» բաժնի համար',
                          'დეტალური ტექსტი «ჩვენს შესახებ» სექციისთვის'
                        )}
                      </label>
                      <textarea
                        id="showroom-about-input"
                        data-testid="showroom-about-input"
                        rows={3}
                        value={currentShowroom.aboutText || ''}
                        onChange={(e) => updateShowroomField({ aboutText: e.target.value })}
                        placeholder={L(
                          'Présentez votre savoir-faire, les contrôles effectués sur chaque véhicule et vos solutions d’accompagnement...',
                          'Расскажите о вашем автосалоне, проверке автомобилей, гарантии и сопровождении сделки...',
                          'Ներկայացրեք ձեր ավտոսրահի փորձը և երաշխիքները...',
                          'აღწერეთ თქვენი ავტოსალონის გამოცდილება და გარანტიები...'
                        )}
                        className={inputClass}
                      />
                    </div>

                    {/* Reprise section visibility toggle */}
                    <div className="px-3.5 py-3 rounded-xl bg-[var(--card)] border border-[var(--border)] space-y-3">
                      <label
                        data-testid="showroom-reprise-enabled-toggle"
                        className="flex items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <span className="block text-xs font-bold text-[var(--foreground)]">
                            {L(
                              'Afficher la section « Reprise de véhicule » sur le site',
                              'Включить раздел «Reprise / Выкуп авто» на сайте',
                              'Ցուցադրել «Ավտոմեքենայի գնահատում / Reprise» բաժինը կայքում',
                              'საიტზე «Reprise / ავტომობილის გამოსყიდვის» სექციის ჩართვა'
                            )}
                          </span>
                          <span className="block text-[11px] text-[var(--muted-foreground)] mt-0.5">
                            {L(
                              'Permet aux clients d’envoyer une demande d’estimation gratuite pour leur véhicule.',
                              'Позволяет клиентам отправлять заявки на оценку и выкуп их автомобиля прямо с сайта.',
                              'Թույլ է տալիս հաճախորդներին ուղարկել գնահատման հայտեր կայքից։',
                              'მომხმარებლებს საშუალებას აძლევს საიტიდან გამოაგზავნონ შეფასების მოთხოვნები.'
                            )}
                          </span>
                        </div>
                        <input
                          type="checkbox"
                          data-testid="showroom-reprise-enabled-checkbox"
                          checked={currentShowroom.repriseEnabled !== false}
                          onChange={(e) => updateShowroomField({ repriseEnabled: e.target.checked })}
                          className="w-4 h-4 rounded accent-[var(--primary)] shrink-0 cursor-pointer"
                        />
                      </label>

                      <div
                        className={`pt-3 border-t border-[var(--border)] transition-opacity ${
                          currentShowroom.repriseEnabled === false ? 'opacity-60' : ''
                        }`}
                      >
                        <label htmlFor="showroom-reprise-email-input" className={labelClass}>
                          {L(
                            'E-mail pour recevoir les demandes Reprise',
                            'Email для получения заявок Reprise',
                            'Reprise հայտերի ստացման էլ․ փոստ',
                            'Reprise მოთხოვნების მისაღები ელფოსტა'
                          )}
                        </label>
                        <input
                          id="showroom-reprise-email-input"
                          data-testid="showroom-reprise-email-input"
                          type="email"
                          maxLength={160}
                          {...getNoAutofillProps('showroom-reprise-email', 'standard')}
                          value={currentShowroom.repriseEmail || ''}
                          onChange={(e) => updateShowroomField({ repriseEmail: e.target.value })}
                          placeholder={currentShowroom.email || 'reprise@mon-garage.fr'}
                          className={inputClass}
                        />
                        <p className="text-[11px] text-[var(--muted-foreground)] mt-1">
                          {L(
                            'Les demandes de reprise envoyées depuis le site seront automatiquement transmises à cette adresse.',
                            'На этот адрес будут автоматически приходить заявки на выкуп авто с сайта',
                            'Կայքից ուղարկված ավտոմեքենայի գնահատման հայտերը ավտոմատ կուղարկվեն այս հասցեին։',
                            'საიტიდან გამოგზავნილი ავტომობილის გამოსყიდვის მოთხოვნები ავტომატურად ამ მისამართზე მოვა.'
                          )}
                        </p>
                      </div>
                    </div>

                    {/* Services checkboxes */}
                    <div>
                      <span className={labelClass}>
                        {L(
                          'Services et engagements affichés sur le site',
                          'Услуги и преимущества на сайте',
                          'Ծառայություններ և առավելություններ',
                          'სერვისები და უპირატესობები'
                        )}
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {PUBLIC_GARAGE_SERVICE_OPTIONS.map((serviceLabel, idx) => {
                          const currentServices = currentShowroom.services || [];
                          const checked = currentServices.includes(serviceLabel);
                          return (
                            <label
                              key={serviceLabel}
                              data-testid={`showroom-service-option-${idx}`}
                              className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs cursor-pointer transition ${
                                checked
                                  ? 'border-[var(--primary)]/50 bg-[var(--primary)]/10 text-[var(--foreground)] font-semibold'
                                  : 'border-[var(--border)] bg-[var(--card)] text-[var(--secondary-foreground)] hover:border-[var(--primary)]/40'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  const nextServices = checked
                                    ? currentServices.filter((s) => s !== serviceLabel)
                                    : [...currentServices, serviceLabel];
                                  updateShowroomField({ services: nextServices });
                                }}
                                className="w-3.5 h-3.5 rounded accent-[var(--primary)] shrink-0 cursor-pointer"
                              />
                              <span className="truncate">{serviceLabel}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    {/* Cover Banner upload or URL */}
                    <div className="space-y-2">
                      <label htmlFor="showroom-banner-url-input" className={labelClass}>
                        {L(
                          'Image de couverture / façade du garage (bannière du site)',
                          'Фото обложки / фасада автосалона (баннер сайта)',
                          'Կայքի գլխավոր բանների նկար',
                          'საიტის მთავარი ბანერის სურათი'
                        )}
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={bannerUploadInputRef}
                          type="file"
                          accept="image/*"
                          data-testid="showroom-banner-file-input"
                          onChange={(e) => void handleBannerFileUpload(e.target.files)}
                          className="hidden"
                        />
                        <button
                          type="button"
                          data-testid="showroom-banner-upload-btn"
                          disabled={isUploadingBanner}
                          onClick={() => bannerUploadInputRef.current?.click()}
                          className="h-9 px-3 rounded-xl text-xs font-semibold bg-[var(--card)] border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
                        >
                          {isUploadingBanner ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5 text-[var(--primary)]" />
                          )}
                          <span>
                            {L('Importer une image', 'Загрузить фото', 'Վերբեռնել նկար', 'ფოტოს ატვირთვა')}
                          </span>
                        </button>
                        <input
                          id="showroom-banner-url-input"
                          data-testid="showroom-banner-url-input"
                          type="url"
                          {...getNoAutofillProps('showroom-banner-url', 'standard')}
                          value={currentShowroom.bannerImageUrl || ''}
                          onChange={(e) => updateShowroomField({ bannerImageUrl: e.target.value })}
                          placeholder="https://... ou téléversez une image"
                          className={`${inputClass} flex-1 min-w-[200px]`}
                        />
                        {currentShowroom.bannerImageUrl && (
                          <button
                            type="button"
                            data-testid="showroom-banner-clear-btn"
                            onClick={() => updateShowroomField({ bannerImageUrl: '' })}
                            className="h-9 px-2.5 rounded-xl text-xs font-semibold border border-[var(--ag-expense-color)]/30 text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 transition inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>{L('Retirer', 'Удалить', 'Հեռացնել', 'წაშლა')}</span>
                          </button>
                        )}
                      </div>
                      {currentShowroom.bannerImageUrl && (
                        <div className="relative h-24 w-full max-w-md rounded-xl overflow-hidden border border-[var(--border)] bg-[var(--card)]">
                          <img
                            src={currentShowroom.bannerImageUrl}
                            alt="Aperçu bannière"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      data-testid="showroom-save-settings-btn"
                      disabled={isSyncingShowroom}
                      onClick={() => void persistAndSyncShowroomSettings()}
                      className="h-9 px-5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
                    >
                      {isSyncingShowroom ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isSyncingShowroom
                          ? L('Enregistrement...', 'Сохранение...', 'Պահպանվում է...', 'ინახება...')
                          : L(
                              'Enregistrer les paramètres du site',
                              'Сохранить настройки витрины',
                              'Պահպանել կայքի կարգավորումները',
                              'პარამეტრების შენახვა'
                            )}
                      </span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {showroomFeedback && (
          <div
            data-testid="showroom-feedback-banner"
            className={`p-3 rounded-xl text-xs font-semibold border ${
              showroomFeedback.type === 'success'
                ? 'bg-[var(--ag-profit-color)]/10 border-[var(--ag-profit-color)]/30 text-[var(--ag-profit-color)]'
                : 'bg-[var(--ag-expense-color)]/10 border-[var(--ag-expense-color)]/30 text-[var(--ag-expense-color)]'
            }`}
          >
            {showroomFeedback.text}
          </div>
        )}
      </div>

      {/* Section Switcher Tabs: Vitrine/Annonces vs Заявки Reprise */}
      <div
        role="tablist"
        aria-label={L('Onglets de la vitrine', 'Вкладки витрины', 'Ցուցափեղկի բաժիններ', 'ვიტრინის ჩანართები')}
        className="flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'listings'}
          data-testid="showroom-tab-listings"
          onClick={() => setActiveTab('listings')}
          className={`h-10 px-4 rounded-[var(--ag-button-radius)] text-xs sm:text-sm font-bold border inline-flex items-center gap-2 transition cursor-pointer ${
            activeTab === 'listings'
              ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] shadow-xs'
              : 'bg-[var(--card)] text-[var(--foreground)] border-[var(--border)] hover:bg-[var(--surface-muted)]'
          }`}
        >
          <CarFront className="w-4 h-4 shrink-0" />
          <span>
            {L(
              'Vitrine & Annonces',
              'Витрина и объявления',
              'Ցուցափեղկ և հայտարարություններ',
              'ვიტრინა და განცხადებები'
            )}
          </span>
          <span
            className={`px-1.5 py-0.5 rounded-md text-[11px] tabular-nums ${
              activeTab === 'listings'
                ? 'bg-[var(--primary-foreground)]/20 text-[var(--primary-foreground)]'
                : 'bg-[var(--surface-muted)] text-[var(--muted-foreground)]'
            }`}
          >
            {mergedShowroomRows.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'reprise'}
          data-testid="showroom-tab-reprise"
          onClick={() => setActiveTab('reprise')}
          className={`h-10 px-4 rounded-[var(--ag-button-radius)] text-xs sm:text-sm font-bold border inline-flex items-center gap-2 transition cursor-pointer ${
            activeTab === 'reprise'
              ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] shadow-xs'
              : 'bg-[var(--card)] text-[var(--foreground)] border-[var(--border)] hover:bg-[var(--surface-muted)]'
          }`}
        >
          <ArrowRightLeft className="w-4 h-4 shrink-0" />
          <span>
            {L(
              'Demandes Reprise',
              'Заявки Reprise',
              'Reprise հայտեր',
              'Reprise მოთხოვნები'
            )}
          </span>
          {unprocessedRepriseCount > 0 ? (
            <span
              data-testid="showroom-reprise-new-badge"
              className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold tabular-nums border ${
                activeTab === 'reprise'
                  ? 'bg-[var(--primary-foreground)]/20 text-[var(--primary-foreground)] border-transparent'
                  : 'bg-[var(--warning)]/15 text-[var(--warning)] border-[var(--warning)]/35'
              }`}
            >
              {unprocessedRepriseCount}
            </span>
          ) : (
            <span
              className={`px-1.5 py-0.5 rounded-md text-[11px] tabular-nums ${
                activeTab === 'reprise'
                  ? 'bg-[var(--primary-foreground)]/20 text-[var(--primary-foreground)]'
                  : 'bg-[var(--surface-muted)] text-[var(--muted-foreground)]'
              }`}
            >
              {repriseRequests.length}
            </span>
          )}
        </button>
      </div>

      {/* Reprise Requests Management Section */}
      {activeTab === 'reprise' && (
        <ShowroomRepriseSection
          repriseRequests={repriseRequests}
          showroomTitle={currentShowroom.title}
          intlLocale={intlLocale}
          offerPriceDrafts={offerPriceDrafts}
          onOfferPriceDraftChange={(requestId, value) =>
            setOfferPriceDrafts((prev) => ({ ...prev, [requestId]: value }))
          }
          internalNoteDrafts={internalNoteDrafts}
          onInternalNoteDraftChange={(requestId, value) =>
            setInternalNoteDrafts((prev) => ({ ...prev, [requestId]: value }))
          }
          savingRepriseId={savingRepriseId}
          confirmDeleteRepriseId={confirmDeleteRepriseId}
          onSetConfirmDeleteRepriseId={setConfirmDeleteRepriseId}
          onSaveOfferPrice={handleSaveRepriseOfferPrice}
          onSaveInternalNote={handleSaveRepriseInternalNote}
          onUpdateStatus={handleUpdateRepriseStatus}
          onDelete={handleDeleteReprise}
          getStatusLabel={getRepriseStatusLabel}
          getStatusBadgeClass={getRepriseStatusBadgeClass}
          L={L}
        />
      )}

      {/* Listings Management Section */}
      {activeTab === 'listings' && (
      <div
        data-testid="showroom-listings-section"
        className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-[var(--foreground)]">
              {L(
                'Annonces sur le site',
                'Объявления на сайте',
                'Կայքի հայտարարությունները',
                'საიტის განცხადებები'
              )}{' '}
              <span className="text-xs font-semibold text-[var(--muted-foreground)] tabular-nums">
                ({mergedShowroomRows.length})
              </span>
            </h2>
            <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
              {L(
                'Publiez des véhicules depuis votre garage ou créez des annonces indépendantes sans toucher au stock interne.',
                'Публикуйте автомобили из вашего гаража или создавайте отдельные объявления без добавления на внутренний склад.',
                'Հրապարակեք մեքենաներ գարաժից կամ ստեղծեք առանձին հայտարարություններ։',
                'გამოაქვეყნეთ ავტომობილები გარაჟიდან ან დაამატეთ ცალკე განცხადებები.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="showroom-add-from-garage-btn"
              onClick={openGaragePicker}
              className="h-9 px-3.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--background)] border border-[var(--border)] hover:border-[var(--primary)] text-[var(--foreground)] transition inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[var(--primary)]" />
              <span>
                {L(
                  'Ajouter un véhicule du garage',
                  'Добавить авто из гаража',
                  'Ավելացնել գարաժից',
                  'გარაჟიდან დამატება'
                )}
              </span>
            </button>

            <button
              type="button"
              data-testid="showroom-add-standalone-btn"
              onClick={openCreateStandaloneEditor}
              className="h-9 px-3.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>
                {L(
                  'Nouvelle annonce (hors stock)',
                  'Новое объявление (без гаража)',
                  'Նոր հայտարարություն',
                  'ახალი განცხადება'
                )}
              </span>
            </button>
          </div>
        </div>

        {isLoadingShowroomListings ? (
          <div className="py-6 text-center text-xs text-[var(--muted-foreground)] inline-flex items-center justify-center gap-2 w-full">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>{L('Chargement des annonces...', 'Загрузка объявлений...', 'Բեռնվում է...', 'იტვირთება...')}</span>
          </div>
        ) : mergedShowroomRows.length === 0 ? (
          <div
            data-testid="showroom-listings-empty"
            className="p-6 rounded-xl bg-[var(--background)] border border-dashed border-[var(--border)] text-center space-y-2"
          >
            <p className="text-sm font-semibold text-[var(--foreground)]">
              {L(
                'Aucune annonce publiée sur votre site',
                'На сайте пока нет активных объявлений',
                'Կայքում ակտիվ հայտարարություններ դեռ չկան',
                'საიტზე აქტიური განცხადებები ჯერ არ არის'
              )}
            </p>
            <p className="text-xs text-[var(--muted-foreground)] max-w-md mx-auto">
              {L(
                'Sélectionnez un véhicule déjà enregistré dans votre garage ou créez une annonce directe ci-dessus.',
                'Выберите автомобиль со склада кнопкой «+ Добавить авто из гаража» или создайте отдельное объявление.',
                'Ընտրեք մեքենա գարաժից կամ ստեղծեք նոր հայտարարություն։',
                'აირჩიეთ ავტომობილი გარაჟიდან ან შექმენით ცალკე განცხადება.'
              )}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {mergedShowroomRows.map((item) => {
              const listingId = getPublicListingId(item);
              const isStandalone = item.source === 'standalone' || item.vehicleId === null;
              const isConfirmingDelete = confirmDeleteListingId === listingId;
              const hasExplicitSyncErr = Boolean(showroomSyncErrors[listingId]);
              const isMissingFromCloud =
                isShowroomLive &&
                Boolean(auth.currentUser) &&
                hasVerifiedCloudListings &&
                !cloudIdSet.has(listingId);
              const hasSyncError = hasExplicitSyncErr || isMissingFromCloud;

              return (
                <div
                  key={listingId}
                  data-testid={`showroom-listing-row-${listingId}`}
                  className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start sm:items-center gap-3 min-w-0 w-full sm:w-auto sm:flex-1">
                    <div className="w-16 h-12 rounded-lg overflow-hidden bg-[var(--surface-muted)] shrink-0">
                      {item.photos?.[0] ? (
                        <img
                          src={item.photos[0]}
                          alt={`${item.brand} ${item.model}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[var(--muted-foreground)]">
                          <CarFront className="w-5 h-5" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-[var(--foreground)] truncate">
                          {item.brand} {item.model}
                          {item.commercialDesignation ? ` · ${item.commercialDesignation}` : ''}
                        </p>
                        <span
                          data-testid={`showroom-source-badge-${listingId}`}
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                            isStandalone
                              ? 'bg-[var(--ag-info-color)]/10 text-[var(--ag-info-color)] border-[var(--ag-info-color)]/30'
                              : 'bg-[var(--surface-muted)] text-[var(--muted-foreground)] border-[var(--border)]'
                          }`}
                        >
                          {isStandalone
                            ? L('Annonce directe', 'Отдельное объявление', 'Առանձին հայտարարություն', 'ცალკე განცხადება')
                            : L('Du garage', 'Из гаража', 'Գարաժից', 'გარაჟიდან')}
                        </span>
                        {hasSyncError ? (
                          <span
                            data-testid={`showroom-listing-sync-error-${listingId}`}
                            title={showroomSyncErrors[listingId] || undefined}
                            className="text-[10px] font-bold px-2 py-0.5 rounded bg-[var(--ag-expense-color)]/10 text-[var(--ag-expense-color)] border border-[var(--ag-expense-color)]/30 inline-flex items-center gap-1"
                          >
                            <AlertCircle className="w-3 h-3" />
                            <span>
                              {L(
                                'Erreur de synchronisation',
                                'Ошибка синхронизации',
                                'Համաժամեցման սխալ',
                                'სინქრონიზაციის შეცდომა'
                              )}
                            </span>
                          </span>
                        ) : isShowroomLive ? (
                          <span
                            data-testid={`showroom-listing-sync-ok-${listingId}`}
                            className="text-[10px] font-bold px-2 py-0.5 rounded bg-[var(--ag-profit-color)]/10 text-[var(--ag-profit-color)] border border-[var(--ag-profit-color)]/30 inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>
                              {L('En ligne', 'На сайте', 'Կայքում է', 'საიტზეა')}
                            </span>
                          </span>
                        ) : (
                          <span
                            data-testid={`showroom-listing-sync-off-${listingId}`}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[var(--warning)]/10 text-[var(--warning)] border border-[var(--warning)]/30"
                          >
                            {L('Vitrine désactivée', 'Витрина выключена', 'Կայքն անջատված է', 'ვიტრინა გამორთულია')}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[var(--muted-foreground)] tabular-nums mt-0.5">
                        {item.year} · {item.mileage.toLocaleString(intlLocale)} km ·{' '}
                        <span className="font-bold text-[var(--foreground)]">
                          {item.sellingPrice > 0
                            ? `${item.sellingPrice.toLocaleString(intlLocale)} €`
                            : L('Prix sur demande', 'По запросу', 'Պայմանագրային', 'შეთანხმებით')}
                        </span>
                      </p>
                      {showroomSyncErrors[listingId] && (
                        <p className="text-[11px] text-[var(--ag-expense-color)] mt-1 break-all">
                          {showroomSyncErrors[listingId]}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0 sm:justify-end">
                    {hasSyncError && (
                      <button
                        type="button"
                        data-testid={`showroom-retry-listing-${listingId}`}
                        disabled={retryingListingId === listingId}
                        onClick={() => void handleRetrySyncListing(item)}
                        className="h-8 px-2.5 rounded-lg bg-[var(--ag-expense-color)]/10 border border-[var(--ag-expense-color)]/30 hover:bg-[var(--ag-expense-color)]/20 text-[11px] font-bold text-[var(--ag-expense-color)] inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`w-3 h-3 ${retryingListingId === listingId ? 'animate-spin' : ''}`}
                        />
                        <span>{L('Réessayer', 'Повторить', 'Կրկնել', 'გამეორება')}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      data-testid={`showroom-edit-listing-${listingId}`}
                      onClick={() => openEditListingEditor(item)}
                      className="h-8 px-2.5 rounded-lg bg-[var(--card)] border border-[var(--border)] hover:bg-[var(--surface-muted)] text-[11px] font-semibold text-[var(--foreground)] inline-flex items-center gap-1 transition cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>{L('Modifier', 'Редактировать', 'Խմբագրել', 'რედაქტირება')}</span>
                    </button>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          data-testid={`showroom-confirm-delete-listing-${listingId}`}
                          onClick={() => void handleDeleteShowroomListing(item)}
                          className="h-8 px-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[11px] font-bold transition cursor-pointer"
                        >
                          {L('Confirmer', 'Снять', 'Հաստատել', 'მოხსნა')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteListingId(null)}
                          className="h-8 px-2 rounded-lg bg-[var(--card)] border border-[var(--border)] text-[11px] text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition cursor-pointer"
                        >
                          {L('Non', 'Отмена', 'Ոչ', 'არა')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        data-testid={`showroom-delete-listing-${listingId}`}
                        onClick={() => setConfirmDeleteListingId(listingId)}
                        className="h-8 px-2.5 rounded-lg bg-[var(--card)] border border-[var(--border)] hover:bg-[var(--ag-expense-color)]/10 hover:border-[var(--ag-expense-color)]/30 hover:text-[var(--ag-expense-color)] text-[11px] font-semibold text-[var(--muted-foreground)] inline-flex items-center gap-1 transition cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>
                          {L('Retirer du site', 'Снять с сайта', 'Հանել կայքից', 'საიტიდან მოხსნა')}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* Modal 1: Add Vehicle from Garage Picker & Public Price/Description Pre-fill */}
      {isGaragePickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="showroom-garage-picker-modal"
          className="fixed inset-0 z-[95] bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) e.stopPropagation();
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col"
          >
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                {selectedGarageVehicle && (
                  <button
                    type="button"
                    aria-label={L('Retour', 'Назад', 'Հետ', 'უკან')}
                    onClick={() => setSelectedGarageVehicle(null)}
                    className="w-8 h-8 rounded-lg hover:bg-[var(--surface-muted)] flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                )}
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-[var(--foreground)] truncate">
                    {selectedGarageVehicle
                      ? `${selectedGarageVehicle.make} ${selectedGarageVehicle.model}`
                      : L(
                          'Sélectionner un véhicule du garage',
                          'Выберите автомобиль из гаража',
                          'Ընտրել մեքենա գարաժից',
                          'აირჩიეთ ავტომობილი გარაჟიდან'
                        )}
                  </h3>
                  <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                    {selectedGarageVehicle
                      ? L(
                          'Vérifiez le prix affiché et le texte pour les acheteurs avant publication.',
                          'Укажите публичную цену и описание для покупателей перед публикацией на сайте.',
                          'Ստուգեք գինը և նկարագրությունը հրապարակելուց առաջ։',
                          'გადაამოწმეთ ფასი და აღწერა გამოქვეყნებამდე.'
                        )
                      : L(
                          'Seuls les véhicules non vendus et non encore publiés sont listés.',
                          'Показаны доступные непроданные авто, которых ещё нет на сайте.',
                          'Ցուցադրված են չվաճառված և դեռ չհրապարակված մեքենաները։',
                          'ნაჩვენებია გაუყიდავი და ჯერ არაგამოქვეყნებული ავტომობილები.'
                        )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label={L('Fermer', 'Закрыть', 'Փակել', 'დახურვა')}
                onClick={() => !isPublishingFromGarage && setIsGaragePickerOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-[var(--surface-muted)] flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!selectedGarageVehicle ? (
              <div className="p-5 space-y-3 overflow-y-auto flex-1">
                <div className="relative">
                  <Search className="w-4 h-4 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    data-testid="showroom-garage-picker-search"
                    value={garagePickerSearch}
                    onChange={(e) => setGaragePickerSearch(e.target.value)}
                    placeholder={L(
                      'Rechercher par marque, modèle, plaque...',
                      'Поиск по марке, модели, госномеру...',
                      'Որոնել ըստ մակնիշի, մոդելի...',
                      'ძებნა მარკით, მოდელით...'
                    )}
                    className={`${inputClass} pl-9`}
                  />
                </div>

                {filteredEligibleVehicles.length === 0 ? (
                  <div
                    data-testid="showroom-garage-picker-empty"
                    className="p-6 rounded-xl bg-[var(--background)] border border-dashed border-[var(--border)] text-center text-xs text-[var(--muted-foreground)]"
                  >
                    {eligibleGarageVehicles.length === 0
                      ? L(
                          'Tous vos véhicules disponibles en garage sont déjà publiés sur la vitrine.',
                          'Все доступные непроданные автомобили из гаража уже опубликованы на сайте.',
                          'Բոլոր հասանելի մեքենաներն արդեն հրապարակված են։',
                          'გარაჟის ყველა ხელმისაწვდომი ავტომობილი უკვე გამოქვეყნებულია.'
                        )
                      : L(
                          'Aucun véhicule ne correspond à votre recherche.',
                          'По вашему запросу ничего не найдено.',
                          'Ոչինչ չի գտնվել։',
                          'არაფერი მოიძებნა.'
                        )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {filteredEligibleVehicles.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        data-testid={`showroom-pick-garage-vehicle-${v.id}`}
                        onClick={() => handleSelectGarageVehicleForPublish(v)}
                        className="w-full p-2.5 rounded-xl bg-[var(--background)] border border-[var(--border)] hover:border-[var(--primary)] flex items-center justify-between gap-3 text-left transition cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-14 h-10 rounded-lg overflow-hidden bg-[var(--surface-muted)] shrink-0">
                            {v.photos?.[0] ? (
                              <img
                                src={v.photos[0]}
                                alt={`${v.make} ${v.model}`}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-[var(--muted-foreground)]">
                                <CarFront className="w-4 h-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[var(--foreground)] truncate">
                              {v.make} {v.model}
                              {v.commercialDesignation ? ` · ${v.commercialDesignation}` : ''}
                            </p>
                            <p className="text-[11px] text-[var(--muted-foreground)] tabular-nums">
                              {v.registrationNumber ? `${v.registrationNumber} · ` : ''}
                              {v.year} · {v.mileage.toLocaleString(intlLocale)} km
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-xs font-bold text-[var(--foreground)] tabular-nums">
                            {v.targetSalePrice && v.targetSalePrice > 0
                              ? `${v.targetSalePrice.toLocaleString(intlLocale)} €`
                              : L('Prix à fixer', 'Указать цену', 'Նշել գինը', 'ფასი მითითებადია')}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleConfirmPublishFromGarage} className="flex flex-col flex-1 min-h-0">
                <div className="p-5 space-y-4 overflow-y-auto flex-1">
                  <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] flex items-center gap-3">
                    <div className="w-20 h-14 rounded-lg overflow-hidden bg-[var(--surface-muted)] shrink-0">
                      {selectedGarageVehicle.photos?.[0] ? (
                        <img
                          src={selectedGarageVehicle.photos[0]}
                          alt={`${selectedGarageVehicle.make} ${selectedGarageVehicle.model}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[var(--muted-foreground)]">
                          <CarFront className="w-5 h-5" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[var(--foreground)] truncate">
                        {selectedGarageVehicle.make} {selectedGarageVehicle.model}
                        {selectedGarageVehicle.commercialDesignation
                          ? ` · ${selectedGarageVehicle.commercialDesignation}`
                          : ''}
                      </p>
                      <p className="text-xs text-[var(--muted-foreground)] tabular-nums">
                        {selectedGarageVehicle.year} ·{' '}
                        {selectedGarageVehicle.mileage.toLocaleString(intlLocale)} km
                        {selectedGarageVehicle.fuelType ? ` · ${selectedGarageVehicle.fuelType}` : ''}
                        {selectedGarageVehicle.gearbox ? ` · ${selectedGarageVehicle.gearbox}` : ''}
                      </p>
                    </div>
                  </div>

                  {/* Section 1: Paramètres principaux */}
                  <div className="space-y-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] border-b border-[var(--border)] pb-1.5">
                      {L(
                        'Paramètres principaux',
                        'Основные параметры',
                        'Հիմնական պարամետրեր',
                        'ძირითადი პარամետრები'
                      )}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label htmlFor="garage-pub-price" className={labelClass}>
                          {L('Prix public (€)', 'Цена на сайте (€)', 'Գին (€)', 'ფასი (€)')}
                        </label>
                        <input
                          id="garage-pub-price"
                          data-testid="showroom-garage-pub-price"
                          type="number"
                          min={0}
                          value={garagePublishForm.sellingPrice}
                          onChange={(e) =>
                            setGaragePublishForm((prev) => ({ ...prev, sellingPrice: e.target.value }))
                          }
                          placeholder="15900"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="garage-pub-version" className={labelClass}>
                          {L('Version Constructeur', 'Версия производителя', 'Տարբերակ', 'ვერსია')}
                        </label>
                        <input
                          id="garage-pub-version"
                          data-testid="showroom-garage-pub-version"
                          type="text"
                          value={garagePublishForm.versionConstructeur}
                          onChange={(e) =>
                            setGaragePublishForm((prev) => ({
                              ...prev,
                              versionConstructeur: e.target.value,
                            }))
                          }
                          placeholder="1.2 PureTech 130 S&S EAT8"
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label htmlFor="garage-pub-finition" className={labelClass}>
                          {L('Finition Constructeur', 'Комплектация', 'Համալրում', 'კომპლექტაცია')}
                        </label>
                        <input
                          id="garage-pub-finition"
                          data-testid="showroom-garage-pub-finition"
                          type="text"
                          value={garagePublishForm.finitionConstructeur}
                          onChange={(e) =>
                            setGaragePublishForm((prev) => ({
                              ...prev,
                              finitionConstructeur: e.target.value,
                            }))
                          }
                          placeholder="GT Line"
                          className={inputClass}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="garage-pub-first-reg" className={labelClass}>
                          {L(
                            '1ère mise en circulation',
                            'Дата 1-й регистрации',
                            'Առաջին գրանցում',
                            'პირველი რეგისტრაცია'
                          )}
                        </label>
                        <input
                          id="garage-pub-first-reg"
                          data-testid="showroom-garage-pub-first-reg"
                          type="date"
                          value={garagePublishForm.firstRegistrationDate}
                          onChange={(e) =>
                            setGaragePublishForm((prev) => ({
                              ...prev,
                              firstRegistrationDate: e.target.value,
                            }))
                          }
                          className={inputClass}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Section 2: Caractéristiques techniques (Carte Grise) */}
                  <div className="space-y-3">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] border-b border-[var(--border)] pb-1.5">
                      {L(
                        'Caractéristiques techniques (Carte Grise)',
                        'Дополнительные характеристики (Carte Grise)',
                        'Տեխնիկական բնութագիր',
                        'ტექნიკური მახასიათებლები'
                      )}
                    </p>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <div>
                        <label htmlFor="garage-pub-body" className={labelClass}>
                          {L('Type de véhicule', 'Тип кузова', 'Թափքի տեսակ', 'ძარის ტიპი')}
                        </label>
                        <select
                          id="garage-pub-body"
                          data-testid="showroom-garage-pub-body"
                          value={garagePublishForm.bodyType}
                          onChange={(e) =>
                            setGaragePublishForm((prev) => ({ ...prev, bodyType: e.target.value }))
                          }
                          className={inputClass}
                        >
                          <option value="">{L('— Sélectionner —', '— Не указан —', '— Ընտրել —', '— არჩევა —')}</option>
                          {PUBLIC_BODY_TYPE_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                          {garagePublishForm.bodyType &&
                            !(PUBLIC_BODY_TYPE_OPTIONS as readonly string[]).includes(
                              garagePublishForm.bodyType
                            ) && (
                              <option value={garagePublishForm.bodyType}>
                                {garagePublishForm.bodyType}
                              </option>
                            )}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="garage-pub-doors" className={labelClass}>
                          {L('Nombre de portes', 'Кол-во дверей', 'Դռների քանակ', 'კარების რაოდენობა')}
                        </label>
                        <select
                          id="garage-pub-doors"
                          data-testid="showroom-garage-pub-doors"
                          value={garagePublishForm.doors}
                          onChange={(e) =>
                            setGaragePublishForm((prev) => ({ ...prev, doors: e.target.value }))
                          }
                          className={inputClass}
                        >
                          <option value="">—</option>
                          {PUBLIC_DOORS_OPTIONS.map((d) => (
                            <option key={d} value={String(d)}>
                              {d}
                            </option>
                          ))}
                          {garagePublishForm.doors &&
                            !(PUBLIC_DOORS_OPTIONS as readonly number[]).includes(
                              Number(garagePublishForm.doors)
                            ) && (
                              <option value={garagePublishForm.doors}>
                                {garagePublishForm.doors}
                              </option>
                            )}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="garage-pub-seats" className={labelClass}>
                          {L('Nombre de places', 'Кол-во мест', 'Նստատեղեր', 'ადგილების რაოდენობა')}
                        </label>
                        <select
                          id="garage-pub-seats"
                          data-testid="showroom-garage-pub-seats"
                          value={garagePublishForm.seats}
                          onChange={(e) =>
                            setGaragePublishForm((prev) => ({ ...prev, seats: e.target.value }))
                          }
                          className={inputClass}
                        >
                          <option value="">—</option>
                          {PUBLIC_SEATS_OPTIONS.map((s) => (
                            <option key={s} value={String(s)}>
                              {s}
                            </option>
                          ))}
                          {garagePublishForm.seats &&
                            !(PUBLIC_SEATS_OPTIONS as readonly number[]).includes(
                              Number(garagePublishForm.seats)
                            ) && (
                              <option value={garagePublishForm.seats}>
                                {garagePublishForm.seats}
                              </option>
                            )}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="garage-pub-power" className={labelClass}>
                          {L('Puissance DIN (Ch)', 'Мощность DIN (Ch)', 'Հզորություն (Ch)', 'სიმძლავრე (Ch)')}
                        </label>
                        <input
                          id="garage-pub-power"
                          data-testid="showroom-garage-pub-power"
                          type="number"
                          min={1}
                          value={garagePublishForm.powerHp}
                          onChange={(e) =>
                            setGaragePublishForm((prev) => ({ ...prev, powerHp: e.target.value }))
                          }
                          placeholder="130"
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label htmlFor="garage-pub-fiscal" className={labelClass}>
                          {L('Puissance fiscale (Cv)', 'Налог. мощность (Cv)', 'Հարկային հզ. (Cv)', 'ფიქს. სიმძლავრე (Cv)')}
                        </label>
                        <input
                          id="garage-pub-fiscal"
                          data-testid="showroom-garage-pub-fiscal"
                          type="number"
                          min={1}
                          max={200}
                          value={garagePublishForm.fiscalPowerCv}
                          onChange={(e) =>
                            setGaragePublishForm((prev) => ({
                              ...prev,
                              fiscalPowerCv: e.target.value,
                            }))
                          }
                          placeholder="7"
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label htmlFor="garage-pub-critair" className={labelClass}>
                          {L("Crit'Air", "Crit'Air", "Crit'Air", "Crit'Air")}
                        </label>
                        <select
                          id="garage-pub-critair"
                          data-testid="showroom-garage-pub-critair"
                          value={garagePublishForm.critAir}
                          onChange={(e) =>
                            setGaragePublishForm((prev) => ({ ...prev, critAir: e.target.value }))
                          }
                          className={inputClass}
                        >
                          <option value="">—</option>
                          {PUBLIC_CRIT_AIR_LEVELS.map((lvl) => (
                            <option key={lvl} value={lvl}>
                              {lvl === '0' ? "Crit'Air 0 (Électrique)" : `Crit'Air ${lvl}`}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="garage-pub-warranty" className={labelClass}>
                          {L('Garantie (mois)', 'Гарантия (мес.)', 'Երաշխիք (ամիս)', 'გარანტია (თვე)')}
                        </label>
                        <select
                          id="garage-pub-warranty"
                          data-testid="showroom-garage-pub-warranty"
                          value={garagePublishForm.warrantyMonths}
                          onChange={(e) =>
                            setGaragePublishForm((prev) => ({
                              ...prev,
                              warrantyMonths: e.target.value,
                            }))
                          }
                          className={inputClass}
                        >
                          <option value="">
                            {L('Sans précision', 'Не указана', 'Առանց երաշխիքի', 'მითითების გარეშე')}
                          </option>
                          {PUBLIC_WARRANTY_MONTHS_OPTIONS.map((m) => (
                            <option key={m} value={String(m)}>
                              {m} {L('mois', 'мес.', 'ամիս', 'თვე')}
                            </option>
                          ))}
                          {garagePublishForm.warrantyMonths &&
                            !(PUBLIC_WARRANTY_MONTHS_OPTIONS as readonly number[]).includes(
                              Number(garagePublishForm.warrantyMonths)
                            ) && (
                              <option value={garagePublishForm.warrantyMonths}>
                                {garagePublishForm.warrantyMonths} {L('mois', 'мес.', 'ամիս', 'თვე')}
                              </option>
                            )}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="garage-pub-desc" className={labelClass}>
                        {L(
                          'Description pour les acheteurs',
                          'Описание для покупателей на сайте',
                          'Նկարագրություն գնորդների համար',
                          'აღწერა მყიდველებისთვის'
                        )}
                      </label>
                      <textarea
                        id="garage-pub-desc"
                        data-testid="showroom-garage-pub-desc"
                        rows={3}
                        value={garagePublishForm.description}
                        onChange={(e) =>
                          setGaragePublishForm((prev) => ({ ...prev, description: e.target.value }))
                        }
                        placeholder={L(
                          'Options, entretien suivi, garantie incluse...',
                          'Комплектация, история обслуживания, гарантия...',
                          'Կոմպլեկտացիա, սպասարկման պատմություն...',
                          'კომპლექტაცია, სერვისის ისტორია...'
                        )}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  {/* Section 3: État, finitions, réparations & équipements */}
                  <div className="space-y-3 pt-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] border-b border-[var(--border)] pb-1.5">
                      {L(
                        'État, finitions, réparations & équipements',
                        'Состояние, отделка, ремонты и оснащение',
                        'Վիճակ, հարդարում, վերանորոգումներ և ընտրանքներ',
                        'მდგომარეობა, გაფორმება, რემონტები და ოფციები'
                      )}
                    </p>
                    <VehicleSpecsAndRepairsFields
                      compact
                      vehicleCondition={garagePublishForm.vehicleCondition}
                      onVehicleConditionChange={(val) =>
                        setGaragePublishForm((prev) => ({ ...prev, vehicleCondition: val }))
                      }
                      exteriorColor={garagePublishForm.color}
                      onExteriorColorChange={(val) =>
                        setGaragePublishForm((prev) => ({ ...prev, color: val }))
                      }
                      paintType={garagePublishForm.paintType}
                      onPaintTypeChange={(val) =>
                        setGaragePublishForm((prev) => ({ ...prev, paintType: val }))
                      }
                      interiorColor={garagePublishForm.interiorColor}
                      onInteriorColorChange={(val) =>
                        setGaragePublishForm((prev) => ({ ...prev, interiorColor: val }))
                      }
                      seatMaterial={garagePublishForm.seatMaterial}
                      onSeatMaterialChange={(val) =>
                        setGaragePublishForm((prev) => ({ ...prev, seatMaterial: val }))
                      }
                      completedRepairs={garagePublishForm.completedRepairs}
                      onCompletedRepairsChange={(next) =>
                        setGaragePublishForm((prev) => ({ ...prev, completedRepairs: next }))
                      }
                      equipments={garagePublishForm.equipments}
                      onEquipmentsChange={(next) =>
                        setGaragePublishForm((prev) => ({ ...prev, equipments: next }))
                      }
                      testIdPrefix="showroom-garage-pub"
                    />
                  </div>

                  {garagePublishError && (
                    <div className="p-3 rounded-xl bg-[var(--ag-expense-color)]/10 border border-[var(--ag-expense-color)]/30 text-xs font-semibold text-[var(--ag-expense-color)]">
                      {garagePublishError}
                    </div>
                  )}
                </div>

                <div className="px-5 py-3.5 border-t border-[var(--border)] bg-[var(--background)]/60 flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isPublishingFromGarage}
                    onClick={() => setSelectedGarageVehicle(null)}
                    className="h-9 px-4 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
                  >
                    {L('Retour', 'Назад', 'Հետ', 'უკან')}
                  </button>
                  <button
                    type="submit"
                    data-testid="showroom-garage-pub-submit"
                    disabled={isPublishingFromGarage}
                    className="h-9 px-5 rounded-xl bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                  >
                    {isPublishingFromGarage && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {L(
                        'Publier sur le site',
                        'Опубликовать на сайте',
                        'Հրապարակել կայքում',
                        'საიტზე გამოქვეყნება'
                      )}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal 2: Standalone / Edit Listing Modal */}
      {listingEditor.isOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="listing-editor-modal"
          className="fixed inset-0 z-[95] bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) e.stopPropagation();
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col"
          >
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-[var(--ag-profit-color)]/15 text-[var(--ag-profit-color)] border border-[var(--ag-profit-color)]/25 flex items-center justify-center shrink-0">
                  <Store className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-[var(--foreground)] truncate">
                    {listingEditor.mode === 'create_standalone'
                      ? L(
                          'Nouvelle annonce sur la vitrine',
                          'Новое объявление на сайте (без гаража)',
                          'Նոր հայտարարություն կայքում',
                          'ახალი განცხადება ვიტრინაზე'
                        )
                      : L(
                          'Modifier l’annonce publique',
                          'Редактировать объявление сайта',
                          'Խմբագրել հայտարարությունը',
                          'განცხადების რედაქტირება'
                        )}
                  </h3>
                  <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                    {listingEditor.mode === 'edit_inventory'
                      ? L(
                          'Synchronisé avec votre véhicule en garage.',
                          'Синхронизировано с автомобилем из вашего гаража.',
                          'Համաժամեցված է գարաժի մեքենայի հետ։',
                          'სინქრონიზებულია გარაჟის ავტომობილთან.'
                        )
                      : L(
                          'Publié directement sur votre site vitrine sans ajout dans l’inventaire interne.',
                          'Публикуется прямо на сайт-витрину без добавления на внутренний склад и без расхода лимита авто.',
                          'Հրապարակվում է ուղղակիորեն կայքում՝ առանց ներքին պահեստի սահմանաչափը ծախսելու։',
                          'ქვეყნდება პირდაპირ ვიტრინაზე შიდა საწყობის ლიმიტის გამოყენების გარეშე.'
                        )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label={L('Fermer', 'Закрыть', 'Փակել', 'დახურვა')}
                onClick={() =>
                  !isSavingListing && setListingEditor((prev) => ({ ...prev, isOpen: false }))
                }
                className="w-8 h-8 rounded-lg hover:bg-[var(--surface-muted)] flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto flex-1">
              {/* Section 1: Paramètres principaux */}
              <div className="space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] border-b border-[var(--border)] pb-1.5">
                  {L(
                    'Paramètres principaux',
                    'Основные параметры',
                    'Հիմնական պարամետրեր',
                    'ძირითადი პარամետრები'
                  )}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="listing-editor-brand" className={labelClass}>
                      {L('Marque *', 'Марка *', 'Մակնիշ *', 'მარკა *')}
                    </label>
                    <input
                      id="listing-editor-brand"
                      data-testid="listing-editor-brand-input"
                      type="text"
                      value={listingEditor.brand}
                      onChange={(e) => {
                        setListingEditor((prev) => ({ ...prev, brand: e.target.value }));
                        setListingFormErrors((prev) => ({ ...prev, brand: false }));
                      }}
                      placeholder="Peugeot"
                      className={`${inputClass} ${listingFormErrors.brand ? 'border-[var(--ag-expense-color)]' : ''}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="listing-editor-model" className={labelClass}>
                      {L('Modèle *', 'Модель *', 'Մոդել *', 'მოდელი *')}
                    </label>
                    <input
                      id="listing-editor-model"
                      data-testid="listing-editor-model-input"
                      type="text"
                      value={listingEditor.model}
                      onChange={(e) => {
                        setListingEditor((prev) => ({ ...prev, model: e.target.value }));
                        setListingFormErrors((prev) => ({ ...prev, model: false }));
                      }}
                      placeholder="208"
                      className={`${inputClass} ${listingFormErrors.model ? 'border-[var(--ag-expense-color)]' : ''}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="listing-editor-version" className={labelClass}>
                      {L('Version Constructeur', 'Версия производителя', 'Տարբերակ', 'ვერსია')}
                    </label>
                    <input
                      id="listing-editor-version"
                      data-testid="listing-editor-version-input"
                      type="text"
                      value={listingEditor.versionConstructeur}
                      onChange={(e) =>
                        setListingEditor((prev) => ({
                          ...prev,
                          versionConstructeur: e.target.value,
                          commercialDesignation: e.target.value,
                        }))
                      }
                      placeholder="1.2 PureTech 130 S&S EAT8"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="listing-editor-finition" className={labelClass}>
                      {L('Finition Constructeur', 'Комплектация', 'Համալրում', 'კომპლექტაცია')}
                    </label>
                    <input
                      id="listing-editor-finition"
                      data-testid="listing-editor-finition-input"
                      type="text"
                      value={listingEditor.finitionConstructeur}
                      onChange={(e) =>
                        setListingEditor((prev) => ({
                          ...prev,
                          finitionConstructeur: e.target.value,
                        }))
                      }
                      placeholder="GT Line"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="listing-editor-year" className={labelClass}>
                      {L('Année modèle *', 'Год выпуска *', 'Տարեթիվ *', 'წელი *')}
                    </label>
                    <input
                      id="listing-editor-year"
                      data-testid="listing-editor-year-input"
                      type="number"
                      min={1900}
                      max={2100}
                      value={listingEditor.year}
                      onChange={(e) => {
                        setListingEditor((prev) => ({ ...prev, year: e.target.value }));
                        setListingFormErrors((prev) => ({ ...prev, year: false }));
                      }}
                      placeholder="2021"
                      className={`${inputClass} ${listingFormErrors.year ? 'border-[var(--ag-expense-color)]' : ''}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="listing-editor-first-reg" className={labelClass}>
                      {L(
                        '1ère mise en circ.',
                        '1-я регистрация',
                        '1-ին գրանցում',
                        '1-ლი რეგისტր.'
                      )}
                    </label>
                    <input
                      id="listing-editor-first-reg"
                      data-testid="listing-editor-first-reg-input"
                      type="date"
                      value={listingEditor.firstRegistrationDate}
                      onChange={(e) =>
                        setListingEditor((prev) => ({
                          ...prev,
                          firstRegistrationDate: e.target.value,
                        }))
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="listing-editor-mileage" className={labelClass}>
                      {L('Kilométrage (km) *', 'Пробег (км) *', 'Վազք (կմ) *', 'გარბენი (კმ) *')}
                    </label>
                    <input
                      id="listing-editor-mileage"
                      data-testid="listing-editor-mileage-input"
                      type="number"
                      min={0}
                      value={listingEditor.mileage}
                      onChange={(e) => {
                        setListingEditor((prev) => ({ ...prev, mileage: e.target.value }));
                        setListingFormErrors((prev) => ({ ...prev, mileage: false }));
                      }}
                      placeholder="54000"
                      className={`${inputClass} ${listingFormErrors.mileage ? 'border-[var(--ag-expense-color)]' : ''}`}
                    />
                  </div>
                  <div>
                    <label htmlFor="listing-editor-price" className={labelClass}>
                      {L('Prix de vente (€) *', 'Цена (€) *', 'Գին (€) *', 'ფასი (€) *')}
                    </label>
                    <input
                      id="listing-editor-price"
                      data-testid="listing-editor-price-input"
                      type="number"
                      min={0}
                      value={listingEditor.sellingPrice}
                      onChange={(e) => {
                        setListingEditor((prev) => ({ ...prev, sellingPrice: e.target.value }));
                        setListingFormErrors((prev) => ({ ...prev, sellingPrice: false }));
                      }}
                      placeholder="19500"
                      className={`${inputClass} ${listingFormErrors.sellingPrice ? 'border-[var(--ag-expense-color)]' : ''}`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="listing-editor-fuel" className={labelClass}>
                      {L('Énergie', 'Топливо', 'Վառելիք', 'საწვავი')}
                    </label>
                    <input
                      id="listing-editor-fuel"
                      data-testid="listing-editor-fuel-input"
                      type="text"
                      list="listing-editor-fuel-list"
                      value={listingEditor.fuelType}
                      onChange={(e) =>
                        setListingEditor((prev) => ({ ...prev, fuelType: e.target.value }))
                      }
                      placeholder="Essence / Diesel / Électrique"
                      className={inputClass}
                    />
                    <datalist id="listing-editor-fuel-list">
                      {PUBLIC_FUEL_TYPE_SUGGESTIONS.map((item) => (
                        <option key={item} value={item} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label htmlFor="listing-editor-tx" className={labelClass}>
                      {L('Boîte de vitesse', 'КПП', 'Փոխանցումատուփ', 'კოლოფი')}
                    </label>
                    <input
                      id="listing-editor-tx"
                      data-testid="listing-editor-tx-input"
                      type="text"
                      list="listing-editor-tx-list"
                      value={listingEditor.transmission}
                      onChange={(e) =>
                        setListingEditor((prev) => ({ ...prev, transmission: e.target.value }))
                      }
                      placeholder="Automatique / Manuelle"
                      className={inputClass}
                    />
                    <datalist id="listing-editor-tx-list">
                      {PUBLIC_TRANSMISSION_SUGGESTIONS.map((item) => (
                        <option key={item} value={item} />
                      ))}
                    </datalist>
                  </div>
                </div>
              </div>

              {/* Section 2: Caractéristiques techniques (Carte Grise) */}
              <div className="space-y-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] border-b border-[var(--border)] pb-1.5">
                  {L(
                    'Caractéristiques techniques (Carte Grise)',
                    'Дополнительные характеристики (Carte Grise)',
                    'Տեխնիկական բնութագիր',
                    'ტექნიკური მახასიათებლები'
                  )}
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="listing-editor-body" className={labelClass}>
                      {L('Type de véhicule', 'Тип кузова', 'Թափքի տեսակ', 'ძარის ტიპი')}
                    </label>
                    <select
                      id="listing-editor-body"
                      data-testid="listing-editor-body-select"
                      value={listingEditor.bodyType}
                      onChange={(e) =>
                        setListingEditor((prev) => ({ ...prev, bodyType: e.target.value }))
                      }
                      className={inputClass}
                    >
                      <option value="">—</option>
                      {PUBLIC_BODY_TYPE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                      {listingEditor.bodyType &&
                        !(PUBLIC_BODY_TYPE_OPTIONS as readonly string[]).includes(
                          listingEditor.bodyType
                        ) && (
                          <option value={listingEditor.bodyType}>{listingEditor.bodyType}</option>
                        )}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="listing-editor-doors" className={labelClass}>
                      {L('Nombre de portes', 'Двери', 'Դռներ', 'კარები')}
                    </label>
                    <select
                      id="listing-editor-doors"
                      data-testid="listing-editor-doors-select"
                      value={listingEditor.doors}
                      onChange={(e) =>
                        setListingEditor((prev) => ({ ...prev, doors: e.target.value }))
                      }
                      className={inputClass}
                    >
                      <option value="">—</option>
                      {PUBLIC_DOORS_OPTIONS.map((d) => (
                        <option key={d} value={String(d)}>
                          {d}
                        </option>
                      ))}
                      {listingEditor.doors &&
                        !(PUBLIC_DOORS_OPTIONS as readonly number[]).includes(
                          Number(listingEditor.doors)
                        ) && <option value={listingEditor.doors}>{listingEditor.doors}</option>}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="listing-editor-seats" className={labelClass}>
                      {L('Nombre de places', 'Места', 'Նստատեղեր', 'ადგილები')}
                    </label>
                    <select
                      id="listing-editor-seats"
                      data-testid="listing-editor-seats-select"
                      value={listingEditor.seats}
                      onChange={(e) =>
                        setListingEditor((prev) => ({ ...prev, seats: e.target.value }))
                      }
                      className={inputClass}
                    >
                      <option value="">—</option>
                      {PUBLIC_SEATS_OPTIONS.map((s) => (
                        <option key={s} value={String(s)}>
                          {s}
                        </option>
                      ))}
                      {listingEditor.seats &&
                        !(PUBLIC_SEATS_OPTIONS as readonly number[]).includes(
                          Number(listingEditor.seats)
                        ) && <option value={listingEditor.seats}>{listingEditor.seats}</option>}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="listing-editor-power" className={labelClass}>
                      {L('Puissance DIN (Ch)', 'Мощность DIN (Ch)', 'Հզորություն (Ch)', 'სიმძლავრე (Ch)')}
                    </label>
                    <input
                      id="listing-editor-power"
                      data-testid="listing-editor-power-input"
                      type="number"
                      min={1}
                      value={listingEditor.powerHp}
                      onChange={(e) =>
                        setListingEditor((prev) => ({ ...prev, powerHp: e.target.value }))
                      }
                      placeholder="130"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="listing-editor-fiscal" className={labelClass}>
                      {L('Puissance fiscale (Cv)', 'Налог. мощн. (Cv)', 'Հարկ. հզ. (Cv)', 'ფიქს. სიმძლ. (Cv)')}
                    </label>
                    <input
                      id="listing-editor-fiscal"
                      data-testid="listing-editor-fiscal-input"
                      type="number"
                      min={1}
                      max={200}
                      value={listingEditor.fiscalPowerCv}
                      onChange={(e) =>
                        setListingEditor((prev) => ({ ...prev, fiscalPowerCv: e.target.value }))
                      }
                      placeholder="7"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label htmlFor="listing-editor-critair" className={labelClass}>
                      {L("Crit'Air", "Crit'Air", "Crit'Air", "Crit'Air")}
                    </label>
                    <select
                      id="listing-editor-critair"
                      data-testid="listing-editor-critair-select"
                      value={listingEditor.critAir}
                      onChange={(e) =>
                        setListingEditor((prev) => ({ ...prev, critAir: e.target.value }))
                      }
                      className={inputClass}
                    >
                      <option value="">—</option>
                      {PUBLIC_CRIT_AIR_LEVELS.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl === '0' ? "Crit'Air 0 (Électrique)" : `Crit'Air ${lvl}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="listing-editor-warranty" className={labelClass}>
                      {L('Garantie (mois)', 'Гарантия (мес.)', 'Երաշխիք (ամիս)', 'გარანტია (თვე)')}
                    </label>
                    <select
                      id="listing-editor-warranty"
                      data-testid="listing-editor-warranty-select"
                      value={listingEditor.warrantyMonths}
                      onChange={(e) =>
                        setListingEditor((prev) => ({ ...prev, warrantyMonths: e.target.value }))
                      }
                      className={inputClass}
                    >
                      <option value="">
                        {L('Sans précision', 'Не указана', 'Առանց երաշխիքի', 'მითითების გარეშე')}
                      </option>
                      {PUBLIC_WARRANTY_MONTHS_OPTIONS.map((m) => (
                        <option key={m} value={String(m)}>
                          {m} {L('mois', 'мес.', 'ամիս', 'თვე')}
                        </option>
                      ))}
                      {listingEditor.warrantyMonths &&
                        !(PUBLIC_WARRANTY_MONTHS_OPTIONS as readonly number[]).includes(
                          Number(listingEditor.warrantyMonths)
                        ) && (
                          <option value={listingEditor.warrantyMonths}>
                            {listingEditor.warrantyMonths} {L('mois', 'мес.', 'ամիս', 'თვე')}
                          </option>
                        )}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="listing-editor-desc" className={labelClass}>
                    {L('Description publique', 'Описание для покупателей', 'Նկարագրություն', 'აღწერა')}
                  </label>
                  <textarea
                    id="listing-editor-desc"
                    data-testid="listing-editor-desc-input"
                    rows={3}
                    value={listingEditor.description}
                    onChange={(e) =>
                      setListingEditor((prev) => ({ ...prev, description: e.target.value }))
                    }
                    placeholder={L(
                      'Historique complet, révision effectuée, garantie 12 mois...',
                      'Полная история обслуживания, пройдено ТО, гарантия...',
                      'Ամբողջական պատմություն, երաշխիք...',
                      'სრული სერვისის ისტორია, გარანტია...'
                    )}
                    className={inputClass}
                  />
                </div>
              </div>

              {/* Section 3: État, finitions, réparations & équipements */}
              <div className="space-y-3 pt-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] border-b border-[var(--border)] pb-1.5">
                  {L(
                    'État, finitions, réparations & équipements',
                    'Состояние, отделка, ремонты и оснащение',
                    'Վիճակ, հարդարում, վերանորոգումներ և ընտրանքներ',
                    'მდგომარეობა, გაფორმება, რემონტები და ოფციები'
                  )}
                </p>
                <VehicleSpecsAndRepairsFields
                  compact
                  vehicleCondition={listingEditor.vehicleCondition}
                  onVehicleConditionChange={(val) =>
                    setListingEditor((prev) => ({ ...prev, vehicleCondition: val }))
                  }
                  exteriorColor={listingEditor.color}
                  onExteriorColorChange={(val) =>
                    setListingEditor((prev) => ({ ...prev, color: val }))
                  }
                  paintType={listingEditor.paintType}
                  onPaintTypeChange={(val) =>
                    setListingEditor((prev) => ({ ...prev, paintType: val }))
                  }
                  interiorColor={listingEditor.interiorColor}
                  onInteriorColorChange={(val) =>
                    setListingEditor((prev) => ({ ...prev, interiorColor: val }))
                  }
                  seatMaterial={listingEditor.seatMaterial}
                  onSeatMaterialChange={(val) =>
                    setListingEditor((prev) => ({ ...prev, seatMaterial: val }))
                  }
                  completedRepairs={listingEditor.completedRepairs}
                  onCompletedRepairsChange={(next) =>
                    setListingEditor((prev) => ({ ...prev, completedRepairs: next }))
                  }
                  equipments={listingEditor.equipments}
                  onEquipmentsChange={(next) =>
                    setListingEditor((prev) => ({ ...prev, equipments: next }))
                  }
                  testIdPrefix="listing-editor"
                />
              </div>

              {/* Multi-photo Upload */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={labelClass}>
                    {L(
                      `Photos (${listingEditor.photos.length}/12)`,
                      `Фотографии (${listingEditor.photos.length}/12)`,
                      `Լուսանկարներ (${listingEditor.photos.length}/12)`,
                      `ფოტოები (${listingEditor.photos.length}/12)`
                    )}
                  </span>
                  <button
                    type="button"
                    data-testid="listing-editor-upload-photos-btn"
                    disabled={isUploadingListingPhotos || listingEditor.photos.length >= 12}
                    onClick={() => listingPhotoInputRef.current?.click()}
                    className="h-8 px-3 rounded-lg bg-[var(--background)] border border-[var(--border)] hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--foreground)] inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                  >
                    {isUploadingListingPhotos ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5 text-[var(--primary)]" />
                    )}
                    <span>
                      {L('Ajouter des photos', 'Загрузить фото', 'Ավելացնել նկարներ', 'ფოტოების ატვირთვა')}
                    </span>
                  </button>
                  <input
                    ref={listingPhotoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => void handleListingPhotoFiles(e.target.files)}
                  />
                </div>

                {listingEditor.photos.length > 0 && (
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {listingEditor.photos.map((src, idx) => (
                      <div
                        key={idx}
                        className="relative aspect-[4/3] rounded-lg overflow-hidden border border-[var(--border)] bg-[var(--background)] group"
                      >
                        <img src={src} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          aria-label={L('Retirer photo', 'Удалить фото', 'Հեռացնել', 'წაშლა')}
                          onClick={() =>
                            setListingEditor((prev) => ({
                              ...prev,
                              photos: prev.photos.filter((_, i) => i !== idx),
                            }))
                          }
                          className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center opacity-90 hover:opacity-100 transition cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {listingEditor.mode !== 'edit_inventory' && (
                <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] cursor-pointer">
                  <span className="text-xs font-semibold text-[var(--foreground)]">
                    {L(
                      'Diffuser aussi sur le portail global (/catalogue)',
                      'Показывать также на общем портале (/catalogue)',
                      'Ցուցադրել նաև ընդհանուր կատալոգում (/catalogue)',
                      'გამოქვეყნება საერთო კატალოგშიც (/catalogue)'
                    )}
                  </span>
                  <input
                    type="checkbox"
                    data-testid="listing-editor-marketplace-checkbox"
                    checked={listingEditor.showInGlobalMarketplace}
                    onChange={(e) =>
                      setListingEditor((prev) => ({
                        ...prev,
                        showInGlobalMarketplace: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 rounded border-[var(--border)] accent-[var(--primary)] shrink-0"
                  />
                </label>
              )}

              {listingEditorError && (
                <div className="p-3 rounded-xl bg-[var(--ag-expense-color)]/10 border border-[var(--ag-expense-color)]/30 text-xs font-semibold text-[var(--ag-expense-color)]">
                  {listingEditorError}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-[var(--border)] bg-[var(--background)]/60 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                disabled={isSavingListing}
                onClick={() => setListingEditor((prev) => ({ ...prev, isOpen: false }))}
                className="h-9 px-4 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
              >
                {L('Annuler', 'Отмена', 'Չեղարկել', 'გაუქმება')}
              </button>
              <button
                type="button"
                data-testid="listing-editor-save-btn"
                disabled={isSavingListing || isUploadingListingPhotos}
                onClick={() => void handleSaveListingEditor()}
                className="h-9 px-5 rounded-xl bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
              >
                {isSavingListing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {L(
                    'Enregistrer l’annonce',
                    'Сохранить объявление',
                    'Պահպանել հայտարարությունը',
                    'განცხადების შენახვა'
                  )}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
