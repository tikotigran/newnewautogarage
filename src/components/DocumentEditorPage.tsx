import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  Car,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Eye,
  FileText,
  HelpCircle,
  Layers,
  Plus,
  Save,
  Search,
  Trash2,
  User,
  Building2,
  Wrench,
  X,
  Zap,
  Check,
} from 'lucide-react';
import {
  BillingCatalogItem,
  BillingDocument,
  BillingDocumentLine,
  BillingDocumentStatus,
  BillingDocumentType,
  BillingLaborRates,
  BillingLaborRateTier,
  BillingLineType,
  Client,
  ClientType,
  GarageSettings,
  GarageWorkspace,
  PurchasePaymentMethod,
  Vehicle,
} from '../types/garage';
import {
  buildBillingCompanyProfileOptions,
  buildBillingEmitterSnapshot,
  computeBillingDocumentTotals,
  computeBillingLineAmounts,
  computeDueDate,
  computeUnitHtFromTtc,
  computeUnitTtcFromHt,
  decodeBillingEmitterOptionKey,
  encodeBillingEmitterOptionKey,
  formatBillingNumber,
  generateNextBillingNumber,
  getAllowedStatusesForBillingType,
  getBillingCatalogShortBadge,
  getBillingPaymentMethodLabel,
  getBillingPaymentStatusLabel,
  getBillingStatusBadgeClass,
  getBillingStatusLabel,
  getBillingTypeBadgeClass,
  getBillingTypeLabel,
  getDefaultStatusForBillingType,
  parseBillingDecimal,
  resolveBillingEmitter,
  resolveBillingEmitterForVehicle,
  resolveBillingLaborRates,
  resolveDefaultVatForSettings,
  resolveDisplayedLaborRateHt,
} from '../utils/billing';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';
import {
  convertBillingDocumentToFacture,
  saveBillingDocument,
} from '../services/billingService';
import { CreateClientInput, generateId } from '../services/garageService';
import { findDuplicateClientBySiret } from '../utils/clients';
import { formatEuro, roundToTwo } from '../utils/finance';
import { getNoAutofillProps } from '../utils/formAutofillUtils';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import { ThemedSelect } from './ThemedSelect';
import { SensitiveAmount } from './SensitiveAmount';

interface DocumentEditorPageProps {
  mode: 'create' | 'edit';
  docType: BillingDocumentType;
  initialDoc?: BillingDocument | null;
  existingDocs: BillingDocument[];
  catalogItems: BillingCatalogItem[];
  vehicles: Vehicle[];
  clients: Client[];
  garageSettings: GarageSettings;
  garages?: GarageWorkspace[];
  settingsByGarageId?: Record<string, GarageSettings>;
  onEnsureGarageSettings?: (garageId: string) => Promise<void> | void;
  userId: string;
  userEmail?: string | null;
  activeGarageId: string | null;
  hideSensitivePrices?: boolean;
  onAddClient: (input: CreateClientInput) => Promise<Client>;
  onSaveLaborRates?: (rates: BillingLaborRates) => Promise<void>;
  onSaved: (doc: BillingDocument) => void;
  onConverted?: (facture: BillingDocument) => void;
  onOpenCatalog: () => void;
  onPreviewPdf: (doc: BillingDocument) => void;
  onBack: () => void;
  onToast?: (msg: string) => void;
}

interface DecimalInputProps {
  value: number;
  onChangeValue: (val: number) => void;
  min?: number;
  max?: number;
  decimals?: number;
  suffix?: string;
  placeholder?: string;
  testId?: string;
  ariaLabel?: string;
  className?: string;
}

