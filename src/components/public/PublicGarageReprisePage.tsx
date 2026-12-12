import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CarFront,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Flame,
  Fuel,
  Gauge,
  ImagePlus,
  Leaf,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  X,
  Zap,
} from 'lucide-react';
import {
  PublicGarageProfile,
  RepriseCondition,
  ReprisePreferredContact,
  RepriseRequest,
} from '../../types/garage';
import {
  fetchPublicGarageBySlug,
  submitRepriseRequest,
  uploadReprisePhotos,
} from '../../services/publicShowroomService';
import { sendRepriseEmailToGarage } from '../../services/emailNotificationService';
import {
  buildPublicVehiclesPath,
  formatPublicGarageFullAddress,
  getRepriseConditionLabel,
  getReprisePreferredContactLabel,
  getRepriseYearOptions,
  getVisibleRepriseStepCount,
  isAllowedRepriseImageFile,
  isGarageRepriseEnabled,
  MAX_REPRISE_PHOTOS,
  normalizeWhatsappHref,
  REPRISE_BODY_TYPE_OPTIONS,
  REPRISE_DOORS_OPTIONS,
  REPRISE_FUEL_OPTIONS,
  REPRISE_OTHER_BRAND_VALUE,
  REPRISE_OTHER_MODEL_VALUE,
  REPRISE_POPULAR_BRAND_MODELS,
  REPRISE_POPULAR_BRAND_NAMES,
  REPRISE_SELL_TIMELINE_OPTIONS,
  REPRISE_TRANSMISSION_STEP_OPTIONS,
  RepriseBodyType,
  RepriseValidationErrors,
  validateRepriseRequestInput,
} from '../../utils/publicShowroomUtils';
import { normalizeFrenchText } from '../../utils/geoUtils';
import { PublicGarageFooter, PublicGarageHeader } from './PublicGarageChrome';

interface PublicGarageReprisePageProps {
  slug: string;
  onBackToGarage: () => void;
  onNavigateVehicles?: () => void;
  onNavigateContact?: () => void;
  onNavigateMarketplace: () => void;
}

const STEP_CONDITION_BUTTONS: ReadonlyArray<{
  value: RepriseCondition;
  label: string;
  hint: string;
}> = [
  { value: 'excellent', label: 'Excellent', hint: 'Comme neuf, aucun frais' },
  { value: 'bon', label: 'Bon', hint: 'Usure normale, suivi régulier' },
  { value: 'moyen', label: 'Moyen', hint: 'Quelques traces ou petits frais' },
  { value: 'a_reviser', label: 'À réviser', hint: 'Réparations ou entretien à prévoir' },
];

const CONTACT_CHANNEL_BUTTONS: ReadonlyArray<{
  value: ReprisePreferredContact;
  label: string;
}> = [
  { value: 'phone', label: 'Téléphone' },
  { value: 'email', label: 'E-mail' },
  { value: 'whatsapp', label: 'WhatsApp' },
];

/** Clean monochrome side-profile vector silhouettes for each French body type. */
const BodyTypeSilhouette: React.FC<{ bodyType: RepriseBodyType; className?: string }> = ({
  bodyType,
  className = 'w-14 h-7',
}) => {
  switch (bodyType) {
    case 'Citadine':
      return (
        <svg viewBox="0 0 80 36" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M12 25H9a2 2 0 0 1-2-2v-4.5c0-1.1.7-2.1 1.7-2.5L18 13l7-6.5A4 4 0 0 1 27.7 5.5H49a4 4 0 0 1 3.6 2.2L57.5 17l6.5 1.2a3 3 0 0 1 2.5 3V23a2 2 0 0 1-2 2h-3" />
          <path d="M26 25h22" />
          <circle cx="19" cy="25.5" r="5" />
          <circle cx="55" cy="25.5" r="5" />
          <path d="M21 15h33" strokeWidth="1.5" />
          <path d="M38 6v9" strokeWidth="1.5" />
        </svg>
      );
    case 'Berline':
      return (
        <svg viewBox="0 0 80 36" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M11 25H7a2 2 0 0 1-2-2v-3.5c0-1.2.8-2.3 2-2.6L19 14l9-7.2A4 4 0 0 1 30.5 6H48a4 4 0 0 1 2.9 1.3L57.5 14l11.5 1.8a3 3 0 0 1 2.5 3V23a2 2 0 0 1-2 2h-3.5" />
          <path d="M25 25h26" />
          <circle cx="18" cy="25.5" r="5" />
          <circle cx="58.5" cy="25.5" r="5" />
          <path d="M22 14.5h33" strokeWidth="1.5" />
          <path d="M40 6.5v8" strokeWidth="1.5" />
        </svg>
      );
    case 'Break':
      return (
        <svg viewBox="0 0 80 36" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M11 25H7a2 2 0 0 1-2-2v-4c0-1.1.7-2.1 1.8-2.5L18 13.5l8-6.7A4 4 0 0 1 28.6 6h33.5a3.5 3.5 0 0 1 3.4 2.7l2.2 8.8 2.8 1.2a2.5 2.5 0 0 1 1.5 2.3v2a2 2 0 0 1-2 2h-4" />
          <path d="M25 25h27" />
          <circle cx="18" cy="25.5" r="5" />
          <circle cx="59" cy="25.5" r="5" />
          <path d="M21 14.2h44" strokeWidth="1.5" />
          <path d="M38 6.5v7.7M53 6.5v7.7" strokeWidth="1.5" />
        </svg>
      );
    case 'SUV / 4x4':
      return (
        <svg viewBox="0 0 80 36" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M12 24H8a2 2 0 0 1-2-2v-6a3 3 0 0 1 2.4-2.9L19 11l6.5-6A3.5 3.5 0 0 1 28 4h32.5a3.5 3.5 0 0 1 3.4 2.6L66 14l4 1.2a2.8 2.8 0 0 1 2 2.7V22a2 2 0 0 1-2 2h-4" />
          <path d="M27 24h23" />
          <circle cx="19.5" cy="24.5" r="5.8" />
          <circle cx="58" cy="24.5" r="5.8" />
          <path d="M21.5 13h42.5" strokeWidth="1.5" />
          <path d="M39 4.5V13M54 4.5V13" strokeWidth="1.5" />
        </svg>
      );
    case 'Coupé / Cabriolet':
      return (
        <svg viewBox="0 0 80 36" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M12 25H7a2 2 0 0 1-2-2v-2.8a3 3 0 0 1 2.2-2.9L21 14.5l10-6.2A4.5 4.5 0 0 1 33.4 7.5H46a5 5 0 0 1 3.6 1.5l7.4 6.5 13 1.7a2.8 2.8 0 0 1 2.5 2.8V23a2 2 0 0 1-2 2h-4" />
          <path d="M26 25h25" />
          <circle cx="19" cy="25.5" r="4.8" />
          <circle cx="58.5" cy="25.5" r="4.8" />
          <path d="M24 15.5h31" strokeWidth="1.5" />
        </svg>
      );
    case 'Monospace':
      return (
        <svg viewBox="0 0 80 36" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M12 25H8a2 2 0 0 1-2-2v-5c0-1.3.7-2.6 1.8-3.3L16 9.5l6.5-4.3A4 4 0 0 1 24.7 4.5h37.8a3.5 3.5 0 0 1 3.4 2.8l2.5 11.5a3 3 0 0 1 .1.7V23a2 2 0 0 1-2 2h-4" />
          <path d="M26 25h24" />
          <circle cx="19" cy="25.5" r="5.2" />
          <circle cx="57.5" cy="25.5" r="5.2" />
          <path d="M16 14.2h49.5" strokeWidth="1.5" />
          <path d="M34 5v9.2M51 5v9.2" strokeWidth="1.5" />
        </svg>
      );
    case 'Utilitaire':
      return (
        <svg viewBox="0 0 80 36" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M12 25H8a2 2 0 0 1-2-2v-6.2a3 3 0 0 1 1.9-2.8L16 11l4.8-5.7A3 3 0 0 1 23.1 4.2H68a3 3 0 0 1 3 3V23a2 2 0 0 1-2 2h-4" />
          <path d="M26 25h25" />
          <circle cx="19" cy="25.5" r="5.2" />
          <circle cx="58.5" cy="25.5" r="5.2" />
          <path d="M18 13.5h15V4.5" strokeWidth="1.5" />
          <path d="M33 13.5v11.5" strokeWidth="1.3" strokeDasharray="2.5 2.5" />
        </svg>
      );
  }
};

