import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  Wrench,
  DollarSign,
  TrendingUp,
  BellRing,
  Gauge,
  Tag,
  CheckCircle2,
  Circle,
  Clock,
  Plus,
  Trash2,
  FileText,
  Download,
  AlertCircle,
  AlertTriangle,
  Truck,
  Sparkles,
  ShieldCheck,
  Coins,
  FileCheck,
  Edit,
  Upload,
  UserCheck,
  ExternalLink,
  ChevronRight,
  ListCheck,
  Receipt,
  Layers,
  FolderOpen,
  Image as ImageIcon,
  RotateCcw,
  BookOpenCheck,
  Search,
  X,
  Award,
  MoreVertical,
  Camera,
  ChevronLeft,
  Maximize2,
  Loader2,
  HelpCircle,
  Globe,
  EyeOff,
  Save,
  StickyNote,
} from 'lucide-react';
import {
  ActiveTeamSession,
  AppUserProfileType,
  Vehicle,
  VehicleStatus,
  RepairTask,
  GeneralExpense,
  GeneralExpenseCategory,
  DynamicExpenseCategory,
  ExpenseTemplateItem,
  FeatureFlagsConfig,
  GarageDocument,
  GarageDocumentCategory,
  DocumentHistoryEvent,
  Purchase,
  PurchasePaymentMethod,
  ReminderRecord,
  TeamPermissions,
} from '../types/garage';
import { auth } from '../services/firebase';
import {
  DEFAULT_TEAM_PERMISSIONS,
  canSessionViewExpenseRowAmount,
  isEmployeeSession,
  isExpenseCreatedByEmployee,
  resolveExpenseAuthorLabel,
} from '../utils/teamAccess';
import { emitTeamActionNotification, recordEmployeePendingOp } from '../services/teamService';
import {
  mergeVehicleCostRows,
  UnifiedVehicleCostRow,
} from '../utils/quickListUtils';
import {
  deleteReminderRecord,
  toggleReminderCompleted,
} from '../services/remindersService';
import {
  getTodayIsoDate,
  isReminderDueToday,
  isReminderOverdue,
  sortRemindersByDateTime,
} from '../utils/reminders';
import {
  filterAndLimitExpenseTemplates,
  getTemplateDisplayLabel,
  MAX_VISIBLE_QUICK_TEMPLATES,
} from '../utils/expenseTemplatesUtils';
import {
  getMergedLocalExpenseTemplates,
  subscribeExpenseTemplates,
} from '../services/expenseTemplatesService';
import { getPaymentMethodLabel, PAYMENT_METHODS } from '../utils/suppliers';
import { ThemedSelect } from './ThemedSelect';
import { FORM_NO_AUTOFILL_PROPS, getNoAutofillProps } from '../utils/formAutofillUtils';
import {
  formatEuro,
  formatDate,
  calculateVehicleFinancials,
  calculateSaleTaxReport,
  getRealizedSalePrice,
  canDisplaySaleFinancialReport,
} from '../utils/finance';
import {
  subscribeRepairs,
  subscribeExpenses,
  addRepairTask,
  updateRepairTask,
  deleteRepairTask,
  addGeneralExpense,
  updateGeneralExpense,
  deleteGeneralExpense,
  syncVehicleFinancials,
  updateVehicle,
  cancelVehicleSale,
  getGarageSettings,
  fetchGarageSettingsFromCloud,
} from '../services/garageService';
import { subscribeDynamicExpenseCategories } from '../services/adminService';
import {
  DEFAULT_DYNAMIC_EXPENSE_CATEGORIES,
  DEFAULT_FEATURE_FLAGS,
  EXPENSE_CATEGORY_ID_REGEX,
} from '../utils/adminUtils';
import {
  generateSalesInvoicePDF,
  generateVehicleFinancialReportPDF,
} from '../utils/pdfGenerator';
import { Cerfa15776Modal } from './Cerfa15776Modal';
import { useI18n } from '../i18n/I18nContext';
import { getIntlLocale, pickLocalized } from '../utils/i18nUtils';
import {
  getLegalStatusShortLabel,
  resolveDealSellerProfileType,
  resolveEffectiveSettingsForDeal,
  resolveUserProfileType,
} from '../utils/frenchTaxEngine';
import {
  computeMissingDocumentReminders,
  DOCUMENT_CATEGORIES,
  extractUniqueClients,
  filterDocumentsForVehicle,
  getDocumentCategoryCounts,
  getDocumentCategoryLabel,
} from '../utils/documents';
import { compressImageFileToDataUrl, triggerDocumentDownload } from '../utils/documentFileHelpers';
import { deleteGarageDocument } from '../services/documentService';
import { DocumentCard } from './DocumentCard';
import { DocumentUploadModal, DocumentUploadPreset } from './DocumentUploadModal';
import { DocumentPreviewModal } from './DocumentPreviewModal';
import { LocaleDateInput } from './LocaleDateInput';
import {
  buildCerfaSpecsUpdatePayload,
  buildSoldRevertUpdate,
  estimatePhotosPayloadBytes,
  findDuplicateActiveVehicleByPlate,
  formatDuplicatePlateWarning,
  MAX_VEHICLE_PHOTOS_BYTES,
  resolveInitialHasRegistrationCertificate,
  validateCerfaSpecsForm,
} from '../utils/vehicleFormUtils';
import {
  buildVehicleStatusDropdownOptions,
  normalizeVoDeskStatuses,
  resolveVehicleStatusBadge,
} from '../utils/voStatusUtils';
import { SensitiveAmount } from './SensitiveAmount';
import { buildPublicCarPath } from '../utils/publicShowroomUtils';
import { resolveVehiclePurchaseBasis } from '../utils/policeBook';

interface VehicleDetailProps {
  vehicle: Vehicle;
  onBack: () => void;
  onOpenEdit: (vehicle: Vehicle) => void;
  onOpenSellModal: (vehicle: Vehicle) => void;
  onRequestCancelSale?: (vehicle: Vehicle, targetStatus?: VehicleStatus) => void;
  onOpenWarranty?: (vehicle: Vehicle) => void;
  onOpenReminder?: (vehicle: Vehicle) => void;
  onCreateReminder?: (vehicle: Vehicle) => void;
  onDeleteVehicle: (vehicleId: string) => void;
  userId: string;
  userEmail?: string | null;
  activeGarageId?: string | null;
  documents?: GarageDocument[];
  documentHistory?: DocumentHistoryEvent[];
  purchases?: Purchase[];
  reminders?: ReminderRecord[];
  vehicles?: Vehicle[];
  featureFlags?: FeatureFlagsConfig;
  profileType?: AppUserProfileType;
  onValidationToast?: (message: string) => void;
  activeTeamSession?: ActiveTeamSession | null;
  teamPermissions?: TeamPermissions;
  canViewOwnerFinances?: boolean;
  requestedTab?: {
    tab: 'overview' | 'repairs' | 'reminders' | 'expenses' | 'documents';
    nonce: number;
  } | null;
}

