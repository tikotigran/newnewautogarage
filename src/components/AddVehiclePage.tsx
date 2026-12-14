import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Car,
  Check,
  ChevronDown,
  FileText,
  Loader2,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import {
  GarageSettings,
  PurchasePaymentMethod,
  Supplier,
  SupplierType,
  Vehicle,
  VehiclePurchaseStatus,
  VehicleStatus,
} from '../types/garage';
import {
  getPaymentMethodLabel,
  getSupplierTypeLabel,
  PAYMENT_METHODS,
  SUPPLIER_TYPES,
  validateSupplierInput,
} from '../utils/suppliers';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import { ThemedSelect } from './ThemedSelect';
import { LocaleDateInput } from './LocaleDateInput';
import { SellerProfileSelector } from './SellerProfileSelector';
import { VehicleSpecsAndRepairsFields } from './VehicleSpecsAndRepairsFields';
import { FORM_NO_AUTOFILL_PROPS, getNoAutofillProps } from '../utils/formAutofillUtils';
import { fetchGarageSettingsFromCloud, getGarageSettings } from '../services/garageService';
import { createSupplier } from '../services/supplierService';
import { compressImageFileToDataUrl } from '../utils/documentFileHelpers';
import { formatEuro } from '../utils/finance';
import {
  buildVehicleSubmitPayload,
  computeVehicleMarginPreview,
  estimatePhotosPayloadBytes,
  findDuplicateActiveVehicleByPlate,
  formatDuplicatePlateWarning,
  MAX_VEHICLE_PHOTOS_BYTES,
  resolveDefaultPurchaseStatus,
  resolveDefaultSellerProfileId,
  resolveInitialConsolidatedModel,
  resolveTargetGarageId,
  resolveVehiclePurchaseStatus,
  resolveVehicleSellerProfileId,
  validateVehicleFormDetailed,
  VehicleFormFieldErrorKey,
} from '../utils/vehicleFormUtils';
import {
  buildVehicleStatusDropdownOptions,
  normalizeVoDeskStatuses,
} from '../utils/voStatusUtils';

interface AddVehiclePageProps {
  userId: string;
  activeGarageId?: string | null;
  initialVehicle?: Vehicle | null;
  existingVehicles?: Vehicle[];
  defaultPurchaseStatus?: VehiclePurchaseStatus;
  suppliers: Supplier[];
  canViewOwnerFinances?: boolean;
  onBack: () => void;
  onOpenExistingVehicle?: (vehicle: Vehicle) => void;
  onSubmit: (data: Omit<Vehicle, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onValidationToast?: (message: string) => void;
}

const CUSTOM_SUPPLIER_VALUE = '__custom__';

export const AddVehiclePage: React.FC<AddVehiclePageProps> = ({
  userId,
  activeGarageId,
  initialVehicle = null,
  existingVehicles = [],
  defaultPurchaseStatus = 'micro',
  suppliers,
  canViewOwnerFinances = true,
  onBack,
  onOpenExistingVehicle,
  onSubmit,
  onValidationToast,
}) => {
  const { t, lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });

  const isEditMode = Boolean(initialVehicle);
  const targetGarageId = resolveTargetGarageId(initialVehicle, activeGarageId);
  const hasEditedPurchaseStatusRef = useRef(false);

  const presetSources = useMemo(
    () => [
      {
        value: 'source:particulier',
        label: pickLocalized(lang, {
          fr: 'Particulier / Leboncoin',
          ru: 'Частное лицо / Leboncoin',
          hy: 'Անհատ / Leboncoin',
          ka: 'კერძო პირი / Leboncoin',
        }),
      },
      {
        value: 'source:auction',
        label: pickLocalized(lang, {
          fr: 'Enchères (BCA / Alcopa)',
          ru: 'Аукцион (BCA / Alcopa)',
          hy: 'Աճուրդ (BCA / Alcopa)',
          ka: 'აუქციონი (BCA / Alcopa)',
        }),
      },
      {
        value: 'source:dealership',
        label: pickLocalized(lang, {
          fr: 'Concessionnaire / Reprise',
          ru: 'Дилер / Трейд-ин',
          hy: 'Դիլեր / Փոխանակում',
          ka: 'დილერი / Trade-in',
        }),
      },
    ],
    [lang]
  );

  const resolveInitialSupplierState = (
    vehicle: Vehicle | null | undefined,
    supplierList: Supplier[]
  ): { selection: string; customName: string } => {
    if (!vehicle) return { selection: '', customName: '' };
    if (vehicle.supplierId && supplierList.some((s) => s.id === vehicle.supplierId)) {
      return { selection: `sup:${vehicle.supplierId}`, customName: '' };
    }
    const rawName = (vehicle.supplierName || '').trim();
    if (!rawName) return { selection: '', customName: '' };
    const matchedSupplier = supplierList.find(
      (s) => s.name.trim().toLowerCase() === rawName.toLowerCase()
    );
    if (matchedSupplier) {
      return { selection: `sup:${matchedSupplier.id}`, customName: '' };
    }
    const matchedPreset = presetSources.find(
      (p) => p.label.toLowerCase() === rawName.toLowerCase()
    );
    if (matchedPreset) {
      return { selection: matchedPreset.value, customName: '' };
    }
    return { selection: CUSTOM_SUPPLIER_VALUE, customName: rawName };
  };

  const [garageSettings, setGarageSettings] = useState<GarageSettings>(() =>
    getGarageSettings(targetGarageId)
  );
  const [purchaseStatus, setPurchaseStatus] = useState<VehiclePurchaseStatus>(() =>
    initialVehicle
      ? resolveVehiclePurchaseStatus(initialVehicle, 'micro_entrepreneur')
      : defaultPurchaseStatus
  );
  const [sellerProfileId, setSellerProfileId] = useState<string | undefined>(() =>
    initialVehicle
      ? resolveVehicleSellerProfileId(
          initialVehicle,
          resolveVehiclePurchaseStatus(initialVehicle, 'micro_entrepreneur'),
          getGarageSettings(targetGarageId)
        )
      : resolveDefaultSellerProfileId(defaultPurchaseStatus, getGarageSettings(targetGarageId))
  );

  // Core vehicle fields
  const [make, setMake] = useState(() => initialVehicle?.make || '');
  const [model, setModel] = useState(() => resolveInitialConsolidatedModel(initialVehicle));
  const [year, setYear] = useState<number | ''>(
    () => initialVehicle?.year ?? new Date().getFullYear()
  );
  const [registrationNumber, setRegistrationNumber] = useState(
    () => initialVehicle?.registrationNumber || ''
  );
  const [mileage, setMileage] = useState<number | ''>(() =>
    initialVehicle && initialVehicle.mileage > 0 ? initialVehicle.mileage : ''
  );
  const [status, setStatus] = useState<VehicleStatus>(
    () => initialVehicle?.status || 'preparation'
  );

  // Purchase & Pricing
  const [purchasePrice, setPurchasePrice] = useState<number | ''>(() =>
    initialVehicle ? initialVehicle.purchasePrice : ''
  );
  const [targetSalePrice, setTargetSalePrice] = useState<number | ''>(() =>
    initialVehicle && initialVehicle.targetSalePrice > 0 ? initialVehicle.targetSalePrice : ''
  );
  const [purchaseDate, setPurchaseDate] = useState(
    () => initialVehicle?.purchaseDate || new Date().toISOString().split('T')[0]
  );
  const [purchasePaymentMethod, setPurchasePaymentMethod] = useState<PurchasePaymentMethod | ''>(
    () => initialVehicle?.purchasePaymentMethod || ''
  );

  // Supplier / Source (dropdown + optional custom text + inline quick-add supplier)
  const initialSupplierState = resolveInitialSupplierState(initialVehicle, suppliers);
  const [supplierSelection, setSupplierSelection] = useState<string>(
    initialSupplierState.selection
  );
  const [customSupplierName, setCustomSupplierName] = useState<string>(
    initialSupplierState.customName
  );
  const [quickCreatedSuppliers, setQuickCreatedSuppliers] = useState<Supplier[]>([]);
  const [isQuickAddSupplierOpen, setIsQuickAddSupplierOpen] = useState(false);
  const [quickSupName, setQuickSupName] = useState('');
  const [quickSupType, setQuickSupType] = useState<SupplierType>('dealership');
  const [quickSupPhone, setQuickSupPhone] = useState('');
  const [quickSupCity, setQuickSupCity] = useState('');
  const [quickSupError, setQuickSupError] = useState<string | null>(null);
  const [isSavingQuickSup, setIsSavingQuickSup] = useState(false);

  // Collapsible Technical & Carte Grise / Cerfa Details
  const [isExtendedOpen, setIsExtendedOpen] = useState<boolean>(() => Boolean(initialVehicle));
  const [vin, setVin] = useState(() => initialVehicle?.vin || '');
  const [fuelType, setFuelType] = useState(() => initialVehicle?.fuelType || '');
  const [gearbox, setGearbox] = useState(() => initialVehicle?.gearbox || '');
  const [firstRegistrationDate, setFirstRegistrationDate] = useState(
    () => initialVehicle?.firstRegistrationDate || ''
  );
  const [nationalGenre, setNationalGenre] = useState(
    () => initialVehicle?.nationalGenre || 'VP'
  );
  const [hasRegistrationCertificate, setHasRegistrationCertificate] = useState<boolean | null>(() =>
    typeof initialVehicle?.hasRegistrationCertificate === 'boolean'
      ? initialVehicle.hasRegistrationCertificate
      : null
  );
  const [formulaNumber, setFormulaNumber] = useState(() => initialVehicle?.formulaNumber || '');
  const [certificateDate, setCertificateDate] = useState(
    () => initialVehicle?.certificateDate || ''
  );
  const [absenceReason, setAbsenceReason] = useState(() => initialVehicle?.absenceReason || '');