const FuelIcon: React.FC<{ fuel: string; className?: string }> = ({
  fuel,
  className = 'w-4 h-4 shrink-0',
}) => {
  switch (fuel) {
    case 'Électrique':
      return <Zap className={className} aria-hidden="true" />;
    case 'Hybride':
      return <Leaf className={className} aria-hidden="true" />;
    case 'Essence':
      return <Flame className={className} aria-hidden="true" />;
    case 'GPL':
      return <Gauge className={className} aria-hidden="true" />;
    default:
      return <Fuel className={className} aria-hidden="true" />;
  }
};

export const PublicGarageReprisePage: React.FC<PublicGarageReprisePageProps> = ({
  slug,
  onBackToGarage,
  onNavigateVehicles,
  onNavigateContact,
  onNavigateMarketplace,
}) => {
  const [loading, setLoading] = useState(true);
  const [garage, setGarage] = useState<PublicGarageProfile | null>(null);

  // Step 1: Vehicle identification
  const [selectedBrandKey, setSelectedBrandKey] = useState('');
  const [customBrand, setCustomBrand] = useState('');
  const [brandDropdownOpen, setBrandDropdownOpen] = useState(false);
  const [brandSearch, setBrandSearch] = useState('');

  const [selectedModelKey, setSelectedModelKey] = useState('');
  const [customModel, setCustomModel] = useState('');
  const [year, setYear] = useState('');

  // Step 2: Body type
  const [bodyType, setBodyType] = useState('');

  // Step 3: Fuel
  const [fuelType, setFuelType] = useState('');

  // Step 4: Transmission, doors, optional version
  const [transmission, setTransmission] = useState('');
  const [doors, setDoors] = useState('');
  const [version, setVersion] = useState('');

  // Step 5: Mileage, license plate, condition, timeline, free text notes, client coordinates
  const [mileage, setMileage] = useState('');
  const [licensePlate, setLicensePlate] = useState('');
  const [condition, setCondition] = useState<RepriseCondition | ''>('bon');
  const [sellTimeline, setSellTimeline] = useState<string>(REPRISE_SELL_TIMELINE_OPTIONS[0]);
  const [notes, setNotes] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [preferredContact, setPreferredContact] = useState<ReprisePreferredContact>('phone');

  // Optional vehicle photo attachments (up to 5)
  const [selectedPhotos, setSelectedPhotos] = useState<
    Array<{ id: string; file: File; previewUrl: string; name: string }>
  >([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isUploadingPhotos, setIsUploadingPhotos] = useState(false);

  // Submission state
  const [errors, setErrors] = useState<RepriseValidationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedRequest, setSubmittedRequest] = useState<RepriseRequest | null>(null);

  const brandBoxRef = useRef<HTMLDivElement | null>(null);
  const brandSearchRef = useRef<HTMLInputElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const livePreviewUrlsRef = useRef<string[]>([]);
  const step2Ref = useRef<HTMLElement | null>(null);
  const step3Ref = useRef<HTMLElement | null>(null);
  const step4Ref = useRef<HTMLElement | null>(null);
  const step5Ref = useRef<HTMLElement | null>(null);
  const prevVisibleStepRef = useRef<number>(1);

  useEffect(() => {
    livePreviewUrlsRef.current = selectedPhotos.map((item) => item.previewUrl);
  }, [selectedPhotos]);

  useEffect(() => {
    return () => {
      for (const url of livePreviewUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      const profile = await fetchPublicGarageBySlug(slug);
      if (cancelled) return;
      setGarage(profile);
      setLoading(false);
    };
    void load();

    const onLocalUpdate = () => {
      void load();
    };
    window.addEventListener('autogarage_public_showroom_updated', onLocalUpdate);
    return () => {
      cancelled = true;
      window.removeEventListener('autogarage_public_showroom_updated', onLocalUpdate);
    };
  }, [slug]);

  useEffect(() => {
    const titleBase = garage?.title ? `Estimation de reprise — ${garage.title}` : 'Estimation de reprise';
    document.title = titleBase;
  }, [garage?.title]);

  useEffect(() => {
    if (!brandDropdownOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (brandBoxRef.current && !brandBoxRef.current.contains(event.target as Node)) {
        setBrandDropdownOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setBrandDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    const timer = window.setTimeout(() => brandSearchRef.current?.focus(), 20);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [brandDropdownOpen]);

  const yearOptions = useMemo(() => getRepriseYearOptions(1995), []);

  const allBrandCatalog = useMemo(() => {
    const popularSet = new Set<string>(REPRISE_POPULAR_BRAND_NAMES);
    const others = Object.keys(REPRISE_POPULAR_BRAND_MODELS)
      .filter((b) => !popularSet.has(b))
      .sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }));
    return {
      popular: [...REPRISE_POPULAR_BRAND_NAMES],
      others,
    };
  }, []);

  const filteredBrands = useMemo(() => {
    const q = normalizeFrenchText(brandSearch);
    if (!q) return allBrandCatalog;
    return {
      popular: allBrandCatalog.popular.filter((b) => normalizeFrenchText(b).includes(q)),
      others: allBrandCatalog.others.filter((b) => normalizeFrenchText(b).includes(q)),
    };
  }, [allBrandCatalog, brandSearch]);

  const isCustomBrand = selectedBrandKey === REPRISE_OTHER_BRAND_VALUE;
  const resolvedBrand = isCustomBrand ? customBrand.trim() : selectedBrandKey.trim();

  const modelsForBrand = useMemo(() => {
    if (!selectedBrandKey || isCustomBrand) return [];
    return REPRISE_POPULAR_BRAND_MODELS[selectedBrandKey] || [];
  }, [selectedBrandKey, isCustomBrand]);

  const isCustomModel = isCustomBrand || selectedModelKey === REPRISE_OTHER_MODEL_VALUE;
  const resolvedModel = isCustomModel ? customModel.trim() : selectedModelKey.trim();

  const visibleStepCount = useMemo(
    () =>
      getVisibleRepriseStepCount({
        brand: resolvedBrand,
        model: resolvedModel,
        year,
        bodyType,
        fuelType,
        transmission,
        doors,
      }),
    [resolvedBrand, resolvedModel, year, bodyType, fuelType, transmission, doors]
  );

  // Smoothly scroll newly unlocked step into view once when progressing forward
  useEffect(() => {
    const prev = prevVisibleStepRef.current;
    prevVisibleStepRef.current = visibleStepCount;
    if (visibleStepCount <= prev || submittedRequest) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const targetRef =
      visibleStepCount === 2
        ? step2Ref
        : visibleStepCount === 3
          ? step3Ref
          : visibleStepCount === 4
            ? step4Ref
            : step5Ref;
    window.setTimeout(() => {
      targetRef.current?.scrollIntoView({
        behavior: prefersReduced ? 'auto' : 'smooth',
        block: 'nearest',
      });
    }, 60);
  }, [visibleStepCount, submittedRequest]);

  const accentColor = garage?.accentColor || '#1E3A5F';
  const whatsappHref = normalizeWhatsappHref(garage?.whatsapp);
  const fullAddress = garage ? formatPublicGarageFullAddress(garage) : '';
  const backHref = `/v/${encodeURIComponent(garage?.slug || slug)}`;
  const repriseAllowed = Boolean(garage && garage.enabled && isGarageRepriseEnabled(garage));

  const clearFieldError = (...keys: (keyof RepriseValidationErrors)[]) => {
    setErrors((prev) => {
      const next = { ...prev };
      for (const k of keys) next[k] = undefined;
      return next;
    });
    if (submitError) {
      setSubmitError(null);
    }
  };

  const handleSelectBrand = (brandKey: string) => {
    setSelectedBrandKey(brandKey);
    setSelectedModelKey('');
    setCustomModel('');
    if (brandKey === REPRISE_OTHER_BRAND_VALUE) {
      if (brandSearch.trim() && !customBrand.trim()) {
        setCustomBrand(brandSearch.trim());
      }
    } else {
      setCustomBrand('');
    }
    setBrandSearch('');
    setBrandDropdownOpen(false);
    clearFieldError('brand', 'model');
  };

  const handleResetWizard = () => {
    setSelectedBrandKey('');
    setCustomBrand('');
    setBrandSearch('');
    setSelectedModelKey('');
    setCustomModel('');
    setYear('');
    setBodyType('');
    setFuelType('');
    setTransmission('');
    setDoors('');
    setVersion('');
    setMileage('');
    setLicensePlate('');
    setCondition('bon');
    setSellTimeline(REPRISE_SELL_TIMELINE_OPTIONS[0]);
    setNotes('');
    for (const item of selectedPhotos) {
      URL.revokeObjectURL(item.previewUrl);
    }
    setSelectedPhotos([]);
    setPhotoError(null);
    if (photoInputRef.current) {
      photoInputRef.current.value = '';
    }
    setClientName('');
    setClientPhone('');
    setClientEmail('');
    setPreferredContact('phone');
    setErrors({});
    setSubmitError(null);
    setSubmittedRequest(null);
    prevVisibleStepRef.current = 1;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePhotoSelection = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);
    const remaining = MAX_REPRISE_PHOTOS - selectedPhotos.length;
    if (remaining <= 0) {
      setPhotoError(`Vous pouvez ajouter jusqu’à ${MAX_REPRISE_PHOTOS} photos maximum.`);
      if (photoInputRef.current) photoInputRef.current.value = '';
      return;
    }

    const accepted: Array<{ id: string; file: File; previewUrl: string; name: string }> = [];
    let rejectedCount = 0;
    let truncatedByLimit = false;

    for (const file of incoming) {
      if (!isAllowedRepriseImageFile(file)) {
        rejectedCount += 1;
        continue;
      }
      if (accepted.length >= remaining) {
        truncatedByLimit = true;
        continue;
      }
      accepted.push({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
        name: file.name,
      });
    }

    if (accepted.length > 0) {
      setSelectedPhotos((prev) => [...prev, ...accepted]);
      setSubmitError(null);
    }

    if (rejectedCount > 0 && truncatedByLimit) {
      setPhotoError(
        `Certains fichiers ont été ignorés (formats JPG, PNG ou WebP jusqu’à 10 Mo, maximum ${MAX_REPRISE_PHOTOS} photos).`
      );
    } else if (rejectedCount > 0) {
      setPhotoError('Formats acceptés : JPG, PNG ou WebP (10 Mo maximum par photo).');
    } else if (truncatedByLimit) {
      setPhotoError(`Maximum ${MAX_REPRISE_PHOTOS} photos autorisées.`);
    } else {
      setPhotoError(null);
    }

    if (photoInputRef.current) {
      photoInputRef.current.value = '';
    }
  };

  const handleRemovePhoto = (photoId: string) => {
    setSelectedPhotos((prev) => {
      const target = prev.find((item) => item.id === photoId);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== photoId);
    });
    setPhotoError(null);
    setSubmitError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!garage || isSubmitting) return;

    const inputPayload = {
      licensePlate,
      brand: resolvedBrand,
      model: resolvedModel,
      year,
      bodyType,
      fuelType,
      transmission,
      doors,
      version,
      mileage,
      condition,
      sellTimeline,
      notes,
      clientName,
      clientPhone,
      clientEmail,
      preferredContact,
    };

    const validationErrors = validateRepriseRequestInput(inputPayload);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      if (validationErrors.licensePlate) {
        setSubmitError("Veuillez renseigner le numéro d'immatriculation du véhicule.");
      } else if (validationErrors.mileage) {
        setSubmitError('Veuillez indiquer le kilométrage actuel de votre véhicule.');
      } else if (validationErrors.clientName) {
        setSubmitError('Veuillez indiquer votre nom et prénom.');
      } else if (validationErrors.clientPhone) {
        setSubmitError('Veuillez saisir un numéro de téléphone valide (au moins 6 chiffres).');
      } else if (
        validationErrors.clientEmail &&
        preferredContact === 'email' &&
        !clientEmail.trim()
      ) {
        setSubmitError(
          'Veuillez renseigner votre adresse e-mail afin de recevoir votre estimation par e-mail.'
        );
      } else {
        setSubmitError('Veuillez vérifier les champs obligatoires signalés en rouge.');
      }
      return;
    }

    setErrors({});
    setSubmitError(null);
    setIsSubmitting(true);

    try {
      let uploadedPhotoUrls: string[] = [];
      if (selectedPhotos.length > 0) {
        setIsUploadingPhotos(true);
        try {
          uploadedPhotoUrls = await uploadReprisePhotos(
            garage,
            selectedPhotos.map((item) => item.file)
          );
        } catch {
          setSubmitError(
            'Impossible de téléverser vos photos pour le moment. Vous pouvez réessayer ou envoyer votre demande sans photo.'
          );
          return;
        } finally {
          setIsUploadingPhotos(false);
        }
      }

      const saved = await submitRepriseRequest({
        garage,
        input: {
          ...inputPayload,
          ...(uploadedPhotoUrls.length > 0 ? { photoUrls: uploadedPhotoUrls } : {}),
        },
      });

      const targetEmail = garage.repriseEmail?.trim() || garage.email?.trim() || '';
      if (targetEmail) {
        const { id: _id, createdAt: _createdAt, ...requestData } = saved;
        void sendRepriseEmailToGarage(targetEmail, garage.title, requestData).catch(() => {});
      }

      setSubmittedRequest(saved);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setSubmitError(
        'Une erreur est survenue lors de l’envoi de votre demande. Veuillez réessayer.'
      );
    } finally {
      setIsUploadingPhotos(false);
      setIsSubmitting(false);
    }
  };

  const progressRatio = submittedRequest ? 1 : visibleStepCount / 5;
  const mileageNumeric =
    mileage.trim() !== '' && Number.isFinite(Number(mileage)) ? Math.round(Number(mileage)) : null;

  const summaryRows: ReadonlyArray<{ label: string; value: string | null }> = [
    { label: 'Marque', value: resolvedBrand || null },
    { label: 'Modèle', value: resolvedModel || null },
    { label: 'Année', value: year || null },
    { label: 'Carrosserie', value: bodyType || null },
    { label: 'Carburant', value: fuelType || null },
    {
      label: 'Boîte de vitesses',
      value: transmission
        ? transmission.replace('Boîte de vitesses ', '').replace(/^./, (c) => c.toUpperCase())
        : null,
    },
    { label: 'Portières', value: doors || null },
    ...(version.trim() ? [{ label: 'Version', value: version.trim() }] : []),
    {
      label: 'Kilométrage',
      value: mileageNumeric !== null && mileageNumeric >= 0 ? `${mileageNumeric.toLocaleString('fr-FR')} km` : null,
    },
    { label: 'Immatriculation', value: licensePlate.trim() || null },
    {
      label: 'État général',
      value:
        visibleStepCount >= 5 && condition
          ? STEP_CONDITION_BUTTONS.find((c) => c.value === condition)?.label || null
          : null,
    },
    {
      label: 'Délai souhaité',
      value: visibleStepCount >= 5 && sellTimeline ? sellTimeline : null,
    },
  ];

  const brandTriggerLabel = isCustomBrand
    ? 'Autre marque'
    : selectedBrandKey || 'Sélectionner ou rechercher une marque';

  const selectBaseClass =
    'w-full h-11 px-3.5 rounded-xl bg-white border text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 transition cursor-pointer disabled:bg-stone-100 disabled:text-slate-400 disabled:cursor-not-allowed';

  const inputBaseClass =
    'w-full h-11 px-3.5 rounded-xl bg-white border text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 transition';

  return (
    <div
      data-testid="public-garage-reprise-page"
      className="public-storefront-root min-h-screen bg-stone-50 text-slate-900 flex flex-col"
    >
      <PublicGarageHeader
        slug={slug}
        garage={garage}
        activePage="reprise"
        showNav={!loading && Boolean(garage?.enabled)}
        onNavigateHome={onBackToGarage}
        onNavigateVehicles={() => {
          if (onNavigateVehicles) {
            onNavigateVehicles();
            return;
          }
          window.history.pushState({}, '', buildPublicVehiclesPath(garage?.slug || slug));
          window.dispatchEvent(new PopStateEvent('popstate'));
        }}
        onNavigateReprise={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        onNavigateContact={() => {
          if (onNavigateContact) {
            onNavigateContact();
            return;
          }
          window.history.pushState({}, '', `${backHref}#contact-acces`);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }}
      />

      {loading ? (
        <main className="flex-1 flex flex-col items-center justify-center py-24 px-4 gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-slate-500" />
          <p className="text-sm font-medium text-slate-500">
            Chargement du formulaire d’estimation...
          </p>
        </main>
      ) : !garage || !garage.enabled ? (
        <main className="flex-1 max-w-xl mx-auto px-4 py-20 text-center space-y-5">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
            Garage introuvable
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            La vitrine demandée n’est pas disponible actuellement. Vous pouvez consulter l’ensemble des véhicules disponibles sur le catalogue global.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onNavigateMarketplace}
              className="h-10 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition cursor-pointer whitespace-nowrap"
            >
              Voir le catalogue global
            </button>
          </div>
        </main>
      ) : !repriseAllowed ? (
        <main className="flex-1 max-w-xl mx-auto px-4 py-20 text-center space-y-5">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950">
            Service de reprise indisponible
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {garage.title} ne propose pas l’estimation de reprise en ligne pour le moment. Contactez directement l’équipe ou découvrez les véhicules disponibles.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={backHref}
              onClick={(e) => {
                e.preventDefault();
                onBackToGarage();
              }}
              style={{ backgroundColor: accentColor }}
              className="h-10 px-5 rounded-xl text-white text-sm font-bold inline-flex items-center gap-2 hover:opacity-90 transition whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Retour au garage</span>
            </a>
          </div>
        </main>
      ) : (
        <>
          {/* Compact Branded Hero Banner so Step 1 opens directly above the fold */}
          <section
            style={{
              background: `linear-gradient(135deg, #0f172a 0%, ${accentColor} 100%)`,
            }}
            className="text-white border-b border-slate-900/10"
          >
            <div className="max-w-6xl mx-auto px-4 sm:px-6 py-7 sm:py-9 space-y-2">
              <p className="text-xs sm:text-sm font-medium text-white/80">
                Estimation gratuite et sans engagement
              </p>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white text-balance max-w-2xl">
                Estimez la reprise de votre véhicule
              </h1>
              <p className="text-xs sm:text-sm text-slate-200 max-w-2xl leading-relaxed">
                Décrivez votre voiture étape par étape pour recevoir une offre personnalisée de{' '}
                <span className="font-semibold text-white">{garage.title}</span>
                <span aria-hidden="true"> · </span>
                Réponse sous 24h ouvrées
                <span aria-hidden="true"> · </span>
                Avec ou sans achat
              </p>
            </div>
          </section>

          <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-7 sm:py-10">
            {submittedRequest ? (
              /* Confirmation Screen */
              <section
                data-testid="reprise-confirmation-screen"
                className="max-w-2xl mx-auto bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5"
              >
                <div className="space-y-2.5">
                  <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
                    Votre demande d’estimation a bien été envoyée
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    Merci <strong className="text-slate-950">{submittedRequest.clientName}</strong>.{' '}
                    <strong className="text-slate-950">{garage.title}</strong> a enregistré la fiche de votre véhicule et vous recontactera prochainement par{' '}
                    <strong className="text-slate-950">
                      {getReprisePreferredContactLabel(submittedRequest.preferredContact).toLowerCase()}
                    </strong>
                    .
                  </p>
                </div>

                {/* Recap Definition List */}
                <dl className="divide-y divide-stone-100 border-t border-b border-stone-200 text-sm">
                  <div className="py-2 flex items-baseline justify-between gap-4">
                    <dt className="text-slate-600">Véhicule</dt>
                    <dd className="font-semibold text-slate-950 text-right tabular-nums">
                      {submittedRequest.brand} {submittedRequest.model} ({submittedRequest.year})
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-slate-500">Immatriculation</dt>
                    <dd
                      data-testid="reprise-confirmation-plate"
                      className="font-mono font-bold tracking-wider text-slate-950 text-right"
                    >
                      {submittedRequest.licensePlate || '—'}
                    </dd>
                  </div>
                  {submittedRequest.version && (
                    <div className="py-2.5 flex items-baseline justify-between gap-4">
                      <dt className="text-slate-500">Version / Finition</dt>
                      <dd className="font-semibold text-slate-900 text-right">
                        {submittedRequest.version}
                      </dd>
                    </div>
                  )}
                  {submittedRequest.bodyType && (
                    <div className="py-2.5 flex items-baseline justify-between gap-4">
                      <dt className="text-slate-500">Carrosserie</dt>
                      <dd className="font-semibold text-slate-900 text-right">
                        {submittedRequest.bodyType}
                      </dd>
                    </div>
                  )}
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-slate-500">Carburant</dt>
                    <dd className="font-semibold text-slate-900 text-right">
                      {submittedRequest.fuelType}
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-slate-500">Boîte de vitesses</dt>
                    <dd className="font-semibold text-slate-900 text-right">
                      {submittedRequest.transmission}
                    </dd>
                  </div>
                  {submittedRequest.doors && (
                    <div className="py-2.5 flex items-baseline justify-between gap-4">
                      <dt className="text-slate-500">Portières</dt>
                      <dd className="font-semibold text-slate-900 text-right">
                        {submittedRequest.doors}
                      </dd>
                    </div>
                  )}
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-slate-500">Kilométrage</dt>
                    <dd className="font-semibold text-slate-900 text-right tabular-nums">
                      {submittedRequest.mileage.toLocaleString('fr-FR')} km
                    </dd>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-slate-500">État général</dt>
                    <dd className="font-semibold text-slate-900 text-right">
                      {getRepriseConditionLabel(submittedRequest.condition)}
                    </dd>
                  </div>
                  {submittedRequest.sellTimeline && (
                    <div className="py-2.5 flex items-baseline justify-between gap-4">
                      <dt className="text-slate-500">Délai de vente</dt>
                      <dd className="font-semibold text-slate-900 text-right">
                        {submittedRequest.sellTimeline}
                      </dd>
                    </div>
                  )}
                  {submittedRequest.photoUrls && submittedRequest.photoUrls.length > 0 && (
                    <div
                      data-testid="reprise-confirmation-photos"
                      className="py-3 space-y-2"
                    >
                      <dt className="text-slate-600">
                        Photos jointes ({submittedRequest.photoUrls.length})
                      </dt>
                      <dd className="flex flex-wrap gap-2">
                        {submittedRequest.photoUrls.map((url, idx) => (
                          <img
                            key={`${url.slice(0, 48)}-${idx}`}
                            src={url}
                            alt={`Photo véhicule ${idx + 1}`}
                            className="w-16 h-12 rounded-lg object-cover border border-stone-200"
                          />
                        ))}
                      </dd>
                    </div>
                  )}
                  {submittedRequest.notes && (
                    <div className="py-3 space-y-1">
                      <dt className="text-slate-500">Informations complémentaires</dt>
                      <dd className="text-slate-800 whitespace-pre-line leading-relaxed">
                        {submittedRequest.notes}
                      </dd>
                    </div>
                  )}
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <dt className="text-slate-500">Téléphone</dt>
                    <dd className="font-semibold text-slate-900 text-right tabular-nums">
                      {submittedRequest.clientPhone}
                    </dd>
                  </div>
                  {submittedRequest.clientEmail && (
                    <div className="py-2.5 flex items-baseline justify-between gap-4">
                      <dt className="text-slate-500">Adresse e-mail</dt>
                      <dd className="font-semibold text-slate-900 text-right break-all">
                        {submittedRequest.clientEmail}
                      </dd>
                    </div>
                  )}
                </dl>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href={backHref}
                    data-testid="reprise-confirmation-back-btn"
                    onClick={(e) => {
                      e.preventDefault();
                      onBackToGarage();
                    }}
                    style={{ backgroundColor: accentColor }}
                    className="h-11 px-5 rounded-xl text-sm font-bold text-white inline-flex items-center gap-2 hover:opacity-90 transition whitespace-nowrap"
                  >
                    <CarFront className="w-4 h-4 shrink-0" />
                    <span>Voir les véhicules du garage</span>
                  </a>

                  <button
                    type="button"
                    onClick={handleResetWizard}
                    className="h-11 px-3 text-sm font-semibold text-slate-600 hover:text-slate-950 transition cursor-pointer whitespace-nowrap"
                  >
                    Estimer un autre véhicule
                  </button>
                </div>
              </section>
            ) : (
              /* Two-column Progressive Valuation Workspace */
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-start">
                {/* Main Column: Progress + Progressive Form Sheet */}
                <div className="lg:col-span-8 space-y-4">
                  {/* Slim Progress Indicator */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs sm:text-sm">
                      <span
                        data-testid="reprise-progress-label"
                        className="font-semibold text-slate-800 tabular-nums"
                      >
                        Étape {visibleStepCount} sur 5
                      </span>
                      <span className="text-slate-500 tabular-nums">
                        {Math.round(progressRatio * 100)} % complété
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label="Progression du formulaire de reprise"
                      aria-valuemin={1}
                      aria-valuemax={5}
                      aria-valuenow={visibleStepCount}
                      className="h-2 w-full rounded-full bg-stone-200 overflow-hidden"
                    >
                      <div
                        style={{
                          backgroundColor: accentColor,
                          transform: `scaleX(${progressRatio})`,
                        }}
                        className="h-full w-full origin-left rounded-full transition-transform duration-200 ease-out motion-reduce:transition-none"
                      />
                    </div>
                  </div>

                  <form
                    data-testid="reprise-wizard-form"
                    onSubmit={handleSubmit}
                    noValidate
                    className="bg-white border border-stone-200 rounded-2xl shadow-xs divide-y divide-stone-200"
                  >
                    {/* BLOCK 1: Brand, Model, Year (always visible) */}
                    <section
                      data-testid="reprise-step-1"
                      className="p-5 sm:p-8 space-y-6"
                    >
                      <div className="space-y-1">
                        <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-950">
                          1. Identification de votre véhicule
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-500">
                          Sélectionnez les informations principales pour débloquer les étapes suivantes.
                        </p>
                      </div>

                      <div className="space-y-5">
                        {/* Searchable Brand Picker */}
                        <div ref={brandBoxRef} className="relative space-y-1.5">
                          <label
                            id="reprise-brand-label"
                            htmlFor="reprise-brand-trigger"
                            className="block text-sm font-semibold text-slate-900"
                          >
                            Quelle est la marque de votre voiture ?
                          </label>
                          <button
                            id="reprise-brand-trigger"
                            type="button"
                            data-testid="reprise-brand-trigger"
                            aria-haspopup="listbox"
                            aria-expanded={brandDropdownOpen}
                            aria-labelledby="reprise-brand-label reprise-brand-trigger"
                            onClick={() => setBrandDropdownOpen((open) => !open)}
                            className={`w-full h-11 px-3.5 rounded-xl bg-white border text-sm flex items-center justify-between gap-2 transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-slate-900/15 ${
                              errors.brand
                                ? 'border-red-500'
                                : brandDropdownOpen
                                  ? 'border-slate-900'
                                  : 'border-stone-300 hover:border-slate-400'
                            }`}
                          >
                            <span
                              className={`truncate ${
                                selectedBrandKey
                                  ? 'font-semibold text-slate-950'
                                  : 'text-slate-400 font-normal'
                              }`}
                            >
                              {brandTriggerLabel}
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-150 ${
                                brandDropdownOpen ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          {brandDropdownOpen && (
                            <div
                              data-testid="reprise-brand-dropdown"
                              className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white border border-stone-200 rounded-xl shadow-lg overflow-hidden"
                            >
                              <div className="p-2.5 border-b border-stone-100">
                                <div className="relative">
                                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                  <input
                                    ref={brandSearchRef}
                                    type="text"
                                    data-testid="reprise-brand-search-input"
                                    aria-label="Rechercher une marque"
                                    value={brandSearch}
                                    onChange={(e) => setBrandSearch(e.target.value)}
                                    placeholder="Rechercher une marque (ex. Peugeot, Renault...)"
                                    className="w-full h-9 pl-9 pr-3 rounded-lg bg-stone-50 border border-stone-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-slate-900"
                                  />
                                </div>
                              </div>

                              <div
                                role="listbox"
                                aria-label="Liste des marques"
                                className="max-h-64 overflow-y-auto py-1.5"
                              >
                                {filteredBrands.popular.length > 0 && (
                                  <div>
                                    <p className="px-3.5 py-1.5 text-xs font-semibold text-slate-400">
                                      Marques populaires
                                    </p>
                                    {filteredBrands.popular.map((brandName) => {
                                      const isSelected = selectedBrandKey === brandName;
                                      return (
                                        <button
                                          key={brandName}
                                          type="button"
                                          role="option"
                                          aria-selected={isSelected}
                                          onClick={() => handleSelectBrand(brandName)}
                                          className={`w-full px-3.5 py-2 text-left text-sm flex items-center justify-between transition cursor-pointer ${
                                            isSelected
                                              ? 'bg-stone-100 font-bold text-slate-950'
                                              : 'text-slate-800 hover:bg-stone-50'
                                          }`}
                                        >
                                          <span>{brandName}</span>
                                          {isSelected && (
                                            <Check
                                              style={{ color: accentColor }}
                                              className="w-4 h-4 shrink-0"
                                            />
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}

                                {filteredBrands.others.length > 0 && (
                                  <div className={filteredBrands.popular.length > 0 ? 'mt-1 pt-1 border-t border-stone-100' : ''}>
                                    <p className="px-3.5 py-1.5 text-xs font-semibold text-slate-400">
                                      Toutes les marques
                                    </p>
                                    {filteredBrands.others.map((brandName) => {
                                      const isSelected = selectedBrandKey === brandName;
                                      return (
                                        <button
                                          key={brandName}
                                          type="button"
                                          role="option"
                                          aria-selected={isSelected}
                                          onClick={() => handleSelectBrand(brandName)}
                                          className={`w-full px-3.5 py-2 text-left text-sm flex items-center justify-between transition cursor-pointer ${
                                            isSelected
                                              ? 'bg-stone-100 font-bold text-slate-950'
                                              : 'text-slate-800 hover:bg-stone-50'
                                          }`}
                                        >
                                          <span>{brandName}</span>
                                          {isSelected && (
                                            <Check
                                              style={{ color: accentColor }}
                                              className="w-4 h-4 shrink-0"
                                            />
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}

                                <div className="mt-1 pt-1 border-t border-stone-100">
                                  <button
                                    type="button"
                                    role="option"
                                    data-testid="reprise-brand-option-other"
                                    aria-selected={isCustomBrand}
                                    onClick={() => handleSelectBrand(REPRISE_OTHER_BRAND_VALUE)}
                                    className={`w-full px-3.5 py-2.5 text-left text-sm flex items-center justify-between transition cursor-pointer font-semibold ${
                                      isCustomBrand
                                        ? 'bg-stone-100 text-slate-950'
                                        : 'text-slate-700 hover:bg-stone-50'
                                    }`}
                                  >
                                    <span>
                                      Autre marque
                                      {brandSearch.trim() ? ` (« ${brandSearch.trim()} »)` : ' (saisie manuelle)'}
                                    </span>
                                    {isCustomBrand && (
                                      <Check
                                        style={{ color: accentColor }}
                                        className="w-4 h-4 shrink-0"
                                      />
                                    )}
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}

                          {isCustomBrand && (
                            <div className="pt-2">
                              <input
                                id="reprise-brand-custom"
                                type="text"
                                data-testid="reprise-brand-custom-input"
                                aria-label="Saisissez la marque de votre voiture"
                                maxLength={80}
                                value={customBrand}
                                onChange={(e) => {
                                  setCustomBrand(e.target.value);
                                  clearFieldError('brand');
                                }}
                                placeholder="Saisissez la marque (ex. Saab, Subaru, Infiniti...)"
                                className={`${inputBaseClass} ${
                                  errors.brand ? 'border-red-500' : 'border-stone-300'
                                }`}
                              />
                            </div>
                          )}
                        </div>

                        {/* Model + Year Grid */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          {/* Model Picker */}
                          <div className="space-y-1.5">
                            <label
                              htmlFor={isCustomBrand ? 'reprise-model-custom' : 'reprise-model-select'}
                              className="block text-sm font-semibold text-slate-900"
                            >
                              Quel est le modèle ?
                            </label>
                            {!isCustomBrand ? (
                              <>
                                <select
                                  id="reprise-model-select"
                                  data-testid="reprise-model-select"
                                  disabled={!selectedBrandKey}
                                  value={selectedModelKey}
                                  onChange={(e) => {
                                    const next = e.target.value;
                                    setSelectedModelKey(next);
                                    if (next !== REPRISE_OTHER_MODEL_VALUE) {
                                      setCustomModel('');
                                    }
                                    clearFieldError('model');
                                  }}
                                  className={`${selectBaseClass} ${
                                    errors.model ? 'border-red-500' : 'border-stone-300'
                                  }`}
                                >
                                  <option value="">
                                    {selectedBrandKey
                                      ? 'Sélectionner un modèle'
                                      : 'Choisissez d’abord une marque'}
                                  </option>
                                  {modelsForBrand.map((modelName) => (
                                    <option key={modelName} value={modelName}>
                                      {modelName}
                                    </option>
                                  ))}
                                  {selectedBrandKey && (
                                    <option value={REPRISE_OTHER_MODEL_VALUE}>
                                      Autre modèle (saisie manuelle)
                                    </option>
                                  )}
                                </select>
                                {selectedModelKey === REPRISE_OTHER_MODEL_VALUE && (
                                  <input
                                    id="reprise-model-custom"
                                    type="text"
                                    data-testid="reprise-model-custom-input"
                                    aria-label="Saisissez le modèle"
                                    maxLength={80}
                                    value={customModel}
                                    onChange={(e) => {
                                      setCustomModel(e.target.value);
                                      clearFieldError('model');
                                    }}
                                    placeholder="Saisissez le nom du modèle"
                                    className={`${inputBaseClass} mt-2 ${
                                      errors.model ? 'border-red-500' : 'border-stone-300'
                                    }`}
                                  />
                                )}
                              </>
                            ) : (
                              <input
                                id="reprise-model-custom"
                                type="text"
                                data-testid="reprise-model-custom-input"
                                maxLength={80}
                                value={customModel}
                                onChange={(e) => {
                                  setCustomModel(e.target.value);
                                  clearFieldError('model');
                                }}
                                placeholder="Ex. 9-3, Forester, Q30..."
                                className={`${inputBaseClass} ${
                                  errors.model ? 'border-red-500' : 'border-stone-300'
                                }`}
                              />
                            )}
                          </div>

                          {/* First Registration Year */}
                          <div className="space-y-1.5">
                            <label
                              htmlFor="reprise-year-select"
                              className="block text-sm font-semibold text-slate-900"
                            >
                              Quelle est l&apos;année de mise en circulation ?
                            </label>
                            <select
                              id="reprise-year-select"
                              data-testid="reprise-year-select"
                              value={year}
                              onChange={(e) => {
                                setYear(e.target.value);
                                clearFieldError('year');
                              }}
                              className={`${selectBaseClass} tabular-nums ${
                                errors.year ? 'border-red-500' : 'border-stone-300'
                              }`}
                            >
                              <option value="">Sélectionner une année</option>
                              {yearOptions.map((y) => (
                                <option key={y} value={String(y)}>
                                  {y}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* BLOCK 2: Body Type (unlocks once Brand, Model, Year are filled) */}
                    {visibleStepCount >= 2 && (
                      <section
                        ref={step2Ref}
                        data-testid="reprise-step-2"
                        className="p-5 sm:p-8 space-y-4 transition-opacity duration-200 ease-out motion-reduce:transition-none"
                      >
                        <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-950">
                          2. Quel est le type de carrosserie ?
                        </h2>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                          {REPRISE_BODY_TYPE_OPTIONS.map((option) => {
                            const selected = bodyType === option;
                            return (
                              <button
                                key={option}
                                type="button"
                                aria-pressed={selected}
                                data-testid={`reprise-body-${normalizeFrenchText(option).replace(/[^a-z0-9]+/g, '-')}`}
                                onClick={() => setBodyType(option)}
                                style={
                                  selected
                                    ? {
                                        borderColor: accentColor,
                                        backgroundColor: `${accentColor}0D`,
                                        color: accentColor,
                                      }
                                    : undefined
                                }
                                className={`relative min-h-[96px] p-3.5 rounded-xl border text-center flex flex-col items-center justify-center gap-2.5 transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 ${
                                  selected
                                    ? 'border-2 shadow-xs'
                                    : 'border-stone-200 bg-white text-slate-700 hover:border-slate-400 hover:bg-stone-50/70'
                                }`}
                              >
                                {selected && (
                                  <span
                                    style={{ backgroundColor: accentColor }}
                                    className="absolute top-2 right-2 w-5 h-5 rounded-full text-white flex items-center justify-center"
                                  >
                                    <Check className="w-3 h-3" strokeWidth={2.75} />
                                  </span>
                                )}
                                <BodyTypeSilhouette bodyType={option} />
                                <span
                                  className={`text-xs sm:text-sm leading-tight ${
                                    selected ? 'font-bold text-slate-950' : 'font-semibold text-slate-800'
                                  }`}
                                >
                                  {option}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    )}

                    {/* BLOCK 3: Fuel Type (unlocks once body type is selected) */}
                    {visibleStepCount >= 3 && (
                      <section
                        ref={step3Ref}
                        data-testid="reprise-step-3"
                        className="p-5 sm:p-8 space-y-4 transition-opacity duration-200 ease-out motion-reduce:transition-none"
                      >
                        <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-950">
                          3. À quel carburant fonctionne-t-elle ?
                        </h2>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                          {REPRISE_FUEL_OPTIONS.map((fuel) => {
                            const selected = fuelType === fuel;
                            return (
                              <button
                                key={fuel}
                                type="button"
                                aria-pressed={selected}
                                data-testid={`reprise-fuel-${normalizeFrenchText(fuel)}`}
                                onClick={() => {
                                  setFuelType(fuel);
                                  clearFieldError('fuelType');
                                }}
                                style={
                                  selected
                                    ? {
                                        borderColor: accentColor,
                                        backgroundColor: `${accentColor}0D`,
                                        color: accentColor,
                                      }
                                    : undefined
                                }
                                className={`h-12 px-4 rounded-xl border text-sm flex items-center justify-between gap-2 transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 ${
                                  selected
                                    ? 'border-2 font-bold shadow-xs'
                                    : 'border-stone-200 bg-white text-slate-800 font-semibold hover:border-slate-400 hover:bg-stone-50/70'
                                }`}
                              >
                                <span className="inline-flex items-center gap-2.5 truncate">
                                  <FuelIcon fuel={fuel} />
                                  <span className={selected ? 'text-slate-950' : undefined}>
                                    {fuel}
                                  </span>
                                </span>
                                {selected && <Check className="w-4 h-4 shrink-0" strokeWidth={2.5} />}
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    )}

                    {/* BLOCK 4: Transmission, Doors, Optional Version */}
                    {visibleStepCount >= 4 && (
                      <section
                        ref={step4Ref}
                        data-testid="reprise-step-4"
                        className="p-5 sm:p-8 space-y-6 transition-opacity duration-200 ease-out motion-reduce:transition-none"
                      >
                        <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-950">
                          4. Boîte de vitesses, portières &amp; version
                        </h2>

                        {/* Transmission */}
                        <div className="space-y-2.5">
                          <p className="text-sm font-semibold text-slate-900">
                            De quel type de boîte de vitesses est-elle équipée ?
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {REPRISE_TRANSMISSION_STEP_OPTIONS.map((opt) => {
                              const selected = transmission === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  aria-pressed={selected}
                                  data-testid={`reprise-transmission-${
                                    opt.value.includes('manuelle') ? 'manuelle' : 'automatique'
                                  }`}
                                  onClick={() => {
                                    setTransmission(opt.value);
                                    clearFieldError('transmission');
                                  }}
                                  style={
                                    selected
                                      ? {
                                          borderColor: accentColor,
                                          backgroundColor: `${accentColor}0D`,
                                          color: accentColor,
                                        }
                                      : undefined
                                  }
                                  className={`min-h-[48px] px-4 py-3 rounded-xl border text-sm text-left flex items-center justify-between gap-2 transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 ${
                                    selected
                                      ? 'border-2 font-bold shadow-xs'
                                      : 'border-stone-200 bg-white text-slate-800 font-semibold hover:border-slate-400 hover:bg-stone-50/70'
                                  }`}
                                >
                                  <span className={selected ? 'text-slate-950' : undefined}>
                                    {opt.label}
                                  </span>
                                  {selected && <Check className="w-4 h-4 shrink-0" strokeWidth={2.5} />}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Doors */}
                        <div className="space-y-2.5">
                          <p className="text-sm font-semibold text-slate-900">
                            Combien de portières a-t-elle ?
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {REPRISE_DOORS_OPTIONS.map((doorLabel) => {
                              const selected = doors === doorLabel;
                              return (
                                <button
                                  key={doorLabel}
                                  type="button"
                                  aria-pressed={selected}
                                  data-testid={`reprise-doors-${doorLabel.split(' ')[0]}`}
                                  onClick={() => setDoors(doorLabel)}
                                  style={
                                    selected
                                      ? {
                                          borderColor: accentColor,
                                          backgroundColor: `${accentColor}0D`,
                                          color: accentColor,
                                        }
                                      : undefined
                                  }
                                  className={`h-11 px-3 rounded-xl border text-sm inline-flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 ${
                                    selected
                                      ? 'border-2 font-bold shadow-xs'
                                      : 'border-stone-200 bg-white text-slate-800 font-semibold hover:border-slate-400 hover:bg-stone-50/70'
                                  }`}
                                >
                                  <span className={selected ? 'text-slate-950' : undefined}>
                                    {doorLabel}
                                  </span>
                                  {selected && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Optional Version / Trim */}
                        <div className="space-y-1.5">
                          <label
                            htmlFor="reprise-version-input"
                            className="block text-sm font-semibold text-slate-900"
                          >
                            Version / Motorisation / Finition (optionnel)
                          </label>
                          <input
                            id="reprise-version-input"
                            type="text"
                            data-testid="reprise-version-input"
                            maxLength={120}
                            value={version}
                            onChange={(e) => setVersion(e.target.value)}
                            placeholder="Ex. 1.6 HDi 110 CV Business"
                            className={`${inputBaseClass} border-stone-300`}
                          />
                        </div>
                      </section>
                    )}

                    {/* BLOCK 5: Mileage, Condition, Timeline, Free-text notes, Client Coordinates */}
                    {visibleStepCount >= 5 && (
                      <section
                        ref={step5Ref}
                        data-testid="reprise-step-5"
                        className="p-5 sm:p-8 space-y-6 transition-opacity duration-200 ease-out motion-reduce:transition-none"
                      >
                        <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-950">
                          5. État du véhicule &amp; coordonnées
                        </h2>

                        {/* Mileage, License Plate & Selling Timeline */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div className="space-y-1.5">
                            <label
                              htmlFor="reprise-mileage-input"
                              className="block text-sm font-semibold text-slate-900"
                            >
                              Combien de kilomètres a-t-elle ? <span className="text-red-600">*</span>
                            </label>
                            <div className="relative">
                              <input
                                id="reprise-mileage-input"
                                type="number"
                                inputMode="numeric"
                                min={0}
                                max={2000000}
                                step={100}
                                data-testid="reprise-mileage-input"
                                value={mileage}
                                onChange={(e) => {
                                  setMileage(e.target.value);
                                  clearFieldError('mileage');
                                }}
                                placeholder="Ex. 78000"
                                className={`${inputBaseClass} pr-12 tabular-nums ${
                                  errors.mileage ? 'border-red-500' : 'border-stone-300'
                                }`}
                              />
                              <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-500 pointer-events-none">
                                km
                              </span>
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <label
                              htmlFor="reprise-plate-input"
                              className="block text-sm font-semibold text-slate-900"
                            >
                              Numéro d&apos;immatriculation <span className="text-red-600">*</span>
                            </label>
                            <input
                              id="reprise-plate-input"
                              type="text"
                              required
                              autoCapitalize="characters"
                              autoComplete="off"
                              spellCheck={false}
                              maxLength={24}
                              data-testid="reprise-plate-input"
                              value={licensePlate}
                              onChange={(e) => {
                                setLicensePlate(e.target.value.toUpperCase());
                                clearFieldError('licensePlate');
                              }}
                              placeholder="Ex. AA-123-BB"
                              className={`${inputBaseClass} font-mono uppercase tracking-wider placeholder:normal-case placeholder:font-sans placeholder:tracking-normal ${
                                errors.licensePlate ? 'border-red-500' : 'border-stone-300'
                              }`}
                            />
                            {errors.licensePlate && (
                              <p
                                data-testid="reprise-plate-error"
                                className="text-xs font-medium text-red-600"
                              >
                                Veuillez renseigner le numéro d&apos;immatriculation du véhicule.
                              </p>
                            )}
                          </div>

                          <div className="sm:col-span-2 space-y-1.5">
                            <label
                              htmlFor="reprise-timeline-select"
                              className="block text-sm font-semibold text-slate-900"
                            >
                              Quand souhaitez-vous la vendre ?
                            </label>
                            <select
                              id="reprise-timeline-select"
                              data-testid="reprise-timeline-select"
                              value={sellTimeline}
                              onChange={(e) => setSellTimeline(e.target.value)}
                              className={`${selectBaseClass} border-stone-300`}
                            >
                              {REPRISE_SELL_TIMELINE_OPTIONS.map((option) => (
                                <option key={option} value={option}>
                                  {option}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* General Condition */}
                        <div className="space-y-2.5">
                          <p className="text-sm font-semibold text-slate-900">
                            Quel est l&apos;état général du véhicule ?
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {STEP_CONDITION_BUTTONS.map((opt) => {
                              const selected = condition === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  aria-pressed={selected}
                                  data-testid={`reprise-condition-${opt.value}`}
                                  onClick={() => {
                                    setCondition(opt.value);
                                    clearFieldError('condition');
                                  }}
                                  style={
                                    selected
                                      ? {
                                          borderColor: accentColor,
                                          backgroundColor: `${accentColor}0D`,
                                          color: accentColor,
                                        }
                                      : undefined
                                  }
                                  className={`p-3 rounded-xl border text-left flex flex-col justify-between gap-1 transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 ${
                                    selected
                                      ? 'border-2 shadow-xs'
                                      : 'border-stone-200 bg-white hover:border-slate-400 hover:bg-stone-50/70'
                                  }`}
                                >
                                  <span className="flex items-center justify-between gap-1">
                                    <span
                                      className={`text-sm ${
                                        selected ? 'font-bold text-slate-950' : 'font-semibold text-slate-900'
                                      }`}
                                    >
                                      {opt.label}
                                    </span>
                                    {selected && (
                                      <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />
                                    )}
                                  </span>
                                  <span className="text-[11px] leading-snug text-slate-500 font-normal">
                                    {opt.hint}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Optional Vehicle Photos Upload (up to 5 photos) */}
                        <div data-testid="reprise-photo-upload-block" className="space-y-2.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <label
                              htmlFor="reprise-photo-input"
                              className="block text-sm font-semibold text-slate-900"
                            >
                              Photos du véhicule (optionnel — jusqu’à {MAX_REPRISE_PHOTOS} photos)
                            </label>
                            <span
                              data-testid="reprise-photo-count"
                              className="text-[11px] font-medium text-slate-500 tabular-nums shrink-0"
                            >
                              {selectedPhotos.length} / {MAX_REPRISE_PHOTOS}
                            </span>
                          </div>

                          <input
                            ref={photoInputRef}
                            id="reprise-photo-input"
                            data-testid="reprise-photo-input"
                            type="file"
                            accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif"
                            multiple
                            disabled={isSubmitting || selectedPhotos.length >= MAX_REPRISE_PHOTOS}
                            onChange={(e) => handlePhotoSelection(e.target.files)}
                            className="sr-only"
                          />

                          <button
                            type="button"
                            data-testid="reprise-photo-add-btn"
                            disabled={isSubmitting || selectedPhotos.length >= MAX_REPRISE_PHOTOS}
                            onClick={() => photoInputRef.current?.click()}
                            className="w-full px-4 py-4 rounded-xl border border-dashed border-stone-300 hover:border-slate-900 bg-stone-50/70 hover:bg-stone-50 text-left flex items-center gap-3.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <span className="w-10 h-10 rounded-lg bg-white border border-stone-200 flex items-center justify-center shrink-0 text-slate-700">
                              <ImagePlus className="w-5 h-5" />
                            </span>
                            <span className="min-w-0">
                              <span className="block text-sm font-semibold text-slate-900">
                                {selectedPhotos.length >= MAX_REPRISE_PHOTOS
                                  ? 'Nombre maximum de photos atteint'
                                  : 'Ajouter des photos de votre véhicule'}
                              </span>
                              <span className="block text-xs text-slate-500 mt-0.5">
                                Extérieur, intérieur ou éventuels défauts · JPG, PNG ou WebP (max 10 Mo)
                              </span>
                            </span>
                          </button>

                          {photoError && (
                            <p
                              data-testid="reprise-photo-error"
                              className="text-xs font-medium text-amber-700"
                            >
                              {photoError}
                            </p>
                          )}

                          {selectedPhotos.length > 0 && (
                            <div
                              data-testid="reprise-photo-previews"
                              className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 pt-1"
                            >
                              {selectedPhotos.map((item, idx) => (
                                <div
                                  key={item.id}
                                  data-testid={`reprise-photo-preview-${idx}`}
                                  className="relative aspect-[4/3] rounded-xl overflow-hidden border border-stone-200 bg-stone-100"
                                >
                                  <img
                                    src={item.previewUrl}
                                    alt={item.name || `Photo ${idx + 1}`}
                                    className="w-full h-full object-cover"
                                  />
                                  <button
                                    type="button"
                                    data-testid={`reprise-photo-remove-${idx}`}
                                    disabled={isSubmitting}
                                    aria-label={`Supprimer la photo ${idx + 1}`}
                                    onClick={() => handleRemovePhoto(item.id)}
                                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-950/80 hover:bg-red-600 text-white inline-flex items-center justify-center transition cursor-pointer disabled:opacity-50"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Free-text Additional Information */}
                        <div className="space-y-1.5">
                          <div className="flex items-baseline justify-between gap-2">
                            <label
                              htmlFor="reprise-notes-input"
                              className="block text-sm font-semibold text-slate-900"
                            >
                              Informations complémentaires (options, entretien, défauts éventuels...)
                            </label>
                            <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                              {notes.length}/2000
                            </span>
                          </div>
                          <textarea
                            id="reprise-notes-input"
                            data-testid="reprise-notes-input"
                            rows={4}
                            maxLength={2000}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Ex. Première main, toit panoramique, courroie changée en 2025, contrôle technique OK, légère rayure pare-chocs arrière..."
                            className="w-full px-3.5 py-3 rounded-xl bg-white border border-stone-300 text-sm text-slate-900 placeholder:text-slate-400 leading-relaxed focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 transition resize-y"
                          />
                        </div>

                        {/* Client Contact Fields */}
                        <div className="pt-6 border-t border-stone-200 space-y-5">
                          <div className="space-y-1">
                            <h3 className="text-base sm:text-lg font-bold tracking-tight text-slate-950 text-balance">
                              Votre offre vous attend ! Renseignez vos coordonnées pour recevoir votre estimation.
                            </h3>
                            <p className="text-xs text-slate-500">
                              Vos coordonnées sont transmises uniquement à {garage.title} pour vous communiquer votre offre de reprise.
                            </p>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-1.5">
                              <label
                                htmlFor="reprise-client-name"
                                className="block text-sm font-semibold text-slate-900"
                              >
                                Nom et prénom <span className="text-red-600">*</span>
                              </label>
                              <input
                                id="reprise-client-name"
                                type="text"
                                autoComplete="name"
                                data-testid="reprise-client-name-input"
                                maxLength={120}
                                value={clientName}
                                onChange={(e) => {
                                  setClientName(e.target.value);
                                  clearFieldError('clientName');
                                }}
                                placeholder="Ex. Jean Dupont"
                                className={`${inputBaseClass} ${
                                  errors.clientName ? 'border-red-500' : 'border-stone-300'
                                }`}
                              />
                            </div>

                            <div className="space-y-1.5">
                              <label
                                htmlFor="reprise-client-phone"
                                className="block text-sm font-semibold text-slate-900"
                              >
                                Téléphone <span className="text-red-600">*</span>
                              </label>
                              <input
                                id="reprise-client-phone"
                                type="tel"
                                autoComplete="tel"
                                data-testid="reprise-client-phone-input"
                                maxLength={40}
                                value={clientPhone}
                                onChange={(e) => {
                                  setClientPhone(e.target.value);
                                  clearFieldError('clientPhone');
                                }}
                                placeholder="Ex. 06 12 34 56 78"
                                className={`${inputBaseClass} tabular-nums ${
                                  errors.clientPhone ? 'border-red-500' : 'border-stone-300'
                                }`}
                              />
                            </div>

                            <div className="sm:col-span-2 space-y-1.5">
                              <label
                                htmlFor="reprise-client-email"
                                className="block text-sm font-semibold text-slate-900"
                              >
                                Adresse e-mail{' '}
                                {preferredContact === 'email' && (
                                  <span className="text-red-600">*</span>
                                )}
                              </label>
                              <input
                                id="reprise-client-email"
                                type="email"
                                autoComplete="email"
                                data-testid="reprise-client-email-input"
                                maxLength={160}
                                value={clientEmail}
                                onChange={(e) => {
                                  setClientEmail(e.target.value);
                                  clearFieldError('clientEmail');
                                }}
                                placeholder="Ex. jean.dupont@email.fr"
                                className={`${inputBaseClass} ${
                                  errors.clientEmail ? 'border-red-500' : 'border-stone-300'
                                }`}
                              />
                            </div>
                          </div>

                          {/* Preferred Contact Method */}
                          <fieldset className="space-y-2">
                            <legend className="text-sm font-semibold text-slate-900">
                              Comment préférez-vous être recontacté ?
                            </legend>
                            <div className="grid grid-cols-3 gap-2.5">
                              {CONTACT_CHANNEL_BUTTONS.map((opt) => {
                                const selected = preferredContact === opt.value;
                                return (
                                  <label
                                    key={opt.value}
                                    data-testid={`reprise-contact-${opt.value}`}
                                    style={
                                      selected
                                        ? {
                                            borderColor: accentColor,
                                            backgroundColor: `${accentColor}0D`,
                                          }
                                        : undefined
                                    }
                                    className={`h-11 px-3 rounded-xl border text-xs sm:text-sm flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                                      selected
                                        ? 'border-2 font-bold text-slate-950'
                                        : 'border-stone-200 bg-white font-semibold text-slate-700 hover:border-slate-400'
                                    }`}
                                  >
                                    <input
                                      type="radio"
                                      name="reprise-preferred-contact"
                                      value={opt.value}
                                      checked={selected}
                                      onChange={() => {
                                        setPreferredContact(opt.value);
                                        clearFieldError('preferredContact', 'clientEmail');
                                      }}
                                      className="sr-only"
                                    />
                                    <span>{opt.label}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </fieldset>

                          {submitError && (
                            <p
                              role="alert"
                              data-testid="reprise-submit-error"
                              className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm font-semibold text-red-700"
                            >
                              {submitError}
                            </p>
                          )}

                          <button
                            type="submit"
                            data-testid="reprise-submit-btn"
                            disabled={isSubmitting}
                            className="w-full h-12 sm:h-13 px-6 rounded-xl bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-slate-950 text-sm sm:text-base font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            {isSubmitting ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>
                                  {isUploadingPhotos
                                    ? 'Téléversement des photos...'
                                    : 'Envoi en cours...'}
                                </span>
                              </>
                            ) : (
                              <>
                                <span>Recevoir mon estimation</span>
                                <ChevronRight className="w-5 h-5 shrink-0" />
                              </>
                            )}
                          </button>
                        </div>
                      </section>
                    )}
                  </form>
                </div>

                {/* Sticky Live Summary & Dealership Reassurance Column */}
                <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-6">
                  <div
                    data-testid="reprise-live-summary"
                    className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4"
                  >
                    <div className="space-y-0.5">
                      <h2 className="text-sm font-bold text-slate-950">
                        Votre véhicule
                      </h2>
                      <p className="text-xs text-slate-500">
                        Récapitulatif mis à jour en temps réel
                      </p>
                    </div>

                    <dl className="divide-y divide-stone-100 text-xs sm:text-sm">
                      {summaryRows.map((row) => (
                        <div
                          key={row.label}
                          className="py-2 flex items-baseline justify-between gap-3"
                        >
                          <dt className="text-slate-600 shrink-0">{row.label}</dt>
                          <dd
                            className={`text-right truncate tabular-nums ${
                              row.value ? 'font-semibold text-slate-950' : 'text-slate-400'
                            }`}
                          >
                            {row.value || '—'}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>

                  {/* Quiet Dealership Contact Details */}
                  {(fullAddress || garage.openingHours || garage.phone || whatsappHref) && (
                    <div className="px-1 space-y-3 text-xs text-slate-600">
                      <p className="font-semibold text-slate-900 text-sm">
                        Besoin d’un renseignement ?
                      </p>
                      {garage.phone && (
                        <a
                          href={`tel:${garage.phone.replace(/\s+/g, '')}`}
                          className="flex items-center gap-2 font-semibold text-slate-900 hover:underline tabular-nums"
                        >
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{garage.phone}</span>
                        </a>
                      )}
                      {whatsappHref && (
                        <a
                          href={whatsappHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 font-semibold text-emerald-700 hover:text-emerald-800 hover:underline"
                        >
                          <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>Écrire sur WhatsApp</span>
                        </a>
                      )}
                      {fullAddress && (
                        <p className="flex items-start gap-2">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span>{fullAddress}</span>
                        </p>
                      )}
                      {garage.openingHours && (
                        <p className="flex items-start gap-2 whitespace-pre-line">
                          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <span>{garage.openingHours}</span>
                        </p>
                      )}
                    </div>
                  )}
                </aside>
              </div>
            )}
          </main>
        </>
      )}

      <PublicGarageFooter
        slug={slug}
        garage={garage}
        onNavigateHome={onBackToGarage}
        onNavigateVehicles={() => {
          if (onNavigateVehicles) {
            onNavigateVehicles();
            return;
          }
          window.history.pushState({}, '', buildPublicVehiclesPath(garage?.slug || slug));
          window.dispatchEvent(new PopStateEvent('popstate'));
        }}
        onNavigateReprise={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        onNavigateContact={() => {
          if (onNavigateContact) {
            onNavigateContact();
            return;
          }
          window.history.pushState({}, '', `${backHref}#contact-acces`);
          window.dispatchEvent(new PopStateEvent('popstate'));
        }}
        onNavigateMarketplace={onNavigateMarketplace}
      />
    </div>
  );
};