export const VehicleDetail: React.FC<VehicleDetailProps> = ({
  vehicle,
  onBack,
  onOpenEdit,
  onOpenSellModal,
  onRequestCancelSale,
  onOpenWarranty,
  onOpenReminder,
  onCreateReminder,
  onDeleteVehicle,
  userId,
  userEmail = null,
  activeGarageId = null,
  documents = [],
  documentHistory = [],
  purchases = [],
  reminders = [],
  vehicles: allVehicles = [],
  featureFlags = DEFAULT_FEATURE_FLAGS,
  profileType: propProfileType,
  onValidationToast,
  activeTeamSession = null,
  teamPermissions = DEFAULT_TEAM_PERMISSIONS,
  canViewOwnerFinances = true,
  requestedTab,
}) => {
  const { t, lang, getTextStyle } = useI18n();
  const isEmployee = isEmployeeSession(activeTeamSession);
  const canSeeOwnerFinances = !isEmployee || Boolean(canViewOwnerFinances);
  const canEditAndSell = !isEmployee || Boolean(teamPermissions.canEditAndSellVehicles);
  const canDelete = !isEmployee || Boolean(teamPermissions.canDeleteVehicles);
  const canCreateDocsOrWarranty = !isEmployee || Boolean(teamPermissions.canCreateDocsAndWarranty);
  const canUseChecklistOrReminders = !isEmployee || Boolean(teamPermissions.canUseChecklistAndReminders);
  const [activeTab, setActiveTab] = useState<'overview' | 'repairs' | 'reminders' | 'expenses' | 'documents'>(
    () => requestedTab?.tab || 'overview'
  );

  useEffect(() => {
    if (requestedTab?.tab) {
      setActiveTab(requestedTab.tab);
    }
  }, [requestedTab]);
  const [repairs, setRepairs] = useState<RepairTask[]>([]);
  const [expenses, setExpenses] = useState<GeneralExpense[]>([]);
  const [repairsLoaded, setRepairsLoaded] = useState(false);
  const [expensesLoaded, setExpensesLoaded] = useState(false);
  const [isLoadingSubdata, setIsLoadingSubdata] = useState(true);
  const [showCerfaWizard, setShowCerfaWizard] = useState(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [isUploadingPhotos, setIsUploadingPhotos] = useState(false);
  const [isDeletingPhoto, setIsDeletingPhoto] = useState(false);
  const [pendingDeletePhotoIndex, setPendingDeletePhotoIndex] = useState<number | null>(null);
  const [isPhotoLightboxOpen, setIsPhotoLightboxOpen] = useState(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const [internalNotesDraft, setInternalNotesDraft] = useState(vehicle.internalNotes || '');
  const [isSavingInternalNotes, setIsSavingInternalNotes] = useState(false);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const moreActionsMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setInternalNotesDraft(vehicle.internalNotes || '');
  }, [vehicle.id, vehicle.internalNotes]);

  const handleSaveInternalNotes = async () => {
    if (!canEditAndSell || isSavingInternalNotes) return;
    const trimmed = internalNotesDraft.trim().slice(0, 2000);
    setIsSavingInternalNotes(true);
    try {
      await updateVehicle(vehicle.id, { internalNotes: trimmed });
      setInternalNotesDraft(trimmed);
      onValidationToast?.(
        pickLocalized(lang, {
          fr: 'Notes internes enregistrées.',
          ru: 'Внутренние заметки сохранены.',
          hy: 'Ներքին նշումները պահպանվեցին։',
          ka: 'შიდა შენიშვნები შენახულია.',
        })
      );
    } catch (err) {
      console.error('Save internal notes error:', err);
      onValidationToast?.(
        pickLocalized(lang, {
          fr: 'Impossible d’enregistrer les notes.',
          ru: 'Не удалось сохранить заметки.',
          hy: 'Հնարավոր չեղավ պահպանել նշումները։',
          ka: 'შენიშვნების შენახვა ვერ მოხერხდა.',
        })
      );
    } finally {
      setIsSavingInternalNotes(false);
    }
  };

  useEffect(() => {
    const count = vehicle.photos?.length || 0;
    if (count === 0) {
      if (activePhotoIndex !== 0) setActivePhotoIndex(0);
      if (isPhotoLightboxOpen) setIsPhotoLightboxOpen(false);
      if (pendingDeletePhotoIndex !== null) setPendingDeletePhotoIndex(null);
    } else {
      if (activePhotoIndex >= count) setActivePhotoIndex(count - 1);
      if (pendingDeletePhotoIndex !== null && pendingDeletePhotoIndex >= count) {
        setPendingDeletePhotoIndex(null);
      }
    }
  }, [vehicle.photos, activePhotoIndex, isPhotoLightboxOpen, pendingDeletePhotoIndex]);

  useEffect(() => {
    if (!isPhotoLightboxOpen) return;
    const count = vehicle.photos?.length || 0;
    const handleLightboxKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsPhotoLightboxOpen(false);
      } else if (count > 1 && e.key === 'ArrowLeft') {
        setActivePhotoIndex((prev) => (prev - 1 + count) % count);
      } else if (count > 1 && e.key === 'ArrowRight') {
        setActivePhotoIndex((prev) => (prev + 1) % count);
      }
    };
    window.addEventListener('keydown', handleLightboxKey);
    return () => window.removeEventListener('keydown', handleLightboxKey);
  }, [isPhotoLightboxOpen, vehicle.photos]);

  const handleUploadVehiclePhotos = async (files: FileList | null) => {
    if (!canEditAndSell || !files || files.length === 0) return;
    setIsUploadingPhotos(true);
    try {
      const incomingUrls: string[] = [];
      for (const file of Array.from(files)) {
        if (!file.type.startsWith('image/')) continue;
        const compressed = await compressImageFileToDataUrl(file);
        incomingUrls.push(compressed.dataUrl);
      }
      if (incomingUrls.length === 0) return;

      const currentPhotos = vehicle.photos || [];
      const nextList = [...currentPhotos];
      let rejectedForLimit = false;
      for (const url of incomingUrls) {
        const candidate = [...nextList, url];
        if (estimatePhotosPayloadBytes(candidate) <= MAX_VEHICLE_PHOTOS_BYTES) {
          nextList.push(url);
        } else {
          rejectedForLimit = true;
        }
      }

      if (nextList.length > currentPhotos.length) {
        await updateVehicle(vehicle.id, { photos: nextList });
        setActivePhotoIndex(currentPhotos.length);
        onValidationToast?.(
          pickLocalized(lang, {
            fr: 'Photos ajoutées avec succès.',
            ru: 'Фотографии успешно добавлены.',
            hy: 'Լուսանկարները հաջողությամբ ավելացվեցին։',
            ka: 'ფოტოები წარმატებით დაემატა.',
          })
        );
      }
      if (rejectedForLimit) {
        onValidationToast?.(
          pickLocalized(lang, {
            fr: 'Taille totale des photos trop élevée. Essayez avec moins d’images.',
            ru: 'Общий размер фотографий слишком большой. Загрузите меньше изображений.',
            hy: 'Լուսանկարների ընդհանուր չափը չափազանց մեծ է։',
            ka: 'ფოტოების საერთო ზომა ძალიან დიდია.',
          })
        );
      }
    } catch (err) {
      console.error('Vehicle photo upload error:', err);
      onValidationToast?.(
        pickLocalized(lang, {
          fr: 'Impossible d’ajouter les photos.',
          ru: 'Не удалось загрузить фотографии.',
          hy: 'Հնարավոր չեղավ վերբեռնել լուսանկարները։',
          ka: 'ფოტოების ატვირთვა ვერ მოხერხდა.',
        })
      );
    } finally {
      setIsUploadingPhotos(false);
      if (photoInputRef.current) {
        photoInputRef.current.value = '';
      }
    }
  };

  const handleDeleteVehiclePhoto = async (targetIndex: number) => {
    if (!canEditAndSell || isDeletingPhoto) return;
    const currentPhotos = vehicle.photos || [];
    if (targetIndex < 0 || targetIndex >= currentPhotos.length) {
      setPendingDeletePhotoIndex(null);
      return;
    }
    const nextList = currentPhotos.filter((_, idx) => idx !== targetIndex);
    setIsDeletingPhoto(true);
    try {
      await updateVehicle(vehicle.id, { photos: nextList });
      setPendingDeletePhotoIndex(null);
      if (nextList.length === 0) {
        setActivePhotoIndex(0);
        setIsPhotoLightboxOpen(false);
      } else if (activePhotoIndex >= nextList.length) {
        setActivePhotoIndex(nextList.length - 1);
      } else if (targetIndex < activePhotoIndex) {
        setActivePhotoIndex((prev) => Math.max(0, prev - 1));
      }
      onValidationToast?.(
        pickLocalized(lang, {
          fr: 'Photo supprimée.',
          ru: 'Фотография удалена.',
          hy: 'Լուսանկարը հեռացվեց։',
          ka: 'ფოტო წაიშალა.',
        })
      );
    } catch (err) {
      console.error('Vehicle photo delete error:', err);
      onValidationToast?.(
        pickLocalized(lang, {
          fr: 'Impossible de supprimer la photo.',
          ru: 'Не удалось удалить фотографию.',
          hy: 'Հնարավոր չեղավ հեռացնել լուսանկարը։',
          ka: 'ფოტოს წაშლა ვერ მოხერხდა.',
        })
      );
    } finally {
      setIsDeletingPhoto(false);
    }
  };

  useEffect(() => {
    if (!moreActionsOpen) return;
    const handlePointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        moreActionsMenuRef.current &&
        !moreActionsMenuRef.current.contains(e.target as Node)
      ) {
        setMoreActionsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreActionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [moreActionsOpen]);

  // Vehicle documents vault state
  const [docCategoryFilter, setDocCategoryFilter] = useState<'all' | GarageDocumentCategory>('all');
  const [isDocModalOpen, setIsDocModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<GarageDocument | null>(null);
  const [docUploadPreset, setDocUploadPreset] = useState<DocumentUploadPreset | null>(null);
  const [previewDoc, setPreviewDoc] = useState<GarageDocument | null>(null);

  // Inline Carte Grise / Cerfa technical editor state
  const [isEditingSpecs, setIsEditingSpecs] = useState(false);
  const [specMake, setSpecMake] = useState(vehicle.make || '');
  const [specD3, setSpecD3] = useState(vehicle.commercialDesignation || vehicle.model || '');
  const [specReg, setSpecReg] = useState(vehicle.registrationNumber || '');
  const [specFirstRegDate, setSpecFirstRegDate] = useState(vehicle.firstRegistrationDate || '');
  const [specVin, setSpecVin] = useState(vehicle.vin || '');
  const [specMileage, setSpecMileage] = useState<number | ''>(vehicle.mileage ?? 0);
  const [specFuel, setSpecFuel] = useState(vehicle.fuelType || '');
  const [specGearbox, setSpecGearbox] = useState(vehicle.gearbox || '');
  const [specD2, setSpecD2] = useState(vehicle.typeVariantVersion || '');
  const [specJ1, setSpecJ1] = useState(vehicle.nationalGenre || 'VP');
  const [specJ3, setSpecJ3] = useState(vehicle.bodyType || '');
  const [specHasCert, setSpecHasCert] = useState<boolean>(() =>
    resolveInitialHasRegistrationCertificate(vehicle)
  );
  const [specFormula, setSpecFormula] = useState(vehicle.formulaNumber || '');
  const [specCertDate, setSpecCertDate] = useState(vehicle.certificateDate || '');
  const [specAbsenceReason, setSpecAbsenceReason] = useState(vehicle.absenceReason || '');
  const [specSaving, setSpecSaving] = useState(false);
  const [specError, setSpecError] = useState<string | null>(null);

  useEffect(() => {
    setSpecMake(vehicle.make || '');
    setSpecD3(vehicle.commercialDesignation || vehicle.model || '');
    setSpecReg(vehicle.registrationNumber || '');
    setSpecFirstRegDate(vehicle.firstRegistrationDate || '');
    setSpecVin(vehicle.vin || '');
    setSpecMileage(vehicle.mileage ?? 0);
    setSpecFuel(vehicle.fuelType || '');
    setSpecGearbox(vehicle.gearbox || '');
    setSpecD2(vehicle.typeVariantVersion || '');
    setSpecJ1(vehicle.nationalGenre || 'VP');
    setSpecJ3(vehicle.bodyType || '');
    setSpecHasCert(resolveInitialHasRegistrationCertificate(vehicle));
    setSpecFormula(vehicle.formulaNumber || '');
    setSpecCertDate(vehicle.certificateDate || '');
    setSpecAbsenceReason(vehicle.absenceReason || '');
    setSpecError(null);
  }, [vehicle]);

  useEffect(() => {
    setActivePhotoIndex(0);
    setDocCategoryFilter('all');
  }, [vehicle.id]);

  // Scoped vehicle documents & handlers
  const modalVehicles = useMemo(
    () =>
      allVehicles.some((v) => v.id === vehicle.id)
        ? allVehicles
        : [vehicle, ...allVehicles],
    [allVehicles, vehicle]
  );

  const vehicleDocuments = useMemo(
    () => filterDocumentsForVehicle(documents, vehicle.id),
    [documents, vehicle.id]
  );

  const docCategoryCounts = useMemo(
    () => getDocumentCategoryCounts(vehicleDocuments),
    [vehicleDocuments]
  );

  useEffect(() => {
    if (docCategoryFilter !== 'all' && docCategoryCounts[docCategoryFilter] === 0) {
      setDocCategoryFilter('all');
    }
  }, [docCategoryFilter, docCategoryCounts]);

  const filteredVehicleDocuments = useMemo(
    () =>
      docCategoryFilter === 'all'
        ? vehicleDocuments
        : vehicleDocuments.filter((d) => d.category === docCategoryFilter),
    [vehicleDocuments, docCategoryFilter]
  );

  const vehiclePurchases = useMemo(
    () => purchases.filter((p) => p.vehicleId === vehicle.id),
    [purchases, vehicle.id]
  );

  const vehicleMissingReminders = useMemo(
    () =>
      computeMissingDocumentReminders({
        vehicles: [vehicle],
        documents: vehicleDocuments,
        purchases: vehiclePurchases,
      }),
    [vehicle, vehicleDocuments, vehiclePurchases]
  );

  const uniqueClients = useMemo(
    () => extractUniqueClients(modalVehicles, documents),
    [modalVehicles, documents]
  );

  const openDocCreateModal = (presetOverrides?: Partial<DocumentUploadPreset>) => {
    setEditingDoc(null);
    setDocUploadPreset({
      vehicleId: vehicle.id,
      clientName: vehicle.buyerInfo?.fullName || undefined,
      bindingType: 'vehicle',
      ...presetOverrides,
    });
    setIsDocModalOpen(true);
  };

  const openDocEditModal = (docItem: GarageDocument) => {
    setEditingDoc(docItem);
    setDocUploadPreset(null);
    setIsDocModalOpen(true);
  };

  const handleDownloadDocument = async (docItem: GarageDocument) => {
    await triggerDocumentDownload(docItem, userEmail);
  };

  const handleDeleteDocument = async (docItem: GarageDocument) => {
    await deleteGarageDocument(docItem, userEmail || undefined);
    if (previewDoc?.id === docItem.id) {
      setPreviewDoc(null);
    }
  };

  // Checklist task form state (pure to-do checklist without dates or price fields)
  const [showAddTask, setShowAddTask] = useState(false);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskNotes, setTaskNotes] = useState('');

  // Unified vehicle expenses form & template search state
  const [dynamicCategories, setDynamicCategories] = useState<DynamicExpenseCategory[]>(
    DEFAULT_DYNAMIC_EXPENSE_CATEGORIES
  );
  const [showAddExpense, setShowAddExpense] = useState(false);
  const [expenseCategory, setExpenseCategory] = useState<GeneralExpenseCategory | string>('parts_labor');
  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseAmount, setExpenseAmount] = useState<number | ''>('');
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().split('T')[0]);
  const [expenseReceipt, setExpenseReceipt] = useState('');
  const [expenseError, setExpenseError] = useState<string | null>(null);
  const [isSavingExpense, setIsSavingExpense] = useState(false);
  const [expenseTemplateQuery, setExpenseTemplateQuery] = useState('');
  const [accountExpenseTemplates, setAccountExpenseTemplates] = useState<ExpenseTemplateItem[]>(
    () => getMergedLocalExpenseTemplates(lang)
  );
  const expenseAmountInputRef = useRef<HTMLInputElement | null>(null);

  const availableExpenseCategories = useMemo(() => {
    const base = [...dynamicCategories];
    for (const reqId of ['parts_labor', 'fluids']) {
      const fallback = DEFAULT_DYNAMIC_EXPENSE_CATEGORIES.find((c) => c.id === reqId);
      if (fallback && !base.some((c) => c.id === reqId)) {
        base.push(fallback);
      }
    }
    base.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
    return base;
  }, [dynamicCategories]);

  useEffect(() => {
    const unsubTemplates = subscribeExpenseTemplates(userId, lang, (templates) => {
      setAccountExpenseTemplates(templates);
    });
    return () => unsubTemplates();
  }, [userId, lang]);

  useEffect(() => {
    const unsubCats = subscribeDynamicExpenseCategories((cats) => {
      setDynamicCategories(cats);
      if (cats.length > 0) {
        setExpenseCategory((prev) =>
          cats.some((c) => c.id === prev) || prev === 'parts_labor' ? prev : cats[0].id
        );
      }
    });
    return () => unsubCats();
  }, []);

  const todayIso = getTodayIsoDate();
  const vehicleReminders = useMemo(
    () => sortRemindersByDateTime(reminders.filter((r) => r.vehicleId === vehicle.id)),
    [reminders, vehicle.id]
  );

  const handleToggleVehicleReminder = async (reminder: ReminderRecord) => {
    if (!canUseChecklistOrReminders) return;
    await toggleReminderCompleted(reminder, !reminder.completed);
    if (isEmployee && !auth.currentUser && activeTeamSession) {
      const nowIso = new Date().toISOString();
      recordEmployeePendingOp(activeTeamSession.ownerUid, {
        kind: 'reminder_upsert',
        id: reminder.id,
        payload: { ...reminder, completed: !reminder.completed, updatedAt: nowIso },
        timestamp: nowIso,
      });
    }
  };

  const handleDeleteVehicleReminder = async (reminderId: string) => {
    if (!canUseChecklistOrReminders) return;
    await deleteReminderRecord(reminderId);
    if (isEmployee && !auth.currentUser && activeTeamSession) {
      recordEmployeePendingOp(activeTeamSession.ownerUid, {
        kind: 'reminder_delete',
        id: reminderId,
        timestamp: new Date().toISOString(),
      });
    }
  };

  useEffect(() => {
    if ((!featureFlags.repairChecklist || !canUseChecklistOrReminders) && activeTab === 'repairs') {
      setActiveTab('overview');
    }
    if (!canUseChecklistOrReminders && activeTab === 'reminders') {
      setActiveTab('overview');
    }
  }, [featureFlags.repairChecklist, canUseChecklistOrReminders, activeTab]);

  // Real-time subscriptions for repairs and expenses
  useEffect(() => {
    setIsLoadingSubdata(true);
    setRepairsLoaded(false);
    setExpensesLoaded(false);

    const unsubRepairs = subscribeRepairs(vehicle.id, (loadedRepairs) => {
      setRepairs(loadedRepairs);
      setRepairsLoaded(true);
    });

    const unsubExpenses = subscribeExpenses(vehicle.id, (loadedExpenses) => {
      setExpenses(loadedExpenses);
      setExpensesLoaded(true);
      setIsLoadingSubdata(false);
    });

    return () => {
      unsubRepairs();
      unsubExpenses();
    };
  }, [vehicle.id]);

  // Keep parent vehicle financials synchronized when subcollection rows exist
  useEffect(() => {
    if (!repairsLoaded || !expensesLoaded) return;
    if (repairs.length === 0 && expenses.length === 0) return;
    void syncVehicleFinancials(vehicle, repairs, expenses);
  }, [repairsLoaded, expensesLoaded, repairs, expenses, vehicle]);

  // All expense & repair rows are visible so staff see what work has been done;
  // amounts added by Owner or other users are hard-masked as •••• € when !canSeeOwnerFinances.
  const visibleExpenses = expenses;
  const visibleRepairs = repairs;

  // Derived financials calculated in real-time on every state change
  const fin = calculateVehicleFinancials({
    purchasePrice: vehicle.purchasePrice,
    targetSalePrice: vehicle.targetSalePrice,
    finalSalePrice: vehicle.status === 'sold' ? vehicle.buyerInfo?.salePrice : undefined,
    repairs,
    expenses,
  });

  const resolvedGarageId = vehicle.garageId || activeGarageId || undefined;
  const [garageSettings, setGarageSettings] = useState(() => getGarageSettings(resolvedGarageId));

  useEffect(() => {
    setGarageSettings(getGarageSettings(resolvedGarageId));
    if (userId) {
      void fetchGarageSettingsFromCloud(userId, resolvedGarageId).then((cloudSettings) => {
        setGarageSettings(cloudSettings);
      });
    }
    const onSettingsUpdated = () => {
      setGarageSettings(getGarageSettings(resolvedGarageId));
    };
    window.addEventListener('autogarage_settings_updated', onSettingsUpdated);
    return () => window.removeEventListener('autogarage_settings_updated', onSettingsUpdated);
  }, [resolvedGarageId, userId]);

  const hideSensitivePrices = canSeeOwnerFinances
    ? Boolean(garageSettings.hideSensitivePrices)
    : false;

  const activeProfileType: AppUserProfileType = resolveUserProfileType(garageSettings);
  const dealProfileType: AppUserProfileType = resolveDealSellerProfileType(
    vehicle,
    garageSettings,
    activeProfileType
  );
  const isParticulier = dealProfileType === 'particulier';
  const dealEffectiveSettings = resolveEffectiveSettingsForDeal({
    vehicle,
    garageSettings,
    fallbackProfileType: activeProfileType,
  });
  const isSold = vehicle.status === 'sold';
  const realizedSalePrice = getRealizedSalePrice(vehicle);
  const hasRealizedSale = canDisplaySaleFinancialReport(vehicle);
  const displaySalePrice = isSold
    ? realizedSalePrice
    : Number(vehicle.targetSalePrice) || 0;
  const hasDisplaySalePrice = displaySalePrice > 0;

  const existingSnap = vehicle.buyerInfo?.taxSnapshot;
  const snapMatchesDeal =
    Boolean(existingSnap?.isHistoricalSnapshot) &&
    (!vehicle.buyerInfo?.sellerProfileType ||
      (isParticulier
        ? existingSnap?.taxRegime === 'none' || existingSnap?.legalStatus === 'particulier'
        : existingSnap?.taxRegime !== 'none' && existingSnap?.legalStatus !== 'particulier')) &&
    Math.round(((existingSnap?.repairCostTotal || 0) + Number.EPSILON) * 100) / 100 === fin.repairCostTotal &&
    Math.round(((existingSnap?.generalExpensesTotal || 0) + Number.EPSILON) * 100) / 100 === fin.generalExpensesTotal;

  const rawSaleReport = hasRealizedSale
    ? calculateSaleTaxReport({
        salePrice: realizedSalePrice,
        purchasePrice: vehicle.purchasePrice,
        repairCostTotal: fin.repairCostTotal,
        generalExpensesTotal: fin.generalExpensesTotal,
        taxRegime: isParticulier ? 'none' : dealEffectiveSettings.taxRegime,
        taxRatePercent: isParticulier ? 0 : dealEffectiveSettings.taxRatePercent,
        frenchTaxConfig: dealEffectiveSettings.frenchTaxConfig,
        vatRegime: vehicle.buyerInfo?.vatRegime,
        vatRatePercent: vehicle.buyerInfo?.vatRatePercent,
        taxSnapshot: isParticulier ? undefined : snapMatchesDeal ? existingSnap : undefined,
      })
    : null;
  const saleReport =
    rawSaleReport && isParticulier
      ? {
          ...rawSaleReport,
          taxRegime: 'none' as const,
          taxRatePercent: 0,
          taxLabel: 'Particulier (Sans fiscalité professionnelle)',
          taxAmount: 0,
          netProfitAfterTax: rawSaleReport.grossMargin,
          urssafAmount: 0,
          versementLiberatoireEnabled: false,
          versementLiberatoireAmount: 0,
          microBicEstimatedTax: 0,
          corporateIsContextNote: '',
          vatRegime: 'franchise_base' as const,
          vatRatePercent: 0,
          vatAmount: 0,
          htAmount: rawSaleReport.salePrice,
          vatLegalMention: '',
          isHistoricalSnapshot: false,
          disclaimerNote: '',
        }
      : rawSaleReport;
  const showParticulierSimplifiedReport = Boolean(
    saleReport && (isParticulier || saleReport.taxRegime === 'none')
  );
  const cardNetProfit =
    hasRealizedSale && saleReport ? saleReport.netProfitAfterTax : fin.netProfit;
  const cardMarginPercentage =
    hasRealizedSale && saleReport
      ? saleReport.salePrice > 0
        ? Math.round(((cardNetProfit / saleReport.salePrice) * 100 + Number.EPSILON) * 100) / 100
        : 0
      : fin.marginPercentage;
  const cardRoiPercentage =
    hasRealizedSale && saleReport
      ? fin.totalInvested > 0
        ? Math.round(((cardNetProfit / fin.totalInvested) * 100 + Number.EPSILON) * 100) / 100
        : 0
      : fin.roiPercentage;

  // Lifecycle status switcher
  const handleStatusChange = async (newStatus: VehicleStatus) => {
    if (!canEditAndSell) return;
    if (newStatus === 'sold' && !isSold) {
      onOpenSellModal(vehicle);
    } else if (vehicle.status === 'sold' && newStatus !== 'sold') {
      if (onRequestCancelSale) {
        onRequestCancelSale(vehicle, newStatus);
      } else {
        await cancelVehicleSale(vehicle.id, userId, newStatus);
      }
    } else {
      await updateVehicle(vehicle.id, { status: newStatus });
      const nextStatusLabel = voStatuses.find((s) => s.id === newStatus)?.label || newStatus;
      const vehLabel = `${vehicle.make} ${vehicle.model}${vehicle.registrationNumber ? ` (${vehicle.registrationNumber})` : ''}`;
      if (isEmployee && activeTeamSession) {
        if (!auth.currentUser) {
          const nowIso = new Date().toISOString();
          recordEmployeePendingOp(activeTeamSession.ownerUid, {
            kind: 'vehicle_upsert',
            id: vehicle.id,
            payload: { ...vehicle, status: newStatus, updatedAt: nowIso },
            timestamp: nowIso,
          });
        }
        void emitTeamActionNotification({
          session: activeTeamSession,
          actionType: 'vehicle_status',
          garageId: resolvedGarageId,
          vehicleId: vehicle.id,
          vehicleLabel: vehLabel,
          statusLabel: nextStatusLabel,
        });
      }
    }
  };

  const handleCancelSaleClick = () => {
    if (!canEditAndSell) return;
    if (onRequestCancelSale) {
      onRequestCancelSale(vehicle, 'for_sale');
    } else {
      void cancelVehicleSale(vehicle.id, userId, 'for_sale');
    }
  };

  const cancelSaleBtnLabel = pickLocalized(lang, {
    fr: 'Annuler la vente',
    ru: 'Отменить продажу',
    hy: 'Չեղարկել վաճառքը',
    ka: 'გაყიდვის გაუქმება',
  });

  // Add checklist task handler (pure checkbox item: no dates, no prices, no expense link)
  const handleCreateRepairTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canUseChecklistOrReminders || !taskTitle.trim()) return;

    const repairId = await addRepairTask(vehicle.id, userId, {
      title: taskTitle.trim(),
      status: 'todo',
      partsCost: 0,
      laborCost: 0,
      notes: taskNotes.trim() || undefined,
    });

    if (isEmployee && activeTeamSession && !auth.currentUser) {
      const nowIso = new Date().toISOString();
      recordEmployeePendingOp(activeTeamSession.ownerUid, {
        kind: 'repair_upsert',
        id: repairId,
        vehicleId: vehicle.id,
        payload: {
          id: repairId,
          vehicleId: vehicle.id,
          userId,
          title: taskTitle.trim(),
          status: 'todo',
          partsCost: 0,
          laborCost: 0,
          totalCost: 0,
          notes: taskNotes.trim() || undefined,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        timestamp: nowIso,
      });
    }

    // Reset checklist form
    setTaskTitle('');
    setTaskNotes('');
    setShowAddTask(false);
  };

  // Add general expense handler
  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseDesc.trim() || expenseAmount === '' || isSavingExpense) return;
    setExpenseError(null);

    const normalizedCategory = String(expenseCategory || '').trim();
    if (!EXPENSE_CATEGORY_ID_REGEX.test(normalizedCategory)) {
      const msg = pickLocalized(lang, {
        fr: `L’ID de catégorie « ${normalizedCategory} » est invalide pour Firestore. Modifiez ou recréez la catégorie dans l’Admin Panel.`,
        ru: `Некорректный ID категории «${normalizedCategory}» для Firestore. Пересоздайте категорию в админ-панели с латинским ID.`,
        hy: `«${normalizedCategory}» կատեգորիայի ID-ն անվավեր է Firestore-ի համար։ Վերստեղծեք կատեգորիան ադմին վահանակում։`,
        ka: `კატეგორიის ID «${normalizedCategory}» არასწორია Firestore-სთვის. ხელახლა შექმენით კატეგორია ადმინ პანელში.`,
      });
      setExpenseError(msg);
      onValidationToast?.(msg);
      return;
    }

    setIsSavingExpense(true);
    try {
      const numericAmount = Number(expenseAmount);
      const createdByRole = isEmployee ? ('employee' as const) : ('owner' as const);
      const createdByUserId = isEmployee ? activeTeamSession?.memberId : userId;
      const createdByName = isEmployee ? activeTeamSession?.employeeName : undefined;
      const createdByEmail = isEmployee ? activeTeamSession?.employeeEmail : (userEmail || undefined);

      const createdId = await addGeneralExpense(vehicle.id, userId, {
        category: normalizedCategory,
        description: expenseDesc.trim(),
        amount: numericAmount,
        date: expenseDate,
        receiptUrl: expenseReceipt.trim() || undefined,
        createdByRole,
        createdByUserId,
        createdByName,
        createdByEmail,
      });

      if (isEmployee && activeTeamSession) {
        const nowIso = new Date().toISOString();
        if (!auth.currentUser) {
          recordEmployeePendingOp(activeTeamSession.ownerUid, {
            kind: 'expense_upsert',
            id: createdId,
            vehicleId: vehicle.id,
            payload: {
              id: createdId,
              vehicleId: vehicle.id,
              userId,
              category: normalizedCategory,
              description: expenseDesc.trim(),
              amount: Math.max(0, numericAmount),
              date: expenseDate,
              receiptUrl: expenseReceipt.trim() || undefined,
              createdByRole: 'employee',
              createdByUserId: activeTeamSession.memberId,
              createdByName: activeTeamSession.employeeName,
              createdByEmail: activeTeamSession.employeeEmail,
              createdAt: nowIso,
              updatedAt: nowIso,
            },
            timestamp: nowIso,
          });
        }
        void emitTeamActionNotification({
          session: activeTeamSession,
          actionType: 'expense_added',
          garageId: resolvedGarageId,
          vehicleId: vehicle.id,
          vehicleLabel: `${vehicle.make} ${vehicle.model}${vehicle.registrationNumber ? ` (${vehicle.registrationNumber})` : ''}`,
          amount: numericAmount,
          details: expenseDesc.trim(),
        });
      }

      // Reset expense form
      setExpenseDesc('');
      setExpenseAmount('');
      setExpenseDate(new Date().toISOString().split('T')[0]);
      setExpenseReceipt('');
      setShowAddExpense(false);
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      const isPermError =
        rawMsg.includes('Missing or insufficient permissions') ||
        rawMsg.includes('permission-denied');
      const userMsg = isPermError
        ? pickLocalized(lang, {
            fr: 'Firestore a refusé l’enregistrement (permission-denied). Publiez les règles firestore.rules à jour dans la console Firebase pour autoriser les catégories personnalisées.',
            ru: 'Firestore отклонил сохранение (permission-denied): в вашей базе Firebase ещё не опубликованы обновлённые правила firestore.rules для пользовательских категорий.',
            hy: 'Firestore-ը մերժեց պահպանումը (permission-denied)։ Հրապարակեք թարմացված firestore.rules կանոնները Firebase կոնսոլում։',
            ka: 'Firestore-მა უარყო შენახვა (permission-denied). გამოაქვეყნეთ განახლებული firestore.rules წესები Firebase კონსოლში.',
          })
        : pickLocalized(lang, {
            fr: 'Erreur lors de l’enregistrement de la dépense.',
            ru: 'Ошибка при сохранении расхода. Проверьте данные и подключение.',
            hy: 'Սխալ՝ ծախսը պահպանելիս։',
            ka: 'შეცდომა ხარჯის შენახვისას.',
          });
      setExpenseError(userMsg);
      onValidationToast?.(userMsg);
    } finally {
      setIsSavingExpense(false);
    }
  };

  const voStatuses = useMemo(
    () => normalizeVoDeskStatuses(garageSettings.voDeskStatuses, lang),
    [garageSettings.voDeskStatuses, lang]
  );

  const statusBadge = resolveVehicleStatusBadge(
    vehicle.status,
    voStatuses,
    lang,
    (k) => t(k)
  );
  const statusOptions = buildVehicleStatusDropdownOptions(
    voStatuses,
    vehicle.status,
    lang,
    (k) => t(k)
  );

  const showWarrantyItem = Boolean(onOpenWarranty && canCreateDocsOrWarranty);
  const showReminderItem = Boolean(onOpenReminder && canUseChecklistOrReminders);
  const showDeleteItem = Boolean(canDelete);
  const hasMoreActions = showWarrantyItem || showReminderItem || showDeleteItem;

  return (
    <div className="space-y-[var(--ag-section-gap)] min-w-0 overflow-x-clip pb-[calc(2.5rem+env(safe-area-inset-bottom))] md:pb-0">
      {/* Top Breadcrumb & Actions Bar */}
      <div
        data-testid="vehicle-detail-header"
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5 md:py-3 md:px-4 shadow-sm"
      >
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center md:items-start gap-x-2.5 gap-y-2 md:gap-x-3 md:gap-y-1 min-w-0 flex-1">
          <button
            onClick={onBack}
            className="h-9 w-9 md:h-auto md:w-auto md:p-2 md:row-span-2 md:self-center inline-flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] bg-[var(--surface-muted)] border border-[var(--border)] rounded-[var(--ag-button-radius)] transition shrink-0 cursor-pointer"
            title={t('backToFleet')}
          >
            <ArrowLeft className="w-4 h-4 md:w-5 md:h-5" />
          </button>
          <h1 className="text-[17px] leading-snug md:text-2xl md:leading-tight font-black text-[var(--foreground)] tracking-tight break-words md:truncate min-w-0">
            {vehicle.make} {vehicle.model}
          </h1>
          <div
            data-testid="vehicle-header-meta"
            className="col-span-2 md:col-span-1 md:col-start-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs min-w-0"
          >
            {vehicle.registrationNumber && (
              <>
                <span
                  data-testid="vehicle-header-plate-badge"
                  className="px-2 py-0.5 rounded-md bg-[var(--primary)]/15 text-[var(--primary)] font-mono font-bold tracking-wide"
                >
                  {vehicle.registrationNumber}
                </span>
                <span className="text-[var(--muted-foreground)]/60" aria-hidden="true">
                  ·
                </span>
              </>
            )}
            <span className="text-[var(--muted-foreground)] font-medium tabular-nums">
              {vehicle.year}
            </span>
            <span className="text-[var(--muted-foreground)]/60" aria-hidden="true">
              ·
            </span>
            <span className="text-[var(--muted-foreground)] font-medium tabular-nums">
              {vehicle.mileage.toLocaleString(getIntlLocale(lang))} km
            </span>
          </div>
        </div>

        {/* Action Buttons: Status selector, Primary Sale Action, Edit, More Menu */}
        <div
          data-testid="vehicle-detail-actions"
          className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-[var(--border)]/60 md:pt-0 md:border-t-0 shrink-0 w-full md:w-auto"
        >
          {/* Dynamic Lifecycle Status Selector (compact, no label) */}
          {canEditAndSell ? (
            <ThemedSelect<VehicleStatus>
              testId="vehicle-detail-status-select"
              ariaLabel={t('statusLabel')}
              value={vehicle.status}
              onChange={(val) => handleStatusChange(val)}
              options={statusOptions}
              triggerClassName="order-1 flex-1 min-w-0 md:flex-none h-9 text-xs font-bold bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)]/80 text-[var(--foreground)] rounded-[var(--ag-button-radius)] px-3 py-1.5 border border-[var(--border)] whitespace-nowrap transition cursor-pointer"
            />
          ) : (
            <span className="order-1 flex-1 min-w-0 md:flex-none h-9 inline-flex items-center px-3 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] whitespace-nowrap shrink-0">
              <span className="truncate">{statusBadge.label}</span>
            </span>
          )}

          {/* Public Showroom Publication Status & Quick Open Link */}
          {(() => {
            const isPublishedLive = Boolean(vehicle.publishedToPublic) && !isSold;
            const showroomSlug = garageSettings.publicShowroom?.slug?.trim() || '';
            const publicCarHref = isPublishedLive
              ? showroomSlug
                ? buildPublicCarPath('showroom', showroomSlug, vehicle.id)
                : buildPublicCarPath('marketplace', '', vehicle.id)
              : null;
            return (
              <div className="order-1 md:order-1 inline-flex items-center gap-1.5 shrink-0">
                <span
                  data-testid="vehicle-showroom-status-badge"
                  className={`h-9 inline-flex items-center gap-1.5 px-2.5 rounded-[var(--ag-button-radius)] text-[11px] font-bold border whitespace-nowrap ${
                    isPublishedLive
                      ? 'bg-[var(--success)]/12 text-[var(--success)] border-[var(--success)]/30'
                      : 'bg-[var(--surface-muted)] text-[var(--muted-foreground)] border-[var(--border)]'
                  }`}
                >
                  {isPublishedLive ? (
                    <Globe className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {isPublishedLive
                      ? pickLocalized(lang, {
                          fr: 'En vitrine',
                          ru: 'На витрине',
                          hy: 'Ցուցափեղկում',
                          ka: 'ვიტრინაზე',
                        })
                      : pickLocalized(lang, {
                          fr: 'Masquée',
                          ru: 'Скрыта',
                          hy: 'Թաքցված է',
                          ka: 'დამალულია',
                        })}
                  </span>
                </span>
                {publicCarHref && (
                  <a
                    href={publicCarHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="vehicle-open-showroom-btn"
                    title={pickLocalized(lang, {
                      fr: 'Ouvrir sur la vitrine',
                      ru: 'Открыть на витрине',
                      hy: 'Բացել ցուցափեղկում',
                      ka: 'ვიტრინაზე გახსნა',
                    })}
                    aria-label={pickLocalized(lang, {
                      fr: 'Ouvrir sur la vitrine',
                      ru: 'Открыть на витрине',
                      hy: 'Բացել ցուցափեղկում',
                      ka: 'ვიტრინაზე გახსნა',
                    })}
                    className="h-9 w-9 inline-flex items-center justify-center rounded-[var(--ag-button-radius)] bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)]/80 text-[var(--primary)] border border-[var(--border)] transition shrink-0"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </div>
            );
          })()}

          {!isSold ? (
            canEditAndSell && (
              <button
                type="button"
                data-testid="vehicle-record-sale-btn"
                onClick={() => onOpenSellModal(vehicle)}
                className="order-4 md:order-2 w-full md:w-auto justify-center h-9 px-3.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] shadow-sm transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span style={getTextStyle('recordSaleBtn')}>{t('recordSaleBtn')}</span>
              </button>
            )
          ) : (
            <div className="order-4 md:order-2 basis-full md:basis-auto flex flex-col sm:flex-row md:contents gap-2">
              {(canCreateDocsOrWarranty || canSeeOwnerFinances) && (
                <button
                  type="button"
                  onClick={() => generateSalesInvoicePDF(vehicle, garageSettings)}
                  className="w-full sm:flex-1 md:w-auto md:flex-none md:order-2 justify-center h-9 px-3 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] shadow-sm transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span style={getTextStyle('invoicePdfBtn')}>{t('invoicePdfBtn')}</span>
                </button>
              )}
              {canEditAndSell && (
                <button
                  type="button"
                  data-testid="vehicle-cancel-sale-btn"
                  onClick={handleCancelSaleClick}
                  className="w-full sm:flex-1 md:w-auto md:flex-none md:order-2 justify-center h-9 px-3 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--ag-expense-color)]/10 hover:bg-[var(--ag-expense-color)]/20 text-[var(--ag-expense-color)] border border-[var(--ag-expense-color)]/35 transition inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>{cancelSaleBtnLabel}</span>
                </button>
              )}
            </div>
          )}

          {canEditAndSell && (
            <button
              type="button"
              data-testid="vehicle-edit-btn"
              onClick={() => onOpenEdit(vehicle)}
              className="order-2 md:order-3 h-9 w-9 inline-flex items-center justify-center text-[var(--secondary-foreground)] hover:text-[var(--foreground)] bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)]/80 border border-[var(--border)] rounded-[var(--ag-button-radius)] transition shrink-0 cursor-pointer"
              title={t('editVehicleTitle')}
              aria-label={t('editVehicleTitle')}
            >
              <Edit className="w-4 h-4" />
            </button>
          )}

          {hasMoreActions && (
            <div ref={moreActionsMenuRef} className="order-3 md:order-4 relative shrink-0">
              <button
                type="button"
                data-testid="vehicle-more-actions-btn"
                aria-haspopup="menu"
                aria-expanded={moreActionsOpen}
                aria-label={pickLocalized(lang, {
                  fr: 'Plus d’actions',
                  ru: 'Ещё',
                  hy: 'Ավելին',
                  ka: 'მეტი',
                })}
                title={pickLocalized(lang, {
                  fr: 'Plus d’actions',
                  ru: 'Ещё',
                  hy: 'Ավելին',
                  ka: 'მეტი',
                })}
                onClick={() => setMoreActionsOpen((prev) => !prev)}
                className={`h-9 w-9 inline-flex items-center justify-center rounded-[var(--ag-button-radius)] border transition cursor-pointer ${
                  moreActionsOpen
                    ? 'bg-[var(--surface-muted)] text-[var(--foreground)] border-[var(--primary)]/50'
                    : 'bg-[var(--surface-muted)] text-[var(--secondary-foreground)] hover:text-[var(--foreground)] border-[var(--border)]'
                }`}
              >
                <MoreVertical className="w-4 h-4" />
              </button>

              {moreActionsOpen && (
                <div
                  role="menu"
                  data-testid="vehicle-more-actions-menu"
                  className="absolute right-0 mt-1.5 w-52 max-w-[calc(100vw-2rem)] bg-[var(--card)] border border-[var(--border)] rounded-xl shadow-xl py-1.5 z-40"
                >
                  {showWarrantyItem && (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="vehicle-open-warranty-btn"
                      onClick={() => {
                        setMoreActionsOpen(false);
                        onOpenWarranty?.(vehicle);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition flex items-center gap-2.5 cursor-pointer"
                    >
                      <Award className="w-4 h-4 text-[var(--primary)] shrink-0" />
                      <span>{t('navWarranty')}</span>
                    </button>
                  )}

                  {showReminderItem && (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="vehicle-open-reminder-btn"
                      onClick={() => {
                        setMoreActionsOpen(false);
                        onOpenReminder?.(vehicle);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition flex items-center gap-2.5 cursor-pointer"
                    >
                      <BellRing className="w-4 h-4 text-[var(--primary)] shrink-0" />
                      <span>{t('navReminders')}</span>
                    </button>
                  )}

                  {(showWarrantyItem || showReminderItem) && showDeleteItem && (
                    <div className="my-1 border-t border-[var(--border)]" role="separator" />
                  )}

                  {showDeleteItem && (
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="vehicle-delete-btn"
                      onClick={() => {
                        setMoreActionsOpen(false);
                        if (confirm(t('confirmDelete', { make: vehicle.make, model: vehicle.model }))) {
                          onDeleteVehicle(vehicle.id);
                        }
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs font-semibold text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 transition flex items-center gap-2.5 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" />
                      <span>{t('deleteVehicleTitle')}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Real-time Financial Margin & P&L Banner (Hidden when Owner financial privacy is enabled for employee) */}
      {featureFlags.pnlCalculator && canSeeOwnerFinances && (
        <div
          data-testid="vehicle-financial-dashboard"
          className="bg-[var(--ag-detail-bg)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-[var(--ag-card-padding)] shadow-sm"
        >
          <div className="text-xs font-bold uppercase tracking-wider text-[var(--ag-detail-heading)] mb-3 flex items-center gap-1.5">
            <span
              className="flex items-center gap-1.5 normal-case tracking-normal text-sm md:text-xs md:uppercase md:tracking-wider"
              style={getTextStyle('pnlBannerTitle')}
            >
              <TrendingUp className="w-4 h-4 shrink-0" />
              <span className="md:hidden">
                {pickLocalized(lang, {
                  fr: 'Bilan financier (P&L)',
                  ru: 'Финансовый баланс (P&L)',
                  hy: 'Ֆինանսական հաշվեկշիռ (P&L)',
                  ka: 'ფინანსური ბალანსი (P&L)',
                })}
              </span>
              <span className="hidden md:inline">{t('pnlBannerTitle')}</span>
            </span>
            <span
              role="img"
              tabIndex={0}
              title={t('pnlBannerFormula')}
              aria-label={t('pnlBannerFormula')}
              className="inline-flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-help transition focus:outline-none focus:text-[var(--primary)]"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </span>
          </div>

          {/* 5 Key Financial Metric Cards (with unified vehicle expenses) */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5 md:gap-3">
            {/* 1. Prix d'achat */}
            <div className="bg-[var(--ag-metric-bg)] p-3 rounded-xl border border-[var(--border)] min-w-0">
              <span
                style={getTextStyle('purchasePriceLabel')}
                className="text-[11px] leading-snug md:leading-normal text-[var(--muted-foreground)] block mb-1 break-words"
              >
                {t('purchasePriceLabel')}
              </span>
              <div className="text-base sm:text-lg font-bold text-[var(--foreground)] tabular-nums">
                <SensitiveAmount hidden={hideSensitivePrices} testId="detail-purchase-price">
                  {formatEuro(vehicle.purchasePrice)}
                </SensitiveAmount>
              </div>
              <span className="text-[10px] text-[var(--muted-foreground)] tabular-nums block">
                {t('acquiredOn', { date: formatDate(vehicle.purchaseDate) })}
              </span>
            </div>

            {/* 2. Dépenses véhicule unifiées */}
            <div className="bg-[var(--ag-metric-bg)] p-3 rounded-xl border border-[var(--border)] min-w-0">
              <span
                style={getTextStyle('generalExpensesLabel')}
                className="text-[11px] leading-snug md:leading-normal text-[var(--muted-foreground)] block mb-1 break-words"
              >
                {t('generalExpensesLabel')}
              </span>
              <div className="text-base sm:text-lg font-bold text-[var(--warning)] tabular-nums">
                <SensitiveAmount hidden={hideSensitivePrices} testId="detail-expenses-total">
                  {formatEuro(fin.totalExpenses)}
                </SensitiveAmount>
              </div>
              <span className="text-[10px] text-[var(--muted-foreground)] tabular-nums block">
                {t('expensesCount', {
                  count: mergeVehicleCostRows(vehicle.id, expenses, repairs).length,
                })}
              </span>
            </div>

            {/* 3. Total Capital Investi */}
            <div
              className="p-3 rounded-xl border min-w-0"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--primary) 12%, var(--ag-metric-bg))',
                borderColor: 'color-mix(in srgb, var(--primary) 35%, var(--border))',
              }}
            >
              <span
                style={getTextStyle('totalCapitalInvestedLabel')}
                className="text-[11px] leading-snug md:leading-normal text-[var(--primary)] font-semibold block mb-1 break-words"
              >
                {t('totalCapitalInvestedLabel')}
              </span>
              <div className="text-base sm:text-lg font-black text-[var(--primary)] tabular-nums">
                <SensitiveAmount hidden={hideSensitivePrices} testId="detail-total-invested">
                  {formatEuro(fin.totalInvested)}
                </SensitiveAmount>
              </div>
              <span className="text-[10px] text-[var(--secondary-foreground)] tabular-nums block">
                <SensitiveAmount hidden={hideSensitivePrices}>
                  {t('expensesSum', { val: formatEuro(fin.totalExpenses) })}
                </SensitiveAmount>
              </span>
            </div>

            {/* 5. Prix de Vente (Visé ou Réalisé) — Toujours visible */}
            <div className="bg-[var(--ag-metric-bg)] p-3 rounded-xl border border-[var(--border)] min-w-0">
              <span className="text-[11px] leading-snug md:leading-normal text-[var(--muted-foreground)] block mb-1 break-words">
                {isSold ? t('realizedSalePrice') : t('targetSalePrice')}
              </span>
              <div
                data-testid="detail-sale-price"
                className={`text-base sm:text-lg font-bold tabular-nums ${
                  hasDisplaySalePrice ? 'text-[var(--foreground)]' : 'text-[var(--muted-foreground)]'
                }`}
              >
                {hasDisplaySalePrice ? formatEuro(displaySalePrice) : '—'}
              </div>
              <span className="text-[10px] text-[var(--muted-foreground)] block">
                {isSold ? t('soldTo', { name: vehicle.buyerInfo?.fullName || 'Client' }) : t('inListing')}
              </span>
            </div>

            {/* 6. Bénéfice Net (Marge P&L & ROI - Uniquement après vente validée) */}
            <div
              data-testid="vehicle-net-profit-card"
              className={`col-span-2 md:col-span-1 p-3 rounded-xl border min-w-0 ${
                !hasRealizedSale
                  ? 'bg-[var(--ag-metric-bg)] border-[var(--border)] text-[var(--muted-foreground)]'
                  : ''
              }`}
              style={
                hasRealizedSale
                  ? cardNetProfit >= 0
                    ? {
                        backgroundColor: 'color-mix(in srgb, var(--ag-profit-color) 12%, var(--ag-metric-bg))',
                        borderColor: 'color-mix(in srgb, var(--ag-profit-color) 40%, var(--border))',
                        color: 'var(--ag-profit-color)',
                      }
                    : {
                        backgroundColor: 'color-mix(in srgb, var(--ag-expense-color) 12%, var(--ag-metric-bg))',
                        borderColor: 'color-mix(in srgb, var(--ag-expense-color) 40%, var(--border))',
                        color: 'var(--ag-expense-color)',
                      }
                  : undefined
              }
            >
              <span
                style={getTextStyle('netProfitLabel')}
                className="text-[11px] leading-snug md:leading-normal font-semibold block mb-1 break-words"
              >
                {t('netProfitLabel')}
              </span>
              {hasRealizedSale ? (
                <>
                  <div className="text-base sm:text-lg font-black tabular-nums">
                    <SensitiveAmount hidden={hideSensitivePrices} testId="detail-net-profit">
                      {cardNetProfit >= 0 ? '+' : ''}
                      {formatEuro(cardNetProfit)}
                    </SensitiveAmount>
                  </div>
                  <span className="text-[10px] font-mono font-bold block tabular-nums">
                    <SensitiveAmount hidden={hideSensitivePrices}>
                      {t('marginPercent', { val: cardMarginPercentage.toFixed(1) })} | {t('roiPercent', { val: cardRoiPercentage.toFixed(1) })}
                    </SensitiveAmount>
                  </span>
                </>
              ) : (
                <>
                  <div className="text-base sm:text-lg font-mono font-bold text-[var(--muted-foreground)]">
                    —
                  </div>
                  <span className="text-[10px] text-[var(--muted-foreground)] block">
                    {t('netProfitPendingHint')}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Structured Sale Financial Report (ONLY when status === 'sold' AND salePrice > 0) */}
          {saleReport ? (
            <div
              data-testid="sale-financial-report"
              className="mt-4 bg-[var(--ag-receipt-bg)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-[var(--ag-card-padding)] font-mono text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[var(--border)]">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    style={getTextStyle('saleReportTitle')}
                    className="font-bold text-[var(--ag-detail-heading)]"
                  >
                    {t('saleReportTitle', { vehicle: `${vehicle.make} ${vehicle.model}` })}
                  </span>
                  {saleReport.isHistoricalSnapshot && (
                    <span
                      data-testid="sale-snapshot-locked-badge"
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--success)]/15 text-[var(--success)] border border-[var(--success)]/30 text-[10px] font-bold"
                    >
                      <ShieldCheck className="w-3 h-3" />
                      <span>{t('taxSnapshotLockedBadge')}</span>
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {!showParticulierSimplifiedReport && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[var(--warning)]/15 text-[var(--warning)] border border-[var(--warning)]/30 font-sans">
                      {t('taxEstimateBadge')}
                    </span>
                  )}
                  <span className="text-[11px] text-[var(--muted-foreground)]">
                    {showParticulierSimplifiedReport
                      ? t('profileBadgeParticulier')
                      : t('saleReportRegime', { regime: saleReport.taxLabel })}
                  </span>
                  {isSold && (
                    <button
                      type="button"
                      data-testid="vehicle-report-cancel-sale-btn"
                      onClick={handleCancelSaleClick}
                      className="ml-1 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-sans font-bold bg-[var(--ag-expense-color)]/10 hover:bg-[var(--ag-expense-color)]/20 text-[var(--ag-expense-color)] border border-[var(--ag-expense-color)]/35 transition"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{cancelSaleBtnLabel}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-1.5 tabular-nums">
                <div className="flex items-center justify-between text-[var(--secondary-foreground)]">
                  <span>+ {t('saleReportSalePrice')}</span>
                  <span className="font-bold text-[var(--foreground)]">{formatEuro(saleReport.salePrice)}</span>
                </div>
                <div className="flex items-center justify-between text-[var(--secondary-foreground)]">
                  <span>- {t('saleReportPurchase')}</span>
                  <span className="font-semibold" style={{ color: 'var(--ag-expense-color)' }}>
                    <SensitiveAmount hidden={hideSensitivePrices}>
                      -{formatEuro(saleReport.purchasePrice)}
                    </SensitiveAmount>
                  </span>
                </div>
                <div className="flex items-center justify-between text-[var(--secondary-foreground)]">
                  <span>- {t('saleReportRepairs')}</span>
                  <span className="font-semibold" style={{ color: 'var(--ag-expense-color)' }}>
                    <SensitiveAmount hidden={hideSensitivePrices}>
                      -{formatEuro(saleReport.repairCostTotal)}
                    </SensitiveAmount>
                  </span>
                </div>
                {saleReport.generalExpensesTotal > 0 && (
                  <div className="flex items-center justify-between text-[var(--secondary-foreground)]">
                    <span>- {t('saleReportExpenses')}</span>
                    <span className="font-semibold" style={{ color: 'var(--ag-expense-color)' }}>
                      <SensitiveAmount hidden={hideSensitivePrices}>
                        -{formatEuro(saleReport.generalExpensesTotal)}
                      </SensitiveAmount>
                    </span>
                  </div>
                )}

                {!showParticulierSimplifiedReport && (
                  <>
                    <div className="flex items-center justify-between pt-2 mt-2 border-t border-dashed border-[var(--border)] text-[var(--foreground)]">
                      <span className="font-semibold">
                        = {t('saleReportGrossMargin')}
                      </span>
                      <span
                        className="font-bold"
                        style={{
                          color:
                            saleReport.grossMargin >= 0
                              ? 'var(--warning)'
                              : 'var(--ag-expense-color)',
                        }}
                      >
                        <SensitiveAmount hidden={hideSensitivePrices}>
                          {formatEuro(saleReport.grossMargin)}
                        </SensitiveAmount>
                      </span>
                    </div>

                    {/* Separated VAT (TVA) breakdown (corporate / custom VAT deals) */}
                    {(saleReport.taxRegime === 'sarl' ||
                      saleReport.taxRegime === 'sas' ||
                      saleReport.taxRegime === 'custom' ||
                      saleReport.vatAmount > 0) && (
                        <div
                          data-testid="sale-report-vat-row"
                          className="flex flex-wrap items-center justify-between gap-2 text-[var(--muted-foreground)] bg-[var(--surface-muted)]/60 rounded-lg px-2.5 py-1.5 border border-[var(--border)]"
                        >
                          <span>
                            TVA (
                            {saleReport.vatRegime === 'tva_marge'
                              ? pickLocalized(lang, {
                                  fr: 'Sur la marge (Art. 297 A)',
                                  ru: 'На маржу (Art. 297 A CGI)',
                                  hy: 'Մարժայի վրա (Art. 297 A)',
                                  ka: 'მარჟაზე (Art. 297 A)',
                                })
                              : saleReport.vatRegime === 'tva_total'
                              ? pickLocalized(lang, {
                                  fr: `Sur prix total (${saleReport.vatRatePercent}%)`,
                                  ru: `На общую цену (${saleReport.vatRatePercent}%)`,
                                  hy: `Ընդհանուր գնից (${saleReport.vatRatePercent}%)`,
                                  ka: `სრულ ფასზე (${saleReport.vatRatePercent}%)`,
                                })
                              : saleReport.vatRegime === 'franchise_base'
                              ? pickLocalized(lang, {
                                  fr: 'Franchise en base (Art. 293 B)',
                                  ru: 'Franchise en base (0%)',
                                  hy: 'Franchise en base (0%)',
                                  ka: 'Franchise en base (0%)',
                                })
                              : `${saleReport.vatRatePercent}%`}
                            ) · HT{' '}
                            <SensitiveAmount hidden={hideSensitivePrices}>
                              {formatEuro(saleReport.htAmount)}
                            </SensitiveAmount>
                          </span>
                          <span className="font-semibold text-[var(--ag-info-color)]">
                            <SensitiveAmount hidden={hideSensitivePrices}>
                              {formatEuro(saleReport.vatAmount)}
                            </SensitiveAmount>
                          </span>
                        </div>
                      )}

                    {saleReport.taxRegime === 'micro' ? (
                      <>
                        <div className="flex items-center justify-between text-[var(--secondary-foreground)]">
                          <span>
                            -{' '}
                            {pickLocalized(lang, {
                              fr: 'Cotisations URSSAF (sur CA)',
                              ru: 'Взносы URSSAF (с оборота CA)',
                              hy: 'URSSAF վճարներ (շրջանառությունից)',
                              ka: 'URSSAF შენატანები (ბრუნვიდან CA)',
                            })}
                          </span>
                          <span className="font-semibold" style={{ color: 'var(--ag-expense-color)' }}>
                            <SensitiveAmount hidden={hideSensitivePrices}>
                              -{formatEuro(saleReport.urssafAmount)}
                            </SensitiveAmount>
                          </span>
                        </div>
                        {saleReport.versementLiberatoireEnabled ? (
                          <div className="flex items-center justify-between text-[var(--secondary-foreground)]">
                            <span>
                              -{' '}
                              {pickLocalized(lang, {
                                fr: 'Versement libératoire (sur CA)',
                                ru: 'Versement libératoire (с оборота CA)',
                                hy: 'Versement libératoire (շրջանառությունից)',
                                ka: 'Versement libératoire (ბრუნვიდან CA)',
                              })}
                            </span>
                            <span className="font-semibold" style={{ color: 'var(--ag-expense-color)' }}>
                              <SensitiveAmount hidden={hideSensitivePrices}>
                                -{formatEuro(saleReport.versementLiberatoireAmount)}
                              </SensitiveAmount>
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between text-[var(--muted-foreground)]">
                            <span>
                              ℹ{' '}
                              {pickLocalized(lang, {
                                fr: 'IR Micro-BIC estimé séparément (abattement 71%, hors URSSAF)',
                                ru: 'Подоходный IR Micro-BIC отдельно (вычет 71%, не включён в URSSAF)',
                                hy: 'IR Micro-BIC առանձին գնահատական (71% նվազեցում, URSSAF-ից դուրս)',
                                ka: 'IR Micro-BIC ცალკე შეფასება (71% გამოქვითვა, URSSAF-ის გარეთ)',
                              })}
                            </span>
                            <span className="font-semibold text-[var(--warning)]">
                              <SensitiveAmount hidden={hideSensitivePrices}>
                                {formatEuro(saleReport.microBicEstimatedTax)}
                              </SensitiveAmount>
                            </span>
                          </div>
                        )}
                      </>
                    ) : saleReport.taxRegime === 'sarl' || saleReport.taxRegime === 'sas' ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--muted-foreground)]">
                        <span>
                          - {t('saleReportTax', { regime: saleReport.taxLabel })}
                        </span>
                        <span className="text-[11px] font-semibold text-[var(--warning)]">
                          {pickLocalized(lang, {
                            fr: saleReport.isHistoricalSnapshot
                              ? 'Archive fiscale société (calcul IS annuel)'
                              : 'Impôt sur les sociétés (calcul IS annuel sur bilan)',
                            ru: saleReport.isHistoricalSnapshot
                              ? 'Архивный расчёт по прошлому режиму компании'
                              : 'Налог на прибыль (IS — годовой расчёт компании)',
                            hy: saleReport.isHistoricalSnapshot
                              ? 'Պատմական կորպորատիվ հարկային գրառում'
                              : 'Շահութահարկ (IS — տարեկան հաշվարկ)',
                            ka: saleReport.isHistoricalSnapshot
                              ? 'ისტორიული კორպორატიული საგადასახადო ჩანაწერი'
                              : 'მოგების გადასახადი (IS — წლიური გაანგარიშება)',
                          })}
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between text-[var(--secondary-foreground)]">
                        <span>
                          - {t('saleReportTax', { regime: saleReport.taxLabel })}
                        </span>
                        <span
                          className="font-semibold"
                          style={{
                            color:
                              saleReport.taxAmount > 0
                                ? 'var(--ag-expense-color)'
                                : 'var(--muted-foreground)',
                          }}
                        >
                          <SensitiveAmount hidden={hideSensitivePrices}>
                            {saleReport.taxAmount > 0 ? `-${formatEuro(saleReport.taxAmount)}` : formatEuro(0)}
                          </SensitiveAmount>
                        </span>
                      </div>
                    )}
                  </>
                )}

                <div className="flex items-center justify-between pt-2 mt-2 border-t border-[var(--border)] text-sm">
                  <span
                    style={getTextStyle('saleReportNetProfit')}
                    className="font-bold text-[var(--foreground)]"
                  >
                    = {t('saleReportNetProfit')}
                  </span>
                  <span
                    className="font-black"
                    style={{
                      color:
                        saleReport.netProfitAfterTax >= 0
                          ? 'var(--ag-profit-color)'
                          : 'var(--ag-expense-color)',
                    }}
                  >
                    <SensitiveAmount hidden={hideSensitivePrices}>
                      {formatEuro(saleReport.netProfitAfterTax)}
                    </SensitiveAmount>
                  </span>
                </div>

                {!showParticulierSimplifiedReport && (
                  <p className="pt-2 text-[10px] font-sans leading-relaxed text-[var(--muted-foreground)] border-t border-[var(--border)]/60">
                    {t('taxAccountantDisclaimer')}
                  </p>
                )}
              </div>
            </div>
          ) : null}
        </div>
      )}

      {/* Navigation Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] pb-2">
        {(() => {
          const stripCountSuffix = (label: string) => label.replace(/\s*\(\s*\d*\s*\)\s*$/, '').trim();
          const repairsLabel = stripCountSuffix(t('tabRepairs', { count: '' }));
          const expensesLabel = stripCountSuffix(t('tabExpenses', { count: '' }));
          const expensesCount = mergeVehicleCostRows(vehicle.id, visibleExpenses, visibleRepairs).length;

          const tabClassName = (isActive: boolean) =>
            `inline-flex items-center justify-center gap-2 h-9 px-3.5 rounded-[var(--ag-button-radius)] text-xs sm:text-sm font-bold leading-none transition whitespace-nowrap cursor-pointer ${
              isActive
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)]'
            }`;

          const renderCountBadge = (count: number, isActive: boolean) => (
            <span
              className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full border text-[11px] leading-none tabular-nums shrink-0 ${
                isActive
                  ? count > 0
                    ? 'bg-black/20 text-[var(--primary-foreground)] border-transparent font-bold'
                    : 'bg-black/10 text-[var(--primary-foreground)]/65 border-transparent font-medium'
                  : count > 0
                  ? 'bg-[var(--surface-muted)] text-[var(--foreground)] border-[var(--border)] font-bold'
                  : 'bg-[var(--surface-muted)]/60 text-[var(--muted-foreground)]/65 border-[var(--border)]/60 font-medium'
              }`}
            >
              {count}
            </span>
          );

          return (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('overview')}
                className={tabClassName(activeTab === 'overview')}
              >
                <Layers className="w-4 h-4 shrink-0" />
                <span>{t('tabOverview')}</span>
              </button>

              {featureFlags.repairChecklist && canUseChecklistOrReminders && (
                <button
                  type="button"
                  data-testid="vehicle-tab-repairs"
                  onClick={() => setActiveTab('repairs')}
                  className={tabClassName(activeTab === 'repairs')}
                >
                  <ListCheck className="w-4 h-4 shrink-0" />
                  <span>{repairsLabel}</span>
                  {renderCountBadge(repairs.length, activeTab === 'repairs')}
                </button>
              )}

              {canUseChecklistOrReminders && (
                <button
                  type="button"
                  data-testid="vehicle-tab-reminders"
                  onClick={() => setActiveTab('reminders')}
                  className={tabClassName(activeTab === 'reminders')}
                >
                  <BellRing className="w-4 h-4 shrink-0" />
                  <span>{t('navReminders')}</span>
                  {renderCountBadge(vehicleReminders.length, activeTab === 'reminders')}
                </button>
              )}

              <button
                type="button"
                data-testid="vehicle-tab-expenses"
                onClick={() => setActiveTab('expenses')}
                className={tabClassName(activeTab === 'expenses')}
              >
                <Receipt className="w-4 h-4 shrink-0" />
                <span>{expensesLabel}</span>
                {renderCountBadge(expensesCount, activeTab === 'expenses')}
              </button>

              <button
                type="button"
                data-testid="vehicle-tab-documents"
                onClick={() => setActiveTab('documents')}
                className={tabClassName(activeTab === 'documents')}
              >
                <FileText className="w-4 h-4 shrink-0" />
                <span>{t('tabDocuments')}</span>
                {renderCountBadge(vehicleDocuments.length, activeTab === 'documents')}
              </button>
            </>
          );
        })()}
      </div>

      {/* TAB 1: OVERVIEW & PHOTOS */}
      {activeTab === 'overview' && (() => {
        const photos = vehicle.photos || [];
        const safePhotoIndex = activePhotoIndex < photos.length ? activePhotoIndex : 0;
        const primaryLabel = pickLocalized(lang, {
          fr: 'Caractéristiques principales',
          ru: 'Основные характеристики',
          hy: 'Հիմնական տվյալներ',
          ka: 'ძირითადი მახასიათებლები',
        });
        const cerfaLabel = pickLocalized(lang, {
          fr: 'Immatriculation & Carte Grise',
          ru: 'Регистрация и Carte Grise',
          hy: 'Գրանցում և Carte Grise',
          ka: 'რეგისტრაცია და Carte Grise',
        });

        const generalSpecs = [
          { label: t('make'), value: vehicle.make || '—' },
          { label: t('model'), value: vehicle.model || '—' },
          { label: t('year'), value: String(vehicle.year || '—'), tabular: true },
          {
            label: t('mileage'),
            value: `${(vehicle.mileage ?? 0).toLocaleString(getIntlLocale(lang))} km`,
            tabular: true,
          },
          { label: t('fuelTypeLabel'), value: vehicle.fuelType || '—' },
          { label: t('gearboxLabel'), value: vehicle.gearbox || '—' },
          ...(canSeeOwnerFinances
            ? [
                {
                  label: t('purchaseDate'),
                  value: vehicle.purchaseDate ? formatDate(vehicle.purchaseDate) : '—',
                  tabular: true,
                },
                {
                  label: t('purchasePriceLabel'),
                  value: formatEuro(vehicle.purchasePrice),
                  tabular: true,
                  emphasize: true,
                  sensitive: true,
                },
              ]
            : Number(vehicle.targetSalePrice) > 0
            ? [
                {
                  label: t('targetSalePrice'),
                  value: formatEuro(vehicle.targetSalePrice),
                  tabular: true,
                  emphasize: true,
                },
              ]
            : []),
        ];

        const hasCertReadonly = resolveInitialHasRegistrationCertificate(vehicle);
        const cerfaSpecs = [
          {
            label: t('plateFieldLabel'),
            value: vehicle.registrationNumber || '—',
            mono: true,
            tone: vehicle.registrationNumber ? 'plate' : 'muted',
          },
          {
            label: pickLocalized(lang, {
              fr: '(B) Date de 1re immatriculation',
              ru: '(B) Дата 1-й регистрации',
              hy: '(B) Առաջին գրանցման ամսաթիվ',
              ka: '(B) პირველი რეგისტრაციის თარიღი',
            }),
            value: vehicle.firstRegistrationDate ? formatDate(vehicle.firstRegistrationDate) : '—',
            tabular: true,
          },
          {
            label: pickLocalized(lang, {
              fr: '(D.1) Marque',
              ru: '(D.1) Марка',
              hy: '(D.1) Մակնիշ',
              ka: '(D.1) მარკა',
            }),
            value: vehicle.make || '—',
          },
          {
            label: pickLocalized(lang, {
              fr: '(D.3) Dénomination commerciale',
              ru: '(D.3) Коммерческое наименование',
              hy: '(D.3) Առևտրային անվանում',
              ka: '(D.3) კომერციული დასახელება',
            }),
            value: vehicle.commercialDesignation || vehicle.model || '—',
          },
          {
            label: t('vinFieldLabel'),
            value: vehicle.vin || '—',
            mono: true,
            tone: vehicle.vin ? 'accent' : 'muted',
          },
          {
            label: t('d2TypeLabel'),
            value: vehicle.typeVariantVersion || '—',
            mono: true,
          },
          {
            label: t('j1GenreLabel'),
            value: vehicle.nationalGenre || '—',
            mono: true,
          },
          {
            label: t('j3BodyLabel'),
            value: vehicle.bodyType || '—',
            mono: true,
          },
          {
            label: pickLocalized(lang, {
              fr: 'Certificat d’immatriculation',
              ru: 'Наличие СТС',
              hy: 'Գրանցման վկայական',
              ka: 'რეგისტრაციის მოწმობა',
            }),
            value: hasCertReadonly
              ? pickLocalized(lang, { fr: 'Oui', ru: 'Да', hy: 'Այո', ka: 'დიახ' })
              : pickLocalized(lang, { fr: 'Non', ru: 'Нет', hy: 'Ոչ', ka: 'არა' }),
          },
          ...(hasCertReadonly
            ? [
                {
                  label: t('formulaNumberLabel'),
                  value: vehicle.formulaNumber || '—',
                  mono: true,
                  nowrap: true,
                },
                {
                  label: t('certificateDateLabel'),
                  value: vehicle.certificateDate ? formatDate(vehicle.certificateDate) : '—',
                  tabular: true,
                },
              ]
            : [
                {
                  label: pickLocalized(lang, {
                    fr: 'Motif d’absence',
                    ru: 'Причина отсутствия СТС',
                    hy: 'Բացակայության պատճառ',
                    ka: 'არქონის მიზეზი',
                  }),
                  value: vehicle.absenceReason || '—',
                },
              ]),
        ];

        return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Left Column: Technical Specifications & Carte Grise */}
          <div className="lg:col-span-2 space-y-4">
            {/* Technical Specifications & Carte Grise Summary Card */}
            <div
              data-testid="vehicle-tech-specs-card"
              className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-[var(--ag-card-padding)] shadow-sm space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
                <h3 className="text-base font-bold text-[var(--foreground)] flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-[var(--primary)] shrink-0" />
                  <span>{t('techSpecTitle')}</span>
                </h3>
                {canEditAndSell && (
                  <button
                    type="button"
                    data-testid="vehicle-detail-edit-carte-grise"
                    onClick={() => {
                      setSpecError(null);
                      setIsEditingSpecs((prev) => !prev);
                    }}
                    className="px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--surface-muted)] hover:opacity-90 text-[var(--primary)] border border-[var(--border)] transition flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Edit className="w-3.5 h-3.5" />
                    <span>
                      {isEditingSpecs
                        ? pickLocalized(lang, {
                            fr: 'Fermer l’édition',
                            ru: 'Закрыть редактор',
                            hy: 'Փակել խմբագրիչը',
                            ka: 'რედაქტორის დახურვა',
                          })
                        : pickLocalized(lang, {
                            fr: 'Compléter Carte Grise (Cerfa)',
                            ru: 'Дополнить данные (Cerfa / ПТС)',
                            hy: 'Լրացնել Carte Grise (Cerfa)',
                            ka: 'Carte Grise-ის შევსება (Cerfa)',
                          })}
                    </span>
                  </button>
                )}
              </div>

              {isEditingSpecs ? (
                <form
                  data-testid="vehicle-detail-specs-form"
                  {...FORM_NO_AUTOFILL_PROPS}
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const formPayloadInput = {
                      make: specMake,
                      commercialDesignation: specD3,
                      registrationNumber: specReg,
                      firstRegistrationDate: specFirstRegDate,
                      vin: specVin,
                      mileage: specMileage,
                      fuelType: specFuel,
                      gearbox: specGearbox,
                      typeVariantVersion: specD2,
                      nationalGenre: specJ1,
                      bodyType: specJ3,
                      hasRegistrationCertificate: specHasCert,
                      formulaNumber: specFormula,
                      certificateDate: specCertDate,
                      absenceReason: specAbsenceReason,
                    };
                    const validationError = validateCerfaSpecsForm(formPayloadInput, lang);
                    if (validationError) {
                      setSpecError(validationError);
                      return;
                    }
                    if (vehicle.status !== 'sold') {
                      const duplicatePlateMatch = findDuplicateActiveVehicleByPlate(
                        specReg,
                        allVehicles,
                        vehicle.id
                      );
                      if (duplicatePlateMatch) {
                        const warn = formatDuplicatePlateWarning(duplicatePlateMatch, lang);
                        setSpecError(warn.message);
                        onValidationToast?.(warn.message);
                        return;
                      }
                    }
                    setSpecSaving(true);
                    setSpecError(null);
                    try {
                      await updateVehicle(
                        vehicle.id,
                        buildCerfaSpecsUpdatePayload(formPayloadInput)
                      );
                      setIsEditingSpecs(false);
                    } catch (err: unknown) {
                      setSpecError(err instanceof Error ? err.message : 'Erreur de sauvegarde');
                    } finally {
                      setSpecSaving(false);
                    }
                  }}
                  className="space-y-4 bg-[var(--background)]/50 border border-[var(--border)] rounded-2xl p-4"
                >
                  {specError && (
                    <div
                      role="alert"
                      data-testid="vehicle-detail-specs-error"
                      className="p-2.5 bg-[var(--ag-expense-color)]/10 border border-[var(--ag-expense-color)]/40 rounded-xl text-xs text-[var(--ag-expense-color)]"
                    >
                      {specError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-end">
                    <div>
                      <label htmlFor="detail-spec-reg" className="block font-semibold text-[var(--secondary-foreground)] mb-1">
                        {t('plateFieldLabel')}
                      </label>
                      <input
                        id="detail-spec-reg"
                        data-testid="detail-spec-reg"
                        type="text"
                        {...getNoAutofillProps('detail-spec-reg', 'sensitive')}
                        value={specReg}
                        onChange={(e) => setSpecReg(e.target.value.toUpperCase())}
                        placeholder="AB-123-CD"
                        className="w-full px-3 py-2 bg-[var(--card)] border border-[var(--border)] rounded-xl text-[var(--foreground)] font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label htmlFor="detail-spec-first-reg" className="block font-semibold text-[var(--secondary-foreground)] mb-1">
                        {pickLocalized(lang, {
                          fr: '(B) Date de 1re immatriculation',
                          ru: '(B) Дата 1-й регистрации',
                          hy: '(B) Առաջին գրանցման ամսաթիվ',
                          ka: '(B) პირველი რეგისტრაციის თარიღი',
                        })}
                      </label>
                      <LocaleDateInput
                        id="detail-spec-first-reg"
                        testId="detail-spec-first-reg"
                        ariaLabel={pickLocalized(lang, {
                          fr: '(B) Date de 1re immatriculation',
                          ru: '(B) Дата 1-й регистрации',
                          hy: '(B) Առաջին գրանցման ամսաթիվ',
                          ka: '(B) პირველი რეგისტრაციის თარიღი',
                        })}
                        value={specFirstRegDate}
                        onChange={setSpecFirstRegDate}
                        className="w-full px-3 py-2 bg-[var(--card)] border border-[var(--border)] rounded-xl text-[var(--foreground)]"
                      />
                    </div>
                    <div>
                      <label htmlFor="detail-spec-vin" className="block font-semibold text-[var(--secondary-foreground)] mb-1">
                        VIN (E)
                      </label>
                      <input
                        id="detail-spec-vin"
                        data-testid="detail-spec-vin"
                        type="text"
                        maxLength={17}
                        {...getNoAutofillProps('detail-spec-vin', 'sensitive')}
                        value={specVin}
                        onChange={(e) => setSpecVin(e.target.value.replace(/\s+/g, '').toUpperCase())}
                        placeholder="VF3UPHNK0MT129841"
                        className="w-full px-3 py-2 bg-[var(--card)] border border-[var(--border)] rounded-xl text-[var(--foreground)] font-mono uppercase"
                      />
                    </div>

                    <div>
                      <label htmlFor="detail-spec-make" className="block font-semibold text-[var(--secondary-foreground)] mb-1">
                        {pickLocalized(lang, {
                          fr: '(D.1) Marque',
                          ru: '(D.1) Марка',
                          hy: '(D.1) Մակնիշ',
                          ka: '(D.1) მარკა',
                        })}
                      </label>
                      <input
                        id="detail-spec-make"
                        data-testid="detail-spec-make"
                        type="text"
                        {...getNoAutofillProps('detail-spec-make', 'standard')}
                        value={specMake}
                        onChange={(e) => setSpecMake(e.target.value)}
                        placeholder="Peugeot"
                        className="w-full px-3 py-2 bg-[var(--card)] border border-[var(--border)] rounded-xl text-[var(--foreground)]"
                      />
                    </div>
                    <div>
                      <label htmlFor="detail-spec-d2" className="block font-semibold text-[var(--secondary-foreground)] mb-1">
                        {t('d2TypeLabel')}
                      </label>
                      <input
                        id="detail-spec-d2"
                        data-testid="detail-spec-d2"
                        type="text"
                        {...getNoAutofillProps('detail-spec-d2', 'standard')}
                        value={specD2}
                        onChange={(e) => setSpecD2(e.target.value)}
                        placeholder="UPHNK-01"
                        className="w-full px-3 py-2 bg-[var(--card)] border border-[var(--border)] rounded-xl text-[var(--foreground)]"
                      />
                    </div>
                    <div>
                      <label htmlFor="detail-spec-d3" className="block font-semibold text-[var(--secondary-foreground)] mb-1">
                        {pickLocalized(lang, {
                          fr: '(D.3) Dénomination commerciale',
                          ru: '(D.3) Коммерческое наименование',
                          hy: '(D.3) Առևտրային անվանում',
                          ka: '(D.3) კომერციული დასახელება',
                        })}
                      </label>
                      <input
                        id="detail-spec-d3"
                        data-testid="detail-spec-d3"
                        type="text"
                        {...getNoAutofillProps('detail-spec-d3', 'standard')}
                        value={specD3}
                        onChange={(e) => setSpecD3(e.target.value)}
                        placeholder="208 GT Line"
                        className="w-full px-3 py-2 bg-[var(--card)] border border-[var(--border)] rounded-xl text-[var(--foreground)]"
                      />
                    </div>

                    <div>
                      <label htmlFor="detail-spec-j1" className="block font-semibold text-[var(--secondary-foreground)] mb-1">
                        {t('j1GenreLabel')}
                      </label>
                      <input
                        id="detail-spec-j1"
                        data-testid="detail-spec-j1"
                        type="text"
                        {...getNoAutofillProps('detail-spec-j1', 'standard')}
                        value={specJ1}
                        onChange={(e) => setSpecJ1(e.target.value.toUpperCase())}
                        placeholder="VP / CTTE"
                        className="w-full px-3 py-2 bg-[var(--card)] border border-[var(--border)] rounded-xl text-[var(--foreground)] uppercase"
                      />
                    </div>
                    <div>
                      <label htmlFor="detail-spec-j3" className="block font-semibold text-[var(--secondary-foreground)] mb-1">
                        {t('j3BodyLabel')}
                      </label>
                      <input
                        id="detail-spec-j3"
                        data-testid="detail-spec-j3"
                        type="text"
                        {...getNoAutofillProps('detail-spec-j3', 'standard')}
                        value={specJ3}
                        onChange={(e) => setSpecJ3(e.target.value.toUpperCase())}
                        placeholder="CI / BREAK"
                        className="w-full px-3 py-2 bg-[var(--card)] border border-[var(--border)] rounded-xl text-[var(--foreground)] uppercase"
                      />
                    </div>
                    <div>
                      <label htmlFor="detail-spec-mileage" className="block font-semibold text-[var(--secondary-foreground)] mb-1">
                        {t('mileage')} (km)
                      </label>
                      <input
                        id="detail-spec-mileage"
                        data-testid="detail-spec-mileage"
                        type="number"
                        min={0}
                        {...getNoAutofillProps('detail-spec-mileage', 'standard')}
                        value={specMileage}
                        onChange={(e) => setSpecMileage(e.target.value === '' ? '' : Number(e.target.value))}
                        className="w-full px-3 py-2 bg-[var(--card)] border border-[var(--border)] rounded-xl text-[var(--foreground)] tabular-nums"
                      />
                    </div>

                    <div>
                      <label htmlFor="detail-spec-fuel" className="block font-semibold text-[var(--secondary-foreground)] mb-1">
                        {t('fuelTypeLabel')}
                      </label>
                      <input
                        id="detail-spec-fuel"
                        data-testid="detail-spec-fuel"
                        type="text"
                        {...getNoAutofillProps('detail-spec-fuel', 'standard')}
                        value={specFuel}
                        onChange={(e) => setSpecFuel(e.target.value)}
                        placeholder="Essence / Diesel"
                        className="w-full px-3 py-2 bg-[var(--card)] border border-[var(--border)] rounded-xl text-[var(--foreground)]"
                      />
                    </div>
                    <div>
                      <label htmlFor="detail-spec-gearbox" className="block font-semibold text-[var(--secondary-foreground)] mb-1">
                        {t('gearboxLabel')}
                      </label>
                      <input
                        id="detail-spec-gearbox"
                        data-testid="detail-spec-gearbox"
                        type="text"
                        {...getNoAutofillProps('detail-spec-gearbox', 'standard')}
                        value={specGearbox}
                        onChange={(e) => setSpecGearbox(e.target.value)}
                        placeholder="Manuelle / Automatique"
                        className="w-full px-3 py-2 bg-[var(--card)] border border-[var(--border)] rounded-xl text-[var(--foreground)]"
                      />
                    </div>
                  </div>

                  {/* Certificat d'Immatriculation Presence Section */}
                  <div className="pt-3.5 border-t border-[var(--border)] space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="font-semibold text-[var(--secondary-foreground)]">
                        {pickLocalized(lang, {
                          fr: 'Présence du certificat d’immatriculation',
                          ru: 'Наличие свидетельства о регистрации',
                          hy: 'Գրանցման վկայականի առկայություն',
                          ka: 'რეგისტრაციის მოწმობის არსებობა',
                        })}
                      </span>

                      <div
                        role="group"
                        aria-label={pickLocalized(lang, {
                          fr: 'Présence du certificat d’immatriculation',
                          ru: 'Наличие свидетельства о регистрации',
                          hy: 'Գրանցման վկայականի առկայություն',
                          ka: 'რეგისტრაციის მოწმობის არსებობა',
                        })}
                        className="inline-flex items-center p-0.5 rounded-full bg-[var(--card)] border border-[var(--border)]"
                      >
                        <button
                          type="button"
                          data-testid="spec-has-cert-yes"
                          aria-pressed={specHasCert}
                          onClick={() => setSpecHasCert(true)}
                          className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                            specHasCert
                              ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                              : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                          }`}
                        >
                          {pickLocalized(lang, {
                            fr: 'Oui',
                            ru: 'Да',
                            hy: 'Այո',
                            ka: 'დიახ',
                          })}
                        </button>
                        <button
                          type="button"
                          data-testid="spec-has-cert-no"
                          aria-pressed={!specHasCert}
                          onClick={() => setSpecHasCert(false)}
                          className={`px-3 py-1 rounded-full text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                            !specHasCert
                              ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                              : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                          }`}
                        >
                          {pickLocalized(lang, {
                            fr: 'Non',
                            ru: 'Нет',
                            hy: 'Ոչ',
                            ka: 'არა',
                          })}
                        </button>
                      </div>
                    </div>

                    {specHasCert ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="detail-spec-formula" className="block font-semibold text-[var(--secondary-foreground)] mb-1">
                            {t('formulaNumberLabel')}
                          </label>
                          <input
                            id="detail-spec-formula"
                            data-testid="detail-spec-formula"
                            type="text"
                            {...getNoAutofillProps('detail-spec-formula', 'sensitive')}
                            value={specFormula}
                            onChange={(e) => setSpecFormula(e.target.value.toUpperCase())}
                            placeholder="2021AB12345 (AB-123-CD)"
                            className="w-full px-3 py-2 bg-[var(--card)] border border-[var(--border)] rounded-xl text-[var(--foreground)] font-mono uppercase"
                          />
                        </div>
                        <div>
                          <label htmlFor="detail-spec-certdate" className="block font-semibold text-[var(--secondary-foreground)] mb-1">
                            {t('certificateDateLabel')}
                          </label>
                          <LocaleDateInput
                            id="detail-spec-certdate"
                            testId="detail-spec-certdate"
                            ariaLabel={t('certificateDateLabel')}
                            value={specCertDate}
                            onChange={setSpecCertDate}
                            className="w-full px-3 py-2 bg-[var(--card)] border border-[var(--border)] rounded-xl text-[var(--foreground)]"
                          />
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label htmlFor="detail-spec-absence" className="block font-semibold text-[var(--secondary-foreground)] mb-1">
                          {pickLocalized(lang, {
                            fr: 'Motif d’absence du certificat',
                            ru: 'Причина отсутствия СТС (Motif d’absence)',
                            hy: 'Բացակայության պատճառ (Motif d’absence)',
                            ka: 'მოწმობის არქონის მიზეზი (Motif d’absence)',
                          })}
                        </label>
                        <input
                          id="detail-spec-absence"
                          data-testid="detail-spec-absence"
                          type="text"
                          {...getNoAutofillProps('detail-spec-absence', 'sensitive')}
                          value={specAbsenceReason}
                          onChange={(e) => setSpecAbsenceReason(e.target.value)}
                          placeholder={pickLocalized(lang, {
                            fr: 'ex. Perte, vol, destruction...',
                            ru: 'напр. Утеря, кража, утилизация...',
                            hy: 'օր.՝ Կորուստ, գողություն...',
                            ka: 'მაგ. დაკარგვა, ქურდობა...',
                          })}
                          className="w-full px-3 py-2 bg-[var(--card)] border border-[var(--border)] rounded-xl text-[var(--foreground)]"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      data-testid="vehicle-detail-specs-cancel"
                      onClick={() => setIsEditingSpecs(false)}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
                    >
                      {t('cancelBtn')}
                    </button>
                    <button
                      type="submit"
                      data-testid="vehicle-detail-specs-save"
                      disabled={specSaving}
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] shadow cursor-pointer disabled:opacity-60"
                    >
                      {specSaving ? t('loading') : t('updateVehicleBtn')}
                    </button>
                  </div>
                </form>
              ) : (
                <div
                  data-testid="vehicle-specs-two-column"
                  className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4"
                >
                  {/* Left Group: Основные характеристики */}
                  <div>
                    <h4 className="text-xs font-semibold text-[var(--muted-foreground)] pb-2 mb-1 border-b border-[var(--border)]">
                      {primaryLabel}
                    </h4>
                    <dl className="divide-y divide-[var(--border)]/40">
                      {generalSpecs.map((item) => (
                        <div
                          key={item.label}
                          className="py-2 flex items-baseline justify-between gap-4 text-sm"
                        >
                          <dt className="text-[var(--muted-foreground)] shrink-0">
                            {item.label}
                          </dt>
                          <dd
                            className={`text-right truncate ${
                              item.emphasize
                                ? 'font-bold text-[var(--foreground)]'
                                : 'font-medium text-[var(--foreground)]'
                            } ${item.tabular ? 'tabular-nums' : ''}`}
                          >
                            {item.sensitive ? (
                              <SensitiveAmount hidden={hideSensitivePrices}>
                                {item.value}
                              </SensitiveAmount>
                            ) : (
                              item.value
                            )}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    {canSeeOwnerFinances && (
                      <div className="py-2 flex items-center justify-between gap-3 text-sm border-t border-[var(--border)]/40">
                        <label
                          htmlFor="vehicle-detail-purchase-payment"
                          className="text-[var(--muted-foreground)] shrink-0"
                        >
                          {pickLocalized(lang, {
                            fr: "Mode de règlement à l'achat",
                            ru: 'Способ оплаты при покупке',
                            hy: 'Գնման վճարման եղանակ',
                            ka: 'შესყიდვის გადახდის მეთოდი',
                          })}
                        </label>
                        {canEditAndSell ? (
                          <div className="min-w-0 max-w-[200px] w-full">
                            <ThemedSelect<PurchasePaymentMethod | ''>
                              id="vehicle-detail-purchase-payment"
                              testId="vehicle-detail-purchase-payment"
                              ariaLabel={pickLocalized(lang, {
                                fr: "Mode de règlement à l'achat",
                                ru: 'Способ оплаты при покупке',
                                hy: 'Գնման վճարման եղանակ',
                                ka: 'შესყიდვის გადახდის მეთოდი',
                              })}
                              value={vehicle.purchasePaymentMethod || ''}
                              onChange={(nextMethod) => {
                                if (nextMethod) {
                                  void updateVehicle(vehicle.id, {
                                    purchasePaymentMethod: nextMethod,
                                  });
                                }
                              }}
                              options={[
                                {
                                  value: '',
                                  label: pickLocalized(lang, {
                                    fr: '— Non précisé —',
                                    ru: '— Не указан —',
                                    hy: '— Նշված չէ —',
                                    ka: '— არ არის მითითებული —',
                                  }),
                                },
                                ...PAYMENT_METHODS.map((pm) => ({
                                  value: pm.id,
                                  label: getPaymentMethodLabel(pm.id, lang),
                                })),
                              ]}
                              triggerClassName="w-full px-2.5 py-1 bg-[var(--background)] border border-[var(--border)] rounded-lg text-xs font-medium text-[var(--foreground)]"
                            />
                          </div>
                        ) : (
                          <span className="font-medium text-[var(--foreground)] text-right truncate">
                            {vehicle.purchasePaymentMethod
                              ? getPaymentMethodLabel(vehicle.purchasePaymentMethod, lang)
                              : '—'}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Right Group: Регистрация и Carte Grise */}
                  <div>
                    <h4 className="text-xs font-semibold text-[var(--muted-foreground)] pb-2 mb-1 border-b border-[var(--border)]">
                      {cerfaLabel}
                    </h4>
                    <dl className="divide-y divide-[var(--border)]/40">
                      {cerfaSpecs.map((item) => (
                        <div
                          key={item.label}
                          className={`py-2 flex ${
                            item.nowrap
                              ? 'flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5'
                              : 'items-baseline justify-between gap-4'
                          } text-sm`}
                        >
                          <dt className="text-[var(--muted-foreground)] shrink-0">
                            {item.label}
                          </dt>
                          <dd
                            className={`text-right ${
                              item.mono ? 'font-mono text-xs sm:text-sm' : ''
                            } ${item.tabular ? 'tabular-nums' : ''} ${
                              item.nowrap
                                ? 'whitespace-nowrap ml-auto'
                                : ''
                            } ${
                              item.tone === 'plate'
                                ? 'font-bold text-[var(--ag-info-color)]'
                                : item.tone === 'accent'
                                ? 'font-bold text-[var(--primary)] break-all'
                                : item.tone === 'muted'
                                ? 'text-[var(--muted-foreground)]'
                                : item.nowrap
                                ? 'font-medium text-[var(--foreground)]'
                                : 'font-medium text-[var(--foreground)] break-all'
                            }`}
                          >
                            {item.value}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                </div>
              )}
            </div>

            {/* Admin-only Internal Notes (never published to public showroom) */}
            <div
              data-testid="vehicle-internal-notes-card"
              className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-[var(--ag-card-padding)] shadow-sm space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
                  <StickyNote className="w-4 h-4 text-[var(--primary)] shrink-0" />
                  <span>
                    {pickLocalized(lang, {
                      fr: 'Notes internes',
                      ru: 'Внутренние заметки',
                      hy: 'Ներքին նշումներ',
                      ka: 'შიდა შენიშვნები',
                    })}
                  </span>
                </h3>
              </div>

              <textarea
                rows={3}
                maxLength={2000}
                value={internalNotesDraft}
                disabled={!canEditAndSell || isSavingInternalNotes}
                onChange={(e) => setInternalNotesDraft(e.target.value)}
                data-testid="vehicle-internal-notes-textarea"
                placeholder={pickLocalized(lang, {
                  fr: 'Notes sur ce véhicule...',
                  ru: 'Заметки по автомобилю...',
                  hy: 'Նշումներ ավտոմեքենայի մասին...',
                  ka: 'შენიშვნები ავტომობილზე...',
                })}
                className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/50 px-3 py-2 text-xs sm:text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/40 focus:border-[var(--primary)] resize-y disabled:opacity-70"
              />

              {canEditAndSell && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[var(--muted-foreground)] tabular-nums">
                    {internalNotesDraft.length} / 2000
                  </span>
                  <button
                    type="button"
                    disabled={
                      isSavingInternalNotes ||
                      internalNotesDraft.trim() === (vehicle.internalNotes || '').trim()
                    }
                    onClick={() => void handleSaveInternalNotes()}
                    data-testid="vehicle-internal-notes-save-btn"
                    className="px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {isSavingInternalNotes ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {pickLocalized(lang, {
                        fr: 'Enregistrer',
                        ru: 'Сохранить',
                        hy: 'Պահպանել',
                        ka: 'შენახვა',
                      })}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Compact Photo Card, Buyer Info & Quick Checklist Status */}
          <div className="space-y-4">
            {/* Compact Vehicle Photo Card */}
            <div
              data-testid="vehicle-photo-gallery"
              className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3 shadow-sm space-y-2.5"
            >
              {canEditAndSell && (
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => void handleUploadVehiclePhotos(e.target.files)}
                />
              )}

              {photos.length > 0 ? (
                <>
                  <div className="relative aspect-[16/10] w-full rounded-lg overflow-hidden bg-[var(--surface-muted)] group">
                    <button
                      type="button"
                      onClick={() => setIsPhotoLightboxOpen(true)}
                      aria-label={pickLocalized(lang, {
                        fr: 'Agrandir la photo',
                        ru: 'Открыть фото на весь экран',
                        hy: 'Բացել լուսանկարը լիէկրան',
                        ka: 'ფოტოს სრულ ეკრანზე გახსნა',
                      })}
                      className="w-full h-full block cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                    >
                      <img
                        src={photos[safePhotoIndex]}
                        alt={`${vehicle.make} ${vehicle.model}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                      />
                    </button>

                    {canEditAndSell && (
                      <button
                        type="button"
                        disabled={isDeletingPhoto}
                        onClick={(e) => {
                          e.stopPropagation();
                          setPendingDeletePhotoIndex(safePhotoIndex);
                        }}
                        data-testid="vehicle-photo-delete-btn"
                        aria-label={pickLocalized(lang, {
                          fr: 'Supprimer la photo',
                          ru: 'Удалить фото',
                          hy: 'Հեռացնել լուսանկարը',
                          ka: 'ფოტოს წაშლა',
                        })}
                        title={pickLocalized(lang, {
                          fr: 'Supprimer la photo',
                          ru: 'Удалить фото',
                          hy: 'Հեռացնել լուսանկարը',
                          ka: 'ფოტოს წაშლა',
                        })}
                        className="absolute top-2 left-2 p-1.5 rounded-lg bg-black/60 hover:bg-red-600/90 text-white backdrop-blur-sm transition cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setIsPhotoLightboxOpen(true)}
                      aria-label={pickLocalized(lang, {
                        fr: 'Plein écran',
                        ru: 'На весь экран',
                        hy: 'Լիէկրան',
                        ka: 'სრული ეკრანი',
                      })}
                      className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/60 hover:bg-black/80 text-white backdrop-blur-sm transition cursor-pointer"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                    </button>

                    {photos.length > 1 && (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPendingDeletePhotoIndex(null);
                            setActivePhotoIndex((prev) => (prev - 1 + photos.length) % photos.length);
                          }}
                          aria-label={pickLocalized(lang, {
                            fr: 'Photo précédente',
                            ru: 'Предыдущее фото',
                            hy: 'Նախորդ լուսանկարը',
                            ka: 'წინა ფოტო',
                          })}
                          className="absolute left-2 top-1/2 -translate-y-1/2 p-1 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-sm transition cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPendingDeletePhotoIndex(null);
                            setActivePhotoIndex((prev) => (prev + 1) % photos.length);
                          }}
                          aria-label={pickLocalized(lang, {
                            fr: 'Photo suivante',
                            ru: 'Следующее фото',
                            hy: 'Հաջորդ լուսանկարը',
                            ka: 'შემდეგი ფოტო',
                          })}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full bg-black/60 hover:bg-black/80 text-white backdrop-blur-sm transition cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                        <div className="pointer-events-none absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-sm text-[11px] font-semibold text-white tabular-nums border border-white/10">
                          {safePhotoIndex + 1} / {photos.length}
                        </div>
                      </>
                    )}
                  </div>

                  {canEditAndSell && pendingDeletePhotoIndex !== null && (
                    <div
                      data-testid="vehicle-photo-delete-confirm"
                      className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-red-500/30 bg-red-500/10 text-xs"
                    >
                      <span className="font-medium text-[var(--foreground)] truncate">
                        {pickLocalized(lang, {
                          fr: `Supprimer la photo ${pendingDeletePhotoIndex + 1} ?`,
                          ru: `Удалить фото ${pendingDeletePhotoIndex + 1}?`,
                          hy: `Հեռացնե՞լ լուսանկար ${pendingDeletePhotoIndex + 1}-ը։`,
                          ka: `წავშალოთ ფოტო ${pendingDeletePhotoIndex + 1}?`,
                        })}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isDeletingPhoto}
                          onClick={() => void handleDeleteVehiclePhoto(pendingDeletePhotoIndex)}
                          data-testid="vehicle-photo-delete-confirm-yes"
                          className="px-2 py-1 rounded-md text-[11px] font-bold bg-red-600 hover:bg-red-700 text-white transition flex items-center gap-1 disabled:opacity-60 cursor-pointer"
                        >
                          {isDeletingPhoto && <Loader2 className="w-3 h-3 animate-spin" />}
                          <span>
                            {pickLocalized(lang, {
                              fr: 'Supprimer',
                              ru: 'Удалить',
                              hy: 'Հեռացնել',
                              ka: 'წაშლა',
                            })}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={isDeletingPhoto}
                          onClick={() => setPendingDeletePhotoIndex(null)}
                          className="px-2 py-1 rounded-md text-[11px] font-semibold border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--surface-muted)] text-[var(--foreground)] transition cursor-pointer"
                        >
                          {pickLocalized(lang, {
                            fr: 'Annuler',
                            ru: 'Отмена',
                            hy: 'Չեղարկել',
                            ka: 'გაუქმება',
                          })}
                        </button>
                      </div>
                    </div>
                  )}

                  {photos.length > 1 && (
                    <div className="flex items-center gap-2 overflow-x-auto pt-1.5 pr-1.5 pb-0.5">
                      {photos.map((p, idx) => {
                        const isSelected = idx === safePhotoIndex;
                        return (
                          <div key={idx} className="relative shrink-0 group/thumb">
                            <button
                              type="button"
                              onClick={() => {
                                setPendingDeletePhotoIndex(null);
                                setActivePhotoIndex(idx);
                              }}
                              aria-label={`${vehicle.make} ${vehicle.model} ${idx + 1}`}
                              aria-pressed={isSelected}
                              className={`relative block w-12 h-9 rounded-md overflow-hidden border transition cursor-pointer ${
                                isSelected
                                  ? 'border-[var(--primary)] ring-2 ring-[var(--primary)]/30 opacity-100'
                                  : 'border-[var(--border)] opacity-70 hover:opacity-100 hover:border-[var(--primary)]/60'
                              }`}
                            >
                              <img
                                src={p}
                                alt={`${vehicle.make} ${vehicle.model} ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </button>
                            {canEditAndSell && (
                              <button
                                type="button"
                                disabled={isDeletingPhoto}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActivePhotoIndex(idx);
                                  setPendingDeletePhotoIndex(idx);
                                }}
                                aria-label={pickLocalized(lang, {
                                  fr: `Supprimer la photo ${idx + 1}`,
                                  ru: `Удалить фото ${idx + 1}`,
                                  hy: `Հեռացնել լուսանկար ${idx + 1}-ը`,
                                  ka: `ფოტო ${idx + 1}-ის წაშლა`,
                                })}
                                className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-black/75 hover:bg-red-600 text-white flex items-center justify-center shadow-sm transition cursor-pointer disabled:opacity-50"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {canEditAndSell && (
                    <button
                      type="button"
                      disabled={isUploadingPhotos}
                      onClick={() => photoInputRef.current?.click()}
                      data-testid="vehicle-photo-add-btn"
                      className="w-full py-1.5 px-3 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] hover:opacity-90 text-[var(--foreground)] border border-[var(--border)] transition flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                    >
                      {isUploadingPhotos ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--primary)]" />
                      ) : (
                        <Plus className="w-3.5 h-3.5 text-[var(--primary)]" />
                      )}
                      <span>
                        {isUploadingPhotos
                          ? pickLocalized(lang, {
                              fr: 'Chargement...',
                              ru: 'Загрузка...',
                              hy: 'Վերբեռնում...',
                              ka: 'იტვირთება...',
                            })
                          : pickLocalized(lang, {
                              fr: 'Ajouter des photos',
                              ru: 'Добавить фото',
                              hy: 'Ավելացնել լուսանկար',
                              ka: 'ფოტოს დამატება',
                            })}
                      </span>
                    </button>
                  )}
                </>
              ) : (
                <div className="h-[100px] w-full rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface-muted)]/60 px-3 flex flex-col items-center justify-center gap-2 text-center">
                  <div className="flex items-center gap-2 text-xs font-medium text-[var(--muted-foreground)]">
                    <Camera className="w-4 h-4 shrink-0" />
                    <span>
                      {pickLocalized(lang, {
                        fr: 'Aucune photo ajoutée',
                        ru: 'Фото не добавлено',
                        hy: 'Լուսանկար չի ավելացվել',
                        ka: 'ფოტო არ არის დამატებული',
                      })}
                    </span>
                  </div>
                  {canEditAndSell && (
                    <button
                      type="button"
                      disabled={isUploadingPhotos}
                      onClick={() => photoInputRef.current?.click()}
                      data-testid="vehicle-photo-upload-btn"
                      className="px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition flex items-center gap-1.5 disabled:opacity-60 cursor-pointer"
                    >
                      {isUploadingPhotos ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isUploadingPhotos
                          ? pickLocalized(lang, {
                              fr: 'Chargement...',
                              ru: 'Загрузка...',
                              hy: 'Վերբեռնում...',
                              ka: 'იტვირთება...',
                            })
                          : pickLocalized(lang, {
                              fr: 'Ajouter une photo',
                              ru: 'Загрузить фото',
                              hy: 'Վերբեռնել լուսանկար',
                              ka: 'ფოტოს ატვირთვა',
                            })}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Buyer Card if Sold or Prompt to Sell */}
            <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-[var(--ag-card-padding)] shadow-sm space-y-4">
              <h3 className="text-base font-bold text-[var(--foreground)] flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 min-w-0">
                  <UserCheck className="w-4 h-4 text-[var(--primary)] shrink-0" />
                  <span className="truncate">{t('commercialStatusTitle')}</span>
                </span>
                {isSold && (
                  <span className="text-xs font-bold text-[var(--primary)] bg-[var(--primary)]/12 px-2.5 py-0.5 rounded-full border border-[var(--primary)]/30 whitespace-nowrap shrink-0">
                    {t('saleValidated')}
                  </span>
                )}
              </h3>

              {isSold && vehicle.buyerInfo ? (
                <div className="space-y-3 bg-[var(--surface-muted)] p-4 rounded-xl border border-[var(--border)] text-xs">
                  <div>
                    <span className="text-[var(--muted-foreground)] block">{t('buyer')}</span>
                    <span className="text-[var(--foreground)] font-bold text-sm">
                      {vehicle.buyerInfo.fullName}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <span className="text-[var(--muted-foreground)] block">{t('phone')}</span>
                      <span className="text-[var(--secondary-foreground)]">{vehicle.buyerInfo.phone?.trim() || '—'}</span>
                    </div>
                    <div>
                      <span className="text-[var(--muted-foreground)] block">{t('saleDateLabel')}</span>
                      <span className="text-[var(--secondary-foreground)] tabular-nums">{formatDate(vehicle.buyerInfo.saleDate)}</span>
                    </div>
                  </div>
                  {vehicle.buyerInfo.email?.trim() && (
                    <div>
                      <span className="text-[var(--muted-foreground)] block">{t('email')}</span>
                      <span className="text-[var(--secondary-foreground)] truncate block">{vehicle.buyerInfo.email}</span>
                    </div>
                  )}
                  <div>
                    <span className="text-[var(--muted-foreground)] block">{t('billingAddress')}</span>
                    <span className="text-[var(--secondary-foreground)] block">{vehicle.buyerInfo.address}</span>
                  </div>
                  <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between">
                    <span className="text-[var(--muted-foreground)] font-semibold">{t('netSalePrice')}</span>
                    <span className="text-base font-black text-[var(--success)] tabular-nums">
                      {formatEuro(vehicle.buyerInfo.salePrice)}
                    </span>
                  </div>

                  {/* Quick Export Button */}
                  <button
                    onClick={() => generateSalesInvoicePDF(vehicle, garageSettings)}
                    className="w-full mt-2 py-2 px-3 rounded-[var(--ag-button-radius)] bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] font-bold flex items-center justify-center gap-2 transition whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    <span>{t('downloadInvoicePdf')}</span>
                  </button>
                </div>
              ) : (
                <div className="bg-[var(--surface-muted)] p-4 rounded-xl border border-[var(--border)] text-center space-y-3">
                  <p className="text-xs text-[var(--muted-foreground)]">
                    {t('inStockNotice', { status: statusBadge.label })}
                  </p>
                  {canEditAndSell && (
                    <button
                      onClick={() => onOpenSellModal(vehicle)}
                      className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] shadow-sm transition flex items-center justify-center gap-2"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{t('recordSaleAndDetails')}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Compact Livre de police card (Pro vehicles only; completely hidden for Particulier) */}
            {canSeeOwnerFinances && (() => {
              const isPrivateMode =
                resolveVehiclePurchaseBasis(vehicle, activeProfileType) === 'private';
              if (isPrivateMode) {
                return null;
              }
              const isInPoliceBook = vehicle.excludedFromPoliceBook !== true;
              const handleTogglePoliceBook = () => {
                if (!canEditAndSell) return;
                void updateVehicle(vehicle.id, {
                  excludedFromPoliceBook: isInPoliceBook,
                });
              };

              return (
                <div
                  data-testid="vehicle-police-basis-card"
                  className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2 min-w-0">
                      <BookOpenCheck className="w-4 h-4 text-[var(--primary)] shrink-0" />
                      <span className="truncate">Livre de police</span>
                    </h3>
                    <span
                      data-testid="vehicle-police-book-status-badge"
                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border whitespace-nowrap shrink-0 ${
                        isInPoliceBook
                          ? 'bg-[var(--success)]/12 text-[var(--success)] border-[var(--success)]/30'
                          : 'bg-[var(--warning)]/12 text-[var(--warning)] border-[var(--warning)]/30'
                      }`}
                    >
                      {isInPoliceBook
                        ? pickLocalized(lang, {
                            fr: 'Inscrit',
                            ru: 'Внесено',
                            hy: 'Գրանցված է',
                            ka: 'შეტანილია',
                          })
                        : pickLocalized(lang, {
                            fr: 'Non inscrit',
                            ru: 'Не внесено',
                            hy: 'Գրանցված չէ',
                            ka: 'არ არის შეტანილი',
                          })}
                    </span>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={isInPoliceBook}
                    disabled={!canEditAndSell}
                    data-testid="vehicle-police-book-toggle"
                    onClick={handleTogglePoliceBook}
                    className={`w-full px-3 py-2 rounded-xl border text-xs font-semibold transition flex items-center justify-between gap-2 ${
                      canEditAndSell
                        ? 'cursor-pointer hover:opacity-90'
                        : 'opacity-60 cursor-not-allowed'
                    } ${
                      isInPoliceBook
                        ? 'bg-[var(--surface-muted)] border-[var(--border)] text-[var(--foreground)]'
                        : 'bg-[var(--primary)]/10 border-[var(--primary)]/40 text-[var(--primary)]'
                    }`}
                  >
                    <span>
                      {isInPoliceBook
                        ? pickLocalized(lang, {
                            fr: 'Retirer du registre',
                            ru: 'Убрать из журнала',
                            hy: 'Հեռացնել գրանցամատյանից',
                            ka: 'რეესტრიდან ამოღება',
                          })
                        : pickLocalized(lang, {
                            fr: 'Inscrire au registre',
                            ru: 'Внести в журнал',
                            hy: 'Գրանցել գրանցամատյանում',
                            ka: 'რეესტრში შეტანა',
                          })}
                    </span>
                    <span
                      aria-hidden="true"
                      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                        isInPoliceBook
                          ? 'bg-[var(--success)]'
                          : 'bg-[var(--border)]'
                      }`}
                    >
                      <span
                        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                          isInPoliceBook ? 'translate-x-[18px]' : 'translate-x-[3px]'
                        }`}
                      />
                    </span>
                  </button>
                </div>
              );
            })()}

            {/* Contrôle Technique (CT) Expiry Tracking */}
            <div
              data-testid="vehicle-ct-card"
              className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 shadow-sm space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-[var(--primary)] shrink-0" />
                  <span>
                    {pickLocalized(lang, {
                      fr: 'Contrôle Technique (CT)',
                      ru: 'Техосмотр (CT)',
                      hy: 'Տեխզննում (CT)',
                      ka: 'ტექდათვალიერება (CT)',
                    })}
                  </span>
                </h3>
                <button
                  type="button"
                  data-testid="vehicle-ct-passed-toggle"
                  onClick={() => void updateVehicle(vehicle.id, { ctPassed: !vehicle.ctPassed })}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                    vehicle.ctPassed
                      ? 'bg-[var(--success)]/15 text-[var(--success)] border-[var(--success)]/35'
                      : 'bg-[var(--surface-muted)] text-[var(--muted-foreground)] border-[var(--border)]'
                  }`}
                >
                  {vehicle.ctPassed
                    ? pickLocalized(lang, { fr: 'CT OK', ru: 'Пройден', hy: 'Անցած է', ka: 'გავლილია' })
                    : pickLocalized(lang, { fr: 'À faire', ru: 'Не пройден', hy: 'Անհրաժեշտ է', ka: 'გასავლელია' })}
                </button>
              </div>

              <div>
                <label
                  htmlFor="vehicle-ct-expiry-input"
                  className="block text-[11px] font-semibold text-[var(--muted-foreground)] mb-1"
                >
                  {pickLocalized(lang, {
                    fr: 'Date limite de validité du CT',
                    ru: 'Срок действия техосмотра (до)',
                    hy: 'CT վավերականության ժամկետը',
                    ka: 'CT მოქმედების ვადა',
                  })}
                </label>
                <div className="flex items-center gap-2">
                  <LocaleDateInput
                    id="vehicle-ct-expiry-input"
                    testId="vehicle-ct-expiry-input"
                    value={vehicle.ctExpiryDate || ''}
                    onChange={(nextIso) => {
                      void updateVehicle(vehicle.id, { ctExpiryDate: nextIso || '' });
                    }}
                    ariaLabel={pickLocalized(lang, {
                      fr: 'Date limite de validité du CT',
                      ru: 'Срок действия техосмотра',
                      hy: 'CT վավերականության ժամկետ',
                      ka: 'CT მოქმედების ვადა',
                    })}
                    className="w-full px-3 py-1.5 bg-[var(--background)] border border-[var(--border)] rounded-xl text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                  />
                  {vehicle.ctExpiryDate && (
                    <button
                      type="button"
                      onClick={() => void updateVehicle(vehicle.id, { ctExpiryDate: '' })}
                      title={pickLocalized(lang, { fr: 'Effacer', ru: 'Очистить', hy: 'Մաքրել', ka: 'გასუფთავება' })}
                      className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Quick Checklist Progress (price-free) */}
            {featureFlags.repairChecklist && canUseChecklistOrReminders && (
              <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[var(--foreground)] flex items-center gap-2">
                  <ListCheck className="w-4 h-4 text-[var(--primary)]" />
                  {t('repairsProgressTitle')}
                </h3>
                <span className="text-xs text-[var(--muted-foreground)] font-mono tabular-nums">
                  {t('completedCount', { done: repairs.filter((r) => r.status === 'done').length, total: repairs.length })}
                </span>
              </div>

              {/* Progress bar */}
              <div className="w-full h-2 rounded-full bg-[var(--surface-muted)] overflow-hidden border border-[var(--border)]">
                <div
                  className="h-full transition-all duration-500"
                  style={{
                    width: `${repairs.length > 0 ? (repairs.filter((r) => r.status === 'done').length / repairs.length) * 100 : 0}%`,
                    backgroundColor: 'var(--primary)',
                  }}
                ></div>
              </div>

              {/* Top 3 checklist items preview (no costs) */}
              <div className="space-y-2 pt-1">
                {repairs.slice(0, 3).map((task) => (
                  <div
                    key={task.id}
                    className="p-2.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            task.status === 'done'
                              ? 'var(--success)'
                              : task.status === 'in_progress'
                              ? 'var(--ag-info-color)'
                              : 'var(--warning)',
                        }}
                      ></span>
                      <span
                        className={`truncate ${
                          task.status === 'done'
                            ? 'line-through text-[var(--muted-foreground)]'
                            : 'text-[var(--foreground)]'
                        }`}
                      >
                        {task.title}
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-bold shrink-0 px-2 py-0.5 rounded-md border ${
                        task.status === 'done'
                          ? 'bg-[var(--success)]/15 text-[var(--success)] border-[var(--success)]/35'
                          : task.status === 'in_progress'
                          ? 'bg-[var(--ag-info-color)]/15 text-[var(--ag-info-color)] border-[var(--ag-info-color)]/35'
                          : 'bg-[var(--warning)]/15 text-[var(--warning)] border-[var(--warning)]/35'
                      }`}
                    >
                      {task.status === 'done'
                        ? t('taskDone')
                        : task.status === 'in_progress'
                        ? t('taskInProgress')
                        : t('taskTodo')}
                    </span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('repairs')}
                className="w-full py-2 text-xs font-bold text-[var(--primary)] flex items-center justify-center gap-1 transition pt-1"
              >
                <span>{t('manageAllRepairs', { count: repairs.length })}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
              </div>
            )}
          </div>
        </div>
        );
      })()}

      {/* TAB 2: VEHICLE CHECKLIST MODULE (PURE TO-DO LIST, ZERO PRICE FIELDS) */}
      {featureFlags.repairChecklist && canUseChecklistOrReminders && activeTab === 'repairs' && (
        <div data-testid="vehicle-checklist-panel" className="space-y-4">
          {/* Header & Add Checklist CTA */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-[var(--ag-card-padding)]">
            <div>
              <h2 className="text-lg font-bold text-[var(--foreground)] flex items-center gap-2">
                <ListCheck className="w-5 h-5 text-[var(--primary)]" />
                {t('repairChecklistTitle', { count: repairs.length })}
              </h2>
              <p className="text-xs text-[var(--muted-foreground)]">
                {t('repairChecklistSubtitle')}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="checklist-toggle-add-btn"
                onClick={() => setShowAddTask(!showAddTask)}
                className="px-4 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm transition flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>{t('newRepairBtn')}</span>
              </button>
            </div>
          </div>

          {/* Add Checklist Item Form (No Prices, No Expense Sync) */}
          {showAddTask && (
            <form
              data-testid="vehicle-checklist-form"
              onSubmit={handleCreateRepairTask}
              {...FORM_NO_AUTOFILL_PROPS}
              className="bg-[var(--card)] border border-[var(--primary)] rounded-[var(--ag-card-radius)] p-[var(--ag-card-padding)] shadow-lg space-y-4 animate-in fade-in zoom-in-95"
            >
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                <h3 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
                  <ListCheck className="w-4 h-4 text-[var(--primary)]" />
                  {t('addRepairOperation')}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddTask(false)}
                  className="text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                >
                  {t('closeForm')}
                </button>
              </div>

              {/* Checklist Item Title */}
              <div>
                <label htmlFor="checklist-task-title" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                  {t('taskTitleLabel')}
                </label>
                <input
                  id="checklist-task-title"
                  data-testid="checklist-task-title-input"
                  type="text"
                  required
                  {...getNoAutofillProps('checklist-task-title', 'standard')}
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder={t('taskTitlePlaceholder')}
                  className="w-full px-3.5 py-2 bg-[var(--background)] border border-[var(--border)] rounded-[var(--ag-button-radius)] text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              {/* Optional Notes (no dates, no prices, no expense link) */}
              <div>
                <label htmlFor="checklist-task-notes" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                  {t('taskNotesLabel')}
                </label>
                <input
                  id="checklist-task-notes"
                  data-testid="checklist-task-notes-input"
                  type="text"
                  {...getNoAutofillProps('checklist-task-notes', 'standard')}
                  value={taskNotes}
                  onChange={(e) => setTaskNotes(e.target.value)}
                  placeholder={t('taskNotesPlaceholder')}
                  className="w-full px-3.5 py-2 bg-[var(--background)] border border-[var(--border)] rounded-[var(--ag-button-radius)] text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              {/* Submit Buttons */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddTask(false)}
                  className="px-4 py-2 text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] rounded-[var(--ag-button-radius)] transition"
                >
                  {t('cancelBtn')}
                </button>
                <button
                  type="submit"
                  data-testid="checklist-submit-btn"
                  className="px-5 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm transition flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t('saveOperationBtn')}</span>
                </button>
              </div>
            </form>
          )}

          {/* Checklist Table (Strictly price-free) */}
          {repairs.length > 0 ? (
            <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table data-testid="vehicle-checklist-table" className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[var(--background)] border-b border-[var(--border)] text-[11px] font-bold text-[var(--muted-foreground)] uppercase tracking-wider">
                      <th className="py-3 px-4 w-12 text-center">
                        {pickLocalized(lang, { fr: 'Fait', ru: 'Готово', hy: 'Արված', ka: 'მზად' })}
                      </th>
                      <th className="py-3 px-4">{t('thTaskDesc')}</th>
                      <th className="py-3 px-4">{t('thStatus')}</th>
                      <th className="py-3 px-4 text-center">{t('thActions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] text-xs">
                    {repairs.map((task) => {
                      const isDone = task.status === 'done';
                      return (
                        <tr key={task.id} data-testid={`checklist-row-${task.id}`} className="hover:bg-[var(--surface-muted)] transition">
                          <td className="py-3.5 px-4 text-center">
                            <button
                              type="button"
                              data-testid={`checklist-toggle-${task.id}`}
                              aria-pressed={isDone}
                              onClick={() =>
                                updateRepairTask(vehicle.id, task.id, {
                                  status: isDone ? 'todo' : 'done',
                                })
                              }
                              title={isDone ? t('taskTodo') : t('taskDone')}
                              className={`inline-flex items-center justify-center w-7 h-7 rounded-lg border transition cursor-pointer ${
                                isDone
                                  ? 'bg-[var(--success)]/15 border-[var(--success)]/40 text-[var(--success)]'
                                  : 'bg-[var(--background)] border-[var(--border)] text-[var(--muted-foreground)] hover:border-[var(--primary)] hover:text-[var(--primary)]'
                              }`}
                            >
                              {isDone ? (
                                <CheckCircle2 className="w-4 h-4" />
                              ) : (
                                <Circle className="w-4 h-4" />
                              )}
                            </button>
                          </td>

                          {/* Title and optional notes (no dates, no prices) */}
                          <td className="py-3.5 px-4">
                            <div
                              className={`font-bold text-sm transition ${
                                isDone
                                  ? 'line-through text-[var(--muted-foreground)]'
                                  : 'text-[var(--foreground)]'
                              }`}
                            >
                              {task.title}
                            </div>
                            {task.notes && (
                              <div className="mt-0.5 text-[11px] text-[var(--muted-foreground)]">
                                {task.notes}
                              </div>
                            )}
                          </td>

                          {/* Simple Done / Todo indicator */}
                          <td className="py-3.5 px-4">
                            <button
                              type="button"
                              onClick={() =>
                                updateRepairTask(vehicle.id, task.id, {
                                  status: isDone ? 'todo' : 'done',
                                })
                              }
                              className={`text-xs font-bold rounded-lg px-2.5 py-1 border transition cursor-pointer ${
                                isDone
                                  ? 'bg-[var(--success)]/15 text-[var(--success)] border-[var(--success)]/35'
                                  : 'bg-[var(--warning)]/15 text-[var(--warning)] border-[var(--warning)]/35'
                              }`}
                            >
                              {isDone ? t('taskDone') : t('taskTodo')}
                            </button>
                          </td>

                          {/* Delete button */}
                          <td className="py-3.5 px-4 text-center">
                            <button
                              type="button"
                              data-testid={`checklist-delete-${task.id}`}
                              onClick={() => deleteRepairTask(vehicle.id, task.id)}
                              className="p-1.5 text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] rounded-lg hover:bg-[var(--surface-muted)] transition"
                              title={t('deleteTooltip')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[var(--surface-muted)] text-[var(--primary)] flex items-center justify-center mx-auto border border-[var(--border)]">
                <ListCheck className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-[var(--foreground)]">{t('emptyRepairsTitle')}</h3>
              <p className="text-xs text-[var(--muted-foreground)] max-w-md mx-auto">
                {t('emptyRepairsSubtitle')}
              </p>
              <button
                type="button"
                onClick={() => setShowAddTask(true)}
                className="px-4 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] transition"
              >
                {t('addFirstTask')}
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB: VEHICLE REMINDERS (REUSES EXISTING REMINDERS FORM & LOGIC) */}
      {canUseChecklistOrReminders && activeTab === 'reminders' && (
        <div data-testid="vehicle-reminders-panel" className="space-y-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-[var(--ag-card-padding)]">
            <div>
              <h2 className="text-lg font-bold text-[var(--foreground)] flex items-center gap-2">
                <BellRing className="w-5 h-5 text-[var(--primary)]" />
                <span>
                  {pickLocalized(lang, {
                    fr: `Rappels du véhicule (${vehicleReminders.length})`,
                    ru: `Напоминания по автомобилю (${vehicleReminders.length})`,
                    hy: `Ավտոմեքենայի հիշեցումներ (${vehicleReminders.length})`,
                    ka: `ავტომობილის შეხსენებები (${vehicleReminders.length})`,
                  })}
                </span>
              </h2>
              <p className="text-xs text-[var(--muted-foreground)]">
                {pickLocalized(lang, {
                  fr: `Rappels planifiés pour ${vehicle.make} ${vehicle.model}${vehicle.registrationNumber ? ` (${vehicle.registrationNumber})` : ''}.`,
                  ru: `Запланированные напоминания для ${vehicle.make} ${vehicle.model}${vehicle.registrationNumber ? ` (${vehicle.registrationNumber})` : ''}.`,
                  hy: `Պլանավորված հիշեցումներ ${vehicle.make} ${vehicle.model}${vehicle.registrationNumber ? ` (${vehicle.registrationNumber})` : ''} համար։`,
                  ka: `დაგეგმილი შეხსენებები ${vehicle.make} ${vehicle.model}${vehicle.registrationNumber ? ` (${vehicle.registrationNumber})` : ''}-ისთვის.`,
                })}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {onOpenReminder && (
                <button
                  type="button"
                  data-testid="vehicle-reminder-open-calendar-btn"
                  onClick={() => onOpenReminder(vehicle)}
                  className="px-3.5 py-2 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] hover:bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)] transition flex items-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>
                    {pickLocalized(lang, {
                      fr: 'Ouvrir le calendrier',
                      ru: 'Открыть календарь',
                      hy: 'Բացել օրացույցը',
                      ka: 'კალენდრის გახსნა',
                    })}
                  </span>
                </button>
              )}
              <button
                type="button"
                data-testid="vehicle-reminder-create-btn"
                onClick={() =>
                  onCreateReminder ? onCreateReminder(vehicle) : onOpenReminder?.(vehicle)
                }
                className="px-4 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm transition flex items-center gap-1.5 cursor-pointer hover:opacity-95"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {pickLocalized(lang, {
                    fr: 'Nouveau rappel',
                    ru: 'Новое напоминание',
                    hy: 'Նոր հիշեցում',
                    ka: 'ახალი შეხსენება',
                  })}
                </span>
              </button>
            </div>
          </div>

          {vehicleReminders.length > 0 ? (
            <div className="space-y-2.5">
              {vehicleReminders.map((reminder) => {
                const overdue = isReminderOverdue(reminder, todayIso);
                const dueToday = isReminderDueToday(reminder, todayIso);
                return (
                  <div
                    key={reminder.id}
                    data-testid={`vehicle-reminder-row-${reminder.id}`}
                    className={`bg-[var(--card)] border rounded-[var(--ag-card-radius)] p-3.5 flex items-start justify-between gap-3 transition ${
                      reminder.completed
                        ? 'border-[var(--border)] opacity-70'
                        : overdue
                        ? 'border-[var(--ag-expense-color)]/50'
                        : dueToday
                        ? 'border-[var(--warning)]/50'
                        : 'border-[var(--border)]'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <button
                        type="button"
                        data-testid={`vehicle-reminder-toggle-${reminder.id}`}
                        onClick={() => void handleToggleVehicleReminder(reminder)}
                        aria-pressed={reminder.completed}
                        className={`mt-0.5 inline-flex items-center justify-center w-6 h-6 rounded-lg border transition shrink-0 cursor-pointer ${
                          reminder.completed
                            ? 'bg-[var(--success)]/15 border-[var(--success)]/40 text-[var(--success)]'
                            : 'bg-[var(--background)] border-[var(--border)] text-[var(--muted-foreground)] hover:border-[var(--primary)] hover:text-[var(--primary)]'
                        }`}
                      >
                        {reminder.completed ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Circle className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <div className="min-w-0 space-y-1">
                        <p
                          className={`text-sm font-semibold break-words ${
                            reminder.completed
                              ? 'line-through text-[var(--muted-foreground)]'
                              : 'text-[var(--foreground)]'
                          }`}
                        >
                          {reminder.text}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted-foreground)] tabular-nums">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium ${
                              overdue && !reminder.completed
                                ? 'bg-[var(--ag-expense-color)]/15 text-[var(--ag-expense-color)]'
                                : dueToday && !reminder.completed
                                ? 'bg-[var(--warning)]/15 text-[var(--warning)]'
                                : 'bg-[var(--surface-muted)] text-[var(--secondary-foreground)]'
                            }`}
                          >
                            <Clock className="w-3 h-3" />
                            <span>
                              {formatDate(reminder.date)}
                              {reminder.time ? ` · ${reminder.time}` : ''}
                            </span>
                          </span>
                          {overdue && !reminder.completed && (
                            <span className="text-[11px] font-bold text-[var(--ag-expense-color)]">
                              {pickLocalized(lang, {
                                fr: 'En retard',
                                ru: 'Просрочено',
                                hy: 'Ժամկետանց',
                                ka: 'ვადაგასული',
                              })}
                            </span>
                          )}
                          {dueToday && !reminder.completed && (
                            <span className="text-[11px] font-bold text-[var(--warning)]">
                              {pickLocalized(lang, {
                                fr: "Aujourd'hui",
                                ru: 'Сегодня',
                                hy: 'Այսօր',
                                ka: 'დღეს',
                              })}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid={`vehicle-reminder-delete-${reminder.id}`}
                      onClick={() => void handleDeleteVehicleReminder(reminder.id)}
                      className="p-1.5 text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] rounded-lg hover:bg-[var(--surface-muted)] transition shrink-0 cursor-pointer"
                      title={t('deleteTooltip')}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[var(--surface-muted)] text-[var(--primary)] flex items-center justify-center mx-auto border border-[var(--border)]">
                <BellRing className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-[var(--foreground)]">
                {pickLocalized(lang, {
                  fr: 'Aucun rappel pour ce véhicule',
                  ru: 'По этому автомобилю пока нет напоминаний',
                  hy: 'Այս ավտոմեքենայի համար հիշեցումներ դեռ չկան',
                  ka: 'ამ ავტომობილისთვის შეხსენებები ჯერ არ არის',
                })}
              </h3>
              <p className="text-xs text-[var(--muted-foreground)] max-w-md mx-auto">
                {pickLocalized(lang, {
                  fr: 'Créez un rappel avec une date — ce véhicule sera sélectionné automatiquement.',
                  ru: 'Создайте напоминание с датой — этот автомобиль будет выбран автоматически.',
                  hy: 'Ստեղծեք հիշեցում ամսաթվով՝ այս մեքենան կընտրվի ավտոմատ կերպով։',
                  ka: 'შექმენით შეხსენება თარიღით — ეს ავტომობილი ავტომატურად შეირჩევა.',
                })}
              </p>
              <button
                type="button"
                onClick={() =>
                  onCreateReminder ? onCreateReminder(vehicle) : onOpenReminder?.(vehicle)
                }
                className="px-4 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] transition inline-flex items-center gap-1.5 cursor-pointer hover:opacity-95"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {pickLocalized(lang, {
                    fr: 'Créer un rappel',
                    ru: 'Создать напоминание',
                    hy: 'Ստեղծել հիշեցում',
                    ka: 'შეხსენების შექმნა',
                  })}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: UNIFIED VEHICLE EXPENSES MODULE (WITH TOP TEMPLATE SEARCH & 1-CLICK QUICK TEMPLATES) */}
      {activeTab === 'expenses' && (() => {
        const unifiedExpenseRows: UnifiedVehicleCostRow[] = mergeVehicleCostRows(
          vehicle.id,
          visibleExpenses,
          visibleRepairs
        );
        const allExpenseTemplates = accountExpenseTemplates;
        const templateFilterResult = filterAndLimitExpenseTemplates(
          allExpenseTemplates,
          expenseTemplateQuery,
          MAX_VISIBLE_QUICK_TEMPLATES
        );

        const handlePickExpenseTemplate = (tplLabel: string, tplCategory: string) => {
          const validCat = availableExpenseCategories.some((c) => c.id === tplCategory)
            ? tplCategory
            : availableExpenseCategories.find((c) => c.id === 'other')?.id ||
              availableExpenseCategories[0]?.id ||
              'other';
          setExpenseCategory(validCat);
          setExpenseDesc(tplLabel);
          setExpenseAmount('');
          setExpenseError(null);
          setShowAddExpense(true);
          requestAnimationFrame(() => {
            expenseAmountInputRef.current?.focus();
          });
        };

        const resolveCategoryLabel = (row: UnifiedVehicleCostRow) => {
          const lookupId = row.source === 'repair' ? 'parts_labor' : row.category;
          const catInfo = availableExpenseCategories.find((c) => c.id === lookupId);
          if (catInfo) {
            return pickLocalized(lang, {
              fr: catInfo.labelFr,
              ru: catInfo.labelRu,
              hy: catInfo.labelHy || catInfo.labelRu || catInfo.labelFr,
              ka: catInfo.labelKa || catInfo.labelRu || catInfo.labelFr,
            });
          }
          if (row.source === 'repair') {
            return pickLocalized(lang, {
              fr: 'Pièces & Réparations',
              ru: 'Запчасти и ремонт',
              hy: 'Պահեստամասեր և վերանորոգում',
              ka: 'ნაწილები და შეკეთება',
            });
          }
          return row.category;
        };

        return (
          <div data-testid="vehicle-expenses-panel" className="space-y-4">
            {/* Search bar AT THE TOP + Popular Quick Templates (max 10, no preset prices) */}
            <div
              data-testid="expense-templates-panel"
              className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-[var(--ag-card-padding)] shadow-sm space-y-3"
            >
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--muted-foreground)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  data-testid="expense-template-search-input"
                  {...getNoAutofillProps('expense-template-search-input', 'standard')}
                  value={expenseTemplateQuery}
                  onChange={(e) => setExpenseTemplateQuery(e.target.value)}
                  placeholder={pickLocalized(lang, {
                    fr: 'Rechercher un modèle (ex. Pneu, Vidange, ou translittération)...',
                    ru: 'Поиск шаблона (напр. Топливо, Покрышка или латиницей pokr)...',
                    hy: 'Փնտրել ծախսի շաբլոնը (կամ լատինատառ)...',
                    ka: 'ხარჯის შაბლონის ძებნა...',
                  })}
                  className="w-full min-w-0 max-w-full pl-10 pr-9 py-2.5 bg-[var(--background)] border border-[var(--border)] rounded-[var(--ag-button-radius)] text-base md:text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                />
                {expenseTemplateQuery && (
                  <button
                    type="button"
                    data-testid="expense-template-search-clear"
                    aria-label={pickLocalized(lang, { fr: 'Effacer', ru: 'Очистить', hy: 'Մաքրել', ka: 'გასუფთავება' })}
                    onClick={() => setExpenseTemplateQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-bold text-[var(--secondary-foreground)]">
                    {pickLocalized(lang, {
                      fr: 'Modèles populaires de dépenses (en 1 clic) :',
                      ru: 'Популярные шаблоны работ (в 1 клик) :',
                      hy: 'Հայտնի ծախսերի շաբլոններ (1 սեղմումով) :',
                      ka: 'პოპულარული ხარჯების შაბლონები (1 კლიკით) :',
                    })}
                  </span>
                  <span className="text-[11px] text-[var(--muted-foreground)] tabular-nums">
                    {templateFilterResult.visible.length} / {templateFilterResult.filtered.length}
                  </span>
                </div>

                {templateFilterResult.visible.length > 0 ? (
                  <div data-testid="expense-quick-templates-list" className="flex flex-wrap gap-1.5">
                    {templateFilterResult.visible.map((tpl) => {
                      const displayLabel = getTemplateDisplayLabel(tpl, lang);
                      const isActiveMatch =
                        showAddExpense &&
                        expenseDesc.trim().toLowerCase() === displayLabel.trim().toLowerCase();
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          data-testid={`expense-template-chip-${tpl.id}`}
                          onClick={() => handlePickExpenseTemplate(displayLabel, tpl.category)}
                          className={`text-xs px-3 py-1.5 rounded-lg border transition cursor-pointer ${
                            isActiveMatch
                              ? 'bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)] font-bold'
                              : 'bg-[var(--background)] border-[var(--border)] text-[var(--secondary-foreground)] hover:bg-[var(--surface-muted)] hover:border-[var(--primary)]/50'
                          }`}
                        >
                          {displayLabel}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-[var(--muted-foreground)] italic">
                    {pickLocalized(lang, {
                      fr: 'Aucun modèle trouvé pour cette recherche.',
                      ru: 'По вашему запросу шаблоны не найдены.',
                      hy: 'Համապատասխան շաբլոններ չեն գտնվել։',
                      ka: 'შაბლონები ვერ მოიძებნა.',
                    })}
                  </p>
                )}
              </div>
            </div>

            {/* Header & Add Expense CTA */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-[var(--ag-card-padding)]">
              <div>
                <h2 className="text-lg font-bold text-[var(--foreground)] flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-[var(--ag-info-color)]" />
                  {t('generalExpensesTitle', { count: unifiedExpenseRows.length })}
                </h2>
                <p className="text-xs text-[var(--muted-foreground)]">
                  {!canSeeOwnerFinances
                    ? pickLocalized(lang, {
                        fr: 'Toutes les interventions sont listées. Vos montants sont visibles ; les montants du propriétaire sont masqués (•••• €).',
                        ru: 'Показаны все работы и расходы по авто. Ваши суммы видны полностью, суммы владельца скрыты (•••• €).',
                        hy: 'Ցուցադրվում են մեքենայի բոլոր աշխատանքները։ Ձեր գումարները տեսանելի են, սեփականատիրոջ գումարները թաքցված են (•••• €)։',
                        ka: 'ნაჩვენებია ავტომობილის ყველა ხარჯი. თქვენი თანხები ჩანს, მფლობელის თანხები დაფარულია (•••• €).',
                      })
                    : t('generalExpensesSubtitle')}
                </p>
              </div>

              <button
                type="button"
                data-testid="toggle-add-expense-btn"
                onClick={() => {
                  setExpenseError(null);
                  setShowAddExpense(!showAddExpense);
                }}
                className="px-4 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] shadow-sm transition flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>{t('newExpenseBtn')}</span>
              </button>
            </div>

            {/* Add Expense Form (manual amount entry, no auto-filled prices) */}
            {showAddExpense && (
              <form
                data-testid="vehicle-expense-form"
                onSubmit={handleCreateExpense}
                {...FORM_NO_AUTOFILL_PROPS}
                className="bg-[var(--card)] border border-[var(--primary)]/40 rounded-[var(--ag-card-radius)] p-[var(--ag-card-padding)] shadow-lg space-y-4 animate-in fade-in zoom-in-95 min-w-0 max-w-full overflow-hidden"
              >
                <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                  <h3 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-[var(--primary)]" />
                    {t('recordExpenseTitle')}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddExpense(false)}
                    className="text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  >
                    {t('closeForm')}
                  </button>
                </div>

                {/* Fields: Mobile (<768px) order Category -> Description (full width) -> Amount -> Date -> Receipt; Desktop (>=768px) unchanged */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 min-w-0">
                  {/* 1. Category */}
                  <div className="order-1 md:order-1 md:col-span-1 min-w-0">
                    <label htmlFor="new-expense-category-select" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                      {t('expenseCategoryLabel')}
                    </label>
                    <ThemedSelect
                      id="new-expense-category-select"
                      testId="new-expense-category-select"
                      ariaLabel={t('expenseCategoryLabel')}
                      value={expenseCategory}
                      onChange={(nextId) => {
                        setExpenseCategory(nextId);
                        setExpenseError(null);
                      }}
                      options={availableExpenseCategories.map((cat) => ({
                        value: cat.id,
                        label: pickLocalized(lang, {
                          fr: cat.labelFr,
                          ru: cat.labelRu,
                          hy: cat.labelHy || cat.labelRu || cat.labelFr,
                          ka: cat.labelKa || cat.labelRu || cat.labelFr,
                        }),
                      }))}
                      triggerClassName="w-full px-3.5 py-2 bg-[var(--background)] border border-[var(--border)] rounded-[var(--ag-button-radius)] text-base md:text-sm text-[var(--foreground)]"
                    />
                  </div>

                  {/* 3. Amount (Mobile: 3rd; Desktop >=768px: row 1 col 2) */}
                  <div className="order-3 md:order-2 md:col-span-1 min-w-0">
                    <label htmlFor="vehicle-expense-amount-input" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                      {t('expenseAmountLabel')}
                    </label>
                    <input
                      ref={expenseAmountInputRef}
                      id="vehicle-expense-amount-input"
                      data-testid="vehicle-expense-amount-input"
                      type="number"
                      inputMode="decimal"
                      required
                      min={0}
                      step="any"
                      {...getNoAutofillProps('vehicle-expense-amount', 'standard')}
                      value={expenseAmount}
                      onChange={(e) => setExpenseAmount(e.target.value === '' ? '' : Number(e.target.value))}
                      placeholder="0"
                      className="w-full min-w-0 max-w-full px-3.5 py-2 bg-[var(--background)] border border-[var(--border)] rounded-[var(--ag-button-radius)] text-base md:text-sm text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)] font-bold"
                    />
                  </div>

                  {/* 4. Date (Mobile: 4th; Desktop >=768px: row 1 col 3) */}
                  <div className="order-4 md:order-3 md:col-span-1 min-w-0">
                    <label htmlFor="vehicle-expense-date-input" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                      {t('expenseDateLabel')}
                    </label>
                    <input
                      id="vehicle-expense-date-input"
                      type="date"
                      required
                      {...getNoAutofillProps('vehicle-expense-date', 'sensitive')}
                      value={expenseDate}
                      onChange={(e) => setExpenseDate(e.target.value)}
                      className="w-full min-w-0 max-w-full px-3.5 py-2 bg-[var(--background)] border border-[var(--border)] rounded-[var(--ag-button-radius)] text-base md:text-sm text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>

                  {/* 2. Description (Mobile: 2nd full width; Desktop >=768px: row 2 full width) */}
                  <div className="order-2 md:order-4 md:col-span-3 min-w-0">
                    <label htmlFor="vehicle-expense-desc-input" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                      {t('expenseDescLabel')}
                    </label>
                    <input
                      id="vehicle-expense-desc-input"
                      data-testid="vehicle-expense-desc-input"
                      type="text"
                      required
                      {...getNoAutofillProps('vehicle-expense-desc', 'standard')}
                      value={expenseDesc}
                      onChange={(e) => setExpenseDesc(e.target.value)}
                      placeholder={t('expenseDescPlaceholder')}
                      className="w-full min-w-0 max-w-full px-3.5 py-2 bg-[var(--background)] border border-[var(--border)] rounded-[var(--ag-button-radius)] text-base md:text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>

                  {/* 5. Receipt Reference or attachment note */}
                  <div className="order-5 md:order-5 md:col-span-3 min-w-0">
                    <label htmlFor="vehicle-expense-receipt-input" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                      {t('expenseReceiptLabel')}
                    </label>
                    <input
                      id="vehicle-expense-receipt-input"
                      type="text"
                      {...getNoAutofillProps('vehicle-expense-receipt', 'sensitive')}
                      value={expenseReceipt}
                      onChange={(e) => setExpenseReceipt(e.target.value)}
                      placeholder={pickLocalized(lang, {
                        fr: 'ex. Facture N° 2026-89 Dekra...',
                        ru: 'напр. Счёт № 2026-89 Dekra...',
                        hy: 'օր.՝ Հաշիվ № 2026-89 Dekra...',
                        ka: 'მაგ. ინვოისი № 2026-89 Dekra...',
                      })}
                      className="w-full min-w-0 max-w-full px-3.5 py-2 bg-[var(--background)] border border-[var(--border)] rounded-[var(--ag-button-radius)] text-base md:text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                    />
                  </div>
                </div>

                {expenseError && (
                  <div
                    role="alert"
                    data-testid="vehicle-expense-error"
                    className="px-3.5 py-2.5 rounded-[var(--ag-button-radius)] bg-[var(--ag-expense-color)]/10 border border-[var(--ag-expense-color)]/35 text-xs text-[var(--ag-expense-color)] font-medium flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{expenseError}</span>
                  </div>
                )}

                {/* Submit Buttons */}
                <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setExpenseError(null);
                      setShowAddExpense(false);
                    }}
                    className="px-4 py-2 text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] rounded-[var(--ag-button-radius)] transition"
                  >
                    {t('cancelBtn')}
                  </button>
                  <button
                    type="submit"
                    disabled={isSavingExpense}
                    data-testid="save-expense-submit-btn"
                    className="px-5 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] hover:opacity-90 disabled:opacity-60 text-[var(--primary-foreground)] shadow transition flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t('saveExpenseBtn')}</span>
                  </button>
                </div>
              </form>
            )}

            {/* Unified List of All Vehicle Monetary Expenses */}
            {unifiedExpenseRows.length > 0 ? (
              <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table data-testid="unified-expenses-table" className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[var(--background)] border-b border-[var(--border)] text-[11px] font-bold text-[var(--muted-foreground)] uppercase tracking-wider">
                        <th className="py-3 px-4">{t('thCategory')}</th>
                        <th className="py-3 px-4">{t('thDescription')}</th>
                        <th className="py-3 px-4">{t('thDate')}</th>
                        <th className="py-3 px-4 text-right">{t('thAmount')}</th>
                        <th className="py-3 px-4 text-center">{t('thActions')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)] text-xs">
                      {unifiedExpenseRows.map((row) => {
                        const catLabel = resolveCategoryLabel(row);
                        const expenseRecord =
                          row.source === 'expense'
                            ? visibleExpenses.find((e) => e.id === row.id)
                            : undefined;
                        const receiptRef = expenseRecord?.receiptUrl;
                        const authorInfo =
                          !isEmployee && expenseRecord
                            ? resolveExpenseAuthorLabel(expenseRecord, lang)
                            : null;
                        const canViewAmount = canSessionViewExpenseRowAmount({
                          source: row.source,
                          expense: expenseRecord,
                          session: activeTeamSession,
                          canViewOwnerFinances: canSeeOwnerFinances,
                        });
                        const canDeleteRow =
                          canSeeOwnerFinances ||
                          Boolean(
                            expenseRecord &&
                              isExpenseCreatedByEmployee(expenseRecord, activeTeamSession)
                          );
                        return (
                          <tr
                            key={`${row.source}:${row.id}`}
                            data-testid={`expense-row-${row.id}`}
                            className="hover:bg-[var(--surface-muted)] transition"
                          >
                            <td className="py-3.5 px-4">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)]">
                                {catLabel}
                              </span>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-[var(--foreground)]">{row.title}</span>
                                {authorInfo && (
                                  <span
                                    data-testid={`expense-author-badge-${row.id}`}
                                    className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                                      authorInfo.role === 'employee'
                                        ? 'bg-[var(--ag-info-color)]/12 text-[var(--ag-info-color)] border-[var(--ag-info-color)]/30'
                                        : 'bg-[var(--surface-muted)] text-[var(--muted-foreground)] border-[var(--border)]'
                                    }`}
                                  >
                                    {authorInfo.label}
                                  </span>
                                )}
                              </div>
                              {receiptRef && (
                                <div className="text-[11px] text-[var(--muted-foreground)]">
                                  {pickLocalized(lang, { fr: 'Réf :', ru: 'Док.:', hy: 'Հղում՝', ka: 'რეფ.:' })} {receiptRef}
                                </div>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-[var(--secondary-foreground)] tabular-nums">{formatDate(row.date)}</td>
                            <td className="py-3.5 px-4 text-right font-mono font-bold text-sm text-[var(--foreground)] tabular-nums">
                              {canViewAmount ? (
                                canSeeOwnerFinances ? (
                                  <SensitiveAmount hidden={hideSensitivePrices}>
                                    {formatEuro(row.amount)}
                                  </SensitiveAmount>
                                ) : (
                                  <span data-testid={`expense-own-amount-${row.id}`}>
                                    {formatEuro(row.amount)}
                                  </span>
                                )
                              ) : (
                                <span
                                  data-testid={`expense-masked-amount-${row.id}`}
                                  className="text-[var(--muted-foreground)] select-none"
                                >
                                  •••• €
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-center">
                              {canDeleteRow && (
                                <button
                                  type="button"
                                  data-testid={`expense-delete-${row.id}`}
                                  onClick={() => {
                                    if (row.source === 'expense') {
                                      void deleteGeneralExpense(vehicle.id, row.id);
                                      if (isEmployee && activeTeamSession && !auth.currentUser) {
                                        recordEmployeePendingOp(activeTeamSession.ownerUid, {
                                          kind: 'expense_delete',
                                          id: row.id,
                                          vehicleId: vehicle.id,
                                          timestamp: new Date().toISOString(),
                                        });
                                      }
                                    } else {
                                      void updateRepairTask(vehicle.id, row.id, {
                                        partsCost: 0,
                                        laborCost: 0,
                                      });
                                    }
                                  }}
                                  className="p-1.5 text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] rounded-lg hover:bg-[var(--surface-muted)] transition"
                                  title={t('deleteTooltip')}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    {/* Aggregation summary (hidden for restricted employees) */}
                    {canSeeOwnerFinances && (
                      <tfoot>
                        <tr className="bg-[var(--surface-muted)] font-bold border-t border-[var(--border)] text-xs">
                          <td colSpan={3} className="py-3 px-4 text-[var(--secondary-foreground)]">
                            {t('totalCumulativeExpenses', { count: unifiedExpenseRows.length })}
                          </td>
                          <td
                            data-testid="unified-expenses-total"
                            className="py-3 px-4 text-right font-mono text-base text-[var(--foreground)] tabular-nums"
                          >
                            <SensitiveAmount hidden={hideSensitivePrices}>
                              {formatEuro(fin.totalExpenses)}
                            </SensitiveAmount>
                          </td>
                          <td></td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            ) : (
              <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[var(--ag-info-color)]/12 text-[var(--ag-info-color)] flex items-center justify-center mx-auto border border-[var(--ag-info-color)]/25">
                  <Receipt className="w-6 h-6" />
                </div>
                <h3 className="text-base font-bold text-[var(--foreground)]">{t('emptyExpensesTitle')}</h3>
                <p className="text-xs text-[var(--muted-foreground)] max-w-md mx-auto">
                  {t('emptyExpensesSubtitle')}
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddExpense(true)}
                  className="px-4 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition"
                >
                  {t('addFirstExpense')}
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB 4: VEHICLE DOCUMENTS VAULT & SALES PDF GENERATION */}
      {activeTab === 'documents' && (
        <div className="space-y-4">
          {/* Vehicle-Scoped Documents Vault */}
          <div
            data-testid="vehicle-documents-vault"
            className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-[var(--ag-card-padding)] shadow-sm space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[var(--foreground)] flex items-center gap-2">
                  <FolderOpen className="w-5 h-5 text-[var(--primary)]" />
                  <span>{t('carDocsSectionTitle')}</span>
                  <span className="text-xs font-extrabold px-2 py-0.5 rounded-lg bg-[var(--surface-muted)] text-[var(--primary)] border border-[var(--border)] tabular-nums">
                    {vehicleDocuments.length}
                  </span>
                </h2>
                <p className="text-xs text-[var(--muted-foreground)] mt-1">
                  {t('carDocsSectionSubtitle')}
                </p>
              </div>

              <button
                type="button"
                data-testid="vehicle-upload-doc-btn"
                onClick={() => openDocCreateModal()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm hover:opacity-95 transition whitespace-nowrap shrink-0"
              >
                <Upload className="w-4 h-4" />
                <span>{t('uploadDocForCarBtn')}</span>
              </button>
            </div>

            {/* Missing Documents Quick-Upload Bar for this Vehicle */}
            {vehicleMissingReminders.length > 0 && (
              <div
                data-testid="vehicle-missing-docs-strip"
                className="bg-[var(--warning)]/8 border border-[var(--warning)]/25 rounded-xl p-3 space-y-2"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--warning)]">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {t('carDocsMissingTitle')} ({vehicleMissingReminders.length})
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {vehicleMissingReminders.map((rem) => (
                    <button
                      key={rem.id}
                      type="button"
                      data-testid={`vehicle-missing-upload-${rem.category}`}
                      onClick={() => openDocCreateModal({ category: rem.category })}
                      title={pickLocalized(lang, {
                        fr: rem.reasonFr,
                        ru: rem.reasonRu,
                        hy: rem.reasonHy,
                        ka: rem.reasonKa,
                      })}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition hover:opacity-90 ${
                        rem.severity === 'high'
                          ? 'bg-[var(--ag-expense-color)]/10 text-[var(--ag-expense-color)] border-[var(--ag-expense-color)]/30'
                          : 'bg-[var(--warning)]/12 text-[var(--warning)] border-[var(--warning)]/30'
                      }`}
                    >
                      <Plus className="w-3 h-3" />
                      <span>{getDocumentCategoryLabel(rem.category, lang)}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Category Filter Chips */}
            {vehicleDocuments.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="vehicle-doc-filter-all"
                  onClick={() => setDocCategoryFilter('all')}
                  className={`px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold border transition ${
                    docCategoryFilter === 'all'
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                      : 'bg-[var(--surface-muted)] text-[var(--foreground)] border-[var(--border)] hover:border-[var(--primary)]/50'
                  }`}
                >
                  {t('docsAllCategories')} ({docCategoryCounts.all})
                </button>
                {DOCUMENT_CATEGORIES.filter((cat) => docCategoryCounts[cat.id] > 0).map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    data-testid={`vehicle-doc-filter-${cat.id}`}
                    onClick={() => setDocCategoryFilter(cat.id)}
                    className={`px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-semibold border transition ${
                      docCategoryFilter === cat.id
                        ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                        : 'bg-[var(--surface-muted)] text-[var(--foreground)] border-[var(--border)] hover:border-[var(--primary)]/50'
                    }`}
                  >
                    {getDocumentCategoryLabel(cat.id, lang)} ({docCategoryCounts[cat.id]})
                  </button>
                ))}
              </div>
            )}

            {/* Vehicle Document Cards Grid or Empty State */}
            {filteredVehicleDocuments.length > 0 ? (
              <div
                data-testid="vehicle-documents-grid"
                className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
              >
                {filteredVehicleDocuments.map((docItem) => (
                  <DocumentCard
                    key={docItem.id}
                    doc={docItem}
                    boundVehicle={vehicle}
                    showVehicleLink={false}
                    onPreview={(d) => setPreviewDoc(d)}
                    onDownload={handleDownloadDocument}
                    onEdit={openDocEditModal}
                    onDelete={handleDeleteDocument}
                  />
                ))}
              </div>
            ) : (
              <div
                data-testid="vehicle-documents-empty"
                className="bg-[var(--background)] border border-dashed border-[var(--border)] rounded-[var(--ag-card-radius)] p-8 text-center space-y-3"
              >
                <div className="w-12 h-12 rounded-2xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center mx-auto border border-[var(--primary)]/20">
                  <FileText className="w-6 h-6" />
                </div>
                <h3 className="text-sm sm:text-base font-bold text-[var(--foreground)]">
                  {t('carDocsEmptyTitle')}
                </h3>
                <p className="text-xs text-[var(--muted-foreground)] max-w-md mx-auto">
                  {t('carDocsEmptySubtitle')}
                </p>
                <button
                  type="button"
                  onClick={() => openDocCreateModal()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm hover:opacity-95 transition"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{t('uploadDocForCarBtn')}</span>
                </button>
              </div>
            )}
          </div>

          {/* Official Sales & Administrative PDF Generation */}
          <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-[var(--ag-card-padding)] shadow-sm space-y-4">
            <div>
              <h2 className="text-lg font-bold text-[var(--foreground)] flex items-center gap-2">
                <FileText className="w-5 h-5 text-[var(--primary)]" />
                {t('officialDocumentsTitle')}
              </h2>
              <p className="text-xs text-[var(--muted-foreground)] mt-1">
                {t('officialDocumentsSubtitle')}
              </p>
            </div>

            {/* Document Cards Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Doc 1: Facture de Vente Véhicule d'Occasion */}
              <div className="bg-[var(--surface-muted)] border border-[var(--border)] hover:border-[var(--primary)] rounded-[var(--ag-card-radius)] p-4 flex flex-col justify-between space-y-4 shadow-sm transition">
                <div className="space-y-2">
                  <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/12 text-[var(--primary)] flex items-center justify-center border border-[var(--primary)]/25">
                    <FileText className="w-5 h-5" />
                  </div>
                  <h3 className="font-bold text-[var(--foreground)] text-sm">
                    {t('docInvoiceTitle')}
                  </h3>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    {t('docInvoiceDesc')}
                  </p>
                </div>
                <button
                  onClick={() => generateSalesInvoicePDF(vehicle, garageSettings)}
                  className="w-full py-2.5 px-4 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] transition flex items-center justify-center gap-2 shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  <span>{t('downloadInvoiceBtn')}</span>
                </button>
              </div>

              {/* Doc 2: Certificat de Cession Cerfa 15776*02 */}
              {featureFlags.cerfaGenerator && (
                <div className="bg-[var(--surface-muted)] border border-[var(--border)] hover:border-[var(--ag-info-color)]/50 rounded-[var(--ag-card-radius)] p-4 flex flex-col justify-between space-y-4 shadow-sm transition">
                  <div className="space-y-2">
                    <div className="w-10 h-10 rounded-xl bg-[var(--ag-info-color)]/12 text-[var(--ag-info-color)] flex items-center justify-center border border-[var(--ag-info-color)]/25">
                      <FileCheck className="w-5 h-5" />
                    </div>
                    <h3 className="font-bold text-[var(--foreground)] text-sm">
                      {t('docCerfaTitle')}
                    </h3>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      {t('docCerfaDesc')}
                    </p>
                  </div>
                  <button
                    onClick={() => setShowCerfaWizard(true)}
                    className="w-full py-2.5 px-4 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition flex items-center justify-center gap-2 shadow-sm"
                  >
                    <FileCheck className="w-4 h-4" />
                    <span>{t('downloadCerfaBtn')}</span>
                  </button>
                </div>
              )}

              {/* Doc 3: Fiche Bilan Financier P&L Détaillé (Hidden for restricted employees) */}
              {featureFlags.pnlCalculator && canSeeOwnerFinances && (
                <div className="bg-[var(--surface-muted)] border border-[var(--border)] hover:border-[var(--success)]/50 rounded-[var(--ag-card-radius)] p-4 flex flex-col justify-between space-y-4 shadow-sm transition">
                  <div className="space-y-2">
                    <div className="w-10 h-10 rounded-xl bg-[var(--success)]/12 text-[var(--success)] flex items-center justify-center border border-[var(--success)]/25">
                      <TrendingUp className="w-5 h-5" />
                    </div>
                    <h3 className="font-bold text-[var(--foreground)] text-sm">
                      {t('docPnlTitle')}
                    </h3>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      {t('docPnlDesc')}
                    </p>
                  </div>
                  <button
                    onClick={() => generateVehicleFinancialReportPDF(vehicle, repairs, expenses, garageSettings)}
                    className="w-full py-2.5 px-4 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition flex items-center justify-center gap-2 shadow-sm cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>{t('downloadPnlBtn')}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Buyer information recap & modify button */}
            <div className="pt-4 border-t border-[var(--border)]">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="text-sm font-bold text-[var(--foreground)]">
                  {t('registeredBuyerCoords')}
                </h3>
                <div className="flex items-center gap-3">
                  {isSold && canEditAndSell && (
                    <button
                      type="button"
                      data-testid="vehicle-documents-cancel-sale-btn"
                      onClick={handleCancelSaleClick}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-[var(--ag-expense-color)]/10 hover:bg-[var(--ag-expense-color)]/20 text-[var(--ag-expense-color)] border border-[var(--ag-expense-color)]/35 transition"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{cancelSaleBtnLabel}</span>
                    </button>
                  )}
                  {canEditAndSell && (
                    <button
                      type="button"
                      onClick={() => onOpenSellModal(vehicle)}
                      className="text-xs font-bold text-[var(--primary)]"
                    >
                      {vehicle.buyerInfo ? t('editBuyerCoords') : t('fillBuyerCoords')}
                    </button>
                  )}
                </div>
              </div>

              {vehicle.buyerInfo ? (
                <div className="bg-[var(--background)] p-4 rounded-2xl border border-[var(--border)] text-xs grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div>
                    <span className="text-[var(--muted-foreground)] block">{t('buyer')}</span>
                    <span className="text-[var(--foreground)] font-bold block">{vehicle.buyerInfo.fullName}</span>
                    <span
                      data-testid="buyer-recap-seller-regime"
                      className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold border ${
                        isParticulier
                          ? 'bg-[var(--success)]/12 text-[var(--success)] border-[var(--success)]/30'
                          : 'bg-[var(--warning)]/12 text-[var(--warning)] border-[var(--warning)]/30'
                      }`}
                    >
                      {isParticulier
                        ? 'Particulier (0 €)'
                        : getLegalStatusShortLabel(
                            vehicle.buyerInfo?.taxSnapshot?.legalStatus ||
                              dealEffectiveSettings.legalStatus,
                            saleReport?.taxRegime || dealEffectiveSettings.taxRegime
                          )}
                    </span>
                  </div>
                  {(!vehicle.buyerInfo.isCompany && (vehicle.buyerInfo.sex || vehicle.buyerInfo.birthDate)) ? (
                    <div>
                      <span className="text-[var(--muted-foreground)] block">Cerfa 15776</span>
                      <span className="text-[var(--secondary-foreground)] block">
                        {[
                          vehicle.buyerInfo.sex ? `Sexe: ${vehicle.buyerInfo.sex}` : '',
                          vehicle.buyerInfo.birthDate ? `Né(e): ${formatDate(vehicle.buyerInfo.birthDate)}` : '',
                          vehicle.buyerInfo.birthPlace || '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                  ) : (
                    <div>
                      <span className="text-[var(--muted-foreground)] block">{t('phone')} & {t('email')}</span>
                      <span className="text-[var(--secondary-foreground)] block">{vehicle.buyerInfo.phone?.trim() || '—'}</span>
                      {vehicle.buyerInfo.email?.trim() && (
                        <span className="text-[var(--muted-foreground)] block truncate">{vehicle.buyerInfo.email}</span>
                      )}
                    </div>
                  )}
                  <div>
                    <span className="text-[var(--muted-foreground)] block">{t('billingAddress')}</span>
                    <span className="text-[var(--secondary-foreground)] block">{vehicle.buyerInfo.address}</span>
                  </div>
                  <div>
                    <span className="text-[var(--muted-foreground)] block">{t('netSalePrice')}</span>
                    <span className="text-[var(--success)] font-extrabold text-sm block tabular-nums">
                      {formatEuro(vehicle.buyerInfo.salePrice)}
                    </span>
                    <span className="text-[var(--muted-foreground)] text-[10px] tabular-nums">le {formatDate(vehicle.buyerInfo.saleDate)}</span>
                  </div>
                </div>
              ) : (
                <div className="text-xs text-[var(--muted-foreground)] italic">
                  {t('noBuyerYet')}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Vehicle Document Upload / Edit Modal */}
      <DocumentUploadModal
        isOpen={isDocModalOpen}
        onClose={() => setIsDocModalOpen(false)}
        editingDoc={editingDoc}
        preset={docUploadPreset}
        vehicles={modalVehicles}
        uniqueClients={uniqueClients}
        userId={userId}
        userEmail={userEmail}
        activeGarageId={activeGarageId}
      />

      {/* Vehicle Document Preview Modal */}
      <DocumentPreviewModal
        doc={previewDoc}
        historyEvents={documentHistory}
        onClose={() => setPreviewDoc(null)}
        onDownload={handleDownloadDocument}
      />

      {/* Cerfa 15776*02 Multi-Step Wizard */}
      <Cerfa15776Modal
        isOpen={showCerfaWizard}
        onClose={() => setShowCerfaWizard(false)}
        vehicle={vehicle}
        userId={userId}
        activeGarageId={activeGarageId}
        onValidationToast={onValidationToast}
      />

      {/* Fullscreen Vehicle Photo Lightbox */}
      {isPhotoLightboxOpen && (vehicle.photos?.length || 0) > 0 && (() => {
        const lightboxPhotos = vehicle.photos || [];
        const safeIdx = activePhotoIndex < lightboxPhotos.length ? activePhotoIndex : 0;
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${vehicle.make} ${vehicle.model}`}
            data-testid="vehicle-photo-lightbox"
            onClick={() => setIsPhotoLightboxOpen(false)}
            className="fixed inset-0 z-[120] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <div className="absolute top-4 right-4 flex items-center gap-2">
              {canEditAndSell && (
                <button
                  type="button"
                  disabled={isDeletingPhoto}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPendingDeletePhotoIndex(safeIdx);
                  }}
                  aria-label={pickLocalized(lang, {
                    fr: 'Supprimer la photo',
                    ru: 'Удалить фото',
                    hy: 'Հեռացնել լուսանկարը',
                    ka: 'ფოტოს წაშლა',
                  })}
                  className="p-2 rounded-full bg-white/10 hover:bg-red-600/90 text-white transition cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setPendingDeletePhotoIndex(null);
                  setIsPhotoLightboxOpen(false);
                }}
                aria-label={pickLocalized(lang, {
                  fr: 'Fermer',
                  ru: 'Закрыть',
                  hy: 'Փակել',
                  ka: 'დახურვა',
                })}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {lightboxPhotos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPendingDeletePhotoIndex(null);
                    setActivePhotoIndex((prev) => (prev - 1 + lightboxPhotos.length) % lightboxPhotos.length);
                  }}
                  aria-label={pickLocalized(lang, {
                    fr: 'Photo précédente',
                    ru: 'Предыдущее фото',
                    hy: 'Նախորդ լուսանկարը',
                    ka: 'წინა ფოტო',
                  })}
                  className="absolute left-4 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPendingDeletePhotoIndex(null);
                    setActivePhotoIndex((prev) => (prev + 1) % lightboxPhotos.length);
                  }}
                  aria-label={pickLocalized(lang, {
                    fr: 'Photo suivante',
                    ru: 'Следующее фото',
                    hy: 'Հաջորդ լուսանկարը',
                    ka: 'შემდეგი ფოტო',
                  })}
                  className="absolute right-4 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}

            <img
              src={lightboxPhotos[safeIdx]}
              alt={`${vehicle.make} ${vehicle.model} ${safeIdx + 1}`}
              referrerPolicy="no-referrer"
              onClick={(e) => e.stopPropagation()}
              className="max-w-full max-h-[85vh] object-contain rounded-lg shadow-2xl"
            />

            {canEditAndSell && pendingDeletePhotoIndex === safeIdx ? (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-2.5 px-4 py-2 rounded-full bg-black/85 border border-white/20 text-white text-xs shadow-xl"
              >
                <span className="font-medium">
                  {pickLocalized(lang, {
                    fr: 'Supprimer cette photo ?',
                    ru: 'Удалить это фото?',
                    hy: 'Հեռացնե՞լ այս լուսանկարը։',
                    ka: 'წავშალოთ ეს ფოტო?',
                  })}
                </span>
                <button
                  type="button"
                  disabled={isDeletingPhoto}
                  onClick={() => void handleDeleteVehiclePhoto(safeIdx)}
                  className="px-3 py-1 rounded-full bg-red-600 hover:bg-red-700 font-bold text-white transition flex items-center gap-1 disabled:opacity-60 cursor-pointer"
                >
                  {isDeletingPhoto && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>
                    {pickLocalized(lang, {
                      fr: 'Supprimer',
                      ru: 'Удалить',
                      hy: 'Հեռացնել',
                      ka: 'წაშლა',
                    })}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isDeletingPhoto}
                  onClick={() => setPendingDeletePhotoIndex(null)}
                  className="px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 font-semibold text-white transition cursor-pointer"
                >
                  {pickLocalized(lang, {
                    fr: 'Annuler',
                    ru: 'Отмена',
                    hy: 'Չեղարկել',
                    ka: 'გაუქმება',
                  })}
                </button>
              </div>
            ) : lightboxPhotos.length > 1 ? (
              <div className="absolute bottom-5 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/70 text-xs font-semibold text-white tabular-nums border border-white/15">
                {safeIdx + 1} / {lightboxPhotos.length}
              </div>
            ) : null}
          </div>
        );
      })()}
    </div>
  );
};
