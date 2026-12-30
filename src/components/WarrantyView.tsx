import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Building2,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileCheck2,
  History,
  Loader2,
  Maximize2,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  User,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ActiveTeamSession,
  GarageSettings,
  GarageWorkspace,
  Vehicle,
  WarrantyRecord,
  WarrantySourceMode,
} from '../types/garage';
import { auth } from '../services/firebase';
import { isEmployeeSession } from '../utils/teamAccess';
import { emitTeamActionNotification, recordEmployeePendingOp } from '../services/teamService';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import { ThemedSelect, ThemedSelectOption } from './ThemedSelect';
import { LocaleDateInput } from './LocaleDateInput';
import { WarrantyPrintSheet, WarrantyPrintSheetData } from './WarrantyPrintSheet';
import {
  buildWarrantyDraftFromVehicle,
  buildWarrantyPrintHtml,
  computeWarrantyEndDate,
  createEmptyWarrantyDraft,
  DEFAULT_WARRANTY_CONDITIONS_FR,
  formatWarrantyFrDate,
  generateNextWarrantyNumber,
  generateWarrantyPDF,
  getWarrantyComponentLabel,
  resolveWarrantySellerDetails,
  sanitizeWarrantyDocNumber,
  WARRANTY_COVERED_COMPONENTS,
  WARRANTY_DURATION_OPTIONS,
  WarrantyFormDraft,
  warrantyRecordToDraft,
  WarrantySellerDetails,
} from '../utils/warranty';
import { fetchGarageSettingsFromCloud, getGarageSettings } from '../services/garageService';
import { deleteWarrantyRecord, saveWarrantyRecord } from '../services/warrantyService';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';
import { FORM_NO_AUTOFILL_PROPS } from '../utils/formAutofillUtils';

interface WarrantyViewProps {
  warranties: WarrantyRecord[];
  vehicles: Vehicle[];
  garageSettings: GarageSettings;
  garages?: GarageWorkspace[];
  userId: string;
  activeGarageId?: string | null;
  activeTeamSession?: ActiveTeamSession | null;
  prefillVehicle?: Vehicle | null;
  prefillNonce?: number;
  onConsumePrefill?: () => void;
  onToast?: (message: string) => void;
}