  // Condition, Repairs, Exterior/Interior & Equipment Options
  const [vehicleCondition, setVehicleCondition] = useState(
    () => initialVehicle?.vehicleCondition || ''
  );
  const [completedRepairs, setCompletedRepairs] = useState<string[]>(
    () => initialVehicle?.completedRepairs || []
  );
  const [exteriorColor, setExteriorColor] = useState(
    () => initialVehicle?.exteriorColor || initialVehicle?.color || ''
  );
  const [paintType, setPaintType] = useState(() => initialVehicle?.paintType || '');
  const [interiorColor, setInteriorColor] = useState(() => initialVehicle?.interiorColor || '');
  const [seatMaterial, setSeatMaterial] = useState(() => initialVehicle?.seatMaterial || '');
  const [equipments, setEquipments] = useState<string[]>(
    () => initialVehicle?.equipments || []
  );

  // Compact Photos (auto-compressed & strictly guarded for document size limit)
  const [photos, setPhotos] = useState<string[]>(() => initialVehicle?.photos || []);
  const [isCompressingPhotos, setIsCompressingPhotos] = useState(false);
  const [isDraggingPhoto, setIsDraggingPhoto] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<VehicleFormFieldErrorKey, string>>>(
    {}
  );
  const [duplicateSubmitPrompted, setDuplicateSubmitPrompted] = useState(false);
  const duplicateWarningRef = useRef<HTMLDivElement | null>(null);

  const shouldSkipDuplicatePlateCheck = Boolean(isEditMode && status === 'sold');

  const duplicatePlateVehicle = useMemo(
    () =>
      shouldSkipDuplicatePlateCheck
        ? null
        : findDuplicateActiveVehicleByPlate(
            registrationNumber,
            existingVehicles,
            initialVehicle?.id
          ),
    [shouldSkipDuplicatePlateCheck, registrationNumber, existingVehicles, initialVehicle?.id]
  );

  const duplicateWarning = useMemo(
    () =>
      duplicatePlateVehicle
        ? formatDuplicatePlateWarning(duplicatePlateVehicle, lang)
        : null,
    [duplicatePlateVehicle, lang]
  );

