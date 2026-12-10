import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CarFront,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  ExternalLink,
  Globe,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { auth } from '../services/firebase';
import {
  DEFAULT_GARAGE_SETTINGS,
  fetchGarageSettingsFromCloud,
  getGarageSettings,
  saveGarageSettings,
  updateVehicle,
} from '../services/garageService';
import {
  checkPublicSlugAvailability,
  deleteStandalonePublicListing,
  fetchAllGaragePublicListingsWithSyncState,
  removePublicListing,
  saveStandalonePublicListing,
  syncAllGaragePublicListings,
  syncVehicleToPublicListing,
} from '../services/publicShowroomService';
import {
  GarageSettings,
  PublicShowroomSettings,
  PublicVehicleListing,
  Vehicle,
} from '../types/garage';
import { useI18n } from '../i18n/I18nContext';
import { getIntlLocale, pickLocalized } from '../utils/i18nUtils';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';
import { DEFAULT_BRAND_PRIMARY_COLOR } from '../utils/voStatusUtils';
import { compressImageFileToDataUrl } from '../utils/documentFileHelpers';
import { getNoAutofillProps } from '../utils/formAutofillUtils';
import {
  buildPublicGaragePayload,
  buildPublicListingPayload,
  getEligibleGarageVehiclesForShowroom,
  getPublicListingId,
  isValidPublicSlug,
  resolveShowroomSettingsFromGarage,
  sanitizePublicPhotos,
  slugifyGarageSlug,
  StandaloneListingValidationErrors,
  validateStandaloneListingInput,
} from '../utils/publicShowroomUtils';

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
  const hasSettingsEditsRef = useRef(false);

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

  // Garage vehicle picker modal state
  const [isGaragePickerOpen, setIsGaragePickerOpen] = useState(false);
  const [garagePickerSearch, setGaragePickerSearch] = useState('');
  const [selectedGarageVehicle, setSelectedGarageVehicle] = useState<Vehicle | null>(null);
  const [garagePublishForm, setGaragePublishForm] = useState<{
    sellingPrice: string;
    powerHp: string;
    color: string;
    description: string;
  }>({
    sellingPrice: '',
    powerHp: '',
    color: '',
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
    year: string;
    mileage: string;
    fuelType: string;
    transmission: string;
    powerHp: string;
    color: string;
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
    year: String(new Date().getFullYear()),
    mileage: '',
    fuelType: '',
    transmission: '',
    powerHp: '',
    color: '',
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

  // Load local + cloud garage settings for this garage
  useEffect(() => {
    let isCancelled = false;
    hasSettingsEditsRef.current = false;
    const localSettings = getGarageSettings(targetGarageId) || DEFAULT_GARAGE_SETTINGS;
    setSettings(localSettings);
    const localSlug = resolveShowroomSettingsFromGarage(localSettings, targetGarageId).slug;
    previousSavedSlugRef.current = localSlug;
    setSlugCheckStatus({ state: 'idle', checkedSlug: localSlug });
    setShowroomFeedback(null);

    if (userId) {
      void fetchGarageSettingsFromCloud(userId, targetGarageId).then((cloudSettings) => {
        if (isCancelled || hasSettingsEditsRef.current) return;
        setSettings((prev) => ({
          ...prev,
          ...cloudSettings,
        }));
        const cloudSlug = resolveShowroomSettingsFromGarage(cloudSettings, targetGarageId).slug;
        if (cloudSlug) {
          previousSavedSlugRef.current = cloudSlug;
        }
      });
    }

    const onSettingsUpdated = () => {
      if (hasSettingsEditsRef.current) return;
      const latest = getGarageSettings(targetGarageId);
      if (latest) {
        setSettings(latest);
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

  const loadShowroomListings = async (slugOverride?: string) => {
    setIsLoadingShowroomListings(true);
    try {
      const slugToUse = slugOverride || currentShowroom.slug;
      const result = await fetchAllGaragePublicListingsWithSyncState(targetGarageId, slugToUse);
      setShowroomListings(result.listings);
      setCloudListingIds(result.cloudIds);
      setHasVerifiedCloudListings(result.cloudCheckSucceeded);
    } finally {
      setIsLoadingShowroomListings(false);
    }
  };

  useEffect(() => {
    void loadShowroomListings();
    const onShowroomUpdated = () => {
      void loadShowroomListings();
    };
    window.addEventListener('autogarage_public_showroom_updated', onShowroomUpdated);
    return () => {
      window.removeEventListener('autogarage_public_showroom_updated', onShowroomUpdated);
    };
  }, [targetGarageId, currentShowroom.slug, vehicles.length]);

  const buildNormalizedShowroom = (base: PublicShowroomSettings): PublicShowroomSettings => {
    const cleanedSlug = slugifyGarageSlug(base.slug || base.title || settings.name || targetGarageId);
    return {
      ...base,
      slug: cleanedSlug,
      title: (base.title || settings.name || 'Garage').trim(),
      city: (base.city || settings.city || '').trim(),
      postalCode: (base.postalCode || settings.postalCode || '').trim(),
      phone: (base.phone || settings.phone || '').trim(),
      whatsapp: (base.whatsapp || base.phone || settings.phone || '').trim(),
      email: (base.email || settings.email || '').trim(),
      accentColor: base.accentColor || settings.brandPrimaryColor || DEFAULT_BRAND_PRIMARY_COLOR,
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
    if (isEmployee || isSyncingShowroom) return;
    setShowroomFeedback(null);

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

    setIsSyncingShowroom(true);
    try {
      const slugCheck = await checkPublicSlugAvailability(cleanedSlug, targetGarageId, resolvedUserId);
      if (!slugCheck.available) {
        setSlugCheckStatus({
          state: slugCheck.reason === 'invalid' ? 'invalid' : 'taken',
          checkedSlug: slugCheck.normalizedSlug,
        });
        setSettingsExpanded(true);
        setShowroomFeedback({
          type: 'error',
          text: L(
            'Ce lien de vitrine est déjà utilisé par un autre garage. Choisissez un autre slug.',
            'Этот адрес витрины уже занят другим гаражом. Выберите другой адрес.',
            'Այս հղումն արդեն զբաղված է այլ ավտոսրահի կողմից։',
            'ეს მისამართი უკვე დაკავებულია სხვა გარაჟის მიერ.'
          ),
        });
        return;
      }

      setSlugCheckStatus({ state: 'available', checkedSlug: cleanedSlug });
      const nextSettings: GarageSettings = {
        ...settings,
        garageId: targetGarageId,
        publicShowroom: normalizedShowroom,
      };
      setSettings(nextSettings);
      await saveGarageSettings(nextSettings, userId, targetGarageId);
      hasSettingsEditsRef.current = false;

      const syncResult = await syncAllGaragePublicListings({
        vehicles,
        settings: nextSettings,
        ownerId: auth.currentUser?.uid || resolvedUserId,
        garageId: targetGarageId,
        previousSlug: previousSavedSlugRef.current,
      });
      previousSavedSlugRef.current = cleanedSlug;
      setShowroomSyncErrors(syncResult.errorsByVehicleId);
      await loadShowroomListings(cleanedSlug);
      onSettingsSaved?.(nextSettings);

      if (!syncResult.profileSynced || syncResult.failedCount > 0) {
        setShowroomFeedback({
          type: 'error',
          text:
            syncResult.profileError ||
            L(
              `Vitrine enregistrée (/v/${cleanedSlug}), mais ${syncResult.failedCount} annonce(s) n'ont pas pu être synchronisées (${syncResult.syncedCount} OK).`,
              `Витрина сохранена (/v/${cleanedSlug}), но ${syncResult.failedCount} авто не удалось синхронизировать с базой (успешно: ${syncResult.syncedCount}).`,
              `Ցուցափեղկը պահպանված է (/v/${cleanedSlug}), բայց ${syncResult.failedCount} հայտարարություն չհաջողվեց համաժամեցնել։`,
              `ვიტრინა შენახულია (/v/${cleanedSlug}), მაგრამ ${syncResult.failedCount} განცხადების სინქრონიზაცია ვერ მოხერხდა.`
            ),
        });
      } else {
        setShowroomFeedback({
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
        });
      }
    } catch (err) {
      setShowroomFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : L('Erreur de synchronisation.', 'Ошибка синхронизации.', 'Համաժամեցման սխալ։', 'სინქრონიზაციის შეცდომა.'),
      });
    } finally {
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
      ownerId: auth.currentUser?.uid || resolvedUserId,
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
      powerHp: v.powerHp ? String(v.powerHp) : '',
      color: v.color || '',
      description: v.publicDescription || '',
    });
  };

  const handleConfirmPublishFromGarage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGarageVehicle || isPublishingFromGarage) return;
    setGaragePublishError(null);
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
      const parsedPower = Number(garagePublishForm.powerHp);
      const updates: Partial<Vehicle> = {
        publishedToPublic: true,
        ...(garagePublishForm.sellingPrice.trim() !== '' &&
        Number.isFinite(parsedPrice) &&
        parsedPrice >= 0
          ? { targetSalePrice: parsedPrice }
          : {}),
        ...(Number.isFinite(parsedPower) && parsedPower > 0
          ? { powerHp: Math.round(parsedPower) }
          : {}),
        ...(garagePublishForm.color.trim() ? { color: garagePublishForm.color.trim() } : {}),
        ...(garagePublishForm.description.trim()
          ? { publicDescription: garagePublishForm.description.trim() }
          : {}),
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
        setSettings(effectiveSettings);
        await saveGarageSettings(effectiveSettings, userId, targetGarageId);
        previousSavedSlugRef.current = effectiveShowroom.slug;
        onSettingsSaved?.(effectiveSettings);
      }

      await updateVehicle(selectedGarageVehicle.id, updates);
      const updatedVehicle: Vehicle = { ...selectedGarageVehicle, ...updates };

      await syncVehicleToPublicListing({
        vehicle: updatedVehicle,
        settings: effectiveSettings,
        ownerId: auth.currentUser?.uid || selectedGarageVehicle.userId || resolvedUserId,
        garageId: targetGarageId,
      });

      setShowroomSyncErrors((prev) => {
        const next = { ...prev };
        delete next[selectedGarageVehicle.id];
        return next;
      });
      await loadShowroomListings(effectiveShowroom.slug);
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
      year: String(new Date().getFullYear()),
      mileage: '',
      fuelType: '',
      transmission: '',
      powerHp: '',
      color: '',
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
      year: String(item.year || new Date().getFullYear()),
      mileage: String(item.mileage ?? ''),
      fuelType: item.fuelType || '',
      transmission: item.transmission || '',
      powerHp: item.powerHp ? String(item.powerHp) : '',
      color: item.color || '',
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
    const inputPayload = {
      brand: listingEditor.brand,
      model: listingEditor.model,
      commercialDesignation: listingEditor.commercialDesignation,
      year: listingEditor.year,
      mileage: listingEditor.mileage,
      fuelType: listingEditor.fuelType,
      transmission: listingEditor.transmission,
      powerHp: listingEditor.powerHp,
      color: listingEditor.color,
      sellingPrice: listingEditor.sellingPrice,
      description: listingEditor.description,
      photos: listingEditor.photos,
      showInGlobalMarketplace: listingEditor.showInGlobalMarketplace,
    };
    const errs = validateStandaloneListingInput(inputPayload);
    setListingFormErrors(errs);
    setListingEditorError(null);
    if (Object.keys(errs).length > 0) return;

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

      if (!isEmployee && (!currentShowroom.enabled || currentShowroom.slug !== cleanedSlug)) {
        setSettings(nextSettings);
        await saveGarageSettings(nextSettings, userId, targetGarageId);
        previousSavedSlugRef.current = cleanedSlug;
        onSettingsSaved?.(nextSettings);
      }

      if (listingEditor.mode === 'edit_inventory' && listingEditor.vehicleId) {
        const vehiclePatch: Partial<Vehicle> = {
          make: listingEditor.brand.trim(),
          model: listingEditor.model.trim(),
          commercialDesignation: listingEditor.commercialDesignation.trim(),
          year: Number(listingEditor.year),
          mileage: Number(listingEditor.mileage),
          fuelType: listingEditor.fuelType.trim(),
          gearbox: listingEditor.transmission.trim(),
          powerHp: listingEditor.powerHp.trim() ? Number(listingEditor.powerHp) : undefined,
          color: listingEditor.color.trim(),
          targetSalePrice: Number(listingEditor.sellingPrice),
          publicDescription: listingEditor.description.trim(),
          photos: sanitizePublicPhotos(listingEditor.photos),
          publishedToPublic: true,
        };
        await updateVehicle(listingEditor.vehicleId, vehiclePatch);
        const existingVeh = vehicles.find((v) => v.id === listingEditor.vehicleId);
        if (existingVeh) {
          await syncVehicleToPublicListing({
            vehicle: { ...existingVeh, ...vehiclePatch },
            settings: nextSettings,
            ownerId: auth.currentUser?.uid || existingVeh.userId || resolvedUserId,
            garageId: targetGarageId,
          });
        }
        setShowroomSyncErrors((prev) => {
          const next = { ...prev };
          delete next[listingEditor.vehicleId!];
          return next;
        });
      } else {
        const savedStandalone = await saveStandalonePublicListing({
          garageId: targetGarageId,
          ownerId: auth.currentUser?.uid || resolvedUserId,
          settings: nextSettings,
          listingId: listingEditor.mode === 'edit_standalone' ? listingEditor.listingId : undefined,
          input: inputPayload,
        });
        setShowroomSyncErrors((prev) => {
          const next = { ...prev };
          delete next[getPublicListingId(savedStandalone)];
          return next;
        });
      }

      await loadShowroomListings(cleanedSlug);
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
      setIsSavingListing(false);
    }
  };

  const handleRetrySyncListing = async (item: PublicVehicleListing) => {
    const id = getPublicListingId(item);
    if (!id || retryingListingId) return;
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
            ownerId: auth.currentUser?.uid || matchedVeh.userId || resolvedUserId,
            garageId: targetGarageId,
          });
        }
      } else {
        await saveStandalonePublicListing({
          garageId: targetGarageId,
          ownerId: auth.currentUser?.uid || resolvedUserId,
          settings: effectiveSettings,
          listingId: id,
          input: {
            brand: item.brand,
            model: item.model,
            commercialDesignation: item.commercialDesignation,
            year: item.year,
            mileage: item.mileage,
            fuelType: item.fuelType,
            transmission: item.transmission,
            powerHp: item.powerHp,
            color: item.color,
            sellingPrice: item.sellingPrice,
            description: item.description,
            photos: item.photos,
            showInGlobalMarketplace: item.showInGlobalMarketplace,
          },
        });
      }
      setShowroomSyncErrors((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      await loadShowroomListings(normalizedShowroom.slug);
    } catch (err) {
      setShowroomSyncErrors((prev) => ({
        ...prev,
        [id]: err instanceof Error ? err.message : 'Erreur de synchronisation',
      }));
    } finally {
      setRetryingListingId(null);
    }
  };

  const handleDeleteShowroomListing = async (item: PublicVehicleListing) => {
    const id = getPublicListingId(item);
    if (!id) return;
    const isStandalone = item.source === 'standalone' || item.vehicleId === null;
    if (isStandalone) {
      await deleteStandalonePublicListing(id);
    } else if (item.vehicleId) {
      await updateVehicle(item.vehicleId, { publishedToPublic: false });
      await removePublicListing(id);
    }
    setConfirmDeleteListingId(null);
    await loadShowroomListings();
  };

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
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 flex items-center justify-center shrink-0">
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
                      ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                      : 'bg-amber-500/10 text-amber-500 border-amber-500/30'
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
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-500'
                    : 'bg-[var(--background)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                }`}
              >
                <span
                  className={`w-7 h-4 rounded-full relative transition-colors ${
                    currentShowroom.enabled ? 'bg-emerald-500' : 'bg-[var(--border)]'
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
                className="h-9 px-3.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition inline-flex items-center gap-1.5 cursor-pointer"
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
                <Globe className="w-3.5 h-3.5 text-emerald-500" />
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
                      className="w-4 h-4 rounded border-[var(--border)] text-emerald-500 shrink-0"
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
                            ? 'text-emerald-500'
                            : slugCheckStatus.state === 'checking'
                            ? 'text-[var(--muted-foreground)]'
                            : 'text-red-500'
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
                        onClick={() =>
                          updateShowroomField({
                            title: settings.name || '',
                            city: settings.city || '',
                            postalCode: settings.postalCode || '',
                            phone: settings.phone || '',
                            whatsapp: settings.phone || '',
                            email: settings.email || '',
                          })
                        }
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
                        {L('Présentation du garage', 'Описание гаража для покупателей', 'Նկարագրություն գնորդների համար', 'გარაჟის აღწერა')}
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

                  <div className="flex justify-end">
                    <button
                      type="button"
                      data-testid="showroom-save-settings-btn"
                      disabled={isSyncingShowroom}
                      onClick={() => void persistAndSyncShowroomSettings()}
                      className="h-9 px-5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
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
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
                : 'bg-red-500/10 border-red-500/30 text-red-500'
            }`}
          >
            {showroomFeedback.text}
          </div>
        )}
      </div>

      {/* Listings Management Section */}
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
                              ? 'bg-sky-500/10 text-sky-500 border-sky-500/30'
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
                            className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-500/10 text-red-500 border border-red-500/30 inline-flex items-center gap-1"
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
                            className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-500 border border-emerald-500/30 inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>
                              {L('En ligne', 'На сайте', 'Կայքում է', 'საიტზეა')}
                            </span>
                          </span>
                        ) : (
                          <span
                            data-testid={`showroom-listing-sync-off-${listingId}`}
                            className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/30"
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
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0 sm:justify-end">
                    {hasSyncError && (
                      <button
                        type="button"
                        data-testid={`showroom-retry-listing-${listingId}`}
                        disabled={retryingListingId === listingId}
                        onClick={() => void handleRetrySyncListing(item)}
                        className="h-8 px-2.5 rounded-lg bg-red-500/10 border border-red-500/30 hover:bg-red-500/20 text-[11px] font-bold text-red-500 inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-60"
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
                        className="h-8 px-2.5 rounded-lg bg-[var(--card)] border border-[var(--border)] hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-500 text-[11px] font-semibold text-[var(--muted-foreground)] inline-flex items-center gap-1 transition cursor-pointer"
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

      {/* Modal 1: Add Vehicle from Garage Picker & Public Price/Description Pre-fill */}
      {isGaragePickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="showroom-garage-picker-modal"
          className="fixed inset-0 z-[95] bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          onClick={() => !isPublishingFromGarage && setIsGaragePickerOpen(false)}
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
                      <label htmlFor="garage-pub-power" className={labelClass}>
                        {L('Puissance (ch)', 'Мощность (л.с.)', 'Հզորություն', 'სიმძლავრე')}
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
                      <label htmlFor="garage-pub-color" className={labelClass}>
                        {L('Couleur', 'Цвет', 'Գույն', 'ფერი')}
                      </label>
                      <input
                        id="garage-pub-color"
                        data-testid="showroom-garage-pub-color"
                        type="text"
                        value={garagePublishForm.color}
                        onChange={(e) =>
                          setGaragePublishForm((prev) => ({ ...prev, color: e.target.value }))
                        }
                        placeholder="Gris"
                        className={inputClass}
                      />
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

                  {garagePublishError && (
                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-semibold text-red-500">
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
                    className="h-9 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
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
          onClick={() => !isSavingListing && setListingEditor((prev) => ({ ...prev, isOpen: false }))}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col"
          >
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-500 border border-emerald-500/25 flex items-center justify-center shrink-0">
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

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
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
                    placeholder="Audi"
                    className={`${inputClass} ${listingFormErrors.brand ? 'border-red-500' : ''}`}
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
                    placeholder="A4"
                    className={`${inputClass} ${listingFormErrors.model ? 'border-red-500' : ''}`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="listing-editor-trim" className={labelClass}>
                  {L('Finition / Motorisation', 'Комплектация / модификация', 'Համալրում / մոդիֆիկացիա', 'კომპლექტაცია')}
                </label>
                <input
                  id="listing-editor-trim"
                  data-testid="listing-editor-trim-input"
                  type="text"
                  value={listingEditor.commercialDesignation}
                  onChange={(e) =>
                    setListingEditor((prev) => ({ ...prev, commercialDesignation: e.target.value }))
                  }
                  placeholder="2.0 TDI 150ch S-Line S-Tronic"
                  className={inputClass}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="listing-editor-year" className={labelClass}>
                    {L('Année *', 'Год *', 'Տարեթիվ *', 'წელი *')}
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
                    className={`${inputClass} ${listingFormErrors.year ? 'border-red-500' : ''}`}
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
                    className={`${inputClass} ${listingFormErrors.mileage ? 'border-red-500' : ''}`}
                  />
                </div>
                <div>
                  <label htmlFor="listing-editor-price" className={labelClass}>
                    {L('Prix de vente (€) *', 'Цена продажи (€) *', 'Գին (€) *', 'ფასი (€) *')}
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
                    className={`${inputClass} ${listingFormErrors.sellingPrice ? 'border-red-500' : ''}`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="listing-editor-fuel" className={labelClass}>
                    {L('Énergie', 'Топливо', 'Վառելիք', 'საწვავი')}
                  </label>
                  <input
                    id="listing-editor-fuel"
                    data-testid="listing-editor-fuel-input"
                    type="text"
                    value={listingEditor.fuelType}
                    onChange={(e) => setListingEditor((prev) => ({ ...prev, fuelType: e.target.value }))}
                    placeholder="Diesel / Essence"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="listing-editor-tx" className={labelClass}>
                    {L('Boîte', 'КПП', 'Փոխանցումատուփ', 'კოლოფი')}
                  </label>
                  <input
                    id="listing-editor-tx"
                    data-testid="listing-editor-tx-input"
                    type="text"
                    value={listingEditor.transmission}
                    onChange={(e) =>
                      setListingEditor((prev) => ({ ...prev, transmission: e.target.value }))
                    }
                    placeholder="Automatique"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="listing-editor-power" className={labelClass}>
                    {L('Puissance (ch)', 'Мощность (л.с.)', 'Հզորություն', 'სიმძლავრე')}
                  </label>
                  <input
                    id="listing-editor-power"
                    data-testid="listing-editor-power-input"
                    type="number"
                    min={1}
                    value={listingEditor.powerHp}
                    onChange={(e) => setListingEditor((prev) => ({ ...prev, powerHp: e.target.value }))}
                    placeholder="150"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="listing-editor-color" className={labelClass}>
                    {L('Couleur', 'Цвет', 'Գույն', 'ფერი')}
                  </label>
                  <input
                    id="listing-editor-color"
                    data-testid="listing-editor-color-input"
                    type="text"
                    value={listingEditor.color}
                    onChange={(e) => setListingEditor((prev) => ({ ...prev, color: e.target.value }))}
                    placeholder="Noir"
                    className={inputClass}
                  />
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
                  onChange={(e) => setListingEditor((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder={L(
                    'Historique complet, révision effectuée, garantie 12 mois...',
                    'Полная история обслуживания, пройдено ТО, гарантия...',
                    'Ամբողջական պատմություն, երաշխիք...',
                    'სრული სერვისის ისტორია, გარანტია...'
                  )}
                  className={inputClass}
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
                    className="w-4 h-4 rounded border-[var(--border)] text-emerald-500 shrink-0"
                  />
                </label>
              )}

              {listingEditorError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs font-semibold text-red-500">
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
                className="h-9 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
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