export const WarrantyView: React.FC<WarrantyViewProps> = ({
  warranties,
  vehicles,
  garageSettings,
  garages = [],
  userId,
  activeGarageId = null,
  activeTeamSession = null,
  prefillVehicle = null,
  prefillNonce = 0,
  onConsumePrefill,
  onToast,
}) => {
  const { lang } = useI18n();
  const L = (fr: string, ru: string, hy?: string, ka?: string) =>
    pickLocalized(lang, { fr, ru, hy: hy || fr, ka: ka || fr });

  const [activeTab, setActiveTab] = useState<'editor' | 'history'>('editor');
  const [draft, setDraft] = useState<WarrantyFormDraft>(() =>
    prefillVehicle
      ? buildWarrantyDraftFromVehicle(prefillVehicle, warranties)
      : createEmptyWarrantyDraft(warranties, vehicles.length > 0 ? 'from_vehicle' : 'manual')
  );
  const [customComponentInput, setCustomComponentInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [historySearch, setHistorySearch] = useState('');
  const [printTarget, setPrintTarget] = useState<{
    data: WarrantyPrintSheetData;
    seller: WarrantySellerDetails;
  } | null>(null);
  const [printFallbackNotice, setPrintFallbackNotice] = useState<{
    kind: 'opened' | 'blocked';
    htmlUrl: string;
    message: string;
  } | null>(null);

  // Track buyer fields manually edited by the user so vehicle selection never overwrites them
  const manualBuyerFieldsRef = useRef<Set<'buyerName' | 'buyerPhone' | 'buyerEmail' | 'buyerAddress'>>(
    new Set()
  );

  // Live A4 preview scaling state & observers
  const previewSectionRef = useRef<HTMLDivElement | null>(null);
  const previewViewportRef = useRef<HTMLDivElement | null>(null);
  const previewSheetMeasureRef = useRef<HTMLDivElement | null>(null);
  const [previewFitScale, setPreviewFitScale] = useState<number>(1);
  const [previewSheetHeight, setPreviewSheetHeight] = useState<number>(1123);
  const [previewZoomMode, setPreviewZoomMode] = useState<'fit' | 'custom'>('fit');
  const [previewCustomZoom, setPreviewCustomZoom] = useState<number>(1);
  const effectivePreviewScale = previewZoomMode === 'fit' ? previewFitScale : previewCustomZoom;

  // Apply prefill when navigated from VehicleDetail "Гарантия" button
  useEffect(() => {
    if (!prefillVehicle || !prefillNonce) return;
    manualBuyerFieldsRef.current.clear();
    setDraft(buildWarrantyDraftFromVehicle(prefillVehicle, warranties));
    setActiveTab('editor');
    setPrintFallbackNotice(null);
    onConsumePrefill?.();
  }, [prefillVehicle, prefillNonce, warranties, onConsumePrefill]);

  // Keep sequential numeric docNumber updated when creating a brand new unsaved draft and warranties load
  useEffect(() => {
    if (draft.id) return;
    setDraft((prev) => {
      if (prev.id) return prev;
      const suggested = generateNextWarrantyNumber(warranties, prev.startDate);
      if (prev.docNumber === suggested) return prev;
      if (!prev.docNumber || /^\d{4}0001$/.test(prev.docNumber)) {
        return { ...prev, docNumber: suggested };
      }
      return prev;
    });
  }, [warranties, draft.id]);

  const buildLocalSettingsMap = useCallback((): Record<string, GarageSettings> => {
    const map: Record<string, GarageSettings> = {};
    const ids = new Set<string>();
    if (activeGarageId) ids.add(activeGarageId);
    if (garageSettings?.garageId) ids.add(garageSettings.garageId);
    ids.add(DEFAULT_GARAGE_ID);
    for (const g of garages) {
      if (g?.id) ids.add(g.id);
    }
    for (const v of vehicles) {
      if (v?.garageId) ids.add(v.garageId);
    }
    for (const w of warranties) {
      if (w?.garageId) ids.add(w.garageId);
    }
    ids.forEach((id) => {
      map[id] = getGarageSettings(id);
    });
    if (garageSettings?.garageId) {
      map[garageSettings.garageId] = garageSettings;
    }
    return map;
  }, [activeGarageId, garageSettings, garages, vehicles, warranties]);

  const [settingsByGarageId, setSettingsByGarageId] = useState<Record<string, GarageSettings>>(
    () => buildLocalSettingsMap()
  );
  const fetchedCloudGaragesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setSettingsByGarageId((prev) => ({
      ...prev,
      ...buildLocalSettingsMap(),
    }));
  }, [buildLocalSettingsMap]);

  useEffect(() => {
    const onSettingsUpdated = () => {
      setSettingsByGarageId((prev) => ({
        ...prev,
        ...buildLocalSettingsMap(),
      }));
    };
    window.addEventListener('autogarage_settings_updated', onSettingsUpdated);
    return () => window.removeEventListener('autogarage_settings_updated', onSettingsUpdated);
  }, [buildLocalSettingsMap]);

  useEffect(() => {
    fetchedCloudGaragesRef.current.clear();
  }, [userId]);

  const ensureGarageSettingsLoaded = useCallback(
    async (garageId: string) => {
      const cleanId = garageId?.trim();
      if (!cleanId) return;
      const local = getGarageSettings(cleanId);
      setSettingsByGarageId((prev) => ({ ...prev, [cleanId]: local }));

      if (!auth.currentUser || !userId || fetchedCloudGaragesRef.current.has(cleanId)) {
        return;
      }
      fetchedCloudGaragesRef.current.add(cleanId);
      try {
        const cloud = await fetchGarageSettingsFromCloud(userId, cleanId);
        setSettingsByGarageId((prev) => ({ ...prev, [cleanId]: cloud }));
      } catch {
        fetchedCloudGaragesRef.current.delete(cleanId);
      }
    },
    [userId]
  );

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === draft.vehicleId) || null,
    [vehicles, draft.vehicleId]
  );

  useEffect(() => {
    if (selectedVehicle?.garageId) {
      void ensureGarageSettingsLoaded(selectedVehicle.garageId);
    }
  }, [selectedVehicle?.garageId, ensureGarageSettingsLoaded]);

  const resolveSellerForContext = useCallback(
    (vehicle: Vehicle | null | undefined, garageId?: string | null): WarrantySellerDetails =>
      resolveWarrantySellerDetails(garageSettings, {
        activeGarageId,
        garageId: garageId || vehicle?.garageId || activeGarageId,
        vehicle,
        garages,
        settingsByGarageId,
      }),
    [garageSettings, activeGarageId, garages, settingsByGarageId]
  );

  const sellerDetails = useMemo(
    () => resolveSellerForContext(selectedVehicle, selectedVehicle?.garageId || activeGarageId),
    [resolveSellerForContext, selectedVehicle, activeGarageId]
  );

  useEffect(() => {
    if (activeTab !== 'editor') return;
    const viewport = previewViewportRef.current;
    if (!viewport || typeof ResizeObserver === 'undefined') return;
    const updateScale = () => {
      const styles = window.getComputedStyle(viewport);
      const padX =
        (parseFloat(styles.paddingLeft) || 0) + (parseFloat(styles.paddingRight) || 0);
      const available = viewport.clientWidth - padX - 8;
      if (available <= 0) return;
      const nextFit = Math.min(1, Math.max(0.38, available / 794));
      setPreviewFitScale(nextFit);
    };
    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(viewport);
    return () => ro.disconnect();
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'editor') return;
    const sheetEl = previewSheetMeasureRef.current;
    if (!sheetEl || typeof ResizeObserver === 'undefined') return;
    const updateHeight = () => {
      if (sheetEl.offsetHeight > 0) {
        setPreviewSheetHeight(sheetEl.offsetHeight);
      }
    };
    updateHeight();
    const ro = new ResizeObserver(updateHeight);
    ro.observe(sheetEl);
    return () => ro.disconnect();
  }, [activeTab, draft, sellerDetails]);

  const vehicleSelectOptions: ThemedSelectOption<string>[] = useMemo(() => {
    const sorted = [...vehicles].sort((a, b) =>
      (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '')
    );
    return [
      {
        value: '',
        label: L(
          '— Choisir un véhicule —',
          '— Выбрать автомобиль из списка —',
          '— Ընտրել մեքենա —',
          '— აირჩიეთ ავტომობილი —'
        ),
      },
      ...sorted.map((v) => {
        const title = `${v.make} ${v.model}`.trim();
        const plate = v.registrationNumber ? ` · ${v.registrationNumber}` : '';
        const statusTag =
          v.status === 'sold'
            ? ` (${L('Vendu', 'Продан', 'Վաճառված', 'გაყიդული')})`
            : '';
        return {
          value: v.id,
          label: `${title}${plate}${statusTag}`,
        };
      }),
    ];
  }, [vehicles, lang]);

  const previewData: WarrantyPrintSheetData = useMemo(
    () => ({
      docNumber: draft.docNumber,
      vehiclePlate: draft.vehiclePlate,
      vehicleMake: draft.vehicleMake,
      vehicleModel: draft.vehicleModel,
      vehicleMileage: draft.vehicleMileage,
      vehicleVin: draft.vehicleVin,
      buyerName: draft.buyerName,
      buyerPhone: draft.buyerPhone,
      buyerAddress: draft.buyerAddress,
      buyerEmail: draft.buyerEmail,
      startDate: draft.startDate,
      durationMonths: draft.durationMonths,
      endDate: draft.endDate,
      mileageLimitKm: draft.mileageLimitKm,
      coveredComponents: draft.coveredComponents,
      conditionsText: draft.conditionsText,
    }),
    [draft]
  );

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return warranties;
    return warranties.filter((item) => {
      return (
        item.docNumber.toLowerCase().includes(q) ||
        (item.vehiclePlate || '').toLowerCase().includes(q) ||
        item.vehicleMake.toLowerCase().includes(q) ||
        item.vehicleModel.toLowerCase().includes(q) ||
        (item.vehicleVin || '').toLowerCase().includes(q) ||
        item.buyerName.toLowerCase().includes(q)
      );
    });
  }, [warranties, historySearch]);

  const handleSwitchSourceMode = (mode: WarrantySourceMode) => {
    if (mode === draft.sourceMode) return;
    if (mode === 'manual') {
      setDraft((prev) => ({
        ...prev,
        sourceMode: 'manual',
        vehicleId: '',
      }));
    } else {
      setDraft((prev) => ({
        ...prev,
        sourceMode: 'from_vehicle',
      }));
    }
  };

  const handleBuyerFieldChange = (
    field: 'buyerName' | 'buyerPhone' | 'buyerEmail' | 'buyerAddress',
    value: string
  ) => {
    if (value.trim() !== '') {
      manualBuyerFieldsRef.current.add(field);
    } else {
      manualBuyerFieldsRef.current.delete(field);
    }
    setDraft((prev) => ({ ...prev, [field]: value }));
  };

  const handleSelectVehicleFromList = (vehicleId: string) => {
    if (!vehicleId) {
      setDraft((prev) => ({ ...prev, vehicleId: '' }));
      return;
    }
    const found = vehicles.find((v) => v.id === vehicleId);
    if (!found) return;
    setDraft((prev) => {
      const next = buildWarrantyDraftFromVehicle(found, warranties, {
        id: prev.id,
        docNumber: prev.docNumber,
        durationMonths: prev.durationMonths,
        mileageLimitKm: prev.mileageLimitKm,
        coveredComponents: prev.coveredComponents,
        conditionsText: prev.conditionsText,
      });
      const manual = manualBuyerFieldsRef.current;
      return {
        ...next,
        buyerName: manual.has('buyerName') && prev.buyerName.trim() !== '' ? prev.buyerName : next.buyerName,
        buyerPhone: manual.has('buyerPhone') && prev.buyerPhone.trim() !== '' ? prev.buyerPhone : next.buyerPhone,
        buyerEmail: manual.has('buyerEmail') && prev.buyerEmail.trim() !== '' ? prev.buyerEmail : next.buyerEmail,
        buyerAddress: manual.has('buyerAddress') && prev.buyerAddress.trim() !== '' ? prev.buyerAddress : next.buyerAddress,
      };
    });
  };

  const handleStartDateChange = (nextStartDate: string) => {
    setDraft((prev) => ({
      ...prev,
      startDate: nextStartDate,
      endDate: nextStartDate
        ? computeWarrantyEndDate(nextStartDate, prev.durationMonths)
        : prev.endDate,
    }));
  };

  const handleSelectDuration = (months: number) => {
    setDraft((prev) => ({
      ...prev,
      durationMonths: months,
      endDate: prev.startDate ? computeWarrantyEndDate(prev.startDate, months) : prev.endDate,
    }));
  };

  const handleToggleComponent = (componentId: string) => {
    setDraft((prev) => {
      const exists = prev.coveredComponents.includes(componentId);
      return {
        ...prev,
        coveredComponents: exists
          ? prev.coveredComponents.filter((c) => c !== componentId)
          : [...prev.coveredComponents, componentId],
      };
    });
  };

  const handleAddCustomComponent = () => {
    const trimmed = customComponentInput.trim();
    if (!trimmed) return;
    setDraft((prev) => {
      if (prev.coveredComponents.includes(trimmed)) return prev;
      return {
        ...prev,
        coveredComponents: [...prev.coveredComponents, trimmed.slice(0, 80)],
      };
    });
    setCustomComponentInput('');
  };

  const customSelectedComponents = useMemo(() => {
    const standardIds = new Set<string>(WARRANTY_COVERED_COMPONENTS.map((c) => c.id));
    return draft.coveredComponents.filter((c) => !standardIds.has(c));
  }, [draft.coveredComponents]);

  const handleNewWarranty = () => {
    manualBuyerFieldsRef.current.clear();
    setDraft(
      createEmptyWarrantyDraft(warranties, vehicles.length > 0 ? 'from_vehicle' : 'manual')
    );
    setActiveTab('editor');
    setPrintFallbackNotice(null);
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanNum = sanitizeWarrantyDocNumber(draft.docNumber);
    if (!cleanNum) {
      onToast?.(
        L(
          'Veuillez saisir un numéro de document numérique.',
          'Укажите цифровой номер гарантийного документа.',
          'Մուտքագրեք թվային փաստաթղթի համարը։',
          'შეიყვანეთ დოკუმენტის ციფრული ნომერი.'
        )
      );
      return;
    }
    if (!draft.vehicleMake.trim() || !draft.vehicleModel.trim()) {
      onToast?.(
        L(
          'Veuillez renseigner la marque et le modèle du véhicule.',
          'Укажите марку и модель автомобиля.',
          'Լրացրեք մեքենայի մակնիշը և մոդելը։',
          'მიუთითეთ ავტომობილის მარკა და მოდელი.'
        )
      );
      return;
    }
    if (!draft.buyerName.trim()) {
      onToast?.(
        L(
          'Veuillez renseigner le nom ou la société de l’acheteur.',
          'Укажите имя или компанию покупателя.',
          'Լրացրեք գնորդի անունը կամ ընկերությունը։',
          'მიუთითეთ მყიდველის სახელი ან კომპანია.'
        )
      );
      return;
    }
    if (!draft.startDate || !draft.endDate) {
      onToast?.(
        L(
          'Veuillez renseigner les dates de début et de fin.',
          'Укажите дату начала и дату окончания гарантии.',
          'Լրացրեք սկզբի և ավարտի ամսաթվերը։',
          'მიუთითეთ დაწყების და დასრულების თარიღები.'
        )
      );
      return;
    }

    const wasNewWarranty = !draft.id;
    const existingWarranty = draft.id ? warranties.find((w) => w.id === draft.id) : undefined;
    const employeeSession = isEmployeeSession(activeTeamSession) ? activeTeamSession : null;
    setIsSaving(true);
    try {
      const saved = await saveWarrantyRecord({
        id: draft.id,
        userId,
        garageId: activeGarageId || DEFAULT_GARAGE_ID,
        sourceMode: draft.sourceMode,
        docNumber: cleanNum,
        vehicleId: draft.vehicleId || undefined,
        vehiclePlate: draft.vehiclePlate,
        vehicleMake: draft.vehicleMake,
        vehicleModel: draft.vehicleModel,
        vehicleMileage:
          draft.vehicleMileage.trim() !== '' ? Number(draft.vehicleMileage) : undefined,
        vehicleVin: draft.vehicleVin,
        buyerName: draft.buyerName,
        buyerPhone: draft.buyerPhone,
        buyerAddress: draft.buyerAddress,
        buyerEmail: draft.buyerEmail,
        startDate: draft.startDate,
        durationMonths: draft.durationMonths,
        endDate: draft.endDate,
        mileageLimitKm: Math.max(0, Number(draft.mileageLimitKm) || 0),
        coveredComponents: draft.coveredComponents,
        conditionsText: draft.conditionsText,
        createdAt: existingWarranty?.createdAt,
        createdByRole: existingWarranty?.createdByRole ?? (employeeSession ? 'employee' : 'owner'),
        createdByUserId:
          existingWarranty?.createdByUserId ?? (employeeSession ? employeeSession.memberId : userId),
        createdByName: existingWarranty?.createdByName ?? employeeSession?.employeeName,
        createdByEmail: existingWarranty?.createdByEmail ?? employeeSession?.employeeEmail,
      });
      if (isEmployeeSession(activeTeamSession)) {
        if (!auth.currentUser) {
          recordEmployeePendingOp(activeTeamSession.ownerUid, {
            kind: 'warranty_upsert',
            id: saved.id,
            payload: saved,
            timestamp: saved.updatedAt,
          });
        }
        if (wasNewWarranty) {
          void emitTeamActionNotification({
            session: activeTeamSession,
            actionType: 'warranty_created',
            garageId: saved.garageId,
            warrantyId: saved.id,
            docNumber: saved.docNumber,
            vehicleId: saved.vehicleId,
            vehicleLabel: [saved.vehicleMake, saved.vehicleModel, saved.vehiclePlate].filter(Boolean).join(' '),
            details: saved.buyerName,
          });
        }
      }
      setDraft(warrantyRecordToDraft(saved));
      onToast?.(
        L(
          `Garantie N° ${saved.docNumber} enregistrée.`,
          `Гарантия № ${saved.docNumber} сохранена в базу.`,
          `Երաշխիք N° ${saved.docNumber}-ը պահպանվեց։`,
          `გარანტია № ${saved.docNumber} შენახულია.`
        )
      );
    } catch (err) {
      console.error('Error saving warranty:', err);
      onToast?.(
        L(
          'Erreur lors de l’enregistrement de la garantie.',
          'Ошибка при сохранении гарантии.',
          'Սխալ՝ երաշխիքը պահպանելիս։',
          'შეცდომა გარანტიის შენახვისას.'
        )
      );
    } finally {
      setIsSaving(false);
    }
  };

  const triggerCleanPrint = (
    data: WarrantyPrintSheetData,
    resolvedSeller?: WarrantySellerDetails
  ) => {
    const targetSeller = resolvedSeller || sellerDetails;
    setPrintFallbackNotice(null);
    setPrintTarget({ data, seller: targetSeller });

    window.setTimeout(() => {
      let beforePrintTriggered = false;
      const onBeforePrint = () => {
        beforePrintTriggered = true;
      };
      window.addEventListener('beforeprint', onBeforePrint, { once: true });

      let insideIframe = false;
      try {
        insideIframe = window.self !== window.top;
      } catch {
        insideIframe = true;
      }

      const t0 = Date.now();
      try {
        window.print();
      } catch {
        beforePrintTriggered = false;
      }
      window.removeEventListener('beforeprint', onBeforePrint);
      const elapsedMs = Date.now() - t0;

      if (!beforePrintTriggered || (insideIframe && elapsedMs < 35)) {
        const printableHtml = buildWarrantyPrintHtml(data, garageSettings, {
          autoPrint: true,
          sellerDetails: targetSeller,
        });
        const htmlBlob = new Blob([printableHtml], { type: 'text/html;charset=utf-8' });
        const htmlUrl = URL.createObjectURL(htmlBlob);

        let openedTab = false;
        try {
          const printWin = window.open('', '_blank');
          if (printWin && !printWin.closed) {
            printWin.document.open();
            printWin.document.write(printableHtml);
            printWin.document.close();
            openedTab = true;
          }
        } catch {
          openedTab = false;
        }

        if (openedTab) {
          setPrintFallbackNotice({
            kind: 'opened',
            htmlUrl,
            message: L(
              'L’impression directe depuis l’aperçu est bloquée par le navigateur : le certificat prêt à imprimer a été ouvert dans un nouvel onglet.',
              'Прямая печать из предпросмотра ограничена браузером / iframe: чистый документ открыт в новой вкладке для печати.',
              'Ուղղակի տպումը արգելափակված է դիտարկիչի կողմից․ բլանկը բացվել է նոր ներդիրում։',
              'პირდაპირი ბეჭდვა შეზღუდულია ბრაუզერის მიერ: სუფთა დოკუმენტი გაიხსნა ახალ ჩანართში.'
            ),
          });
        } else {
          setPrintFallbackNotice({
            kind: 'blocked',
            htmlUrl,
            message: L(
              'Le navigateur a bloqué l’ouverture automatique. Cliquez sur « Ouvrir la fiche » ou téléchargez le PDF.',
              'Браузер заблокировал всплывающее окно печати. Нажмите «Открыть бланк» или скачайте PDF.',
              'Դիտարկիչը արգելափակել է պատուհանը։ Սեղմեք «Բացել բլանկը» կամ ներբեռնեք PDF-ը։',
              'ბრაუզერმა დაბლოკა ფანჯარა. დააჭირეთ «ბლანკის გახსნას» ან ჩამოტვირთეთ PDF.'
            ),
          });
        }
      }
    }, 60);
  };

  const handleDownloadHtml = (url: string, docNum: string) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = `Garantie_${sanitizeWarrantyDocNumber(docNum) || 'document'}.html`;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDeleteSaved = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteWarrantyRecord(id);
      if (draft.id === id) {
        setDraft((prev) => ({ ...prev, id: undefined }));
      }
      setConfirmDeleteId(null);
      onToast?.(
        L(
          'Garantie supprimée.',
          'Гарантия удалена.',
          'Երաշխիքը ջնջվեց։',
          'გარანტია წაიშალა.'
        )
      );
    } catch (err) {
      console.error('Error deleting warranty:', err);
      onToast?.(
        L(
          'Impossible de supprimer la garantie.',
          'Не удалось удалить гарантию.',
          'Չհաջողվեց ջնջել երաշխիքը։',
          'გარანტიის წაშლა ვერ მოხერხდა.'
        )
      );
    } finally {
      setDeletingId(null);
    }
  };

  const inputCls =
    'w-full px-3 py-2 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)]/45 placeholder:font-normal focus:outline-none focus:border-[var(--primary)] transition';
  const labelCls =
    'block text-xs font-semibold text-[var(--secondary-foreground)] mb-1';

  return (
    <div
      data-testid="warranty-view"
      className="space-y-6 pb-12"
    >
      {/* Top Page Header */}
      <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 shadow-sm">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5 text-[var(--primary)]" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-xl font-extrabold text-[var(--foreground)] tracking-tight">
                {L(
                  'Certificat de Garantie Véhicule',
                  'Оформление гарантии на автомобиль',
                  'Ավտոմեքենայի երաշխիք',
                  'ავტომობილის გარანტია'
                )}
              </h1>
              {activeTab === 'history' && draft.docNumber && (
                <span className="px-2 py-0.5 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-mono font-bold text-[var(--primary)] tabular-nums">
                  N° {draft.docNumber}
                </span>
              )}
              {draft.id && (
                <span className="px-2 py-0.5 rounded-md bg-[var(--success)]/15 border border-[var(--success)]/30 text-[11px] font-bold text-[var(--success)]">
                  {L('Enregistrée', 'Сохранена', 'Պահպանված է', 'შენახულია')}
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
              {L(
                'Créez, prévisualisez en format A4, enregistrez et imprimez les garanties commerciales.',
                'Создание, живой предпросмотр А4, сохранение в базу и чистая печать гарантийного сертификата.',
                'Ստեղծեք, դիտեք A4 ձևաչափով, պահպանեք և տպեք երաշխիքային վկայականները։',
                'შექმენით, იხილეთ A4 ფორმატში, შეინახეთ და დაბეჭდეთ გარანტიის სერტიფიკატები.'
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap lg:flex-nowrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="warranty-tab-editor-btn"
            onClick={() => setActiveTab('editor')}
            className={`px-2.5 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold whitespace-nowrap border transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'editor'
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                : 'bg-[var(--surface-muted)] text-[var(--secondary-foreground)] border-[var(--border)] hover:text-[var(--foreground)]'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
            <span>{L('Éditeur', 'Оформление', 'Ձևակերպում', 'გაფორმება')}</span>
          </button>

          <button
            type="button"
            data-testid="warranty-tab-history-btn"
            onClick={() => setActiveTab('history')}
            className={`px-2.5 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold whitespace-nowrap border transition flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'history'
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                : 'bg-[var(--surface-muted)] text-[var(--secondary-foreground)] border-[var(--border)] hover:text-[var(--foreground)]'
            }`}
          >
            <History className="w-3.5 h-3.5 shrink-0" />
            <span>
              {L('Garanties émises', 'Выданные гарантии', 'Տրված երաշխիքներ', 'გაცემული გარანტიები')}
            </span>
            <span className="px-1.5 py-0.5 rounded bg-[var(--background)]/35 text-[10px] tabular-nums">
              {warranties.length}
            </span>
          </button>

          <button
            type="button"
            data-testid="warranty-new-btn"
            onClick={handleNewWarranty}
            className="px-2.5 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold whitespace-nowrap bg-[var(--surface-muted)] hover:bg-[var(--surface-muted)]/80 text-[var(--foreground)] border border-[var(--border)] transition flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
            <span>{L('Nouvelle', 'Новая', 'Նոր', 'ახალი')}</span>
          </button>

          {activeTab === 'editor' && (
            <>
              <button
                type="button"
                data-testid="warranty-scroll-preview-btn"
                onClick={() =>
                  previewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
                className="px-2.5 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold whitespace-nowrap bg-[var(--surface-muted)] hover:bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)] transition flex items-center gap-1.5 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                <span>{L('Aperçu A4', 'Предпросмотр A4', 'A4 նախադիտում', 'A4 გადახედვა')}</span>
              </button>

              <button
                type="button"
                data-testid="warranty-save-btn"
                disabled={isSaving}
                onClick={() => handleSave()}
                className="px-3 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold whitespace-nowrap bg-[var(--primary)] hover:opacity-90 disabled:opacity-60 text-[var(--primary-foreground)] shadow-sm transition flex items-center gap-1.5 cursor-pointer"
              >
                {isSaving ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                ) : (
                  <Save className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{L('Enregistrer', 'Сохранить', 'Պահպանել', 'შენახვა')}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Print Fallback Notice Banner (for sandboxed iframe environments) */}
      {printFallbackNotice && (
        <div className="bg-[var(--warning)]/12 border border-[var(--warning)]/40 rounded-[var(--ag-card-radius)] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[var(--foreground)]">{printFallbackNotice.message}</div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={printFallbackNotice.htmlUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-lg bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] text-xs font-bold inline-flex items-center gap-1.5 transition"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{L('Ouvrir la fiche', 'Открыть бланк', 'Բացել բլանկը', 'ბლანკის გახსნა')}</span>
            </a>
            <button
              type="button"
              onClick={() => handleDownloadHtml(printFallbackNotice.htmlUrl, draft.docNumber)}
              className="px-3 py-1.5 rounded-lg bg-[var(--surface-muted)] hover:bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{L('Télécharger HTML', 'Скачать HTML', 'Ներբեռնել HTML', 'HTML ჩამოტვირთვა')}</span>
            </button>
            <button
              type="button"
              onClick={() => setPrintFallbackNotice(null)}
              className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {activeTab === 'history' ? (
        /* Saved Warranties List View */
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[var(--foreground)] flex items-center gap-2">
              <History className="w-4 h-4 text-[var(--primary)]" />
              <span>
                {L(
                  'Historique des garanties enregistrées',
                  'Список оформленных гарантий',
                  'Գրանցված երաշխիքների ցանկ',
                  'შენახული გარანტიების სია'
                )}
              </span>
            </h2>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder={L(
                  'Rechercher N°, plaque, acheteur...',
                  'Поиск по номеру, авто, покупателю...',
                  'Որոնել համարով, մեքենայով...',
                  'ძებნა ნომრით, ავტომობილით...'
                )}
                className={`${inputCls} pl-9`}
                {...FORM_NO_AUTOFILL_PROPS}
              />
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-[var(--border)] rounded-xl bg-[var(--background)]/40">
              <Award className="w-10 h-10 text-[var(--muted-foreground)] mx-auto mb-2 opacity-60" />
              <p className="text-sm font-semibold text-[var(--foreground)]">
                {L(
                  'Aucune garantie enregistrée',
                  'Сохранённых гарантий пока нет',
                  'Պահպանված երաշխիքներ դեռ չկան',
                  'შენახული გარანტიები ჯერ არ არის'
                )}
              </p>
              <p className="text-xs text-[var(--muted-foreground)] mt-1">
                {L(
                  'Créez une garantie dans l’éditeur et cliquez sur « Enregistrer ».',
                  'Оформите гарантию во вкладке «Оформление» и нажмите «Сохранить».',
                  'Ստեղծեք երաշխիք և սեղմեք «Պահպանել»։',
                  'შექმენით გარანტია და დააჭირეთ «შენახვას».'
                )}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                    <th className="py-2.5 px-3">N°</th>
                    <th className="py-2.5 px-3">{L('Véhicule', 'Автомобиль', 'Մեքենա', 'ავტომობილი')}</th>
                    <th className="py-2.5 px-3">{L('Immatriculation', 'Госномер', 'Պետհամարանիշ', 'სახ. ნომერი')}</th>
                    <th className="py-2.5 px-3">{L('Acheteur', 'Покупатель', 'Գնորդ', 'მყიდველი')}</th>
                    <th className="py-2.5 px-3">{L('Période', 'Срок действия', 'Ժամկետ', 'ვადა')}</th>
                    <th className="py-2.5 px-3 text-right">{L('Actions', 'Действия', 'Գործողություններ', 'მოქმედებები')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]/60 text-xs">
                  {filteredHistory.map((item) => (
                    <tr
                      key={item.id}
                      className="hover:bg-[var(--surface-muted)]/40 transition"
                    >
                      <td className="py-3 px-3 font-mono font-bold text-[var(--primary)] whitespace-nowrap">
                        {item.docNumber}
                      </td>
                      <td className="py-3 px-3 font-semibold text-[var(--foreground)]">
                        {item.vehicleMake} {item.vehicleModel}
                        {item.vehicleMileage !== undefined && (
                          <span className="block text-[11px] font-normal text-[var(--muted-foreground)]">
                            {Number(item.vehicleMileage).toLocaleString('fr-FR')} km
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono text-[var(--secondary-foreground)] whitespace-nowrap">
                        {item.vehiclePlate || '—'}
                      </td>
                      <td className="py-3 px-3 text-[var(--foreground)]">
                        <div className="font-medium">{item.buyerName}</div>
                        {item.buyerPhone && (
                          <div className="text-[11px] text-[var(--muted-foreground)]">
                            {item.buyerPhone}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-[var(--secondary-foreground)]">
                        <div className="font-semibold text-[var(--foreground)]">
                          {item.durationMonths} {L('mois', 'мес.', 'ամիս', 'თვე')}
                        </div>
                        <div className="text-[11px] text-[var(--muted-foreground)]">
                          {formatWarrantyFrDate(item.startDate)} → {formatWarrantyFrDate(item.endDate)}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              manualBuyerFieldsRef.current.clear();
                              setDraft(warrantyRecordToDraft(item));
                              setActiveTab('editor');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[var(--surface-muted)] hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)] text-[var(--foreground)] border border-[var(--border)] font-semibold transition inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{L('Ouvrir', 'Открыть', 'Բացել', 'გახსნა')}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const linkedVehicle = item.vehicleId
                                ? vehicles.find((v) => v.id === item.vehicleId) || null
                                : null;
                              const itemSeller = resolveSellerForContext(
                                linkedVehicle,
                                item.garageId || activeGarageId
                              );
                              triggerCleanPrint(item, itemSeller);
                            }}
                            className="p-1.5 rounded-lg bg-[var(--ag-info-color)]/15 hover:bg-[var(--ag-info-color)]/25 text-[var(--ag-info-color)] border border-[var(--ag-info-color)]/30 transition cursor-pointer"
                            title={L('Imprimer', 'Печать', 'Տպել', 'ბეჭდვა')}
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const linkedVehicle = item.vehicleId
                                ? vehicles.find((v) => v.id === item.vehicleId) || null
                                : null;
                              const itemSeller = resolveSellerForContext(
                                linkedVehicle,
                                item.garageId || activeGarageId
                              );
                              generateWarrantyPDF(item, garageSettings, {
                                sellerDetails: itemSeller,
                              });
                            }}
                            className="p-1.5 rounded-lg bg-[var(--warning)]/15 hover:bg-[var(--warning)]/25 text-[var(--warning)] border border-[var(--warning)]/30 transition cursor-pointer"
                            title={L('Télécharger PDF', 'Скачать PDF', 'Ներբեռնել PDF', 'PDF ჩამოტვირთვა')}
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>

                          {confirmDeleteId === item.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deletingId === item.id}
                                onClick={() => handleDeleteSaved(item.id)}
                                className="px-2 py-1 rounded bg-red-600 hover:bg-red-500 text-white text-[11px] font-bold cursor-pointer"
                              >
                                {deletingId === item.id ? '...' : L('Confirmer', 'Да', 'Այո', 'დიახ')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded bg-[var(--surface-muted)] text-[var(--secondary-foreground)] text-[11px] font-semibold cursor-pointer"
                              >
                                {L('Non', 'Нет', 'Ոչ', 'არა')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              className="p-1.5 rounded-lg bg-[var(--ag-expense-color)]/12 hover:bg-[var(--ag-expense-color)]/22 text-[var(--ag-expense-color)] border border-[var(--ag-expense-color)]/30 transition cursor-pointer"
                              title={L('Supprimer', 'Удалить', 'Ջնջել', 'წაშლა')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* Single Vertical Column: Full-Width Form Above, Full-Width Live A4 Preview Below */
        <div className="space-y-6">
          {/* Structured Warranty Form */}
          <form onSubmit={handleSave} className="space-y-5">
            {/* 1. Data Source Switcher */}
            <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-[var(--foreground)]">
                    {L(
                      'Source des données',
                      'Источник данных',
                      'Տվյալների աղբյուր',
                      'მონაცემების წყარო'
                    )}
                  </h2>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    {L(
                      'Sélectionnez un véhicule du parc ou saisissez toutes les informations manuellement.',
                      'Выберите авто из базы гаража для автозаполнения или введите все параметры вручную.',
                      'Ընտրեք մեքենա ավտոպարկից կամ լրացրեք ձեռքով։',
                      'აირჩიეთ ავტომობილი ბაზიდან ან შეიყვანეთ ხელით.'
                    )}
                  </p>
                </div>

                <div
                  data-testid="warranty-source-switcher"
                  className="inline-flex p-1 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] shrink-0"
                >
                  <button
                    type="button"
                    data-testid="warranty-mode-from-vehicle"
                    onClick={() => handleSwitchSourceMode('from_vehicle')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      draft.sourceMode === 'from_vehicle'
                        ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                        : 'text-[var(--secondary-foreground)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    {L('Depuis le parc', 'Из списка авто', 'Մեքենաների ցանկից', 'ავტოპარკიდან')}
                  </button>
                  <button
                    type="button"
                    data-testid="warranty-mode-manual"
                    onClick={() => handleSwitchSourceMode('manual')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      draft.sourceMode === 'manual'
                        ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                        : 'text-[var(--secondary-foreground)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    {L('Saisie manuelle', 'Вручную', 'Ձեռքով', 'ხელით')}
                  </button>
                </div>
              </div>

              {draft.sourceMode === 'from_vehicle' && (
                <div className="space-y-2 pt-1 border-t border-[var(--border)]/70">
                  <label className={labelCls}>
                    {L(
                      'Sélectionner un véhicule du garage',
                      'Выберите автомобиль из базы гаража',
                      'Ընտրեք մեքենան ավտոտնակի բազայից',
                      'აირჩიეთ ავტომობილი გარაჟის ბაზიდან'
                    )}
                  </label>
                  <ThemedSelect<string>
                    testId="warranty-vehicle-select"
                    value={draft.vehicleId}
                    onChange={handleSelectVehicleFromList}
                    options={vehicleSelectOptions}
                    ariaLabel={L('Véhicule', 'Автомобиль', 'Մեքենա', 'ავტომობილი')}
                  />
                  {selectedVehicle && (
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--muted-foreground)] pt-0.5">
                      <span className="inline-flex items-center gap-1 text-[var(--success)] font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {L(
                          'Paramètres véhicule importés',
                          'Данные автомобиля подставлены',
                          'Մեքենայի տվյալները լրացվեցին',
                          'ავტომობილის მონაცემები შევსებულია'
                        )}
                      </span>
                      {selectedVehicle.buyerInfo && (
                        <span className="px-2 py-0.5 rounded bg-[var(--ag-info-color)]/15 border border-[var(--ag-info-color)]/30 text-[var(--ag-info-color)] font-semibold">
                          {L(
                            'Acheteur importé depuis la vente',
                            'Данные покупателя подставлены из продажи',
                            'Գնորդի տվյալները լրացվեցին վաճառքից',
                            'მყიდველის მონაცემები შევსებულია გაყიდვიდან'
                          )}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 2. Company Details (Auto from Settings) */}
            <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[var(--primary)]" />
                  <span>
                    {L(
                      'Entreprise / Vendeur (depuis le profil)',
                      'Реквизиты компании (из настроек профиля)',
                      'Ընկերության տվյալներ',
                      'კომპანიის რეკვიზიტები'
                    )}
                  </span>
                </h2>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--muted-foreground)] border border-[var(--border)]">
                  Auto
                </span>
              </div>
              <div className="rounded-lg bg-[var(--background)]/70 border border-[var(--border)]/80 p-3 text-xs space-y-1">
                <div className="font-bold text-[var(--foreground)]">
                  {sellerDetails.name || '—'}
                </div>
                {(sellerDetails.street || sellerDetails.cityLine) && (
                  <div className="text-[var(--secondary-foreground)]">
                    {[sellerDetails.street, sellerDetails.cityLine].filter(Boolean).join(', ')}
                  </div>
                )}
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[var(--muted-foreground)]">
                  {sellerDetails.siret && <span>SIRET : {sellerDetails.siret}</span>}
                  {sellerDetails.vat && <span>TVA : {sellerDetails.vat}</span>}
                  {sellerDetails.phone && <span>Tél : {sellerDetails.phone}</span>}
                  {sellerDetails.email && <span>{sellerDetails.email}</span>}
                </div>
              </div>
            </div>

            {/* 3. Buyer Information */}
            <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-3.5">
              <h2 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
                <User className="w-4 h-4 text-[var(--primary)]" />
                <span>
                  {L(
                    'Données de l’acheteur',
                    'Данные покупателя',
                    'Գնորդի տվյալներ',
                    'მყიდველის მონაცემები'
                  )}
                </span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className={labelCls}>
                    {L(
                      'Nom / Société *',
                      'Имя / Компания *',
                      'Անուն / Ընկերություն *',
                      'სახელი / კომპანია *'
                    )}
                  </label>
                  <input
                    type="text"
                    data-testid="warranty-buyer-name"
                    value={draft.buyerName}
                    onChange={(e) => handleBuyerFieldChange('buyerName', e.target.value)}
                    placeholder="Ex: Jean Dupont ou SARL Auto"
                    maxLength={160}
                    className={inputCls}
                    {...FORM_NO_AUTOFILL_PROPS}
                  />
                </div>

                <div>
                  <label className={labelCls}>
                    {L('Téléphone', 'Телефон', 'Հեռախոս', 'ტელეფონი')}
                  </label>
                  <input
                    type="text"
                    data-testid="warranty-buyer-phone"
                    value={draft.buyerPhone}
                    onChange={(e) => handleBuyerFieldChange('buyerPhone', e.target.value)}
                    placeholder="06 12 34 56 78"
                    maxLength={40}
                    className={inputCls}
                    {...FORM_NO_AUTOFILL_PROPS}
                  />
                </div>

                <div>
                  <label className={labelCls}>
                    {L('E-mail', 'Email', 'Էլ. փոստ', 'ელფოსტა')}
                  </label>
                  <input
                    type="email"
                    data-testid="warranty-buyer-email"
                    value={draft.buyerEmail}
                    onChange={(e) => handleBuyerFieldChange('buyerEmail', e.target.value)}
                    placeholder="client@exemple.fr"
                    maxLength={160}
                    className={inputCls}
                    {...FORM_NO_AUTOFILL_PROPS}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className={labelCls}>
                    {L('Adresse complète', 'Адрес', 'Հասցե', 'მისამართი')}
                  </label>
                  <input
                    type="text"
                    data-testid="warranty-buyer-address"
                    value={draft.buyerAddress}
                    onChange={(e) => handleBuyerFieldChange('buyerAddress', e.target.value)}
                    placeholder="12 Rue de la République, 75001 Paris"
                    maxLength={240}
                    className={inputCls}
                    {...FORM_NO_AUTOFILL_PROPS}
                  />
                </div>
              </div>
            </div>

            {/* 4. Vehicle Specifications (Strictly each on its own line) */}
            <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-3">
              <h2 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
                <Car className="w-4 h-4 text-[var(--primary)]" />
                <span>
                  {L(
                    'Paramètres du véhicule',
                    'Параметры автомобиля',
                    'Ավտոմեքենայի տվյալներ',
                    'ავტომობილის პარამეტრები'
                  )}
                </span>
              </h2>

              <div className="space-y-3">
                <div>
                  <label className={labelCls}>
                    {L('Immatriculation', 'Госномер', 'Պետհամարանիշ', 'სახ. ნომერი')}
                  </label>
                  <input
                    type="text"
                    data-testid="warranty-vehicle-plate"
                    value={draft.vehiclePlate}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, vehiclePlate: e.target.value.toUpperCase() }))
                    }
                    placeholder="AB-123-CD"
                    maxLength={30}
                    className={`${inputCls} font-mono uppercase`}
                    {...FORM_NO_AUTOFILL_PROPS}
                  />
                </div>

                <div>
                  <label className={labelCls}>
                    {L('Marque *', 'Марка *', 'Մակնիշ *', 'მარկა *')}
                  </label>
                  <input
                    type="text"
                    data-testid="warranty-vehicle-make"
                    value={draft.vehicleMake}
                    onChange={(e) => setDraft((p) => ({ ...p, vehicleMake: e.target.value }))}
                    placeholder="Peugeot"
                    maxLength={80}
                    className={inputCls}
                    {...FORM_NO_AUTOFILL_PROPS}
                  />
                </div>

                <div>
                  <label className={labelCls}>
                    {L('Modèle *', 'Модель *', 'Մոդել *', 'მოდელი *')}
                  </label>
                  <input
                    type="text"
                    data-testid="warranty-vehicle-model"
                    value={draft.vehicleModel}
                    onChange={(e) => setDraft((p) => ({ ...p, vehicleModel: e.target.value }))}
                    placeholder="3008 1.5 BlueHDi"
                    maxLength={80}
                    className={inputCls}
                    {...FORM_NO_AUTOFILL_PROPS}
                  />
                </div>

                <div>
                  <label className={labelCls}>
                    {L('Kilométrage (km)', 'Пробег (км)', 'Վազք (կմ)', 'გარბენი (კმ)')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    data-testid="warranty-vehicle-mileage"
                    value={draft.vehicleMileage}
                    onChange={(e) => setDraft((p) => ({ ...p, vehicleMileage: e.target.value }))}
                    placeholder="85000"
                    className={`${inputCls} tabular-nums`}
                    {...FORM_NO_AUTOFILL_PROPS}
                  />
                </div>

                <div>
                  <label className={labelCls}>
                    {L('VIN', 'VIN-код', 'VIN կոդ', 'VIN კოდი')}
                  </label>
                  <input
                    type="text"
                    data-testid="warranty-vehicle-vin"
                    value={draft.vehicleVin}
                    onChange={(e) =>
                      setDraft((p) => ({ ...p, vehicleVin: e.target.value.toUpperCase() }))
                    }
                    placeholder="VF3MCYHZJLS000000"
                    maxLength={40}
                    className={`${inputCls} font-mono uppercase`}
                    {...FORM_NO_AUTOFILL_PROPS}
                  />
                </div>
              </div>
            </div>

            {/* 5. Warranty Terms & Covered Components */}
            <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-4">
              <h2 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[var(--primary)]" />
                <span>
                  {L(
                    'Paramètres de la garantie',
                    'Параметры гарантии',
                    'Երաշխիքի պարամետրեր',
                    'გარანტიის პარამეტრები'
                  )}
                </span>
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>
                    {L(
                      'Numéro du document (chiffres) *',
                      'Цифровой номер документа *',
                      'Փաստաթղթի թվային համար *',
                      'დოკუმენტის ციფრული ნომერი *'
                    )}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    data-testid="warranty-doc-number"
                    value={draft.docNumber}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        docNumber: sanitizeWarrantyDocNumber(e.target.value),
                      }))
                    }
                    placeholder="20260001"
                    maxLength={40}
                    className={`${inputCls} font-mono font-bold`}
                    {...FORM_NO_AUTOFILL_PROPS}
                  />
                </div>

                <div>
                  <label className={labelCls}>
                    {L(
                      'Plafond kilométrique (km)',
                      'Лимит пробега (км)',
                      'Վազքի սահմանաչափ (կմ)',
                      'გარბენის ლიმიტი (კმ)'
                    )}
                  </label>
                  <input
                    type="number"
                    min={0}
                    data-testid="warranty-mileage-limit"
                    value={draft.mileageLimitKm}
                    onChange={(e) => setDraft((p) => ({ ...p, mileageLimitKm: e.target.value }))}
                    placeholder="10000"
                    className={`${inputCls} tabular-nums`}
                    {...FORM_NO_AUTOFILL_PROPS}
                  />
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {[
                      { val: '5000', label: '5 000 km' },
                      { val: '10000', label: '10 000 km' },
                      { val: '20000', label: '20 000 km' },
                      { val: '0', label: L('Illimité', 'Без лимита', 'Անսահման', 'ულიმიტო') },
                    ].map((preset) => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, mileageLimitKm: preset.val }))}
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold border transition cursor-pointer ${
                          draft.mileageLimitKm === preset.val
                            ? 'bg-[var(--primary)]/20 border-[var(--primary)] text-[var(--primary)]'
                            : 'bg-[var(--background)] border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Start Date, Quick Duration Buttons (3, 6, 12 months), End Date */}
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_1.35fr_1fr] gap-2.5 items-end">
                <div>
                  <label className={labelCls}>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[var(--primary)]" />
                      {L('Date de début *', 'Дата начала *', 'Սկզբի ամսաթիվ *', 'დაწყების თარიღი *')}
                    </span>
                  </label>
                  <LocaleDateInput
                    testId="warranty-start-date"
                    value={draft.startDate}
                    onChange={handleStartDateChange}
                    className={inputCls}
                    required
                  />
                </div>

                <div>
                  <label className={labelCls}>
                    {L('Durée rapide', 'Срок гарантии', 'Ժամկետ', 'ხანგრძლივობა')}
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {WARRANTY_DURATION_OPTIONS.map((months) => {
                      const active = draft.durationMonths === months;
                      return (
                        <button
                          key={months}
                          type="button"
                          data-testid={`warranty-duration-${months}`}
                          onClick={() => handleSelectDuration(months)}
                          className={`py-2 px-1 rounded-[var(--ag-button-radius)] text-[11px] font-bold whitespace-nowrap tabular-nums border transition cursor-pointer ${
                            active
                              ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] shadow-sm'
                              : 'bg-[var(--background)] text-[var(--secondary-foreground)] border-[var(--border)] hover:text-[var(--foreground)]'
                          }`}
                        >
                          {months} {L('mois', 'мес', 'ամ', 'თვე')}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className={labelCls}>
                    {L('Date de fin *', 'Дата окончания *', 'Ավարտի ամսաթիվ *', 'დასრულების თარიღი *')}
                  </label>
                  <LocaleDateInput
                    testId="warranty-end-date"
                    value={draft.endDate}
                    onChange={(iso) => setDraft((p) => ({ ...p, endDate: iso }))}
                    className={inputCls}
                    required
                  />
                </div>
              </div>

              {/* Covered Components */}
              <div className="space-y-2 pt-1">
                <label className={labelCls}>
                  {L(
                    'Organes couverts',
                    'Покрываемые узлы и агрегаты',
                    'Ապահովագրվող հանգույցներ',
                    'დაფარული აგრეგატები'
                  )}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {WARRANTY_COVERED_COMPONENTS.map((comp) => {
                    const checked = draft.coveredComponents.includes(comp.id);
                    return (
                      <button
                        key={comp.id}
                        type="button"
                        data-testid={`warranty-component-${comp.id}`}
                        onClick={() => handleToggleComponent(comp.id)}
                        className={`w-full px-2.5 py-2 rounded-lg text-xs font-semibold border transition flex items-center gap-2 text-left cursor-pointer ${
                          checked
                            ? 'bg-[var(--primary)]/12 border-[var(--primary)] text-[var(--primary)]'
                            : 'bg-[var(--background)] border-[var(--border)] text-[var(--secondary-foreground)] hover:text-[var(--foreground)]'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded flex items-center justify-center border shrink-0 ${
                            checked
                              ? 'bg-[var(--primary)] border-[var(--primary)] text-[var(--primary-foreground)]'
                              : 'border-[var(--border)]'
                          }`}
                        >
                          {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                        </span>
                        <span className="leading-snug">{getWarrantyComponentLabel(comp.id, lang)}</span>
                      </button>
                    );
                  })}
                </div>

                {customSelectedComponents.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {customSelectedComponents.map((custom) => (
                      <button
                        key={custom}
                        type="button"
                        onClick={() => handleToggleComponent(custom)}
                        className="px-2.5 py-1 rounded-lg text-xs font-semibold border bg-[var(--primary)]/12 border-[var(--primary)] text-[var(--primary)] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-3 h-3 shrink-0" />
                        <span>{custom}</span>
                        <X className="w-3 h-3 opacity-70 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={customComponentInput}
                    onChange={(e) => setCustomComponentInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomComponent();
                      }
                    }}
                    placeholder={L(
                      'Ajouter un autre organe (ex: Boîte de transfert)...',
                      'Добавить свой узел (напр. Раздаточная коробка)...',
                      'Ավելացնել այլ հանգույց...',
                      'დაამატეთ სხვა კვანძი...'
                    )}
                    maxLength={80}
                    className={inputCls}
                    {...FORM_NO_AUTOFILL_PROPS}
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomComponent}
                    className="px-3 py-2 rounded-[var(--ag-button-radius)] bg-[var(--surface-muted)] hover:bg-[var(--primary)] hover:text-[var(--primary-foreground)] border border-[var(--border)] text-xs font-bold shrink-0 transition cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Terms & Exclusions */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <label className={labelCls}>
                    {L(
                      'Conditions générales et exclusions',
                      'Условия и исключения',
                      'Պայմաններ և բացառություններ',
                      'პირობები და გამონაკლისები'
                    )}
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((p) => ({ ...p, conditionsText: DEFAULT_WARRANTY_CONDITIONS_FR }))
                    }
                    className="text-[11px] font-semibold text-[var(--primary)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>{L('Texte standard', 'По умолчанию', 'Ստանդարտ տեքստ', 'სტანდარტული')}</span>
                  </button>
                </div>
                <textarea
                  rows={10}
                  data-testid="warranty-conditions-textarea"
                  value={draft.conditionsText}
                  onChange={(e) => setDraft((p) => ({ ...p, conditionsText: e.target.value }))}
                  maxLength={4000}
                  className={`${inputCls} min-h-[210px] resize-y text-xs leading-relaxed`}
                />
              </div>
            </div>
          </form>

          {/* FULL-WIDTH BOTTOM BLOCK: Live A4 Document Preview */}
          <div
            ref={previewSectionRef}
            id="warranty-preview-section"
            data-testid="warranty-preview-section"
            className="scroll-mt-20 space-y-3 min-w-0"
          >
            <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-[var(--success)] shrink-0" />
                  <span className="text-xs font-bold text-[var(--foreground)] uppercase tracking-wider truncate">
                    {L(
                      'Aperçu en direct A4',
                      'Живой предпросмотр документа A4',
                      'A4 ուղիղ նախադիտում',
                      'A4 ცოცხალი გადახედვა'
                    )}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid="warranty-print-btn"
                    onClick={() => triggerCleanPrint(previewData)}
                    className="px-3 py-1.5 rounded-lg bg-[var(--surface-muted)] hover:bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)] text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5 text-[var(--ag-info-color)]" />
                    <span>{L('Imprimer A4', 'Печать A4', 'Տպել A4', 'ბეჭდვა A4')}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="warranty-download-pdf-btn"
                    onClick={() => generateWarrantyPDF(previewData, garageSettings, { sellerDetails })}
                    className="px-3 py-1.5 rounded-lg bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{L('Télécharger PDF', 'Скачать PDF', 'Ներբեռնել PDF', 'PDF ჩამოტვირთვა')}</span>
                  </button>
                </div>
              </div>

              <div
                ref={previewViewportRef}
                data-testid="warranty-preview-viewport"
                className="rounded-xl bg-[var(--background)]/80 p-3 sm:p-8 overflow-x-auto border border-[var(--border)]/70"
              >
                <div
                  className="mx-auto"
                  style={{
                    width: `${Math.round(794 * effectivePreviewScale)}px`,
                    height: `${Math.round(previewSheetHeight * effectivePreviewScale)}px`,
                  }}
                >
                  <div
                    ref={previewSheetMeasureRef}
                    style={{
                      width: '794px',
                      transform: `scale(${effectivePreviewScale})`,
                      transformOrigin: 'top left',
                    }}
                  >
                    <WarrantyPrintSheet
                      warranty={previewData}
                      garageSettings={garageSettings}
                      sellerDetails={sellerDetails}
                      variant="preview"
                    />
                  </div>
                </div>
              </div>

              {/* Bottom Preview Navigation & Zoom Controls */}
              <div
                data-testid="warranty-preview-controls"
                className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)]/70 text-[11px] text-[var(--muted-foreground)]"
              >
                <div className="inline-flex items-center gap-2">
                  <span className="font-semibold text-[var(--secondary-foreground)] tabular-nums">
                    {L('Page 1 / 1', 'Стр. 1 / 1', 'Էջ 1 / 1', 'გვ. 1 / 1')}
                  </span>
                  <span className="hidden sm:inline text-[var(--muted-foreground)]/70">A4 · 210 × 297 mm</span>
                  <div className="inline-flex items-center gap-0.5 ml-1">
                    <button
                      type="button"
                      onClick={() =>
                        previewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                      }
                      className="p-1 rounded hover:bg-[var(--surface-muted)] text-[var(--secondary-foreground)] hover:text-[var(--foreground)] transition cursor-pointer"
                      title={L('Haut du document', 'В начало', 'Վերև', 'ზემოთ')}
                    >
                      <ChevronUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        previewSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
                      }
                      className="p-1 rounded hover:bg-[var(--surface-muted)] text-[var(--secondary-foreground)] hover:text-[var(--foreground)] transition cursor-pointer"
                      title={L('Bas du document', 'Вниз', 'Ներքև', 'ქვემოთ')}
                    >
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    data-testid="warranty-zoom-out"
                    onClick={() => {
                      const next = Math.max(0.4, Math.round((effectivePreviewScale - 0.1) * 100) / 100);
                      setPreviewZoomMode('custom');
                      setPreviewCustomZoom(next);
                    }}
                    className="p-1.5 rounded-md bg-[var(--background)] border border-[var(--border)] text-[var(--secondary-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
                    title={L('Réduire', 'Уменьшить', 'Փոքրացնել', 'შემცირება')}
                  >
                    <ZoomOut className="w-3.5 h-3.5" />
                  </button>
                  <span
                    data-testid="warranty-zoom-value"
                    className="min-w-[44px] text-center font-mono font-bold text-[var(--foreground)] tabular-nums"
                  >
                    {Math.round(effectivePreviewScale * 100)}%
                  </span>
                  <button
                    type="button"
                    data-testid="warranty-zoom-in"
                    onClick={() => {
                      const next = Math.min(1.25, Math.round((effectivePreviewScale + 0.1) * 100) / 100);
                      setPreviewZoomMode('custom');
                      setPreviewCustomZoom(next);
                    }}
                    className="p-1.5 rounded-md bg-[var(--background)] border border-[var(--border)] text-[var(--secondary-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
                    title={L('Agrandir', 'Увеличить', 'Մեծացնել', 'გადიდება')}
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    data-testid="warranty-zoom-fit"
                    onClick={() => setPreviewZoomMode('fit')}
                    className={`px-2 py-1 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer ${
                      previewZoomMode === 'fit'
                        ? 'bg-[var(--primary)]/12 border-[var(--primary)] text-[var(--primary)]'
                        : 'bg-[var(--background)] border-[var(--border)] text-[var(--secondary-foreground)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    <Maximize2 className="w-3 h-3" />
                    <span>{L('Ajuster', 'По ширине', 'Հարմարեցնել', 'მორგება')}</span>
                  </button>
                  <button
                    type="button"
                    data-testid="warranty-zoom-100"
                    onClick={() => {
                      setPreviewZoomMode('custom');
                      setPreviewCustomZoom(1);
                    }}
                    className={`px-2 py-1 rounded-md border text-[11px] font-mono font-semibold transition cursor-pointer tabular-nums ${
                      previewZoomMode === 'custom' && Math.abs(previewCustomZoom - 1) < 0.01
                        ? 'bg-[var(--primary)]/12 border-[var(--primary)] text-[var(--primary)]'
                        : 'bg-[var(--background)] border-[var(--border)] text-[var(--secondary-foreground)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    100%
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Clean Off-screen Print Portal (revealed strictly inside @media print) */}
      {printTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-warranty-print-portal="true"
            className="hidden print:block"
          >
            <WarrantyPrintSheet
              warranty={printTarget.data}
              garageSettings={garageSettings}
              sellerDetails={printTarget.seller}
              variant="print"
            />
          </div>,
          document.body
        )}
    </div>
  );
};