  // Sync form state cleanly when switching between create mode and a vehicle in edit mode
  useEffect(() => {
    hasEditedPurchaseStatusRef.current = false;
    const scopedSettings = getGarageSettings(targetGarageId);
    setGarageSettings(scopedSettings);
    const scopedFallbackProfile =
      resolveDefaultPurchaseStatus(undefined, scopedSettings) === 'particulier'
        ? 'particulier'
        : 'micro_entrepreneur';

    if (initialVehicle) {
      setMake(initialVehicle.make);
      setModel(resolveInitialConsolidatedModel(initialVehicle));
      setYear(initialVehicle.year);
      setRegistrationNumber(initialVehicle.registrationNumber || '');
      setMileage(initialVehicle.mileage > 0 ? initialVehicle.mileage : '');
      setStatus(initialVehicle.status);
      setPurchasePrice(initialVehicle.purchasePrice);
      setTargetSalePrice(
        initialVehicle.targetSalePrice > 0 ? initialVehicle.targetSalePrice : ''
      );
      setPurchaseDate(initialVehicle.purchaseDate || new Date().toISOString().split('T')[0]);

      const resolvedStatus = resolveVehiclePurchaseStatus(
        initialVehicle,
        initialVehicle.garageId
          ? scopedFallbackProfile
          : defaultPurchaseStatus === 'particulier'
          ? 'particulier'
          : scopedFallbackProfile
      );
      setPurchaseStatus(resolvedStatus);
      setSellerProfileId(
        resolveVehicleSellerProfileId(initialVehicle, resolvedStatus, scopedSettings)
      );

      const supState = resolveInitialSupplierState(initialVehicle, suppliers);
      setSupplierSelection(supState.selection);
      setCustomSupplierName(supState.customName);

      setIsExtendedOpen(true);
      setVin(initialVehicle.vin || '');
      setFuelType(initialVehicle.fuelType || '');
      setGearbox(initialVehicle.gearbox || '');
      setFirstRegistrationDate(initialVehicle.firstRegistrationDate || '');
      setNationalGenre(initialVehicle.nationalGenre || 'VP');
      setHasRegistrationCertificate(
        typeof initialVehicle.hasRegistrationCertificate === 'boolean'
          ? initialVehicle.hasRegistrationCertificate
          : null
      );
      setFormulaNumber(initialVehicle.formulaNumber || '');
      setCertificateDate(initialVehicle.certificateDate || '');
      setAbsenceReason(initialVehicle.absenceReason || '');
      setVehicleCondition(initialVehicle.vehicleCondition || '');
      setCompletedRepairs(initialVehicle.completedRepairs || []);
      setExteriorColor(initialVehicle.exteriorColor || initialVehicle.color || '');
      setPaintType(initialVehicle.paintType || '');
      setInteriorColor(initialVehicle.interiorColor || '');
      setSeatMaterial(initialVehicle.seatMaterial || '');
      setEquipments(initialVehicle.equipments || []);
      setPhotos(initialVehicle.photos || []);
    } else {
      setMake('');
      setModel('');
      setYear(new Date().getFullYear());
      setRegistrationNumber('');
      setMileage('');
      setStatus('preparation');
      setPurchasePrice('');
      setTargetSalePrice('');
      setPurchaseDate(new Date().toISOString().split('T')[0]);
      setPurchaseStatus(defaultPurchaseStatus);
      setSellerProfileId(resolveDefaultSellerProfileId(defaultPurchaseStatus, scopedSettings));
      setSupplierSelection('');
      setCustomSupplierName('');
      setIsExtendedOpen(false);
      setVin('');
      setFuelType('');
      setGearbox('');
      setFirstRegistrationDate('');
      setNationalGenre('VP');
      setHasRegistrationCertificate(null);
      setFormulaNumber('');
      setCertificateDate('');
      setAbsenceReason('');
      setVehicleCondition('');
      setCompletedRepairs([]);
      setExteriorColor('');
      setPaintType('');
      setInteriorColor('');
      setSeatMaterial('');
      setEquipments([]);
      setPhotos([]);
    }
    setError(null);
    setFieldErrors({});
    setDuplicateSubmitPrompted(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialVehicle?.id, targetGarageId, defaultPurchaseStatus]);

  useEffect(() => {
    const syncLocal = () => setGarageSettings(getGarageSettings(targetGarageId));
    syncLocal();
    window.addEventListener('autogarage_settings_updated', syncLocal);
    let cancelled = false;
    if (userId) {
      fetchGarageSettingsFromCloud(userId, targetGarageId).then((cloud) => {
        if (cancelled) return;
        setGarageSettings(cloud);
        if (hasEditedPurchaseStatusRef.current) return;
        if (initialVehicle) {
          const resolvedStatus = resolveVehiclePurchaseStatus(initialVehicle, 'micro_entrepreneur');
          setSellerProfileId(
            resolveVehicleSellerProfileId(initialVehicle, resolvedStatus, cloud)
          );
        }
      });
    }
    return () => {
      cancelled = true;
      window.removeEventListener('autogarage_settings_updated', syncLocal);
    };
  }, [userId, targetGarageId, initialVehicle]);

  const marginPreview = useMemo(
    () => computeVehicleMarginPreview(purchasePrice, targetSalePrice),
    [purchasePrice, targetSalePrice]
  );

  const availableSuppliers = useMemo(() => {
    const map = new Map<string, Supplier>();
    for (const s of suppliers) map.set(s.id, s);
    for (const s of quickCreatedSuppliers) {
      if (!map.has(s.id)) map.set(s.id, s);
    }
    return Array.from(map.values());
  }, [suppliers, quickCreatedSuppliers]);

  const supplierOptions = [
    {
      value: '',
      label: L(
        'Non précisé / Particulier',
        'Не указан / Частное лицо',
        'Նշված չէ / Անհատ',
        'მითითებული არ არის / კერძო პირი'
      ),
    },
    ...availableSuppliers.map((s) => ({
      value: `sup:${s.id}`,
      label: `${s.name} (${getSupplierTypeLabel(s.type, lang)})`,
    })),
    ...presetSources,
    {
      value: CUSTOM_SUPPLIER_VALUE,
      label: L(
        'Autre (saisie libre)...',
        'Другой (ввести вручную)...',
        'Այլ (ձեռքով մուտքագրում)...',
        'სხვა (ხელით შეყვანა)...'
      ),
    },
  ];

  const voStatuses = useMemo(
    () => normalizeVoDeskStatuses(garageSettings.voDeskStatuses, lang),
    [garageSettings.voDeskStatuses, lang]
  );

  const statusOptions = useMemo(
    () => buildVehicleStatusDropdownOptions(voStatuses, status, lang, (k) => t(k)),
    [voStatuses, status, lang, t]
  );

  const resolveSelectedSupplier = (): { supplierId: string; supplierName: string } => {
    if (!supplierSelection) return { supplierId: '', supplierName: '' };
    if (supplierSelection === CUSTOM_SUPPLIER_VALUE) {
      return { supplierId: '', supplierName: customSupplierName.trim() };
    }
    if (supplierSelection.startsWith('sup:')) {
      const id = supplierSelection.slice(4);
      const found = availableSuppliers.find((s) => s.id === id);
      return found ? { supplierId: found.id, supplierName: found.name } : { supplierId: '', supplierName: '' };
    }
    const preset = presetSources.find((p) => p.value === supplierSelection);
    return preset ? { supplierId: '', supplierName: preset.label } : { supplierId: '', supplierName: '' };
  };

  const handleSaveQuickSupplier = async () => {
    const errs = validateSupplierInput({
      name: quickSupName,
      type: quickSupType,
      supplierMode: quickSupType === 'private_seller' ? 'individual' : 'professional',
      phone: quickSupPhone,
    });
    if (errs.length > 0) {
      setQuickSupError(
        L(
          'Indiquez le nom du fournisseur.',
          'Укажите название или имя поставщика.',
          'Նշեք մատակարարի անունը։',
          'მიუთითეთ მომწოდებლის სახელი.'
        )
      );
      return;
    }

    try {
      setIsSavingQuickSup(true);
      setQuickSupError(null);
      const created = await createSupplier({
        userId,
        garageId: targetGarageId,
        name: quickSupName.trim(),
        type: quickSupType,
        supplierMode: quickSupType === 'private_seller' ? 'individual' : 'professional',
        phone: quickSupPhone.trim() || undefined,
        city: quickSupCity.trim() || undefined,
      });
      setQuickCreatedSuppliers((prev) => [...prev, created]);
      setSupplierSelection(`sup:${created.id}`);
      setCustomSupplierName('');
      setQuickSupName('');
      setQuickSupPhone('');
      setQuickSupCity('');
      setIsQuickAddSupplierOpen(false);
    } catch {
      setQuickSupError(
        L(
          'Impossible de créer le fournisseur.',
          'Не удалось создать поставщика.',
          'Չհաջողվեց ստեղծել մատակարարին։',
          'მომწოდებლის შექმნა ვერ მოხერხდა.'
        )
      );
    } finally {
      setIsSavingQuickSup(false);
    }
  };

  const handleFirstRegDateChange = (nextDate: string) => {
    setFirstRegistrationDate(nextDate);
    setFieldErrors((prev) => ({ ...prev, firstRegistrationDate: undefined, year: undefined }));
    if (/^\d{4}/.test(nextDate.trim())) {
      const parsedYr = Number(nextDate.trim().slice(0, 4));
      if (!Number.isNaN(parsedYr) && parsedYr >= 1900 && parsedYr <= 2100) {
        setYear(parsedYr);
      }
    }
  };

  const processPhotoFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsCompressingPhotos(true);
    setError(null);
    try {
      const incomingUrls: string[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) continue;
        const compressed = await compressImageFileToDataUrl(file);
        incomingUrls.push(compressed.dataUrl);
      }
      if (incomingUrls.length === 0) return;

      setPhotos((prev) => {
        const nextList = [...prev];
        let rejectedForLimit = false;
        for (const url of incomingUrls) {
          const candidate = [...nextList, url];
          if (estimatePhotosPayloadBytes(candidate) <= MAX_VEHICLE_PHOTOS_BYTES) {
            nextList.push(url);
          } else {
            rejectedForLimit = true;
          }
        }
        if (rejectedForLimit) {
          const limitMsg = L(
            'Taille totale des photos trop élevée. Essayez avec moins d’images.',
            'Общий размер фотографий слишком большой. Загрузите меньше изображений.',
            'Լուսանկարների ընդհանուր չափը չափազանց մեծ է։ Փորձեք ավելի քիչ նկարներ վերբեռնել։',
            'ფოტოების საერთო ზომა ძალიან დიდია. სცადეთ ნაკლები სურათის ატვირთვა.'
          );
          setError(limitMsg);
          onValidationToast?.(limitMsg);
        }
        return nextList;
      });
    } catch {
      const errMsg = L(
        'Impossible de traiter certaines photos.',
        'Не удалось обработать выбранные фото.',
        'Չհաջողվեց մշակել ընտրված լուսանկարները։',
        'შერჩეული ფოტოების დამუშავება ვერ მოხერხდა.'
      );
      setError(errMsg);
    } finally {
      setIsCompressingPhotos(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    void processPhotoFiles(e.target.files);
    e.target.value = '';
  };

  const submitCurrentForm = async () => {
    const { supplierId, supplierName } = resolveSelectedSupplier();
    const consolidatedModel = model.trim();
    const formState = {
      make,
      model: consolidatedModel,
      commercialDesignation: consolidatedModel,
      firstRegistrationDate,
      trim: consolidatedModel,
      year,
      registrationNumber,
      purchasePrice: canViewOwnerFinances
        ? purchasePrice
        : isEditMode
        ? initialVehicle?.purchasePrice ?? 0
        : purchasePrice === ''
        ? 0
        : purchasePrice,
      vin,
      mileage,
      fuelType,
      gearbox,
      typeVariantVersion: initialVehicle?.typeVariantVersion || '',
      nationalGenre,
      bodyType: initialVehicle?.bodyType || '',
      hasRegistrationCertificate,
      formulaNumber: hasRegistrationCertificate === false ? '' : formulaNumber,
      certificateDate: hasRegistrationCertificate === false ? '' : certificateDate,
      absenceReason: hasRegistrationCertificate === false ? absenceReason : '',
      purchaseDate,
      targetSalePrice,
      supplierId,
      supplierName,
      status,
      purchaseStatus,
      purchasePaymentMethod,
      sellerProfileId,
      vehicleCondition,
      completedRepairs,
      exteriorColor,
      paintType,
      interiorColor,
      seatMaterial,
      equipments,
      photos,
    };

    const validation = validateVehicleFormDetailed(formState, lang);
    if (validation.firstError) {
      setFieldErrors(validation.fieldErrors);
      setError(validation.firstError);
      if (validation.fieldErrors.vin) {
        setIsExtendedOpen(true);
      }
      if (validation.toastMessage) {
        onValidationToast?.(validation.toastMessage);
      }
      return;
    }

    if (estimatePhotosPayloadBytes(photos) > MAX_VEHICLE_PHOTOS_BYTES) {
      const limitMsg = L(
        'Taille totale des photos trop élevée. Supprimez une photo pour continuer.',
        'Общий размер фотографий слишком большой. Удалите одно фото, чтобы продолжить.',
        'Լուսանկարների ընդհանուր չափը չափազանց մեծ է։ Շարունակելու համար հեռացրեք մեկ լուսանկար։',
        'ფოტოების საერთო ზომა ძალიან დიდია. გასაგრძელებლად წაშალეთ ერთი ფოტო.'
      );
      setError(limitMsg);
      onValidationToast?.(limitMsg);
      return;
    }

    if (duplicatePlateVehicle && duplicateWarning) {
      setDuplicateSubmitPrompted(true);
      setFieldErrors((prev) => ({ ...prev, registrationNumber: duplicateWarning.message }));
      setError(duplicateWarning.message);
      onValidationToast?.(duplicateWarning.message);
      duplicateWarningRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    try {
      setIsSubmitting(true);
      setError(null);
      setFieldErrors({});
      const payload = buildVehicleSubmitPayload(
        formState,
        userId,
        initialVehicle || null,
        targetGarageId
      );
      await onSubmit(payload);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : L(
              'Une erreur est survenue lors de l’enregistrement.',
              'Ошибка при сохранении автомобиля.',
              'Սխալ՝ ավտոմեքենան պահպանելիս։',
              'შეცდომა ავტომობილის შენახვისას.'
            )
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitCurrentForm();
  };

  const inputClass =
    'w-full h-[42px] px-3.5 py-2 bg-[var(--background)] border border-[var(--border)] rounded-[var(--ag-button-radius)] text-sm text-[var(--foreground)] placeholder-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)] transition';
  const inputErrorClass =
    'w-full h-[42px] px-3.5 py-2 bg-[var(--background)] border border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/20 rounded-[var(--ag-button-radius)] text-sm text-[var(--foreground)] placeholder-[var(--muted-foreground)] focus:outline-none focus:border-[var(--ag-expense-color)] transition';
  const getInputClass = (hasErr: boolean, extra = '') =>
    `${hasErr ? inputErrorClass : inputClass}${extra ? ` ${extra}` : ''}`;
  const labelClass = 'block text-xs font-semibold text-[var(--secondary-foreground)] mb-1.5';

  const backLabel = L('Retour', 'Назад', 'Հետ', 'უკან');
  const pageTitle = isEditMode
    ? L(
        'Modifier le véhicule',
        'Редактировать автомобиль',
        'Խմբագրել ավտոմեքենան',
        'ავტომობილის რედაქტირება'
      )
    : L(
        'Ajouter le véhicule',
        'Добавить автомобиль',
        'Ավելացնել ավտոմեքենա',
        'ავტომობილის დამატება'
      );
  const topSubmitLabel = isEditMode
    ? L('Enregistrer', 'Сохранить изменения', 'Պահպանել', 'შენახვა')
    : pageTitle;
  const bottomSubmitLabel = isEditMode
    ? L(
        'Enregistrer les modifications',
        'Сохранить изменения',
        'Պահպանել փոփոխությունները',
        'ცვლილებების შენახვა'
      )
    : L('Enregistrer l’achat', 'Сохранить покупку', 'Պահպանել գնումը', 'შესყიდვის შენახვა');
  const subtitleText = isEditMode
    ? [
        [initialVehicle?.make, initialVehicle?.model].filter(Boolean).join(' '),
        initialVehicle?.registrationNumber,
        L(
          'Mise à jour complète de la fiche véhicule et des champs Cerfa',
          'Полное редактирование данных автомобиля и полей Cerfa',
          'Ավտոմեքենայի և Cerfa դաշտերի ամբողջական խմբագրում',
          'ავტომობილისა და Cerfa ველების სრული რედაქტირება'
        ),
      ]
        .filter(Boolean)
        .join(' · ')
    : L(
        'Saisie rapide des données essentielles pour la mise en parc',
        'Быстрое заполнение основных данных для постановки в автопарк',
        'Հիմնական տվյալների արագ լրացում ավտոպարկում գրանցելու համար',
        'ავტოპარკში დასამატებელი ძირითადი მონაცემების სწრაფი შევსება'
      );

  const formattedPercent = `${marginPreview.grossMarginPercent > 0 ? '+' : ''}${marginPreview.grossMarginPercent.toFixed(1)}%`;
  const formattedMarginEuro = `${marginPreview.grossMarginEuro > 0 ? '+' : ''}${formatEuro(
    marginPreview.grossMarginEuro
  )}`;

  const existingExpenses = isEditMode ? Math.max(0, Number(initialVehicle?.totalExpenses) || 0) : 0;

  return (
    <div
      data-testid="add-vehicle-page"
      data-mode={isEditMode ? 'edit' : 'create'}
      className="max-w-6xl mx-auto space-y-3 md:space-y-5 pb-[calc(2.5rem+env(safe-area-inset-bottom))] md:pb-10"
    >
      {/* Page Header Bar */}
      <div
        data-testid="add-vehicle-page-header"
        className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 md:gap-4 md:pb-1"
      >
        <div className="flex flex-col md:flex-row md:items-center gap-1.5 md:gap-3.5 min-w-0">
          <div className="flex items-center gap-2.5 md:gap-3.5 min-w-0">
            <button
              type="button"
              data-testid="add-vehicle-back-btn"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 md:py-2 rounded-[var(--ag-button-radius)] bg-[var(--card)] hover:bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-semibold text-[var(--secondary-foreground)] hover:text-[var(--foreground)] transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{backLabel}</span>
            </button>

            <div className="min-w-0 flex-1 md:flex-none">
              <div className="flex items-center gap-2 md:gap-2.5 min-w-0">
                <div className="w-7 h-7 md:w-8 md:h-8 rounded-lg bg-[var(--primary)]/15 border border-[var(--primary)]/30 text-[var(--primary)] flex items-center justify-center shrink-0">
                  <Car className="w-3.5 h-3.5 md:w-4 md:h-4" />
                </div>
                <h1 className="text-[15px] leading-snug md:text-xl md:leading-tight font-extrabold text-[var(--foreground)] tracking-tight md:truncate">
                  {pageTitle}
                </h1>
              </div>
              <p className="hidden md:block text-xs text-[var(--muted-foreground)] mt-1 truncate">
                {subtitleText}
              </p>
            </div>
          </div>

          <p className="md:hidden text-[11px] leading-snug text-[var(--muted-foreground)]">
            {subtitleText}
          </p>
        </div>

        <div className="flex items-center justify-end gap-2 md:gap-2.5 w-full md:w-auto shrink-0">
          <button
            type="button"
            data-testid="add-vehicle-cancel-btn"
            onClick={onBack}
            className="px-3.5 py-2 md:px-4 md:py-2.5 rounded-[var(--ag-button-radius)] text-xs font-semibold text-[var(--secondary-foreground)] hover:text-[var(--foreground)] bg-[var(--card)] hover:bg-[var(--surface-muted)] border border-[var(--border)] transition cursor-pointer whitespace-nowrap shrink-0"
          >
            {t('cancelBtn')}
          </button>
          <button
            type="submit"
            form="add-vehicle-intake-form"
            data-testid="add-vehicle-submit-btn"
            disabled={isSubmitting || isCompressingPhotos}
            className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-3.5 py-2 md:px-4 md:py-2.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-95 shadow-md transition cursor-pointer disabled:opacity-60 whitespace-nowrap min-w-0 md:shrink-0"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>{t('loading')}</span>
              </>
            ) : (
              <>
                {isEditMode ? (
                  <Check className="w-4 h-4 stroke-[2.5] shrink-0" />
                ) : (
                  <Plus className="w-4 h-4 stroke-[2.5] shrink-0" />
                )}
                <span>{topSubmitLabel}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Main 2-Column Form (8/4 grid) */}
      <form
        id="add-vehicle-intake-form"
        onSubmit={handleSubmit}
        noValidate
        {...FORM_NO_AUTOFILL_PROPS}
        className="space-y-4"
      >
        {error && (
          <div
            role="alert"
            data-testid="add-vehicle-validation-error"
            className="p-3.5 bg-[var(--ag-expense-color)]/10 border border-[var(--ag-expense-color)]/40 rounded-[var(--ag-card-radius)] text-xs text-[var(--ag-expense-color)] flex items-center gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-[var(--ag-expense-color)] shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 md:gap-5 items-start">
          {/* Left Column (~65% width, 8/12): Identity + Purchase + Collapsible Extended Technical/Cerfa Card */}
          <div className="lg:col-span-8 space-y-3.5 md:space-y-5">
            {/* Card 1: Vehicle & Identification */}
            <section
              data-testid="add-vehicle-card-identity"
              className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5 sm:p-5 md:p-6 shadow-sm space-y-3.5 md:space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 md:gap-3 pb-2.5 md:pb-3.5 border-b border-[var(--border)]">
                <h2 className="text-sm font-bold text-[var(--foreground)]">
                  {L(
                    'Véhicule & identification',
                    'Автомобиль и идентификация',
                    'Ավտոմեքենա և նույնականացում',
                    'ავტომობილი და იდენტიფიკაცია'
                  )}
                </h2>

                {/* 2-option pill toggle (Pro activity / Personal sale) */}
                <div
                  role="group"
                  aria-label={L(
                    'Type d’activité',
                    'Режим учёта',
                    'Հաշվառման տեսակ',
                    'საქმიანობის ტიპი'
                  )}
                  className="inline-flex items-center p-0.5 rounded-full bg-[var(--background)] border border-[var(--border)]"
                >
                  <button
                    type="button"
                    data-testid="add-vehicle-mode-pro"
                    aria-pressed={purchaseStatus === 'micro'}
                    onClick={() => {
                      hasEditedPurchaseStatusRef.current = true;
                      setPurchaseStatus('micro');
                      setSellerProfileId(resolveDefaultSellerProfileId('micro', garageSettings));
                    }}
                    className={`px-2.5 py-1 md:px-3 rounded-full text-[11px] font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      purchaseStatus === 'micro'
                        ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                        : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    {L(
                      'Activité pro',
                      'Проф. деятельность',
                      'Մասնագիտական',
                      'პროფ. საქმიანობა'
                    )}
                  </button>
                  <button
                    type="button"
                    data-testid="add-vehicle-mode-personal"
                    aria-pressed={purchaseStatus === 'particulier'}
                    onClick={() => {
                      hasEditedPurchaseStatusRef.current = true;
                      setPurchaseStatus('particulier');
                      setSellerProfileId(
                        resolveDefaultSellerProfileId('particulier', garageSettings)
                      );
                    }}
                    className={`px-2.5 py-1 md:px-3 rounded-full text-[11px] font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      purchaseStatus === 'particulier'
                        ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                        : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    {L(
                      'Particulier',
                      'Частное лицо',
                      'Անհատ',
                      'ფიზიკური პირი'
                    )}
                  </button>
                </div>
              </div>

              <div className="p-2.5 md:p-3.5 rounded-xl bg-[var(--background)]/65 border border-[var(--border)]">
                <SellerProfileSelector
                  compact
                  purchaseStatus={purchaseStatus}
                  selectedProfileId={sellerProfileId}
                  garageSettings={garageSettings}
                  userId={userId}
                  garageId={targetGarageId}
                  onSelectProfileId={setSellerProfileId}
                  onSettingsUpdated={setGarageSettings}
                  testIdPrefix="add-vehicle-seller-profile"
                />
              </div>

              {/* Row 1 (2 columns): Brand * / Model * */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                <div>
                  <label htmlFor="add-vehicle-make" className={labelClass}>
                    {L(
                      '(D.1) Marque *',
                      '(D.1) Марка *',
                      '(D.1) Մակնիշ *',
                      '(D.1) მარკა *'
                    )}
                  </label>
                  <input
                    id="add-vehicle-make"
                    data-testid="add-vehicle-make"
                    type="text"
                    required
                    autoFocus={!isEditMode}
                    {...getNoAutofillProps('add-vehicle-make', 'standard')}
                    value={make}
                    onChange={(e) => {
                      setMake(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, make: undefined }));
                    }}
                    placeholder="Peugeot"
                    className={getInputClass(Boolean(fieldErrors.make))}
                  />
                </div>

                <div>
                  <label htmlFor="add-vehicle-model" className={labelClass}>
                    {L(
                      'Modèle / (D.3) Dénomination *',
                      'Модель / (D.3) Коммерч. назв. *',
                      'Մոդել / (D.3) Առևտր. անվանում *',
                      'მოდელი / (D.3) კომერც. დასახელება *'
                    )}
                  </label>
                  <input
                    id="add-vehicle-model"
                    data-testid="add-vehicle-model"
                    type="text"
                    required
                    {...getNoAutofillProps('add-vehicle-model', 'standard')}
                    value={model}
                    onChange={(e) => {
                      setModel(e.target.value);
                      setFieldErrors((prev) => ({
                        ...prev,
                        model: undefined,
                        commercialDesignation: undefined,
                      }));
                    }}
                    placeholder={L(
                      'ex. 3008 GT Line, Clio TCe 90...',
                      'напр. 3008 GT Line, Clio TCe 90...',
                      'օր.՝ 3008 GT Line, Clio TCe 90...',
                      'მაგ. 3008 GT Line, Clio TCe 90...'
                    )}
                    className={getInputClass(
                      Boolean(fieldErrors.model || fieldErrors.commercialDesignation)
                    )}
                  />
                </div>
              </div>

              {/* Row 2 (4 columns): Year * / Plate * / Mileage / Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 md:gap-3.5">
                <div>
                  <label htmlFor="add-vehicle-year" className={labelClass}>
                    {t('year')} *
                  </label>
                  <input
                    id="add-vehicle-year"
                    data-testid="add-vehicle-year"
                    type="number"
                    required
                    min={1900}
                    max={2100}
                    {...getNoAutofillProps('add-vehicle-year', 'standard')}
                    value={year}
                    onChange={(e) => {
                      setYear(e.target.value === '' ? '' : Number(e.target.value));
                      setFieldErrors((prev) => ({ ...prev, year: undefined }));
                    }}
                    placeholder="2022"
                    className={getInputClass(Boolean(fieldErrors.year), 'tabular-nums')}
                  />
                </div>

                <div>
                  <label htmlFor="add-vehicle-plate" className={labelClass}>
                    {L(
                      '(A) Immatriculation *',
                      '(A) Госномер *',
                      '(A) Պետհամարանիշ *',
                      '(A) სახ. ნომერი *'
                    )}
                  </label>
                  <input
                    id="add-vehicle-plate"
                    data-testid="add-vehicle-plate"
                    type="text"
                    required
                    {...getNoAutofillProps('add-vehicle-plate', 'sensitive')}
                    value={registrationNumber}
                    onChange={(e) => {
                      setRegistrationNumber(e.target.value.toUpperCase());
                      setFieldErrors((prev) => ({ ...prev, registrationNumber: undefined }));
                      setDuplicateSubmitPrompted(false);
                      if (error) setError(null);
                    }}
                    placeholder="AA-123-BB"
                    className={getInputClass(
                      Boolean(fieldErrors.registrationNumber || duplicatePlateVehicle),
                      'font-mono uppercase placeholder:normal-case'
                    )}
                  />
                </div>

                <div>
                  <label htmlFor="add-vehicle-mileage" className={labelClass}>
                    {t('mileage')}
                  </label>
                  <input
                    id="add-vehicle-mileage"
                    data-testid="add-vehicle-mileage"
                    type="number"
                    min={0}
                    {...getNoAutofillProps('add-vehicle-mileage', 'standard')}
                    value={mileage}
                    onChange={(e) => {
                      setMileage(e.target.value === '' ? '' : Number(e.target.value));
                      setFieldErrors((prev) => ({ ...prev, mileage: undefined }));
                    }}
                    placeholder="48000"
                    className={getInputClass(Boolean(fieldErrors.mileage), 'tabular-nums')}
                  />
                </div>

                <div>
                  <label htmlFor="add-vehicle-status" className={labelClass}>
                    {t('thStatus')}
                  </label>
                  <ThemedSelect<VehicleStatus>
                    id="add-vehicle-status"
                    testId="add-vehicle-status-select"
                    ariaLabel={t('thStatus')}
                    value={status}
                    onChange={setStatus}
                    options={statusOptions}
                    triggerClassName={`${inputClass} px-3 text-[13px] font-medium`}
                  />
                </div>
              </div>

              {/* Active Duplicate Plate Blocking Banner */}
              {duplicatePlateVehicle && duplicateWarning && (
                <div ref={duplicateWarningRef}>
                  <div
                    role="alert"
                    data-testid="duplicate-plate-warning"
                    className={`rounded-xl border p-3.5 sm:p-4 space-y-3 transition ${
                      duplicateSubmitPrompted
                        ? 'bg-[var(--ag-expense-color)]/15 border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/25'
                        : 'bg-[var(--ag-expense-color)]/10 border-[var(--ag-expense-color)]/45'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 text-[var(--ag-expense-color)] shrink-0 mt-0.5" />
                      <div className="min-w-0 space-y-1 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-[var(--ag-expense-color)]">
                            {duplicateWarning.title}
                          </span>
                          {duplicatePlateVehicle.registrationNumber && (
                            <span className="px-2 py-0.5 rounded-md bg-[var(--background)]/80 border border-[var(--ag-expense-color)]/30 text-[11px] font-mono font-bold text-[var(--foreground)]">
                              {duplicatePlateVehicle.registrationNumber}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--foreground)] leading-relaxed">
                          {duplicateWarning.message}
                        </p>
                      </div>
                    </div>

                    {onOpenExistingVehicle && (
                      <div className="flex flex-wrap items-center gap-2 pl-6">
                        <button
                          type="button"
                          data-testid="duplicate-plate-open-existing-btn"
                          onClick={() => onOpenExistingVehicle(duplicatePlateVehicle)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--card)] hover:bg-[var(--surface-muted)] border border-[var(--ag-expense-color)]/35 text-xs font-bold text-[var(--foreground)] transition cursor-pointer"
                        >
                          <span>
                            {L(
                              'Voir la fiche existante',
                              'Перейти к существующей карточке',
                              'Բացել առկա քարտը',
                              'არსებული ბარათის ნახვა'
                            )}
                          </span>
                          <ArrowRight className="w-3.5 h-3.5 text-[var(--ag-expense-color)]" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Card 2 (Collapsible): Extended Technical, Carte Grise & Cerfa Details */}
            <section
              data-testid="add-vehicle-card-extended"
              className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] shadow-sm overflow-hidden"
            >
              <button
                type="button"
                data-testid="add-vehicle-extra-toggle"
                aria-expanded={isExtendedOpen}
                aria-controls="add-vehicle-extra-section"
                onClick={() => setIsExtendedOpen((prev) => !prev)}
                className="w-full flex items-center justify-between gap-3 px-3.5 sm:px-5 md:px-6 py-3.5 md:py-4 text-left hover:bg-[var(--surface-muted)]/40 transition cursor-pointer"
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <FileText className="w-4 h-4 text-[var(--primary)] shrink-0" />
                  <span className="text-sm font-bold text-[var(--foreground)] leading-snug md:truncate">
                    {isExtendedOpen ? t('extraCerfaToggleHide') : t('extraCerfaToggle')}
                  </span>
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-[var(--muted-foreground)] shrink-0 transition-transform duration-200 ${
                    isExtendedOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {isExtendedOpen && (
                <div
                  id="add-vehicle-extra-section"
                  data-testid="add-vehicle-extra-section"
                  className="px-3.5 sm:px-5 md:px-6 pb-4 md:pb-6 pt-3.5 md:pt-4 border-t border-[var(--border)] space-y-4 md:space-y-5"
                >
                  {/* Technical: VIN, (B) First Reg, (J.1) Genre, Fuel, Gearbox */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="add-vehicle-vin"
                          className="text-xs font-semibold text-[var(--secondary-foreground)]"
                        >
                          VIN (E)
                        </label>
                        <span
                          className={`text-[10px] font-mono ${
                            vin.replace(/\s+/g, '').length === 17
                              ? 'text-[var(--success)]'
                              : 'text-[var(--muted-foreground)]'
                          }`}
                        >
                          {vin.replace(/\s+/g, '').length}/17
                        </span>
                      </div>
                      <input
                        id="add-vehicle-vin"
                        data-testid="add-vehicle-vin"
                        type="text"
                        maxLength={17}
                        {...getNoAutofillProps('add-vehicle-vin', 'sensitive')}
                        value={vin}
                        onChange={(e) => {
                          setVin(e.target.value.replace(/\s+/g, '').toUpperCase());
                          setFieldErrors((prev) => ({ ...prev, vin: undefined }));
                        }}
                        placeholder="ex. VF3UPHNK0MT129841"
                        className={getInputClass(
                          Boolean(fieldErrors.vin),
                          'font-mono uppercase placeholder:normal-case'
                        )}
                      />
                    </div>

                    <div>
                      <label htmlFor="add-vehicle-first-reg" className={labelClass}>
                        {L(
                          '(B) 1re immatriculation',
                          '(B) Дата 1-й регистрации',
                          '(B) Առաջին գրանցման ամսաթիվ',
                          '(B) პირველი რეგისტრაცია'
                        )}
                      </label>
                      <LocaleDateInput
                        id="add-vehicle-first-reg"
                        testId="add-vehicle-first-reg-date"
                        ariaLabel={L(
                          '(B) 1re immatriculation',
                          '(B) Дата 1-й регистрации',
                          '(B) Առաջին գրանցման ամսաթիվ',
                          '(B) პირველი რეგისტრაცია'
                        )}
                        value={firstRegistrationDate}
                        onChange={handleFirstRegDateChange}
                        className={getInputClass(Boolean(fieldErrors.firstRegistrationDate))}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="add-vehicle-j1" className={labelClass}>
                        {t('j1GenreLabel')}
                      </label>
                      <ThemedSelect
                        id="add-vehicle-j1"
                        testId="add-vehicle-j1-select"
                        ariaLabel={t('j1GenreLabel')}
                        value={nationalGenre}
                        onChange={setNationalGenre}
                        options={[
                          {
                            value: 'VP',
                            label: L(
                              'VP (Voiture particulière)',
                              'VP (Легковой авто)',
                              'VP (Մարդատար)',
                              'VP (მსუბუქი)'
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
                              'MTT1 / MTT2 (მოტო)'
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
                        triggerClassName={inputClass}
                      />
                    </div>

                    <div>
                      <label htmlFor="add-vehicle-fuel" className={labelClass}>
                        {t('fuelTypeLabel')}
                      </label>
                      <ThemedSelect
                        id="add-vehicle-fuel"
                        testId="add-vehicle-fuel-select"
                        ariaLabel={t('fuelTypeLabel')}
                        value={fuelType}
                        onChange={setFuelType}
                        options={[
                          {
                            value: '',
                            label: L('Non précisé', 'Не указано', 'Նշված չէ', 'მითითებული არ არის'),
                          },
                          {
                            value: 'Essence',
                            label: L('Essence', 'Бензин (Essence)', 'Բենզին (Essence)', 'ბენზინი (Essence)'),
                          },
                          {
                            value: 'Diesel',
                            label: L('Diesel', 'Дизель (Diesel)', 'Դիզել (Diesel)', 'დიზელი (Diesel)'),
                          },
                          {
                            value: 'Hybride',
                            label: L('Hybride', 'Гибрид (Hybride)', 'Հիբրիդ (Hybride)', 'ჰიბრიდი (Hybride)'),
                          },
                          {
                            value: 'Électrique',
                            label: L('Électrique', 'Электро (Électrique)', 'Էլեկտրական (Électrique)', 'ელექტრო (Électrique)'),
                          },
                          {
                            value: 'GPL',
                            label: L('GPL', 'Газ (GPL)', 'Գազ (GPL)', 'გაზი (GPL)'),
                          },
                        ]}
                        triggerClassName={inputClass}
                      />
                    </div>

                    <div>
                      <label htmlFor="add-vehicle-gearbox" className={labelClass}>
                        {t('gearboxLabel')}
                      </label>
                      <ThemedSelect
                        id="add-vehicle-gearbox"
                        testId="add-vehicle-gearbox-select"
                        ariaLabel={t('gearboxLabel')}
                        value={gearbox}
                        onChange={setGearbox}
                        options={[
                          {
                            value: '',
                            label: L('Non précisé', 'Не указано', 'Նշված չէ', 'მითითებული არ არის'),
                          },
                          {
                            value: 'Manuelle',
                            label: L('Manuelle', 'Механика (Manuelle)', 'Մեխանիկական (Manuelle)', 'მექანიკა (Manuelle)'),
                          },
                          {
                            value: 'Automatique',
                            label: L('Automatique', 'Автомат (Automatique)', 'Ավտոմատ (Automatique)', 'ავტომატიკა (Automatique)'),
                          },
                          {
                            value: 'Séquentielle',
                            label: L('Séquentielle / BVA', 'Робот / Вариатор', 'Ռոբոտ / Վարիատոր', 'რობოტი / ვარიატორი'),
                          },
                        ]}
                        triggerClassName={inputClass}
                      />
                    </div>
                  </div>

                  {/* Carte Grise Presence (OUI / NON) */}
                  <div
                    data-testid="add-vehicle-cert-presence-block"
                    className={`rounded-2xl border p-4 space-y-3 bg-[var(--background)]/65 transition ${
                      fieldErrors.hasRegistrationCertificate
                        ? 'border-[var(--ag-expense-color)] ring-2 ring-[var(--ag-expense-color)]/20'
                        : 'border-[var(--border)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--foreground)]">
                        {L(
                          "Présence du certificat d'immatriculation",
                          'Наличие СТС / Carte Grise',
                          'Գրանցման վկայականի առկայություն',
                          'სარეგისტრაციო მოწმობის არსებობა'
                        )}
                      </span>
                      <div
                        role="radiogroup"
                        aria-label={L(
                          "Présence du certificat d'immatriculation",
                          'Наличие СТС / Carte Grise',
                          'Գրանցման վկայականի առկայություն',
                          'სარეგისტრაციო მოწმობის არსებობა'
                        )}
                        className="flex items-center gap-2"
                      >
                        <button
                          type="button"
                          role="radio"
                          aria-checked={hasRegistrationCertificate === true}
                          data-testid="add-vehicle-cert-yes"
                          onClick={() => {
                            setHasRegistrationCertificate(true);
                            setFieldErrors((prev) => ({
                              ...prev,
                              hasRegistrationCertificate: undefined,
                              absenceReason: undefined,
                            }));
                          }}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            hasRegistrationCertificate === true
                              ? 'bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)]'
                              : 'bg-[var(--card)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                          }`}
                        >
                          {L('Oui', 'Да', 'Այո', 'დიახ')}
                        </button>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={hasRegistrationCertificate === false}
                          data-testid="add-vehicle-cert-no"
                          onClick={() => {
                            setHasRegistrationCertificate(false);
                            setFieldErrors((prev) => ({
                              ...prev,
                              hasRegistrationCertificate: undefined,
                              formulaOrCertificateDate: undefined,
                            }));
                          }}
                          className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                            hasRegistrationCertificate === false
                              ? 'bg-[var(--warning)]/15 border-[var(--warning)] text-[var(--warning)]'
                              : 'bg-[var(--card)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                          }`}
                        >
                          {L('Non', 'Нет', 'Ոչ', 'არა')}
                        </button>
                      </div>
                    </div>

                    {hasRegistrationCertificate === true && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label htmlFor="add-vehicle-formula" className={labelClass}>
                            {t('formulaNumberLabel')} (2019...)
                          </label>
                          <input
                            id="add-vehicle-formula"
                            data-testid="add-vehicle-formula-number"
                            type="text"
                            {...getNoAutofillProps('add-vehicle-formula', 'sensitive')}
                            value={formulaNumber}
                            onChange={(e) => {
                              setFormulaNumber(e.target.value.toUpperCase());
                              setFieldErrors((prev) => ({
                                ...prev,
                                formulaOrCertificateDate: undefined,
                              }));
                            }}
                            placeholder="ex. 2019AB12345"
                            className={getInputClass(
                              Boolean(fieldErrors.formulaOrCertificateDate),
                              'font-mono uppercase placeholder:normal-case'
                            )}
                          />
                        </div>
                        <div>
                          <label htmlFor="add-vehicle-cert-date" className={labelClass}>
                            {t('certificateDateLabel')}
                          </label>
                          <LocaleDateInput
                            id="add-vehicle-cert-date"
                            testId="add-vehicle-cert-date"
                            ariaLabel={t('certificateDateLabel')}
                            value={certificateDate}
                            onChange={(val) => {
                              setCertificateDate(val);
                              setFieldErrors((prev) => ({
                                ...prev,
                                formulaOrCertificateDate: undefined,
                              }));
                            }}
                            className={getInputClass(Boolean(fieldErrors.formulaOrCertificateDate))}
                          />
                        </div>
                      </div>
                    )}

                    {hasRegistrationCertificate === false && (
                      <div className="pt-1">
                        <label htmlFor="add-vehicle-absence-reason" className={labelClass}>
                          {L(
                            "Motif d'absence du certificat",
                            'Причина отсутствия СТС',
                            'Վկայականի բացակայության պատճառը',
                            'მოწმობის არარსებობის მიზეზი'
                          )}
                        </label>
                        <input
                          id="add-vehicle-absence-reason"
                          data-testid="add-vehicle-absence-reason"
                          type="text"
                          {...getNoAutofillProps('add-vehicle-absence-reason', 'sensitive')}
                          value={absenceReason}
                          onChange={(e) => {
                            setAbsenceReason(e.target.value);
                            setFieldErrors((prev) => ({ ...prev, absenceReason: undefined }));
                          }}
                          placeholder="ex. Déclaration de perte / vol..."
                          className={getInputClass(Boolean(fieldErrors.absenceReason))}
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Card 2b: Condition, Exterior/Interior Characteristics, Repairs & Equipments */}
            <section
              data-testid="add-vehicle-card-characteristics"
              className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5 sm:p-5 md:p-6 shadow-sm space-y-4 md:space-y-5"
            >
              <div className="pb-2.5 md:pb-3.5 border-b border-[var(--border)] flex items-center justify-between gap-3">
                <h2 className="text-sm font-bold text-[var(--foreground)]">
                  {L(
                    'État, finitions, réparations & équipements',
                    'Состояние, отделка, ремонты и оснащение',
                    'Վիճակ, հարդարում, վերանորոգումներ և ընտրանքներ',
                    'მდგომარეობა, გაფორმება, რემონტები და ოფციები'
                  )}
                </h2>
              </div>

              <VehicleSpecsAndRepairsFields
                vehicleCondition={vehicleCondition}
                onVehicleConditionChange={setVehicleCondition}
                exteriorColor={exteriorColor}
                onExteriorColorChange={setExteriorColor}
                paintType={paintType}
                onPaintTypeChange={setPaintType}
                interiorColor={interiorColor}
                onInteriorColorChange={setInteriorColor}
                seatMaterial={seatMaterial}
                onSeatMaterialChange={setSeatMaterial}
                completedRepairs={completedRepairs}
                onCompletedRepairsChange={setCompletedRepairs}
                equipments={equipments}
                onEquipmentsChange={setEquipments}
                testIdPrefix="add-vehicle"
              />
            </section>

            {/* Card 3: Purchase & Supplier */}
            <section
              data-testid="add-vehicle-card-purchase"
              className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5 sm:p-5 md:p-6 shadow-sm space-y-4 md:space-y-5"
            >
              <div className="pb-2.5 md:pb-3.5 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-sm font-bold text-[var(--foreground)]">
                  {L(
                    'Achat & fournisseur',
                    'Покупка и поставщик',
                    'Գնում և մատակարար',
                    'შესყიდვა და მომწოდებელი'
                  )}
                </h2>
              </div>

              {/* Row 1 (3 columns): Purchase Price (€) * (if finance visible) / Planned Price (€) / Purchase Date */}
              <div className={`grid grid-cols-1 ${canViewOwnerFinances ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-4`}>
                {canViewOwnerFinances && (
                  <div>
                    <label htmlFor="add-vehicle-purchase-price" className={labelClass}>
                      {t('purchasePriceLabel')} (€) *
                    </label>
                    <input
                      id="add-vehicle-purchase-price"
                      data-testid="add-vehicle-purchase-price"
                      type="number"
                      required
                      min={0}
                      step="any"
                      {...getNoAutofillProps('add-vehicle-purchase-price', 'standard')}
                      value={purchasePrice}
                      onChange={(e) => {
                        setPurchasePrice(e.target.value === '' ? '' : Number(e.target.value));
                        setFieldErrors((prev) => ({ ...prev, purchasePrice: undefined }));
                      }}
                      placeholder="12500"
                      className={getInputClass(
                        Boolean(fieldErrors.purchasePrice),
                        'font-bold tabular-nums'
                      )}
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="add-vehicle-target-price" className={labelClass}>
                    {L(
                      'Prix de vente prévu (€)',
                      'Планируемая цена (€)',
                      'Նախատեսվող գին (€)',
                      'დაგეგმილი ფასი (€)'
                    )}
                  </label>
                  <input
                    id="add-vehicle-target-price"
                    data-testid="add-vehicle-target-price"
                    type="number"
                    min={0}
                    step="any"
                    {...getNoAutofillProps('add-vehicle-target-price', 'standard')}
                    value={targetSalePrice}
                    onChange={(e) =>
                      setTargetSalePrice(e.target.value === '' ? '' : Number(e.target.value))
                    }
                    placeholder="15900"
                    className={`${inputClass} font-bold tabular-nums`}
                  />
                </div>

                <div>
                  <label htmlFor="add-vehicle-purchase-date" className={labelClass}>
                    {t('purchaseDate')}
                  </label>
                  <LocaleDateInput
                    id="add-vehicle-purchase-date"
                    testId="add-vehicle-purchase-date"
                    ariaLabel={t('purchaseDate')}
                    value={purchaseDate}
                    onChange={setPurchaseDate}
                    className={inputClass}
                  />
                </div>
              </div>

              {/* Row 2: Supplier / Source & Payment Method (+ optional custom input & quick-add supplier) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="add-vehicle-supplier"
                      className="text-xs font-semibold text-[var(--secondary-foreground)]"
                    >
                      {L(
                        'Fournisseur / Source',
                        'Поставщик / Источник',
                        'Մատակարար / Աղբյուր',
                        'მომწოდებელი / წყარო'
                      )}
                    </label>
                    {canViewOwnerFinances && (
                      <button
                        type="button"
                        data-testid="add-vehicle-quick-new-supplier-btn"
                        onClick={() => {
                          setQuickSupError(null);
                          setIsQuickAddSupplierOpen((prev) => !prev);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[var(--primary)] hover:underline cursor-pointer shrink-0"
                      >
                        {isQuickAddSupplierOpen ? (
                          <X className="w-3.5 h-3.5" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isQuickAddSupplierOpen ? t('cancelBtn') : t('newSupplierBtn')}
                        </span>
                      </button>
                    )}
                  </div>
                  <ThemedSelect
                    id="add-vehicle-supplier"
                    testId="add-vehicle-supplier-select"
                    ariaLabel={L(
                      'Fournisseur / Source',
                      'Поставщик / Источник',
                      'Մատակարար / Աղբյուր',
                      'მომწოდებელი / წყარო'
                    )}
                    value={supplierSelection}
                    onChange={(val) => {
                      setSupplierSelection(val);
                      if (val !== CUSTOM_SUPPLIER_VALUE) {
                        setCustomSupplierName('');
                      }
                    }}
                    options={supplierOptions}
                    triggerClassName={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="add-vehicle-payment-method" className={labelClass}>
                    {L(
                      "Mode de règlement à l'achat",
                      'Способ оплаты при покупке',
                      'Գնման վճարման եղանակ',
                      'შესყიდვის გადახდის მეთოდი'
                    )}
                  </label>
                  <ThemedSelect<PurchasePaymentMethod | ''>
                    id="add-vehicle-payment-method"
                    testId="add-vehicle-payment-method"
                    ariaLabel={L(
                      "Mode de règlement à l'achat",
                      'Способ оплаты при покупке',
                      'Գնման վճարման եղանակ',
                      'შესყიდვის გადახდის მეთოდი'
                    )}
                    value={purchasePaymentMethod}
                    onChange={setPurchasePaymentMethod}
                    options={[
                      {
                        value: '',
                        label: L(
                          '— Non précisé —',
                          '— Не указан —',
                          '— Նշված չէ —',
                          '— არ არის მითითებული —'
                        ),
                      },
                      ...PAYMENT_METHODS.map((pm) => ({
                        value: pm.id,
                        label: getPaymentMethodLabel(pm.id, lang),
                      })),
                    ]}
                    triggerClassName={inputClass}
                  />
                </div>

                {isQuickAddSupplierOpen && canViewOwnerFinances && (
                  <div
                    data-testid="add-vehicle-quick-supplier-card"
                    className="sm:col-span-2 p-3.5 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--primary)]/40 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--foreground)]">
                        {t('supplierModalAddTitle')}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setIsQuickAddSupplierOpen(false);
                          setQuickSupError(null);
                        }}
                        aria-label={t('cancelBtn')}
                        className="p-1 text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {quickSupError && (
                      <div className="text-xs font-semibold text-[var(--ag-expense-color)]">
                        {quickSupError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="quick-sup-name"
                          className="block text-[11px] font-semibold text-[var(--secondary-foreground)] mb-1"
                        >
                          {t('supplierNameLabel')}
                        </label>
                        <input
                          id="quick-sup-name"
                          data-testid="quick-sup-name-input"
                          type="text"
                          {...getNoAutofillProps('quick-sup-name', 'sensitive')}
                          value={quickSupName}
                          onChange={(e) => {
                            setQuickSupName(e.target.value);
                            if (quickSupError) setQuickSupError(null);
                          }}
                          placeholder={L(
                            'Ex. BCA Paris, Garage Martin...',
                            'Напр. BCA Paris, Иван Петров...',
                            'Օր.՝ BCA Paris, Արմեն Սարգսյան...',
                            'მაგ. BCA Paris, გიორგი ბერიძე...'
                          )}
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="quick-sup-type"
                          className="block text-[11px] font-semibold text-[var(--secondary-foreground)] mb-1"
                        >
                          {t('supplierTypeLabel')}
                        </label>
                        <ThemedSelect<SupplierType>
                          id="quick-sup-type"
                          testId="quick-sup-type-select"
                          ariaLabel={t('supplierTypeLabel')}
                          value={quickSupType}
                          onChange={setQuickSupType}
                          options={SUPPLIER_TYPES.map((st) => ({
                            value: st.id,
                            label: getSupplierTypeLabel(st.id, lang),
                          }))}
                          triggerClassName={inputClass}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="quick-sup-phone"
                          className="block text-[11px] font-semibold text-[var(--secondary-foreground)] mb-1"
                        >
                          {t('phone')}
                        </label>
                        <input
                          id="quick-sup-phone"
                          data-testid="quick-sup-phone-input"
                          type="tel"
                          {...getNoAutofillProps('quick-sup-phone', 'sensitive')}
                          value={quickSupPhone}
                          onChange={(e) => setQuickSupPhone(e.target.value)}
                          placeholder="+33 6 00 00 00 00"
                          className={inputClass}
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="quick-sup-city"
                          className="block text-[11px] font-semibold text-[var(--secondary-foreground)] mb-1"
                        >
                          {t('supplierCityLabel')}
                        </label>
                        <input
                          id="quick-sup-city"
                          data-testid="quick-sup-city-input"
                          type="text"
                          {...getNoAutofillProps('quick-sup-city', 'sensitive')}
                          value={quickSupCity}
                          onChange={(e) => setQuickSupCity(e.target.value)}
                          placeholder="Paris / Lyon..."
                          className={inputClass}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setIsQuickAddSupplierOpen(false);
                          setQuickSupError(null);
                        }}
                        className="px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] hover:opacity-90 cursor-pointer"
                      >
                        {t('cancelBtn')}
                      </button>
                      <button
                        type="button"
                        data-testid="quick-sup-save-btn"
                        disabled={isSavingQuickSup}
                        onClick={() => void handleSaveQuickSupplier()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-95 transition cursor-pointer disabled:opacity-60"
                      >
                        {isSavingQuickSup && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{t('saveSupplierBtn')}</span>
                      </button>
                    </div>
                  </div>
                )}

                {supplierSelection === CUSTOM_SUPPLIER_VALUE && (
                  <div className="sm:col-span-2">
                    <label htmlFor="add-vehicle-supplier-custom" className={labelClass}>
                      {L(
                        'Nom du vendeur / source',
                        'Укажите источник или имя продавца',
                        'Նշեք աղբյուրը կամ վաճառողի անունը',
                        'მიუთითეთ წყარო ან გამყიდველის სახელი'
                      )}
                    </label>
                    <input
                      id="add-vehicle-supplier-custom"
                      data-testid="add-vehicle-supplier-custom"
                      type="text"
                      {...getNoAutofillProps('add-vehicle-supplier-custom', 'sensitive')}
                      value={customSupplierName}
                      onChange={(e) => setCustomSupplierName(e.target.value)}
                      placeholder={L(
                        'ex. Leboncoin Paris, Garage Martin...',
                        'напр. Leboncoin, Автосалон...',
                        'օր.՝ Leboncoin, Ավտոսրահ...',
                        'მაგ. Leboncoin, ავტოსალონი...'
                      )}
                      className={inputClass}
                    />
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Right Column (~35% width, 4/12): Photos + Margin Estimate */}
          <div className="lg:col-span-4 space-y-3.5 md:space-y-5">
            {/* Card 3: Compact Photo */}
            <section
              data-testid="add-vehicle-photos"
              className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5 sm:p-4 md:p-5 shadow-sm space-y-3.5 md:space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 md:pb-3 border-b border-[var(--border)]">
                <h2 className="text-sm font-bold text-[var(--foreground)]">
                  {L(
                    'Photo compacte',
                    'Компактное фото',
                    'Կոմպակտ լուսանկար',
                    'კომპაქტური ფოტო'
                  )}
                </h2>
                <label
                  htmlFor="add-vehicle-photo-input"
                  data-testid="add-vehicle-choose-photo-btn"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--surface-muted)] hover:bg-[var(--background)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>
                    {L(
                      'Choisir une photo',
                      'Выбрать фото',
                      'Ընտրել լուսանկար',
                      'ფოტოს არჩევა'
                    )}
                  </span>
                </label>
              </div>

              <label
                htmlFor="add-vehicle-photo-input"
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDraggingPhoto(true);
                }}
                onDragLeave={(e) => {
                  e.preventDefault();
                  setIsDraggingPhoto(false);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingPhoto(false);
                  void processPhotoFiles(e.dataTransfer.files);
                }}
                className={`flex flex-col items-center justify-center text-center gap-2 px-4 py-6 rounded-xl border border-dashed cursor-pointer transition ${
                  isDraggingPhoto
                    ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--foreground)]'
                    : 'border-[var(--border)] bg-[var(--background)]/70 hover:border-[var(--primary)]/60 text-[var(--foreground)]'
                }`}
              >
                <div className="w-10 h-10 rounded-full bg-[var(--surface-muted)] border border-[var(--border)] flex items-center justify-center text-[var(--primary)]">
                  {isCompressingPhotos ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Upload className="w-5 h-5" />
                  )}
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-[var(--foreground)]">
                    {L(
                      'Glissez-déposez ou cliquez pour importer',
                      'Перетащите фото или выберите с устройства',
                      'Քաշեք լուսանկարը կամ ընտրեք սարքից',
                      'გადმოათრიეთ ფოტო ან აირჩიეთ მოწყობილობიდან'
                    )}
                  </p>
                  <p className="text-[11px] text-[var(--muted-foreground)]">
                    {L(
                      'PNG, JPG, WEBP · compression automatique',
                      'PNG, JPG, WEBP · автосжатие',
                      'PNG, JPG, WEBP · ավտոմատ սեղմում',
                      'PNG, JPG, WEBP · ავტომატური შეკუმშვა'
                    )}
                  </p>
                </div>
                <input
                  id="add-vehicle-photo-input"
                  type="file"
                  accept="image/*"
                  multiple
                  autoComplete="off"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              {photos.length > 0 && (
                <div className="grid grid-cols-3 gap-2.5 pt-1">
                  {photos.map((url, index) => (
                    <div
                      key={index}
                      className="relative aspect-[4/3] rounded-lg overflow-hidden border border-[var(--border)] group"
                    >
                      <img
                        src={url}
                        alt={`Photo ${index + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== index))}
                        aria-label={t('deleteBtn')}
                        className="absolute top-1 right-1 p-1 rounded-full bg-black/75 text-white hover:bg-[var(--ag-expense-color)] transition cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Card 4: Live Margin Estimate (hidden when Employee has no finance access) */}
            {canViewOwnerFinances && (
              <section
                data-testid="add-vehicle-card-margin"
                className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5 sm:p-4 md:p-5 shadow-sm space-y-3.5 md:space-y-4"
              >
                <div className="pb-2.5 md:pb-3 border-b border-[var(--border)]">
                  <h2 className="text-sm font-bold text-[var(--foreground)]">
                    {L(
                      'Estimation de marge',
                      'Оценка маржи',
                      'Մարժայի գնահատական',
                      'მარჟის შეფასება'
                    )}
                  </h2>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[var(--muted-foreground)]">
                      {L(
                        'Prix d’achat',
                        'Цена покупки',
                        'Գնման գին',
                        'შესყიდვის ფასი'
                      )}
                    </span>
                    <span
                      data-testid="margin-preview-purchase"
                      className="font-mono font-semibold text-[var(--foreground)] tabular-nums"
                    >
                      {marginPreview.hasPurchasePrice
                        ? formatEuro(marginPreview.purchasePrice)
                        : '—'}
                    </span>
                  </div>

                  {existingExpenses > 0 && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[var(--muted-foreground)]">
                        {L(
                          'Frais & réparations',
                          'Расходы и ремонт',
                          'Ծախսեր և վերանորոգում',
                          'ხარჯები და რემონტი'
                        )}
                      </span>
                      <span className="font-mono font-semibold text-[var(--foreground)] tabular-nums">
                        {formatEuro(existingExpenses)}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[var(--muted-foreground)]">
                      {L(
                        'Prix prévu',
                        'Планируемая цена',
                        'Նախատեսվող գին',
                        'დაგეგმილი ფასი'
                      )}
                    </span>
                    <span
                      data-testid="margin-preview-target"
                      className="font-mono font-semibold text-[var(--foreground)] tabular-nums"
                    >
                      {marginPreview.hasTargetSalePrice
                        ? formatEuro(marginPreview.targetSalePrice)
                        : '—'}
                    </span>
                  </div>

                  <div className="pt-3 border-t border-[var(--border)] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--secondary-foreground)]">
                        {L(
                          'Marge brute estimée',
                          'Ожидаемая валовая маржа',
                          'Ակնկալվող համախառն մարժա',
                          'მოსალოდნელი მთლიანი მარჟა'
                        )}
                      </span>
                      {marginPreview.isComplete && (
                        <span
                          data-testid="margin-preview-percent"
                          className={`inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums ${
                            marginPreview.grossMarginEuro >= 0
                              ? 'text-[var(--ag-profit-color)]'
                              : 'text-[var(--ag-expense-color)]'
                          }`}
                        >
                          {marginPreview.grossMarginEuro >= 0 ? (
                            <TrendingUp className="w-3.5 h-3.5" />
                          ) : (
                            <TrendingDown className="w-3.5 h-3.5" />
                          )}
                          {formattedPercent}
                        </span>
                      )}
                    </div>

                    {marginPreview.isComplete ? (
                      <div
                        data-testid="margin-preview-euro"
                        className={`text-xl font-black font-mono tabular-nums tracking-tight ${
                          marginPreview.grossMarginEuro >= 0
                            ? 'text-[var(--ag-profit-color)]'
                            : 'text-[var(--ag-expense-color)]'
                        }`}
                      >
                        {formattedMarginEuro}
                      </div>
                    ) : (
                      <p
                        data-testid="margin-preview-empty"
                        className="text-xs text-[var(--muted-foreground)] leading-relaxed"
                      >
                        {L(
                          'Renseignez le prix d’achat et le prix prévu pour calculer la marge en direct.',
                          'Укажите цену покупки и планируемую цену для расчёта маржи.',
                          'Նշեք գնման և նախատեսվող գները՝ մարժան հաշվարկելու համար։',
                          'მიუთითეთ შესყიდვის და დაგეგმილი ფასები მარჟის დასათვლელად.'
                        )}
                      </p>
                    )}
                  </div>
                </div>
              </section>
            )}
          </div>
        </div>

        {/* Bottom Action Bar */}
        <div
          data-testid="add-vehicle-bottom-actions"
          className="pt-3.5 md:pt-4 border-t border-[var(--border)] flex items-center justify-end gap-2 md:gap-2.5 scroll-mb-24"
        >
          <button
            type="button"
            data-testid="add-vehicle-footer-cancel-btn"
            onClick={onBack}
            className="px-4 py-2.5 rounded-[var(--ag-button-radius)] text-xs font-semibold text-[var(--secondary-foreground)] hover:text-[var(--foreground)] bg-[var(--card)] hover:bg-[var(--surface-muted)] border border-[var(--border)] transition cursor-pointer whitespace-nowrap shrink-0"
          >
            {t('cancelBtn')}
          </button>
          <button
            type="submit"
            data-testid="add-vehicle-footer-submit-btn"
            disabled={isSubmitting || isCompressingPhotos}
            className="flex-1 md:flex-none inline-flex items-center justify-center gap-1.5 px-4 md:px-5 py-2.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-95 shadow-md transition cursor-pointer disabled:opacity-60 whitespace-nowrap min-w-0 md:shrink-0"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>{t('loading')}</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4 stroke-[2.5] shrink-0" />
                <span>{bottomSubmitLabel}</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