const DecimalInput: React.FC<DecimalInputProps> = ({
  value,
  onChangeValue,
  min = 0,
  max,
  decimals,
  suffix,
  placeholder,
  testId,
  ariaLabel,
  className = '',
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [draft, setDraft] = useState('');

  const clampVal = (n: number) => {
    let v = Math.max(min, n);
    if (max !== undefined) v = Math.min(max, v);
    return v;
  };

  const formatDisplay = (n: number): string => {
    if (!Number.isFinite(n)) {
      return decimals !== undefined ? formatBillingNumber(0, decimals) : '0';
    }
    return decimals !== undefined
      ? formatBillingNumber(n, decimals)
      : String(n).replace('.', ',');
  };

  const displayValue = isFocused ? draft : formatDisplay(value);

  const inputEl = (
    <input
      type="text"
      inputMode="decimal"
      data-testid={testId}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={displayValue}
      onFocus={() => {
        setIsFocused(true);
        setDraft(Number.isFinite(value) ? formatDisplay(value) : '');
      }}
      onChange={(e) => {
        const raw = e.target.value;
        const cleaned = raw.replace(/[^0-9.,]/g, '');
        setDraft(cleaned);
        if (!cleaned.trim()) {
          onChangeValue(clampVal(0));
          return;
        }
        const normalized = cleaned.replace(',', '.');
        if (/^\d*\.?\d*$/.test(normalized) && normalized !== '.') {
          const parsed = parseBillingDecimal(normalized);
          onChangeValue(clampVal(parsed));
        }
      }}
      onBlur={() => {
        setIsFocused(false);
        const parsed = clampVal(parseBillingDecimal(draft));
        onChangeValue(parsed);
      }}
      className={className}
    />
  );

  if (!suffix) return inputEl;

  return (
    <div className="relative">
      {inputEl}
      <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-[var(--muted-foreground)]">
        {suffix}
      </span>
    </div>
  );
};

export const DocumentEditorPage: React.FC<DocumentEditorPageProps> = ({
  mode,
  docType,
  initialDoc,
  existingDocs,
  catalogItems,
  vehicles = [],
  clients,
  garageSettings,
  garages = [],
  settingsByGarageId,
  onEnsureGarageSettings,
  userId,
  userEmail,
  activeGarageId,
  hideSensitivePrices = false,
  onAddClient,
  onSaveLaborRates,
  onSaved,
  onConverted,
  onOpenCatalog,
  onPreviewPdf,
  onBack,
  onToast,
}) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });

  const today = useMemo(() => new Date().toISOString().split('T')[0], []);
  const configuredRates = useMemo(
    () => resolveBillingLaborRates(garageSettings),
    [garageSettings]
  );
  const defaultVatRate = useMemo(
    () => resolveDefaultVatForSettings(garageSettings),
    [garageSettings]
  );

  // Core document metadata
  const effectiveType: BillingDocumentType = initialDoc?.type || docType;
  const [status, setStatus] = useState<BillingDocumentStatus>(
    initialDoc?.status || getDefaultStatusForBillingType(effectiveType)
  );
  const autoSuggestedNumber = useMemo(
    () =>
      generateNextBillingNumber(
        effectiveType,
        existingDocs,
        initialDoc?.issueDate || today
      ),
    [effectiveType, existingDocs, initialDoc?.issueDate, today]
  );
  const [docNumber, setDocNumber] = useState<string>(() => {
    const existing = initialDoc?.docNumber?.trim();
    if (existing && existing.toLowerCase() !== 'brouillon' && existing.toUpperCase() !== 'APERÇU') {
      return existing;
    }
    return generateNextBillingNumber(
      effectiveType,
      existingDocs,
      initialDoc?.issueDate || today
    );
  });
  const docNumberEditedRef = useRef<boolean>(false);
  const [issueDate, setIssueDate] = useState<string>(initialDoc?.issueDate || today);
  const [dueDate, setDueDate] = useState<string>(
    initialDoc?.dueDate ||
      (effectiveType === 'facture'
        ? computeDueDate(initialDoc?.issueDate || today, configuredRates.defaultDueDays)
        : '')
  );

  // Vehicle state (direct document fields without stock VO binding)
  const [vehicleMake, setVehicleMake] = useState<string>(initialDoc?.vehicleMake || '');
  const [vehicleModel, setVehicleModel] = useState<string>(initialDoc?.vehicleModel || '');
  const [vehiclePlate, setVehiclePlate] = useState<string>(initialDoc?.vehiclePlate || '');
  const [vehicleVin, setVehicleVin] = useState<string>(initialDoc?.vehicleVin || '');
  const [vehicleMileage, setVehicleMileage] = useState<string>(
    initialDoc?.vehicleMileage !== undefined && initialDoc?.vehicleMileage !== null
      ? String(initialDoc.vehicleMileage)
      : ''
  );
  const [selectedStockVehicleId, setSelectedStockVehicleId] = useState<string>(
    () => initialDoc?.vehicleId || ''
  );
  const [showVehiclePanel, setShowVehiclePanel] = useState<boolean>(true);
  const [showGaragePanel, setShowGaragePanel] = useState<boolean>(true);
  const [showClientPanel, setShowClientPanel] = useState<boolean>(true);

  // Per-document emitter company profile (never changes global activeGarageId/settings)
  const hasExplicitSavedEmitter = Boolean(
    initialDoc?.emitterProfileId?.trim() || initialDoc?.emitterGarageId?.trim()
  );
  const hasManualProfileOverrideRef = useRef<boolean>(hasExplicitSavedEmitter);

  const initialVehicleMatch = initialDoc?.vehicleId
    ? vehicles.find((v) => v.id === initialDoc.vehicleId)
    : undefined;

  const initialAutoEmitter = useMemo(
    () =>
      resolveBillingEmitterForVehicle(initialVehicleMatch, {
        activeGarageId,
        fallbackSettings: garageSettings,
        garages,
        settingsByGarageId,
      }),
    // Only used for initial state bootstrap
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [emitterGarageId, setEmitterGarageId] = useState<string>(() => {
    if (hasExplicitSavedEmitter) {
      return (
        initialDoc?.emitterGarageId?.trim() ||
        initialDoc?.garageId?.trim() ||
        activeGarageId?.trim() ||
        garages[0]?.id ||
        garageSettings.garageId ||
        DEFAULT_GARAGE_ID
      );
    }
    return initialAutoEmitter.garageId;
  });

  const [emitterProfileId, setEmitterProfileId] = useState<string>(() => {
    if (hasExplicitSavedEmitter) {
      return initialDoc?.emitterProfileId?.trim() || '';
    }
    return initialAutoEmitter.profileId;
  });

  const selectedStockVehicle = useMemo(
    () =>
      selectedStockVehicleId
        ? vehicles.find((v) => v.id === selectedStockVehicleId)
        : undefined,
    [selectedStockVehicleId, vehicles]
  );

  // Keep default/vehicle-matched profile synced if cloud settings hydrate before user picks manually
  useEffect(() => {
    if (hasManualProfileOverrideRef.current || hasExplicitSavedEmitter) return;
    const auto = resolveBillingEmitterForVehicle(selectedStockVehicle, {
      activeGarageId,
      fallbackSettings: garageSettings,
      garages,
      settingsByGarageId,
    });
    if (auto.garageId && auto.garageId !== emitterGarageId) {
      setEmitterGarageId(auto.garageId);
    }
    if (auto.profileId !== emitterProfileId) {
      setEmitterProfileId(auto.profileId);
    }
  }, [
    activeGarageId,
    emitterGarageId,
    emitterProfileId,
    garageSettings,
    garages,
    hasExplicitSavedEmitter,
    selectedStockVehicle,
    settingsByGarageId,
  ]);

  useEffect(() => {
    if (emitterGarageId) {
      void onEnsureGarageSettings?.(emitterGarageId);
    }
  }, [emitterGarageId, onEnsureGarageSettings]);

  const emitterContextOptions = useMemo(
    () => ({
      garages,
      settingsByGarageId,
      overrideGarageId: emitterGarageId,
      overrideProfileId: emitterProfileId || undefined,
    }),
    [garages, settingsByGarageId, emitterGarageId, emitterProfileId]
  );

  const resolvedEmitter = useMemo(
    () =>
      resolveBillingEmitter(
        {
          garageId: initialDoc?.garageId || activeGarageId || undefined,
          emitterGarageId,
          emitterProfileId: emitterProfileId || undefined,
          emitterSnapshot: initialDoc?.emitterSnapshot,
        },
        garageSettings,
        emitterContextOptions
      ),
    [
      initialDoc?.garageId,
      initialDoc?.emitterSnapshot,
      activeGarageId,
      emitterGarageId,
      emitterProfileId,
      garageSettings,
      emitterContextOptions,
    ]
  );

  const companyProfileOptions = useMemo(
    () =>
      buildBillingCompanyProfileOptions({
        activeGarageId,
        fallbackSettings: garageSettings,
        garages,
        settingsByGarageId,
        defaultTag: L('par défaut', 'осн.', 'հիմն.', 'ძիր.'),
      }),
    [activeGarageId, garageSettings, garages, settingsByGarageId, lang]
  );

  const selectedCompanyProfileKey = useMemo(() => {
    const exactKey = encodeBillingEmitterOptionKey(
      emitterGarageId,
      emitterProfileId || resolvedEmitter.profileId || ''
    );
    if (companyProfileOptions.some((o) => o.key === exactKey)) {
      return exactKey;
    }
    const byGarage = companyProfileOptions.find((o) => o.garageId === emitterGarageId);
    return byGarage?.key || exactKey;
  }, [companyProfileOptions, emitterGarageId, emitterProfileId, resolvedEmitter.profileId]);

  const emitterCompanyProfileSelectOptions = useMemo(() => {
    const opts = companyProfileOptions.map((o) => ({
      value: o.key,
      label: o.label,
    }));
    if (selectedCompanyProfileKey && !opts.some((o) => o.value === selectedCompanyProfileKey)) {
      const meta = [resolvedEmitter.siret, resolvedEmitter.city].filter(Boolean).join(' · ');
      opts.unshift({
        value: selectedCompanyProfileKey,
        label: meta ? `${resolvedEmitter.name} · ${meta}` : resolvedEmitter.name,
      });
    }
    return opts;
  }, [companyProfileOptions, selectedCompanyProfileKey, resolvedEmitter.name, resolvedEmitter.siret, resolvedEmitter.city]);

  // Client state
  const [clientId, setClientId] = useState<string>(initialDoc?.clientId || '');
  const [clientType, setClientType] = useState<ClientType>(initialDoc?.clientType || 'individual');
  const [clientLastName, setClientLastName] = useState<string>(
    initialDoc?.clientLastName ||
      (initialDoc?.clientType !== 'company' && initialDoc?.clientName
        ? initialDoc.clientName.split(' ').slice(-1).join(' ')
        : '')
  );
  const [clientFirstName, setClientFirstName] = useState<string>(
    initialDoc?.clientFirstName ||
      (initialDoc?.clientType !== 'company' && initialDoc?.clientName
        ? initialDoc.clientName.split(' ').slice(0, -1).join(' ')
        : '')
  );
  const [clientCompanyName, setClientCompanyName] = useState<string>(
    initialDoc?.clientCompanyName ||
      (initialDoc?.clientType === 'company' ? initialDoc.clientName : '')
  );
  const [clientSiret, setClientSiret] = useState<string>(initialDoc?.clientSiret || '');
  const [clientPhone, setClientPhone] = useState<string>(initialDoc?.clientPhone || '');
  const [clientEmail, setClientEmail] = useState<string>(initialDoc?.clientEmail || '');
  const [clientAddress, setClientAddress] = useState<string>(initialDoc?.clientAddress || '');
  const [clientPostalCode, setClientPostalCode] = useState<string>(
    initialDoc?.clientPostalCode || ''
  );
  const [clientCity, setClientCity] = useState<string>(initialDoc?.clientCity || '');
  const [clientCountry, setClientCountry] = useState<string>(
    initialDoc?.clientCountry || 'France'
  );
  const [saveNewClientToDb, setSaveNewClientToDb] = useState<boolean>(false);
  const [clientSearchOpen, setClientSearchOpen] = useState<boolean>(false);
  const clientDropdownRef = useRef<HTMLDivElement | null>(null);

  // Labor rates
  const [laborRates, setLaborRates] = useState<BillingLaborRates>(configuredRates);
  const [selectedLaborTier, setSelectedLaborTier] = useState<BillingLaborRateTier>(
    initialDoc?.selectedLaborTier || 'T1'
  );
  const [appliedLaborRateHt, setAppliedLaborRateHt] = useState<string>(
    String(
      initialDoc?.appliedLaborRateHt ??
        configuredRates[
          (initialDoc?.selectedLaborTier || 'T1').toLowerCase() as 't1' | 't2' | 't3'
        ]
    )
  );
  const [isSavingRates, setIsSavingRates] = useState(false);

  // Catalog quick insert filter
  const [catalogSearch, setCatalogSearch] = useState('');

  // Lines
  const [lines, setLines] = useState<BillingDocumentLine[]>(() => {
    if (initialDoc?.lines && initialDoc.lines.length > 0) {
      return initialDoc.lines.map((l) => computeBillingLineAmounts(l));
    }
    return [
      computeBillingLineAmounts({
        id: generateId('bln'),
        type: 'piece',
        ref: '',
        designation: '',
        qty: 1,
        unitPriceHt: 0,
        vatRate: defaultVatRate,
        discountPercent: 0,
      }),
    ];
  });

  // Payment & Notes
  const [paymentMethod, setPaymentMethod] = useState<PurchasePaymentMethod | ''>(
    initialDoc?.paymentMethod || ''
  );
  const [paymentReference, setPaymentReference] = useState<string>(
    initialDoc?.paymentReference || ''
  );
  const [paymentStatus, setPaymentStatus] = useState<'unpaid' | 'partial' | 'paid'>(
    initialDoc?.paymentStatus || (initialDoc?.status === 'paid' ? 'paid' : 'unpaid')
  );
  const [notes, setNotes] = useState<string>(initialDoc?.notes || '');

  // UI helpers
  const [sivHelpOpen, setSivHelpOpen] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isConverting, setIsConverting] = useState(false);

  useEffect(() => {
    setLaborRates(configuredRates);
  }, [configuredRates]);

  useEffect(() => {
    if (!clientSearchOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (clientDropdownRef.current && !clientDropdownRef.current.contains(e.target as Node)) {
        setClientSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [clientSearchOpen]);

  const resolvedClientName = useMemo(() => {
    if (clientType === 'company') {
      return (
        clientCompanyName.trim() ||
        [clientFirstName.trim(), clientLastName.trim()].filter(Boolean).join(' ')
      );
    }
    return [clientFirstName.trim(), clientLastName.trim()].filter(Boolean).join(' ');
  }, [clientType, clientCompanyName, clientFirstName, clientLastName]);

  const matchingClients = useMemo(() => {
    const q = (clientType === 'company' ? clientCompanyName : clientLastName).trim().toLowerCase();
    if (!q) return clients.slice(0, 6);
    return clients
      .filter((c) => {
        const hay = `${c.name} ${c.companyName || ''} ${c.lastName || ''} ${c.firstName || ''} ${c.phone || ''} ${c.email || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 8);
  }, [clients, clientType, clientCompanyName, clientLastName]);

  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return catalogItems;
    return catalogItems.filter((item) =>
      `${item.name} ${item.ref || ''}`.toLowerCase().includes(q)
    );
  }, [catalogItems, catalogSearch]);

  const totals = useMemo(() => computeBillingDocumentTotals(lines), [lines]);

  const allowedStatuses = useMemo(
    () => getAllowedStatusesForBillingType(effectiveType),
    [effectiveType]
  );

  // Handlers
  const handleClearVehicle = () => {
    setSelectedStockVehicleId('');
    setVehicleMake('');
    setVehicleModel('');
    setVehiclePlate('');
    setVehicleVin('');
    setVehicleMileage('');
    if (!hasManualProfileOverrideRef.current) {
      const primary = resolveBillingEmitterForVehicle(null, {
        activeGarageId,
        fallbackSettings: garageSettings,
        garages,
        settingsByGarageId,
      });
      setEmitterGarageId(primary.garageId);
      setEmitterProfileId(primary.profileId);
    }
  };

  const handleSelectStockVehicle = (vehicleId: string) => {
    setSelectedStockVehicleId(vehicleId);
    if (!vehicleId) {
      if (!hasManualProfileOverrideRef.current) {
        const primary = resolveBillingEmitterForVehicle(null, {
          activeGarageId,
          fallbackSettings: garageSettings,
          garages,
          settingsByGarageId,
        });
        setEmitterGarageId(primary.garageId);
        setEmitterProfileId(primary.profileId);
      }
      return;
    }
    const chosen = vehicles.find((v) => v.id === vehicleId);
    if (!chosen) return;
    setVehicleMake(chosen.make || '');
    setVehicleModel(chosen.model || '');
    setVehiclePlate((chosen.registrationNumber || '').toUpperCase());
    setVehicleVin((chosen.vin || '').toUpperCase());
    setVehicleMileage(
      chosen.mileage !== undefined && chosen.mileage !== null ? String(chosen.mileage) : ''
    );
    hasManualProfileOverrideRef.current = false;
    const autoProfile = resolveBillingEmitterForVehicle(chosen, {
      activeGarageId,
      fallbackSettings: garageSettings,
      garages,
      settingsByGarageId,
    });
    setEmitterGarageId(autoProfile.garageId);
    setEmitterProfileId(autoProfile.profileId);
    if (autoProfile.garageId) {
      void onEnsureGarageSettings?.(autoProfile.garageId);
    }
  };

  const handlePickExistingClient = (c: Client) => {
    setClientId(c.id);
    setClientType(c.type || 'individual');
    if (c.type === 'company') {
      setClientCompanyName(c.companyName || c.name || '');
      setClientSiret(c.siret || '');
      setClientLastName(c.repLastName || c.lastName || '');
      setClientFirstName(c.repFirstName || c.firstName || '');
    } else {
      const parts = (c.name || '').trim().split(/\s+/);
      setClientFirstName(c.firstName || (parts.length > 1 ? parts.slice(0, -1).join(' ') : ''));
      setClientLastName(c.lastName || (parts.length > 1 ? parts[parts.length - 1] : c.name || ''));
      setClientCompanyName(c.companyName || '');
      setClientSiret(c.siret || '');
    }
    setClientPhone(c.phone || '');
    setClientEmail(c.email || '');
    setClientAddress(c.address || '');
    setClientPostalCode(c.postalCode || '');
    setClientCity(c.city || '');
    setClientCountry(c.country || 'France');
    setSaveNewClientToDb(false);
    setClientSearchOpen(false);
  };

  const handleClearClient = () => {
    setClientId('');
    setClientLastName('');
    setClientFirstName('');
    setClientCompanyName('');
    setClientSiret('');
    setClientPhone('');
    setClientEmail('');
    setClientAddress('');
    setClientPostalCode('');
    setClientCity('');
    setClientCountry('France');
    setSaveNewClientToDb(false);
  };

  const handleSelectLaborTier = (tier: BillingLaborRateTier) => {
    setSelectedLaborTier(tier);
    const rate = laborRates[tier.toLowerCase() as 't1' | 't2' | 't3'];
    setAppliedLaborRateHt(String(rate));
  };

  const handleSaveRates = async () => {
    if (!onSaveLaborRates) return;
    const numeric = Math.max(0, roundToTwo(parseBillingDecimal(appliedLaborRateHt)));
    const nextRates: BillingLaborRates = {
      ...laborRates,
      [selectedLaborTier.toLowerCase()]: numeric,
    };
    setLaborRates(nextRates);
    setIsSavingRates(true);
    try {
      await onSaveLaborRates(nextRates);
      onToast?.(
        L(
          `Tarif ${selectedLaborTier} (${formatBillingNumber(numeric, 2)} € HT) enregistré`,
          `Тариф ${selectedLaborTier} (${formatBillingNumber(numeric, 2)} € HT) сохранён`,
          `Սակագինը ${selectedLaborTier} պահպանվեց`,
          `ტარიფი ${selectedLaborTier} შენახულია`
        )
      );
    } finally {
      setIsSavingRates(false);
    }
  };

  const updateLine = (
    lineId: string,
    patch: Partial<BillingDocumentLine> & { _unitTtcOverride?: number }
  ) => {
    setLines((prev) =>
      prev.map((line) => {
        if (line.id !== lineId) return line;
        const nextType = patch.type ?? line.type;
        const nextVat =
          nextType === 'tax_siv'
            ? 0
            : line.type === 'tax_siv' && patch.type && patch.type !== 'tax_siv'
            ? defaultVatRate
            : patch.vatRate !== undefined
            ? Number(patch.vatRate)
            : line.vatRate;
        let nextUnitHt = patch.unitPriceHt !== undefined ? Number(patch.unitPriceHt) : line.unitPriceHt;
        if (patch._unitTtcOverride !== undefined) {
          nextUnitHt = computeUnitHtFromTtc(patch._unitTtcOverride, nextVat);
        }
        const nextQty =
          patch.qty !== undefined
            ? parseBillingDecimal(patch.qty)
            : parseBillingDecimal(line.qty);
        const { _unitTtcOverride: _omit, ...cleanPatch } = patch;
        return computeBillingLineAmounts({
          ...line,
          ...cleanPatch,
          type: nextType,
          qty: nextQty,
          hours: undefined,
          vatRate: nextVat,
          unitPriceHt: nextUnitHt,
        });
      })
    );
  };

  const addLine = (
    lineType: BillingLineType,
    preset?: {
      ref?: string;
      designation?: string;
      unitPriceHt?: number;
      vatRate?: number;
      purchaseCostHt?: number;
      catalogItemId?: string;
      laborTier?: BillingLaborRateTier;
    }
  ) => {
    const newLine = computeBillingLineAmounts({
      id: generateId('bln'),
      type: lineType,
      ref: preset?.ref || '',
      designation: preset?.designation || '',
      qty: 1,
      unitPriceHt: preset?.unitPriceHt ?? 0,
      vatRate: lineType === 'tax_siv' ? 0 : preset?.vatRate ?? defaultVatRate,
      discountPercent: 0,
      purchaseCostHt: preset?.purchaseCostHt,
      catalogItemId: preset?.catalogItemId,
      laborTier: preset?.laborTier,
    });
    setLines((prev) => {
      // If there's only one completely blank initial line, replace it on quick-insert
      if (
        prev.length === 1 &&
        !prev[0].designation.trim() &&
        !prev[0].ref?.trim() &&
        prev[0].unitPriceHt === 0
      ) {
        return [newLine];
      }
      return [...prev, newLine];
    });
  };

  const addLaborTierLine = (tier: BillingLaborRateTier) => {
    const rate =
      tier === selectedLaborTier
        ? Math.max(0, parseBillingDecimal(appliedLaborRateHt) || laborRates[tier.toLowerCase() as 't1' | 't2' | 't3'])
        : laborRates[tier.toLowerCase() as 't1' | 't2' | 't3'];
    addLine('labor', {
      ref: `MO-${tier}`,
      designation: `Main d'oeuvre atelier (${tier})`,
      unitPriceHt: rate,
      vatRate: defaultVatRate,
      laborTier: tier,
    });
  };

  const addCatalogItemLine = (item: BillingCatalogItem) => {
    const mappedType: BillingLineType =
      item.type === 'labor' ? 'labor' : item.type === 'forfait' ? 'forfait' : 'piece';
    addLine(mappedType, {
      ref: item.ref || '',
      designation: item.name,
      unitPriceHt: item.salePriceHt,
      vatRate: item.vatRate ?? defaultVatRate,
      purchaseCostHt: item.purchasePriceHt,
      catalogItemId: item.id,
    });
  };

  const removeLine = (lineId: string) => {
    setLines((prev) => prev.filter((l) => l.id !== lineId));
  };

  const buildPreviewDocument = (): BillingDocument => {
    const nowIso = new Date().toISOString();
    const vehicleLabel = [vehicleMake.trim(), vehicleModel.trim()].filter(Boolean).join(' ');
    const sanitizedLines = lines.map((l) => computeBillingLineAmounts(l));
    const computed = computeBillingDocumentTotals(sanitizedLines);
    const trimmedNum = docNumber.trim();
    const previewDocNumber =
      trimmedNum &&
      trimmedNum.toLowerCase() !== 'brouillon' &&
      trimmedNum.toUpperCase() !== 'APERÇU'
        ? trimmedNum
        : generateNextBillingNumber(effectiveType, existingDocs, issueDate || today);

    return {
      id: initialDoc?.id || 'preview',
      userId,
      garageId: initialDoc?.garageId || activeGarageId || emitterGarageId || DEFAULT_GARAGE_ID,
      emitterGarageId: emitterGarageId || undefined,
      emitterProfileId: resolvedEmitter.profileId || emitterProfileId || undefined,
      emitterSnapshot: buildBillingEmitterSnapshot(resolvedEmitter),
      docNumber: previewDocNumber,
      type: effectiveType,
      status,
      issueDate,
      dueDate: dueDate || undefined,
      vehicleId: selectedStockVehicleId || initialDoc?.vehicleId || undefined,
      vehicleLabel: vehicleLabel || undefined,
      vehicleMake: vehicleMake.trim() || undefined,
      vehicleModel: vehicleModel.trim() || undefined,
      vehiclePlate: vehiclePlate.trim() || undefined,
      vehicleVin: vehicleVin.trim() || undefined,
      vehicleMileage: vehicleMileage ? Number(vehicleMileage) : undefined,
      clientId: clientId || undefined,
      clientType,
      clientName: resolvedClientName || 'Client',
      clientLastName: clientLastName.trim() || undefined,
      clientFirstName: clientFirstName.trim() || undefined,
      clientCompanyName: clientCompanyName.trim() || undefined,
      clientSiret: clientSiret.trim() || undefined,
      clientPhone: clientPhone.trim() || undefined,
      clientEmail: clientEmail.trim() || undefined,
      clientAddress: clientAddress.trim() || undefined,
      clientPostalCode: clientPostalCode.trim() || undefined,
      clientCity: clientCity.trim() || undefined,
      clientCountry: clientCountry.trim() || undefined,
      selectedLaborTier,
      appliedLaborRateHt:
        resolveDisplayedLaborRateHt({
          lines: sanitizedLines,
          laborHt: computed.laborHt,
          appliedLaborRateHt: parseBillingDecimal(appliedLaborRateHt),
        }) ?? parseBillingDecimal(appliedLaborRateHt),
      lines: sanitizedLines,
      partsHt: computed.partsHt,
      laborHt: computed.laborHt,
      forfaitsHt: computed.forfaitsHt,
      sivTotal: computed.sivTotal,
      totalHt: computed.totalHt,
      totalTva: computed.totalTva,
      totalTtc: computed.totalTtc,
      paymentMethod,
      paymentReference: paymentReference.trim() || undefined,
      paymentStatus,
      notes: notes.trim() || undefined,
      createdAt: initialDoc?.createdAt || nowIso,
      updatedAt: nowIso,
    };
  };

  const handleSaveDocument = async () => {
    setValidationError(null);

    const activeLines = lines.filter(
      (l) => l.designation.trim() || Number(l.unitPriceHt) > 0 || Number(l.totalHt) > 0
    );

    if (activeLines.length === 0) {
      setValidationError(
        L(
          'Ajoutez au moins une ligne avec une désignation ou un montant.',
          'Добавьте хотя бы одну позицию с названием или суммой.',
          'Ավելացրեք առնվազն մեկ տող՝ նկարագրությամբ կամ գումարով։',
          'დაამატეთ მინიმუმ ერთი პოზიცია დასახელებით ან თანხით.'
        )
      );
      return;
    }

    if (effectiveType === 'facture' && status !== 'draft' && !paymentMethod) {
      setValidationError(
        L(
          'Mode de paiement obligatoire pour émettre la facture (ou passez le statut en Brouillon).',
          'Для выставления счёта (Facture) укажите способ оплаты или сохраните документ как Черновик.',
          'Հաշիվ-ապրանքագիր թողարկելու համար ընտրեք վճարման եղանակը կամ պահպանեք որպես սևագիր։',
          'ინვოისის გამოსაწერად მიუთითეთ გადახდის მეთოდი ან შეინახეთ შავ ვერსიად.'
        )
      );
      return;
    }

    setIsSaving(true);
    try {
      let linkedClientId = clientId;
      if (!linkedClientId && saveNewClientToDb && resolvedClientName) {
        const existingBySiret =
          clientType === 'company'
            ? findDuplicateClientBySiret(clientSiret, clients)
            : null;
        if (existingBySiret) {
          linkedClientId = existingBySiret.id;
          setClientId(existingBySiret.id);
        } else {
          const createdClient = await onAddClient({
            userId,
            garageId: activeGarageId || undefined,
            type: clientType,
            name: resolvedClientName,
            lastName: clientLastName.trim() || undefined,
            firstName: clientFirstName.trim() || undefined,
            companyName: clientCompanyName.trim() || undefined,
            siret: clientSiret.trim() || undefined,
            phone: clientPhone.trim() || undefined,
            email: clientEmail.trim() || undefined,
            address: clientAddress.trim() || undefined,
            postalCode: clientPostalCode.trim() || undefined,
            city: clientCity.trim() || undefined,
            country: clientCountry.trim() || 'France',
          });
          linkedClientId = createdClient.id;
          setClientId(createdClient.id);
        }
      }

      const finalStatus: BillingDocumentStatus =
        effectiveType === 'facture' && paymentStatus === 'paid' && status !== 'draft'
          ? 'paid'
          : status;

      const vehicleLabel = [vehicleMake.trim(), vehicleModel.trim()].filter(Boolean).join(' ');

      const saved = await saveBillingDocument(
        {
          id: mode === 'edit' ? initialDoc?.id : undefined,
          userId,
          garageId: initialDoc?.garageId || activeGarageId || emitterGarageId || DEFAULT_GARAGE_ID,
          emitterGarageId: emitterGarageId || undefined,
          emitterProfileId: resolvedEmitter.profileId || emitterProfileId || undefined,
          emitterSnapshot: buildBillingEmitterSnapshot(resolvedEmitter),
          docNumber: docNumber.trim() || undefined,
          type: effectiveType,
          status: finalStatus,
          issueDate,
          dueDate: dueDate || undefined,
          vehicleId: selectedStockVehicleId || initialDoc?.vehicleId || undefined,
          vehicleLabel: vehicleLabel || undefined,
          vehicleMake: vehicleMake.trim() || undefined,
          vehicleModel: vehicleModel.trim() || undefined,
          vehiclePlate: vehiclePlate.trim() || undefined,
          vehicleVin: vehicleVin.trim() || undefined,
          vehicleMileage: vehicleMileage ? Number(vehicleMileage) : undefined,
          clientId: linkedClientId || undefined,
          clientType,
          clientName: resolvedClientName || 'Client',
          clientLastName: clientLastName.trim() || undefined,
          clientFirstName: clientFirstName.trim() || undefined,
          clientCompanyName: clientCompanyName.trim() || undefined,
          clientSiret: clientSiret.trim() || undefined,
          clientPhone: clientPhone.trim() || undefined,
          clientEmail: clientEmail.trim() || undefined,
          clientAddress: clientAddress.trim() || undefined,
          clientPostalCode: clientPostalCode.trim() || undefined,
          clientCity: clientCity.trim() || undefined,
          clientCountry: clientCountry.trim() || undefined,
          selectedLaborTier,
          appliedLaborRateHt:
            resolveDisplayedLaborRateHt({
              lines: activeLines,
              laborHt: computeBillingDocumentTotals(activeLines).laborHt,
              appliedLaborRateHt: parseBillingDecimal(appliedLaborRateHt),
            }) ?? parseBillingDecimal(appliedLaborRateHt),
          lines: activeLines,
          paymentMethod,
          paymentReference: paymentReference.trim() || undefined,
          paymentStatus: effectiveType === 'facture' ? paymentStatus : undefined,
          notes: notes.trim() || undefined,
          convertedFromId: initialDoc?.convertedFromId,
          convertedFromNumber: initialDoc?.convertedFromNumber,
          convertedToId: initialDoc?.convertedToId,
          convertedToNumber: initialDoc?.convertedToNumber,
          existingDocs,
        },
        userEmail
      );

      onSaved(saved);
    } catch (err) {
      console.error('saveBillingDocument error:', err);
      let detail = '';
      if (err instanceof Error && err.message) {
        try {
          const parsed = JSON.parse(err.message) as {
            error?: string;
            operationType?: string;
            path?: string;
          };
          const parts = [
            parsed?.error || err.message,
            parsed?.operationType && parsed?.path
              ? `${parsed.operationType} ${parsed.path}`
              : parsed?.path || '',
          ].filter(Boolean);
          detail = parts.join(' · ');
        } catch {
          detail = err.message;
        }
      }
      const baseMsg = L(
        'Impossible d’enregistrer le document.',
        'Не удалось сохранить документ.',
        'Հնարավոր չեղավ պահպանել փաստաթուղթը։',
        'დოკუმენტის შენახვა ვერ მოხერխდა.'
      );
      setValidationError(detail ? `${baseMsg} (${detail})` : baseMsg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleConvertToFacture = async () => {
    if (!initialDoc || (effectiveType !== 'devis' && effectiveType !== 'odr')) return;
    setIsConverting(true);
    try {
      const facture = await convertBillingDocumentToFacture(
        buildPreviewDocument(),
        existingDocs,
        configuredRates.defaultDueDays,
        userEmail
      );
      onToast?.(
        L(
          `Document converti en Facture ${facture.docNumber}`,
          `Документ преобразован в счёт ${facture.docNumber}`,
          `Փաստաթուղթը փոխարկվեց ${facture.docNumber} հաշվի`,
          `დოკუმენტი გარდაიქმნა ინვოისად ${facture.docNumber}`
        )
      );
      onConverted?.(facture);
    } finally {
      setIsConverting(false);
    }
  };

  const pageHeading =
    mode === 'edit'
      ? `${L('Modifier', 'Редактировать', 'Խմբագրել', 'რედაქტირება')} ${getBillingTypeLabel(effectiveType, lang)} ${initialDoc?.docNumber || ''}`
      : effectiveType === 'devis'
      ? L('Nouveau Devis', 'Новая смета (Devis)', 'Նոր նախահաշիվ', 'ახალი ხარჯთაღრიცხვა')
      : effectiveType === 'odr'
      ? L('Nouvel Ordre de réparation', 'Новый заказ-наряд (ODR)', 'Նոր վերանորոգման պատվեր', 'ახალი შეკვეთა-განწესი')
      : L('Nouvelle Facture', 'Новый счёт (Facture)', 'Նոր հաշիվ-ապրանքագիր', 'ახალი ინვოისი');

  const paymentMethodOptions: Array<{ value: string; label: string }> = [
    { value: '', label: getBillingPaymentMethodLabel('', lang) },
    { value: 'card', label: getBillingPaymentMethodLabel('card', lang) },
    { value: 'bank_transfer', label: getBillingPaymentMethodLabel('bank_transfer', lang) },
    { value: 'cash', label: getBillingPaymentMethodLabel('cash', lang) },
    { value: 'check', label: getBillingPaymentMethodLabel('check', lang) },
    { value: 'financing', label: getBillingPaymentMethodLabel('financing', lang) },
    { value: 'other', label: getBillingPaymentMethodLabel('other', lang) },
  ];

  const paymentStatusOptions: Array<{ value: 'unpaid' | 'partial' | 'paid'; label: string }> = [
    { value: 'unpaid', label: getBillingPaymentStatusLabel('unpaid', lang) },
    { value: 'partial', label: getBillingPaymentStatusLabel('partial', lang) },
    { value: 'paid', label: getBillingPaymentStatusLabel('paid', lang) },
  ];

  const lineTypeOptions: Array<{ value: BillingLineType; label: string }> = [
    { value: 'piece', label: L('Pièce', 'Запчасть', 'Մաս', 'ნაწილი') },
    { value: 'labor', label: L('MO', 'Работа', 'Աշխ.', 'სამუშაო') },
    { value: 'forfait', label: L('Forfait', 'Пакет', 'Փաթեթ', 'პაკეტი') },
    { value: 'tax_siv', label: L('Taxe CG', 'Налог SIV', 'SIV', 'SIV') },
  ];

  return (
    <div data-testid="billing-editor-page" className="space-y-5 pb-12">
      {/* Top Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <button
            type="button"
            data-testid="billing-editor-back-btn"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--foreground)] transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{L('Retour documents', 'Назад к документам', 'Վերադառնալ փաստաթղթերին', 'დოკუმენტებზე დაბრუნება')}</span>
          </button>

          <div className="min-w-0 flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--foreground)] truncate">
              {pageHeading}
            </h1>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold uppercase tracking-wider ${getBillingTypeBadgeClass(
                effectiveType
              )}`}
            >
              {getBillingTypeLabel(effectiveType, lang)}
            </span>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold uppercase tracking-wider ${getBillingStatusBadgeClass(
                status
              )}`}
            >
              {getBillingStatusLabel(status, lang)}
            </span>
          </div>
        </div>

        {/* Status & Issue Date Quick Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="w-40">
            <ThemedSelect
              testId="billing-editor-status-select"
              ariaLabel={L('Statut du document', 'Статус документа', 'Փաստաթղթի կարգավիճակը', 'დოკუმენტის სტატუსი')}
              value={status}
              onChange={(val) => {
                const next = val as BillingDocumentStatus;
                setStatus(next);
                if (effectiveType === 'facture') {
                  if (next === 'paid') setPaymentStatus('paid');
                  else if (paymentStatus === 'paid') setPaymentStatus('unpaid');
                }
              }}
              options={allowedStatuses.map((s) => ({
                value: s,
                label: getBillingStatusLabel(s, lang),
              }))}
              triggerClassName="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--card)] text-xs font-semibold text-[var(--foreground)]"
            />
          </div>

          <input
            type="date"
            data-testid="billing-editor-issue-date"
            value={issueDate}
            onChange={(e) => {
              const nextIssue = e.target.value;
              setIssueDate(nextIssue);
              if (mode === 'create' && !docNumberEditedRef.current && nextIssue) {
                setDocNumber(generateNextBillingNumber(effectiveType, existingDocs, nextIssue));
              }
              if (effectiveType === 'facture' && nextIssue) {
                setDueDate(computeDueDate(nextIssue, configuredRates.defaultDueDays));
              }
            }}
            className="h-9 px-2.5 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--card)] text-xs font-medium text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
          />

          <input
            type="text"
            data-testid="billing-editor-docnumber"
            inputMode="numeric"
            value={docNumber}
            onChange={(e) => {
              docNumberEditedRef.current = true;
              setDocNumber(e.target.value);
            }}
            placeholder={autoSuggestedNumber}
            {...getNoAutofillProps('billing_doc_number')}
            className="h-9 w-36 px-2.5 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--card)] text-xs font-mono text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
          />
        </div>
      </div>

      {validationError && (
        <div
          role="alert"
          data-testid="billing-editor-error"
          className="rounded-[var(--ag-card-radius)] border border-[var(--ag-expense-color)]/40 bg-[var(--ag-expense-color)]/10 px-4 py-3 text-xs font-medium text-[var(--ag-expense-color)] flex items-center justify-between gap-3"
        >
          <span>{validationError}</span>
          <button
            type="button"
            onClick={() => setValidationError(null)}
            className="p-1 rounded-md hover:bg-[var(--ag-expense-color)]/20 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main 2-column Editor Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: Emitter Garage + Vehicle + Client + Lines + Payment + Notes */}
        <div className="xl:col-span-8 space-y-4">
          {/* 0. PROFIL ENTREPRISE ÉMETTEUR (scoped ONLY to this document) */}
          <section
            data-testid="billing-emitter-garage-section"
            className="rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)] overflow-hidden"
          >
            <div
              className={`px-4 py-3 flex flex-wrap items-center justify-between gap-2 ${
                showGaragePanel ? 'border-b border-[var(--border)]/70' : ''
              }`}
            >
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--foreground)] min-w-0">
                <Building2 className="w-4 h-4 text-[var(--primary)] shrink-0" />
                <span>
                  {L('Profil entreprise', 'Профиль компании', 'Ընկերության պրոֆիլ', 'კომպանիის პროფილი')}
                </span>
                <span
                  data-testid="billing-emitter-garage-badge"
                  className="ml-1 px-2 py-0.5 rounded-md bg-[var(--surface-muted)] text-[11px] font-semibold normal-case text-[var(--foreground)] truncate max-w-[280px]"
                >
                  {resolvedEmitter.name}
                  {resolvedEmitter.city ? ` · ${resolvedEmitter.city}` : ''}
                </span>
              </div>

              <button
                type="button"
                data-testid="billing-toggle-garage-btn"
                aria-expanded={showGaragePanel}
                onClick={() => setShowGaragePanel((p) => !p)}
                className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--primary)] hover:underline cursor-pointer shrink-0"
              >
                <span>
                  {showGaragePanel
                    ? L('Masquer', 'Свернуть', 'Թաքցնել', 'დამალვა')
                    : L('Afficher', 'Развернуть', 'Ցույց տալ', 'ჩვენება')}
                </span>
                {showGaragePanel ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {showGaragePanel && (
              <div className="p-4 space-y-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                    {L(
                      'Profil entreprise',
                      'Профиль компании',
                      'Ընկերության պրոֆիլ',
                      'კომպանիის პროფილი'
                    )}
                  </label>
                  <ThemedSelect
                    testId="billing-emitter-profile-select"
                    ariaLabel={L(
                      'Profil entreprise',
                      'Профиль компании',
                      'Ընկերության պրոֆիլ',
                      'კომպանիის პროფილი'
                    )}
                    value={selectedCompanyProfileKey}
                    onChange={(nextKey) => {
                      hasManualProfileOverrideRef.current = true;
                      const parsed = decodeBillingEmitterOptionKey(nextKey);
                      setEmitterGarageId(parsed.garageId);
                      setEmitterProfileId(parsed.profileId);
                      if (parsed.garageId) {
                        void onEnsureGarageSettings?.(parsed.garageId);
                      }
                    }}
                    options={emitterCompanyProfileSelectOptions}
                    triggerClassName="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs font-semibold text-[var(--foreground)]"
                  />
                </div>

                {/* Resolved real company profile card */}
                <div
                  data-testid="billing-emitter-preview-summary"
                  className="rounded-[var(--ag-button-radius)] border border-[var(--border)]/70 bg-[var(--surface-muted)]/35 px-3 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {resolvedEmitter.logoDataUrl && (
                      <img
                        src={resolvedEmitter.logoDataUrl}
                        alt={resolvedEmitter.name}
                        className="h-8 w-auto max-w-[90px] object-contain rounded bg-white px-1 py-0.5 border border-[var(--border)]/50 shrink-0"
                      />
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-bold text-[var(--foreground)] truncate">
                        {resolvedEmitter.name}
                      </div>
                      <div className="text-[11px] text-[var(--muted-foreground)] truncate">
                        {[
                          resolvedEmitter.street,
                          resolvedEmitter.cityLine,
                          resolvedEmitter.phone,
                          resolvedEmitter.email,
                        ]
                          .filter(Boolean)
                          .join(' · ') ||
                          L(
                            'Complétez les coordonnées dans Paramètres',
                            'Заполните реквизиты в Настройках гаража',
                            'Լրացրեք տվյալները կարգավորումներում',
                            'შეავსეთ რეკვიზიტები პარամეტրებში'
                          )}
                      </div>
                    </div>
                  </div>

                  <div className="text-[11px] text-[var(--muted-foreground)] font-mono shrink-0">
                    {[
                      resolvedEmitter.siret ? `SIRET ${resolvedEmitter.siret}` : '',
                      resolvedEmitter.vatNumber ? `TVA ${resolvedEmitter.vatNumber}` : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                </div>

                <p className="text-[11px] text-[var(--muted-foreground)]">
                  {L(
                    'Sélection appliquée uniquement à ce document — ne modifie pas votre profil ou garage actif global.',
                    'Выбор применяется только к этому счёту и не меняет активный профиль компании в общих настройках.',
                    'Ընտրությունը կիրառվում է միայն այս փաստաթղթի համար։',
                    'არჩევანი მოქმედებს მხოლოდ ამ დოკუმენტზე.'
                  )}
                </p>
              </div>
            )}
          </section>

          {/* 1. VÉHICULE */}
          <section className="rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)] overflow-hidden">
            <div className={`px-4 py-3 flex items-center justify-between gap-2 ${showVehiclePanel ? 'border-b border-[var(--border)]/70' : ''}`}>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--foreground)]">
                <Car className="w-4 h-4 text-[var(--primary)]" />
                <span>{L('Véhicule', 'Автомобиль', 'Ավտոմեքենա', 'ავტომობილი')}</span>
                {(vehicleMake || vehicleModel || vehiclePlate) && (
                  <span className="ml-1 px-2 py-0.5 rounded-md bg-[var(--surface-muted)] text-[11px] font-semibold normal-case text-[var(--foreground)]">
                    {[vehicleMake, vehicleModel].filter(Boolean).join(' ')}{' '}
                    {vehiclePlate ? `· ${vehiclePlate}` : ''}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                {(vehicleMake || vehicleModel || vehiclePlate || vehicleMileage || vehicleVin) && (
                  <button
                    type="button"
                    data-testid="billing-clear-vehicle-btn"
                    onClick={handleClearVehicle}
                    className="text-[11px] font-semibold text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] transition cursor-pointer"
                  >
                    {L('Effacer', 'Очистить', 'Մաքրել', 'გასუფთავება')}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="billing-toggle-vehicle-btn"
                  aria-expanded={showVehiclePanel}
                  onClick={() => setShowVehiclePanel((p) => !p)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--primary)] hover:underline cursor-pointer"
                >
                  <span>
                    {showVehiclePanel
                      ? L('Masquer', 'Свернуть', 'Թաքցնել', 'დამალვა')
                      : L('Afficher', 'Развернуть', 'Ցույց տալ', 'ჩვენება')}
                  </span>
                  {showVehiclePanel ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {showVehiclePanel && (
              <div className="p-4 space-y-3">
                {vehicles.length > 0 && (
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                      {L(
                        'Choisir un véhicule du parc (pré-remplissage)',
                        'Выбрать авто из наличия (автозаполнение)',
                        'Ընտրել ավտոմեքենա պարկից (ավտոլրացում)',
                        'აირჩიეთ ავტომობილი პარკიდან (ავტოშევსება)'
                      )}
                    </label>
                    <ThemedSelect
                      testId="billing-stock-vehicle-select"
                      ariaLabel={L(
                        'Choisir un véhicule du parc',
                        'Выбрать авто из наличия',
                        'Ընտրել ավտոմեքենա պարկից',
                        'აირჩიეთ ავტომობილი პარკიდან'
                      )}
                      value={selectedStockVehicleId}
                      onChange={handleSelectStockVehicle}
                      options={[
                        {
                          value: '',
                          label: L(
                            'Saisie manuelle ou sélectionner un véhicule...',
                            'Ввод вручную или выберите автомобиль...',
                            'Ձեռքով մուտքագրում կամ ընտրեք մեքենան...',
                            'ხელით შეყვანა ან აირჩიეთ ავტომობილი...'
                          ),
                        },
                        ...vehicles.map((v) => ({
                          value: v.id,
                          label: `${v.make} ${v.model}${v.year ? ` (${v.year})` : ''}${
                            v.registrationNumber ? ` · ${v.registrationNumber}` : ''
                          }`,
                        })),
                      ]}
                      triggerClassName="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs font-semibold text-[var(--foreground)]"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                      {L('Immatriculation', 'Госномер (Immat)', 'Համարանիշ', 'სანომრე ნიშანი')}
                    </label>
                    <input
                      type="text"
                      data-testid="billing-vehicle-plate-input"
                      value={vehiclePlate}
                      onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())}
                      placeholder="FS-624-VV"
                      {...getNoAutofillProps('billing_vehicle_plate')}
                      className="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs font-mono uppercase text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                      {L('Marque', 'Марка', 'Մակնիշ', 'მარკა')}
                    </label>
                    <input
                      type="text"
                      data-testid="billing-vehicle-make-input"
                      value={vehicleMake}
                      onChange={(e) => setVehicleMake(e.target.value)}
                      placeholder="Ex: Citroën"
                      {...getNoAutofillProps('billing_vehicle_make')}
                      className="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                      {L('Modèle', 'Модель', 'Մոդել', 'მოდელი')}
                    </label>
                    <input
                      type="text"
                      data-testid="billing-vehicle-model-input"
                      value={vehicleModel}
                      onChange={(e) => setVehicleModel(e.target.value)}
                      placeholder="Ex: C4"
                      {...getNoAutofillProps('billing_vehicle_model')}
                      className="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                      {L('Kilométrage', 'Пробег (км)', 'Վազք', 'გარბენი')}
                    </label>
                    <input
                      type="number"
                      min="0"
                      data-testid="billing-vehicle-mileage-input"
                      value={vehicleMileage}
                      onChange={(e) => setVehicleMileage(e.target.value)}
                      placeholder="85000"
                      className="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                      {L(
                        'VIN (optionnel)',
                        'VIN (необязательно)',
                        'VIN (ոչ պարտադիր)',
                        'VIN (არასავალდებულო)'
                      )}
                    </label>
                    <input
                      type="text"
                      data-testid="billing-vehicle-vin-input"
                      value={vehicleVin}
                      onChange={(e) => setVehicleVin(e.target.value.toUpperCase())}
                      placeholder="VF7..."
                      {...getNoAutofillProps('billing_vehicle_vin')}
                      className="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs font-mono uppercase text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                    />
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* 2. CLIENT */}
          <section
            data-testid="billing-client-section"
            className="rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)] overflow-hidden"
          >
            <div
              className={`px-4 py-3 flex flex-wrap items-center justify-between gap-2 ${
                showClientPanel ? 'border-b border-[var(--border)]/70' : ''
              }`}
            >
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--foreground)] min-w-0">
                <User className="w-4 h-4 text-[var(--primary)] shrink-0" />
                <span>{L('Client', 'Клиент', 'Հաճախորդ', 'კლიენტი')}</span>
                {resolvedClientName ? (
                  <span
                    data-testid="billing-client-summary-badge"
                    className="ml-1 px-2 py-0.5 rounded-md bg-[var(--surface-muted)] text-[11px] font-semibold normal-case text-[var(--foreground)] truncate max-w-[260px]"
                  >
                    {resolvedClientName}
                  </span>
                ) : !showClientPanel ? (
                  <span
                    data-testid="billing-client-summary-hint"
                    className="ml-1 text-[11px] font-medium normal-case text-[var(--muted-foreground)]"
                  >
                    {L(
                      'Aucun client renseigné',
                      'Клиент не указан',
                      'Հաճախորդ նշված չէ',
                      'კლიენტი მითითებული არ არის'
                    )}
                  </span>
                ) : null}
                {clientId && (
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--ag-profit-color)]/15 text-[var(--ag-profit-color)] text-[10px] font-bold normal-case">
                    <Check className="w-2.5 h-2.5" />
                    {L('Lié à la fiche client', 'Связан с базой клиентов', 'Կապված է բազայի հետ', 'ბაზასთან მიბმულია')}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {(clientId ||
                  clientLastName ||
                  clientFirstName ||
                  clientCompanyName ||
                  clientSiret ||
                  clientPhone ||
                  clientEmail ||
                  clientAddress ||
                  clientPostalCode ||
                  clientCity) && (
                  <button
                    type="button"
                    data-testid="billing-clear-client-btn"
                    onClick={handleClearClient}
                    className="text-[11px] font-semibold text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] transition cursor-pointer"
                  >
                    {L('Effacer', 'Очистить', 'Մաքրել', 'გასუფთავება')}
                  </button>
                )}
                <button
                  type="button"
                  data-testid="billing-toggle-client-btn"
                  aria-expanded={showClientPanel}
                  onClick={() => setShowClientPanel((p) => !p)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[var(--primary)] hover:underline cursor-pointer"
                >
                  <span>
                    {showClientPanel
                      ? L('Masquer', 'Свернуть', 'Թաքցնել', 'დამალვა')
                      : L('Afficher', 'Развернуть', 'Ցույց տալ', 'ჩვენება')}
                  </span>
                  {showClientPanel ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {showClientPanel && (
              <div className="p-4 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/50 p-0.5">
                    <button
                      type="button"
                      data-testid="billing-client-type-individual"
                      onClick={() => setClientType('individual')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[calc(var(--ag-button-radius)-2px)] text-xs font-semibold transition cursor-pointer ${
                        clientType === 'individual'
                          ? 'bg-[var(--card)] text-[var(--foreground)] shadow-sm'
                          : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                      }`}
                    >
                      <User className="w-3.5 h-3.5" />
                      <span>{L('Particulier', 'Физ. лицо', 'Անհատ', 'ფიზ. პირი')}</span>
                    </button>
                    <button
                      type="button"
                      data-testid="billing-client-type-company"
                      onClick={() => setClientType('company')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-[calc(var(--ag-button-radius)-2px)] text-xs font-semibold transition cursor-pointer ${
                        clientType === 'company'
                          ? 'bg-[var(--card)] text-[var(--foreground)] shadow-sm'
                          : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      <span>{L('Pro', 'Юр. лицо (Pro)', 'Կազմակերպություն', 'იურ. პირი (Pro)')}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {clientType === 'company' ? (
                <>
                  <div className="relative" ref={clientDropdownRef}>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                      {L('Raison sociale', 'Название компании', 'Կազմակերպության անուն', 'კომპანიის დასახელება')}
                    </label>
                    <input
                      type="text"
                      data-testid="billing-client-company-input"
                      value={clientCompanyName}
                      onFocus={() => setClientSearchOpen(true)}
                      onChange={(e) => {
                        setClientCompanyName(e.target.value);
                        setClientId('');
                        setClientSearchOpen(true);
                      }}
                      placeholder={L('Tapez pour rechercher...', 'Введите для поиска или названия...', 'Մուտքագրեք որոնելու համար...', 'აკრიფეთ მოსაძებნად...')}
                      {...getNoAutofillProps('billing_client_company')}
                      className="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                    />
                    {clientSearchOpen && matchingClients.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 z-30 rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-2xl max-h-52 overflow-y-auto p-1">
                        {matchingClients.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => handlePickExistingClient(c)}
                            className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[var(--surface-muted)] transition flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[var(--foreground)] truncate">
                                {c.companyName || c.name}
                              </div>
                              <div className="text-[11px] text-[var(--muted-foreground)] truncate">
                                {[c.phone, c.email, c.city].filter(Boolean).join(' · ')}
                              </div>
                            </div>
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--muted-foreground)] shrink-0">
                              {c.type === 'company' ? 'Pro' : 'Part.'}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                      SIRET
                    </label>
                    <input
                      type="text"
                      value={clientSiret}
                      onChange={(e) => setClientSiret(e.target.value)}
                      placeholder="14 chiffres"
                      {...getNoAutofillProps('billing_client_siret')}
                      className="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs font-mono text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="relative" ref={clientDropdownRef}>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                      {L('Nom', 'Фамилия', 'Ազգանուն', 'გვარი')}
                    </label>
                    <input
                      type="text"
                      data-testid="billing-client-lastname-input"
                      value={clientLastName}
                      onFocus={() => setClientSearchOpen(true)}
                      onChange={(e) => {
                        setClientLastName(e.target.value);
                        setClientId('');
                        setClientSearchOpen(true);
                      }}
                      placeholder={L('Tapez pour rechercher...', 'Введите для поиска...', 'Մուտքագրեք որոնելու համար...', 'აკრიფეთ მოსაძებნად...')}
                      {...getNoAutofillProps('billing_client_lastname')}
                      className="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                    />
                    {clientSearchOpen && matchingClients.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 z-30 rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-2xl max-h-52 overflow-y-auto p-1">
                        {matchingClients.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => handlePickExistingClient(c)}
                            className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-[var(--surface-muted)] transition flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[var(--foreground)] truncate">
                                {c.name}
                              </div>
                              <div className="text-[11px] text-[var(--muted-foreground)] truncate">
                                {[c.phone, c.email, c.city].filter(Boolean).join(' · ')}
                              </div>
                            </div>
                            <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--muted-foreground)] shrink-0">
                              {c.type === 'company' ? 'Pro' : 'Part.'}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                      {L('Prénom', 'Имя', 'Անուն', 'სახელი')}
                    </label>
                    <input
                      type="text"
                      data-testid="billing-client-firstname-input"
                      value={clientFirstName}
                      onChange={(e) => setClientFirstName(e.target.value)}
                      placeholder={L('Prénom', 'Имя', 'Անուն', 'სახელი')}
                      {...getNoAutofillProps('billing_client_firstname')}
                      className="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                  {L('Téléphone', 'Телефон', 'Հեռախոս', 'ტელეფონი')}
                </label>
                <input
                  type="text"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="06 00 00 00 00"
                  {...getNoAutofillProps('billing_client_phone')}
                  className="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="client@exemple.fr"
                  {...getNoAutofillProps('billing_client_email')}
                  className="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                  {L('Adresse', 'Адрес', 'Հասցե', 'მისამართი')}
                </label>
                <input
                  type="text"
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                  placeholder={L('Rue, numéro...', 'Улица, дом...', 'Փողոց...', 'ქუჩა...')}
                  {...getNoAutofillProps('billing_client_address')}
                  className="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                  {L('CP', 'Индекс', 'Փոստ.', 'ინდ.')}
                </label>
                <input
                  type="text"
                  value={clientPostalCode}
                  onChange={(e) => setClientPostalCode(e.target.value)}
                  placeholder="69000"
                  {...getNoAutofillProps('billing_client_postal')}
                  className="w-full h-9 px-2.5 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                  {L('Ville', 'Город', 'Քաղաք', 'ქალაქი')}
                </label>
                <input
                  type="text"
                  value={clientCity}
                  onChange={(e) => setClientCity(e.target.value)}
                  placeholder="Lyon"
                  {...getNoAutofillProps('billing_client_city')}
                  className="w-full h-9 px-2.5 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                  {L('Pays', 'Страна', 'Երկիր', 'ქვეყანა')}
                </label>
                <input
                  type="text"
                  value={clientCountry}
                  onChange={(e) => setClientCountry(e.target.value)}
                  {...getNoAutofillProps('billing_client_country')}
                  className="w-full h-9 px-2.5 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                />
              </div>
            </div>

            {!clientId && resolvedClientName && (
              <label className="inline-flex items-center gap-2 text-xs text-[var(--muted-foreground)] cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={saveNewClientToDb}
                  onChange={(e) => setSaveNewClientToDb(e.target.checked)}
                  className="rounded border-[var(--border)] accent-[var(--primary)]"
                />
                <span>
                  {L(
                    'Enregistrer aussi ce nouveau client dans le module Clients',
                    'Также сохранить этого клиента в базу клиентов',
                    'Պահպանել նաև հաճախորդների բազայում',
                    'ასევე შეინახეთ კლიენტების ბაზაში'
                  )}
                </span>
              </label>
            )}
              </div>
            )}
          </section>

          {/* 3. LIGNES & TOTAUX */}
          <section className="rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)] p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--foreground)]">
                <FileText className="w-4 h-4 text-[var(--primary)]" />
                <span>{L('Lignes du document', 'Позиции документа', 'Փաստաթղթի տողերը', 'დოკუმენტის პოზიციები')}</span>
              </div>
              <span className="text-[11px] text-[var(--muted-foreground)]">
                {lines.length} {L('ligne(s)', 'строк(а)', 'տող', 'სტრიქონი')}
              </span>
            </div>

            {/* Responsive Editable Lines Table */}
            <div data-testid="billing-lines-scroll-wrap" className="overflow-x-auto -mx-2 px-2">
              <table className="w-full min-w-[650px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                    <th className="py-2 pr-1.5 w-[78px]">{L('Type', 'Тип', 'Տեսակ', 'ტიპი')}</th>
                    <th className="py-2 pr-1.5 w-[68px]">{L('Réf', 'Арт.', 'Կոդ', 'კოდი')}</th>
                    <th className="py-2 pr-1.5 min-w-[165px]">{L('Description', 'Наименование', 'Անվանում', 'დასახელება')}</th>
                    <th className="py-2 pr-1.5 w-16 text-right">{L('Qté', 'Кол-во', 'Քանակ', 'რაოდ.')}</th>
                    <th className="py-2 pr-1.5 w-[70px] text-right">{L('PU HT', 'Цена HT', 'Գին HT', 'ფასი HT')}</th>
                    <th className="py-2 pr-1.5 w-[70px] text-right">{L('PU TTC', 'Цена TTC', 'Գին TTC', 'ფასი TTC')}</th>
                    <th className="py-2 pr-1.5 w-12 text-right">{L('Rem%', 'Ск%', 'Զեղչ%', 'ფასდ%')}</th>
                    <th className="py-2 pr-1.5 w-[72px] text-right">{L('Total HT', 'Итого HT', 'Ընդ. HT', 'სულ HT')}</th>
                    <th className="py-2 pr-1.5 w-[72px] text-right text-[var(--primary)]">
                      {L('Total TTC', 'Итого TTC', 'Ընդ. TTC', 'სულ TTC')}
                    </th>
                    <th className="py-2 w-7" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]/50">
                  {lines.map((line, index) => {
                    const unitTtc = computeUnitTtcFromHt(line.unitPriceHt, line.vatRate);
                    const isLabor = line.type === 'labor';
                    return (
                      <tr key={line.id} data-testid={`billing-line-row-${index}`} className="align-middle">
                        <td className="py-2 pr-1.5">
                          <ThemedSelect
                            ariaLabel={L('Type de ligne', 'Тип строки', 'Տողի տեսակ', 'ხაზის ტიპი')}
                            value={line.type}
                            onChange={(val) =>
                              updateLine(line.id, { type: val as BillingLineType })
                            }
                            options={lineTypeOptions}
                            triggerClassName="w-full h-8 px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40 text-[11px] font-semibold text-[var(--foreground)]"
                          />
                        </td>
                        <td className="py-2 pr-1.5">
                          <input
                            type="text"
                            value={line.ref || ''}
                            onChange={(e) => updateLine(line.id, { ref: e.target.value })}
                            placeholder={L('Réf', 'Арт.', 'Կոդ', 'კოდი')}
                            {...getNoAutofillProps(`billing_line_ref_${index}`)}
                            className="w-full h-8 px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs font-mono text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                          />
                        </td>
                        <td className="py-2 pr-1.5">
                          <input
                            type="text"
                            data-testid={`billing-line-designation-${index}`}
                            value={line.designation}
                            onChange={(e) =>
                              updateLine(line.id, { designation: e.target.value })
                            }
                            placeholder={L('Désignation...', 'Название работы или детали...', 'Անվանում...', 'დასახელება...')}
                            {...getNoAutofillProps(`billing_line_desc_${index}`)}
                            className="w-full h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                          />
                        </td>
                        <td className="py-2 pr-1.5">
                          <DecimalInput
                            testId={`billing-line-qty-${index}`}
                            ariaLabel={
                              isLabor
                                ? L('Quantité (heures)', 'Количество (часы)', 'Քանակ (ժամ)', 'რაოდენობა (სთ)')
                                : L('Quantité', 'Количество', 'Քանակ', 'რაოდენობა')
                            }
                            value={line.qty}
                            decimals={2}
                            placeholder={isLabor ? '1,50' : '1,00'}
                            onChangeValue={(q) =>
                              updateLine(line.id, { qty: q, hours: undefined })
                            }
                            className="w-full h-8 px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-right tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                          />
                        </td>
                        <td className="py-2 pr-1.5">
                          <DecimalInput
                            testId={`billing-line-puht-${index}`}
                            ariaLabel={L('PU HT', 'Цена HT', 'Գին HT', 'ფასი HT')}
                            value={line.unitPriceHt}
                            decimals={2}
                            onChangeValue={(val) =>
                              updateLine(line.id, { unitPriceHt: val })
                            }
                            className="w-full h-8 px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-right tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                          />
                        </td>
                        <td className="py-2 pr-1.5">
                          <DecimalInput
                            testId={`billing-line-puttc-${index}`}
                            ariaLabel={L('PU TTC', 'Цена TTC', 'Գին TTC', 'ფასი TTC')}
                            value={unitTtc}
                            decimals={2}
                            onChangeValue={(val) =>
                              updateLine(line.id, { _unitTtcOverride: val })
                            }
                            className="w-full h-8 px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-right tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                          />
                        </td>
                        <td className="py-2 pr-1.5">
                          <DecimalInput
                            ariaLabel={L('Remise %', 'Скидка %', 'Զեղչ %', 'ფასდაკლება %')}
                            value={line.discountPercent}
                            min={0}
                            max={100}
                            onChangeValue={(val) =>
                              updateLine(line.id, { discountPercent: val })
                            }
                            className="w-full h-8 px-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-right tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                          />
                        </td>
                        <td className="py-2 pr-2 text-right text-xs font-semibold tabular-nums text-[var(--foreground)] whitespace-nowrap">
                          {formatEuro(line.totalHt)}
                        </td>
                        <td className="py-2 pr-2 text-right text-xs font-bold tabular-nums text-[var(--primary)] whitespace-nowrap">
                          {formatEuro(line.totalTtc)}
                        </td>
                        <td className="py-2 text-right">
                          <button
                            type="button"
                            onClick={() => removeLine(line.id)}
                            disabled={lines.length === 1}
                            title={L('Supprimer la ligne', 'Удалить строку', 'Հեռացնել տողը', 'სტრიქონის წაშლა')}
                            className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 disabled:opacity-30 cursor-pointer"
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

            {/* Quick-Add Line Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                data-testid="billing-add-piece-btn"
                onClick={() => addLine('piece')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/50 hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--foreground)] transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{L('Pièce', 'Запчасть', 'Պահեստամաս', 'ნაწილი')}</span>
              </button>

              {(['T1', 'T2', 'T3'] as BillingLaborRateTier[]).map((tier) => {
                const rateVal = laborRates[tier.toLowerCase() as 't1' | 't2' | 't3'];
                return (
                  <button
                    key={tier}
                    type="button"
                    data-testid={`billing-add-mo-${tier.toLowerCase()}-btn`}
                    onClick={() => addLaborTierLine(tier)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[var(--ag-button-radius)] border border-[var(--ag-info-color)]/30 bg-[var(--ag-info-color)]/10 hover:bg-[var(--ag-info-color)]/20 text-xs font-semibold text-[var(--ag-info-color)] transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      MO {tier} ({rateVal}€)
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                data-testid="billing-add-forfait-btn"
                onClick={() => addLine('forfait')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/50 hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--foreground)] transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{L('Forfait', 'Пакет', 'Փաթեթ', 'პაკეტი')}</span>
              </button>

              <button
                type="button"
                data-testid="billing-add-siv-btn"
                onClick={() =>
                  addLine('tax_siv', {
                    ref: 'SIV',
                    designation: L(
                      'Taxe carte grise / SIV',
                      'Госпошлина carte grise (SIV)',
                      'Carte grise պետական տուրք',
                      'Carte grise სახელმწიფო ბაჟი'
                    ),
                    vatRate: 0,
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[var(--ag-button-radius)] border border-[var(--warning)]/30 bg-[var(--warning)]/10 hover:bg-[var(--warning)]/20 text-xs font-semibold text-[var(--warning)] transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{L('Taxe carte grise', 'Налог carte grise', 'SIV տուրք', 'SIV გადასახადი')}</span>
              </button>
            </div>

            {/* SIV Info Helper */}
            <div className="rounded-lg border border-[var(--border)]/70 bg-[var(--surface-muted)]/35 overflow-hidden">
              <button
                type="button"
                onClick={() => setSivHelpOpen((p) => !p)}
                className="w-full px-3 py-2 flex items-center justify-between text-xs font-medium text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <HelpCircle className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>
                    {L(
                      'Comment facturer une taxe carte grise ?',
                      'Как учитывать госпошлину carte grise (SIV)?',
                      'Ինչպես հաշվառել carte grise տուրքը',
                      'როგორ გავატაროთ carte grise ბაჟი?'
                    )}
                  </span>
                </span>
                {sivHelpOpen ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
              {sivHelpOpen && (
                <div className="px-3 pb-3 text-xs text-[var(--muted-foreground)] leading-relaxed border-t border-[var(--border)]/50 pt-2">
                  {L(
                    'La taxe carte grise est un débours reversé à l’ANTS (TVA 0 % automatique). Elle apparaît sur la facture du client dans le Total TTC, mais est exclue du CA Net TTC dans le registre et les statistiques.',
                    'Госпошлина за carte grise — это транзитный платёж (débours) в ANTS с автоматической ставкой НДС 0%. Она включается в итоговый Total TTC для клиента, но автоматически вычитается из чистой выручки (CA Net TTC) в реестре и статистике.',
                    'Carte grise տուրքը փոխանցվող պետական վճար է (ԱԱՀ 0%)։ Այն ներառվում է վերջնական Total TTC-ի մեջ, բայց հանվում է CA Net TTC-ից։',
                    'Carte grise ბაჟი არის ტრანზიტული გადასახადი (0% დღგ). ის შედის საბოლოო Total TTC-ში, მაგრამ გამოირიცხება წმინდა ბრუნვიდან (CA Net TTC).'
                  )}
                </div>
              )}
            </div>

            {/* Totals Breakdown */}
            <div className="border-t border-[var(--border)] pt-3 space-y-1.5 text-xs">
              <div className="flex justify-between text-[var(--muted-foreground)]">
                <span>{L('Total pièces HT', 'Запчасти HT', 'Պահեստամասեր HT', 'ნაწილები HT')}</span>
                <span className="tabular-nums font-medium text-[var(--foreground)]">
                  {formatEuro(totals.partsHt)}
                </span>
              </div>
              <div className="flex justify-between text-[var(--muted-foreground)]">
                <span>{L('Total MO HT', 'Работы (MO) HT', 'Աշխատանք HT', 'სამუშაო HT')}</span>
                <span className="tabular-nums font-medium text-[var(--foreground)]">
                  {formatEuro(totals.laborHt)}
                </span>
              </div>
              {totals.forfaitsHt > 0 && (
                <div className="flex justify-between text-[var(--muted-foreground)]">
                  <span>{L('Total forfaits HT', 'Пакеты услуг HT', 'Փաթեթներ HT', 'პაკეტები HT')}</span>
                  <span className="tabular-nums font-medium text-[var(--foreground)]">
                    {formatEuro(totals.forfaitsHt)}
                  </span>
                </div>
              )}
              {totals.sivTotal > 0 && (
                <div className="flex justify-between text-[var(--warning)]">
                  <span>{L('Taxe carte grise (0% TVA)', 'Госпошлина SIV (0% НДС)', 'SIV տուրք (0%)', 'SIV ბაჟი (0%)')}</span>
                  <span className="tabular-nums font-semibold">
                    {formatEuro(totals.sivTotal)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[var(--muted-foreground)] pt-1 border-t border-[var(--border)]/60">
                <span className="font-semibold text-[var(--foreground)]">
                  {L('Total HT', 'Итого HT', 'Ընդամենը HT', 'სულ HT')}
                </span>
                <span className="tabular-nums font-semibold text-[var(--foreground)]">
                  {formatEuro(totals.totalHt)}
                </span>
              </div>
              <div className="flex justify-between text-[var(--muted-foreground)]">
                <span>{L('TVA totale', 'НДС (TVA)', 'Ընդհանուր ԱԱՀ', 'სულ დღგ')}</span>
                <span className="tabular-nums font-medium text-[var(--foreground)]">
                  {formatEuro(totals.totalTva)}
                </span>
              </div>
              <div className="flex justify-between items-baseline pt-2 border-t-2 border-[var(--border)]">
                <span className="text-sm font-bold text-[var(--foreground)]">
                  {L('Total TTC', 'Итого TTC', 'Ընդամենը TTC', 'სულ TTC')}
                </span>
                <span
                  data-testid="billing-editor-total-ttc"
                  className="text-lg font-extrabold tabular-nums text-[var(--primary)]"
                >
                  {formatEuro(totals.totalTtc)}
                </span>
              </div>
            </div>
          </section>

          {/* 4. RÈGLEMENT (Shown prominently on Facture; optional toggle/section) */}
          {effectiveType === 'facture' && (
            <section
              className={`rounded-[var(--ag-card-radius)] border p-4 space-y-3.5 ${
                status !== 'draft' && !paymentMethod
                  ? 'border-[var(--ag-expense-color)]/40 bg-[var(--ag-expense-color)]/5'
                  : 'border-[var(--border)] bg-[var(--card)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--foreground)]">
                  <CreditCard className="w-4 h-4 text-[var(--primary)]" />
                  <span>
                    {L('Règlement *', 'Оплата и расчёт *', 'Վճարում *', 'ანგარიშსწორება *')}
                  </span>
                </div>
                {dueDate && (
                  <span className="text-[11px] text-[var(--muted-foreground)]">
                    {L(
                      `Échéance auto : +${configuredRates.defaultDueDays}j`,
                      `Срок оплаты: +${configuredRates.defaultDueDays} дн.`,
                      `Ժամկետը՝ +${configuredRates.defaultDueDays} օր`,
                      `ვადა: +${configuredRates.defaultDueDays} დღე`
                    )}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                    {L('Mode de paiement *', 'Способ оплаты *', 'Վճարման եղանակ *', 'გადახდის მეთოდი *')}
                  </label>
                  <ThemedSelect
                    testId="billing-payment-method-select"
                    ariaLabel={L('Mode de paiement', 'Способ оплаты', 'Վճարման եղանակ', 'გადახდის მეთოდი')}
                    value={paymentMethod}
                    onChange={(val) =>
                      setPaymentMethod(val as PurchasePaymentMethod | '')
                    }
                    options={paymentMethodOptions}
                    triggerClassName="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs font-semibold text-[var(--foreground)]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                    {L('Référence', 'Номер / Референс', 'Հղում', 'რეფერენსი')}
                  </label>
                  <input
                    type="text"
                    value={paymentReference}
                    onChange={(e) => setPaymentReference(e.target.value)}
                    placeholder={L('N° chèque, virement...', '№ чека, перевода...', 'Համար...', 'ნომერი...')}
                    {...getNoAutofillProps('billing_payment_ref')}
                    className="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                    {L('Échéance', 'Срок оплаты', 'Վճարման ժամկետ', 'გადახდის ვადა')}
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                    {L('Statut paiement', 'Статус оплаты', 'Վճարման կարգավիճակ', 'გადახდის სტატუსი')}
                  </label>
                  <ThemedSelect
                    testId="billing-payment-status-select"
                    ariaLabel={L('Statut paiement', 'Статус оплаты', 'Վճարման կարգավիճակ', 'გადახდის სტატუსი')}
                    value={paymentStatus}
                    onChange={(val) => {
                      const next = val as 'unpaid' | 'partial' | 'paid';
                      setPaymentStatus(next);
                      if (next === 'paid' && status !== 'draft') {
                        setStatus('paid');
                      } else if (next !== 'paid' && status === 'paid') {
                        setStatus('issued');
                      }
                    }}
                    options={paymentStatusOptions}
                    triggerClassName="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs font-semibold text-[var(--foreground)]"
                  />
                </div>
              </div>

              {status !== 'draft' && !paymentMethod && (
                <p className="text-xs font-semibold text-[var(--ag-expense-color)]">
                  {L(
                    'Mode de paiement obligatoire pour émettre la facture (ou passez le document en Brouillon).',
                    'Для выставления счёта необходимо выбрать способ оплаты (или переключите статус на Черновик).',
                    'Հաշիվը թողարկելու համար ընտրեք վճարման եղանակը։',
                    'ინვოისის გამოსაწერად აირჩიეთ გადახდის მეთოდი.'
                  )}
                </p>
              )}
            </section>
          )}

          {/* 5. NOTES */}
          <section className="rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)] p-4 space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-[var(--foreground)]">
              {L('Notes / Commentaire', 'Примечания / Комментарий', 'Նշումներ', 'შენიშვნები')}
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={L(
                'Conditions particulières, garantie, observations atelier...',
                'Условия оплаты, гарантия, заметки сервиса...',
                'Պայմաններ, երաշխիք, նշումներ...',
                'პირობები, გარანტია, შენიშვნები...'
              )}
              className="w-full px-3 py-2 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)] resize-y"
            />
          </section>
        </div>

        {/* RIGHT COLUMN: Labor Rate Tiers + Quick Insert Catalog + Actions */}
        <div className="xl:col-span-4 space-y-4 xl:sticky xl:top-20">
          {/* Labor Rates */}
          <section className="rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--foreground)]">
                <Wrench className="w-4 h-4 text-[var(--primary)]" />
                <span>{L('Taux main d’œuvre', 'Ставка нормо-часа', 'Աշխատավարձի դրույք', 'სამუშაო საათის ტარიფი')}</span>
              </div>
              {onSaveLaborRates && (
                <button
                  type="button"
                  onClick={handleSaveRates}
                  disabled={isSavingRates}
                  className="text-[11px] font-semibold text-[var(--primary)] hover:underline disabled:opacity-50 cursor-pointer"
                >
                  {isSavingRates
                    ? '...'
                    : L('Sauver défaut', 'Сохранить тариф', 'Պահպանել', 'შენახვა')}
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(['T1', 'T2', 'T3'] as BillingLaborRateTier[]).map((tier) => {
                const rateVal = laborRates[tier.toLowerCase() as 't1' | 't2' | 't3'];
                const active = selectedLaborTier === tier;
                return (
                  <button
                    key={tier}
                    type="button"
                    data-testid={`billing-rate-tier-${tier.toLowerCase()}`}
                    onClick={() => handleSelectLaborTier(tier)}
                    className={`px-2 py-2 rounded-[var(--ag-button-radius)] border text-center transition cursor-pointer ${
                      active
                        ? 'border-[var(--primary)] bg-[var(--primary)]/15 text-[var(--primary)]'
                        : 'border-[var(--border)] bg-[var(--surface-muted)]/40 text-[var(--foreground)] hover:bg-[var(--surface-muted)]'
                    }`}
                  >
                    <div className="text-xs font-bold">{tier}</div>
                    <div className="text-[11px] font-semibold tabular-nums">
                      {formatBillingNumber(rateVal, Number.isInteger(rateVal) ? 0 : 2)}€
                    </div>
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                {L('Taux appliqué (EUR/h HT)', 'Применяемая ставка (€/ч HT)', 'Կիրառվող դրույք (€/ժ HT)', 'გამოყენებული ტარიფი (€/სთ HT)')}
              </label>
              <DecimalInput
                value={parseBillingDecimal(appliedLaborRateHt)}
                decimals={2}
                onChangeValue={(val) => setAppliedLaborRateHt(String(val))}
                ariaLabel={L('Taux appliqué (EUR/h HT)', 'Применяемая ставка (€/ч HT)', 'Կիրառվող դրույք (€/ժ HT)', 'გამოყენებული ტარიფი (€/სთ HT)')}
                className="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs font-semibold tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
              />
            </div>
          </section>

          {/* Quick Insert from Catalog */}
          <section className="rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--foreground)]">
                <Zap className="w-4 h-4 text-[var(--warning)]" />
                <span>{L('Insertion rapide', 'Быстрая вставка', 'Արագ ավելացում', 'სწრაფი დამატება')}</span>
              </div>
              <button
                type="button"
                onClick={onOpenCatalog}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary)] hover:underline cursor-pointer"
              >
                <Layers className="w-3 h-3" />
                <span>{L('Catalogue', 'Каталог', 'Կատալոգ', 'კატალოგი')}</span>
              </button>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--muted-foreground)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder={L('Filtrer le catalogue...', 'Поиск по каталогу...', 'Որոնել կատալոգում...', 'კატალოგში ძებნა...')}
                {...getNoAutofillProps('billing_catalog_quick_search')}
                className="w-full h-8 pl-8 pr-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
              />
            </div>

            {filteredCatalog.length === 0 ? (
              <div className="py-5 text-center text-xs text-[var(--muted-foreground)]">
                {L(
                  'Aucun article dans le catalogue.',
                  'В каталоге нет позиций.',
                  'Կատալոգում տարրեր չկան։',
                  'კატალოგში პოზიციები არ არის.'
                )}
              </div>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
                {filteredCatalog.map((item) => {
                  const badge = getBillingCatalogShortBadge(item.type);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`billing-quick-insert-${item.id}`}
                      onClick={() => addCatalogItemLine(item)}
                      className="w-full px-2.5 py-2 rounded-[var(--ag-button-radius)] border border-[var(--border)]/70 bg-[var(--surface-muted)]/35 hover:bg-[var(--surface-muted)] hover:border-[var(--primary)]/40 transition flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-6 h-5 rounded text-[10px] font-bold flex items-center justify-center shrink-0 ${
                            item.type === 'piece'
                              ? 'bg-[var(--ag-info-color)]/15 text-[var(--ag-info-color)]'
                              : item.type === 'labor'
                              ? 'bg-[var(--warning)]/15 text-[var(--warning)]'
                              : 'bg-[var(--primary)]/15 text-[var(--primary)]'
                          }`}
                        >
                          {badge}
                        </span>
                        <span className="text-xs font-medium text-[var(--foreground)] truncate">
                          {item.name}
                        </span>
                      </div>
                      <span className="text-xs font-bold tabular-nums text-[var(--primary)] shrink-0">
                        {formatEuro(item.salePriceHt)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {hideSensitivePrices && (
              <div className="text-[11px] text-[var(--muted-foreground)] pt-1 border-t border-[var(--border)]/60 flex items-center justify-between">
                <span>{L('Mode client actif', 'Режим показа клиенту', 'Գաղտնի ռեժիմ', 'კლიენტის რეժიმი')}</span>
                <SensitiveAmount hidden={hideSensitivePrices}>
                  <span>{formatEuro(totals.partsHt)}</span>
                </SensitiveAmount>
              </div>
            )}
          </section>

          {/* Actions Card */}
          <section className="rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)] p-4 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
              {L('Actions', 'Действия', 'Գործողություններ', 'მოქმედებები')}
            </div>

            <button
              type="button"
              data-testid="billing-editor-save-btn"
              onClick={handleSaveDocument}
              disabled={isSaving}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[var(--ag-button-radius)] bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-90 disabled:opacity-60 text-xs font-bold transition cursor-pointer shadow-sm"
            >
              <Save className="w-4 h-4" />
              <span>
                {isSaving
                  ? L('Enregistrement...', 'Сохранение...', 'Պահպանվում է...', 'ინახება...')
                  : L('Enregistrer', 'Сохранить', 'Պահպանել', 'შენახვა')}
              </span>
            </button>

            {mode === 'edit' &&
              initialDoc &&
              (effectiveType === 'devis' || effectiveType === 'odr') &&
              initialDoc.status !== 'converted' && (
                <button
                  type="button"
                  data-testid="billing-editor-convert-btn"
                  onClick={handleConvertToFacture}
                  disabled={isConverting}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[var(--ag-button-radius)] border border-[var(--ag-profit-color)]/40 bg-[var(--ag-profit-color)]/15 hover:bg-[var(--ag-profit-color)]/25 text-[var(--ag-profit-color)] text-xs font-bold transition cursor-pointer"
                >
                  <ArrowRightLeft className="w-4 h-4" />
                  <span>
                    {isConverting
                      ? L('Conversion...', 'Конвертация...', 'Փոխարկում...', 'კონვერტაცია...')
                      : L('Convertir en Facture', 'Конвертировать в счёт', 'Փոխարկել հաշվի', 'ინვოისად გარდაქმნა')}
                  </span>
                </button>
              )}

            <button
              type="button"
              data-testid="billing-editor-preview-btn"
              onClick={() => onPreviewPdf(buildPreviewDocument())}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/50 hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--foreground)] transition cursor-pointer"
            >
              <Eye className="w-4 h-4" />
              <span>{L('Aperçu PDF', 'Предпросмотр PDF', 'PDF նախադիտում', 'PDF გადახედვა')}</span>
            </button>
          </section>
        </div>
      </div>
    </div>
  );
};
