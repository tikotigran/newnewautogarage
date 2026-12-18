import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileCheck,
  FileText,
  Filter,
  Handshake,
  History,
  MapPin,
  Package,
  Phone,
  Plus,
  Search,
  Sparkles,
  Store,
  Trash2,
  TrendingUp,
  Truck,
  User,
  Wrench,
  X,
  CheckCircle2,
  Award,
  Mail,
} from 'lucide-react';
import {
  GarageSettings,
  Purchase,
  PurchaseCategory,
  PurchasePaymentMethod,
  Supplier,
  SupplierType,
  Vehicle,
} from '../types/garage';
import {
  computeChannelProfitability,
  computeSupplierSummaries,
  getPaymentMethodLabel,
  getPurchaseCategoryLabel,
  getSupplierTypeLabel,
  PAYMENT_METHODS,
  PURCHASE_CATEGORIES,
  resolveRetainedSupplierSelection,
  SUPPLIER_TYPES,
} from '../utils/suppliers';
import { deletePurchase, deleteSupplier } from '../services/supplierService';
import {
  getGarageSettings,
  removeGeneralExpensesBySupplierPurchaseId,
  removeRepairTasksBySupplierPurchaseId,
} from '../services/garageService';
import { getNoAutofillProps } from '../utils/formAutofillUtils';
import { formatEuro } from '../utils/finance';
import { pickLocalized } from '../utils/i18nUtils';
import { useI18n } from '../i18n/I18nContext';
import { ThemedSelect } from './ThemedSelect';
import { SupplierDetailPage } from './SupplierDetailPage';
import { SupplierFormPage } from './SupplierFormPage';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import {
  getDefaultCategoryForSupplierType,
  PurchaseFormDraft,
  PurchaseFormPage,
} from './PurchaseFormPage';

interface SuppliersViewProps {
  vehicles: Vehicle[];
  suppliers: Supplier[];
  purchases: Purchase[];
  userId: string;
  activeGarageId: string | null;
  onSelectVehicle: (vehicle: Vehicle) => void;
  onSeedSuppliers: () => Promise<void>;
  requestedTab?: {
    tab: SuppliersTab;
    supplierId?: string;
    openNewPurchase?: boolean;
    nonce: number;
  } | null;
  onConsumeRequestedTab?: () => void;
}

type SuppliersTab = 'purchases' | 'suppliers' | 'channels';

function getSupplierTypeIcon(type: SupplierType) {
  switch (type) {
    case 'private_seller':
      return <User className="w-3.5 h-3.5" />;
    case 'dealership':
      return <Building2 className="w-3.5 h-3.5" />;
    case 'auction':
      return <Award className="w-3.5 h-3.5" />;
    case 'parts_supplier':
      return <Package className="w-3.5 h-3.5" />;
    case 'workshop':
      return <Wrench className="w-3.5 h-3.5" />;
    case 'transport_company':
      return <Truck className="w-3.5 h-3.5" />;
    default:
      return <Store className="w-3.5 h-3.5" />;
  }
}

function formatRussianPurchasesCount(count: number): string {
  const abs = Math.abs(count) % 100;
  const last = abs % 10;
  if (abs >= 11 && abs <= 19) return `${count} закупок`;
  if (last === 1) return `${count} закупка`;
  if (last >= 2 && last <= 4) return `${count} закупки`;
  return `${count} закупок`;
}

export const SuppliersView: React.FC<SuppliersViewProps> = ({
  vehicles,
  suppliers,
  purchases,
  userId,
  activeGarageId,
  onSelectVehicle,
  onSeedSuppliers,
  requestedTab,
  onConsumeRequestedTab,
}) => {
  const { lang, t } = useI18n();

  const [activeTab, setActiveTab] = useState<SuppliersTab>(() => requestedTab?.tab || 'purchases');
  const [openedSupplierId, setOpenedSupplierId] = useState<string | null>(null);

  useEffect(() => {
    if (requestedTab?.tab) {
      setActiveTab(requestedTab.tab);
      setIsSupplierFormOpen(false);
      setEditingSupplier(null);
      setReturnToPurchaseForm(false);
      if (requestedTab.openNewPurchase) {
        setOpenedSupplierId(null);
        setSelectedSupplierId(null);
        setEditingPurchase(null);
        setPurchasePresetSupplierId(undefined);
        setPurchaseDraft(null);
        setPurchaseDraftNonce((n) => n + 1);
        setIsPurchaseFormOpen(true);
      } else {
        setOpenedSupplierId(requestedTab.supplierId || null);
        setSelectedSupplierId(requestedTab.supplierId || null);
        setIsPurchaseFormOpen(false);
        setEditingPurchase(null);
        setPurchasePresetSupplierId(undefined);
        setPurchaseDraft(null);
      }
      onConsumeRequestedTab?.();
    }
  }, [requestedTab, onConsumeRequestedTab]);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | SupplierType>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | PurchaseCategory>('all');
  const [paymentFilter, setPaymentFilter] = useState<'all' | PurchasePaymentMethod>('all');
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [isSeeding, setIsSeeding] = useState(false);

  const [garageSettings, setGarageSettings] = useState<GarageSettings>(() => getGarageSettings());
  useEffect(() => {
    const sync = () => setGarageSettings(getGarageSettings());
    sync();
    window.addEventListener('autogarage_settings_updated', sync);
    return () => window.removeEventListener('autogarage_settings_updated', sync);
  }, []);

  // Delete inline confirmation states (no window.confirm)
  const [confirmDeletePurchaseId, setConfirmDeletePurchaseId] = useState<string | null>(null);
  const [confirmDeleteSupplierId, setConfirmDeleteSupplierId] = useState<string | null>(null);

  // Document preview modal state (replaces window.open)
  const [previewDoc, setPreviewDoc] = useState<{ name: string; url: string } | null>(null);

  useBodyScrollLock(Boolean(previewDoc));

  // Full-page Supplier Create / Edit view state
  const [isSupplierFormOpen, setIsSupplierFormOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [returnToPurchaseForm, setReturnToPurchaseForm] = useState(false);

  // Full-page Purchase Create / Edit view state
  const [isPurchaseFormOpen, setIsPurchaseFormOpen] = useState(false);
  const [editingPurchase, setEditingPurchase] = useState<Purchase | null>(null);
  const [purchasePresetSupplierId, setPurchasePresetSupplierId] = useState<string | undefined>(
    undefined
  );
  const [purchaseDraft, setPurchaseDraft] = useState<PurchaseFormDraft | null>(null);
  const [purchaseDraftNonce, setPurchaseDraftNonce] = useState(0);

  // Pure computed summaries & channel analytics
  const supplierSummaries = useMemo(
    () =>
      computeSupplierSummaries({
        suppliers,
        purchases,
        vehicles,
        taxRegime: garageSettings.taxRegime,
        taxRatePercent: garageSettings.taxRatePercent,
        frenchTaxConfig: garageSettings.frenchTaxConfig,
      }),
    [
      suppliers,
      purchases,
      vehicles,
      garageSettings.taxRegime,
      garageSettings.taxRatePercent,
      garageSettings.frenchTaxConfig,
    ]
  );

  const channelAnalytics = useMemo(
    () =>
      computeChannelProfitability({
        suppliers,
        purchases,
        vehicles,
        taxRegime: garageSettings.taxRegime,
        taxRatePercent: garageSettings.taxRatePercent,
        frenchTaxConfig: garageSettings.frenchTaxConfig,
      }),
    [
      suppliers,
      purchases,
      vehicles,
      garageSettings.taxRegime,
      garageSettings.taxRatePercent,
      garageSettings.frenchTaxConfig,
    ]
  );

  // Keep supplier list collapsed by default; only clear selection if that supplier was removed
  useEffect(() => {
    const nextSelected = resolveRetainedSupplierSelection(selectedSupplierId, supplierSummaries);
    if (nextSelected !== selectedSupplierId) {
      setSelectedSupplierId(nextSelected);
    }
  }, [supplierSummaries, selectedSupplierId]);

  const supplierMap = useMemo(() => new Map(suppliers.map((s) => [s.id, s])), [suppliers]);
  const vehicleMap = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);

  const filteredPurchases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return purchases.filter((p) => {
      const effectiveType = supplierMap.get(p.supplierId)?.type || p.supplierType;
      if (typeFilter !== 'all' && effectiveType !== typeFilter) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (paymentFilter !== 'all' && p.paymentMethod !== paymentFilter) return false;
      if (q) {
        const veh = p.vehicleId ? vehicleMap.get(p.vehicleId) : undefined;
        const haystack = [
          p.supplierName,
          p.description,
          p.invoiceNumber || '',
          p.invoiceProofName || '',
          p.vehicleLabel || '',
          veh ? `${veh.make} ${veh.model} ${veh.registrationNumber || ''} ${veh.vin}` : '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [purchases, supplierMap, vehicleMap, typeFilter, categoryFilter, paymentFilter, searchQuery]);

  const filteredSupplierSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return supplierSummaries.filter((sum) => {
      if (typeFilter !== 'all' && sum.supplier.type !== typeFilter) return false;
      if (q) {
        const haystack = [
          sum.supplier.name,
          sum.supplier.contactPerson || '',
          sum.supplier.city || '',
          sum.supplier.phone || '',
          sum.supplier.email || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [supplierSummaries, typeFilter, searchQuery]);

  const selectedSupplierSummary = useMemo(
    () => supplierSummaries.find((s) => s.supplier.id === selectedSupplierId) || null,
    [supplierSummaries, selectedSupplierId]
  );

  const openedSupplierSummary = useMemo(
    () =>
      openedSupplierId
        ? supplierSummaries.find((s) => s.supplier.id === openedSupplierId) || null
        : null,
    [supplierSummaries, openedSupplierId]
  );

  useEffect(() => {
    if (openedSupplierId && !supplierSummaries.some((s) => s.supplier.id === openedSupplierId)) {
      setOpenedSupplierId(null);
    }
  }, [supplierSummaries, openedSupplierId]);

  // Handlers
  const handleSeed = async () => {
    try {
      setIsSeeding(true);
      await onSeedSuppliers();
    } finally {
      setIsSeeding(false);
    }
  };

  const openNewSupplierForm = (fromPurchaseForm = false) => {
    setReturnToPurchaseForm(fromPurchaseForm);
    setEditingSupplier(null);
    setIsSupplierFormOpen(true);
  };

  const openEditSupplierForm = (supplier: Supplier) => {
    setReturnToPurchaseForm(false);
    setEditingSupplier(supplier);
    setIsSupplierFormOpen(true);
  };

  const handleSupplierFormCancel = () => {
    setIsSupplierFormOpen(false);
    setEditingSupplier(null);
    setReturnToPurchaseForm(false);
  };

  const handleSupplierFormSaved = (savedSupplier: Supplier, _isEdit: boolean) => {
    setIsSupplierFormOpen(false);
    setEditingSupplier(null);
    if (openedSupplierId === savedSupplier.id) {
      setSelectedSupplierId(savedSupplier.id);
    }
    if (returnToPurchaseForm) {
      setPurchaseDraft((prev) =>
        prev
          ? {
              ...prev,
              supplierId: savedSupplier.id,
              category: editingPurchase
                ? prev.category
                : getDefaultCategoryForSupplierType(savedSupplier.type),
            }
          : null
      );
      setPurchaseDraftNonce((n) => n + 1);
      setReturnToPurchaseForm(false);
    }
  };

  const handleDeleteSupplier = async (supplierId: string) => {
    await deleteSupplier(supplierId);
    setConfirmDeleteSupplierId(null);
    if (selectedSupplierId === supplierId) {
      setSelectedSupplierId(null);
    }
    if (openedSupplierId === supplierId) {
      setOpenedSupplierId(null);
    }
  };

  const openNewPurchaseForm = (presetSupplierId?: string) => {
    setEditingPurchase(null);
    setPurchasePresetSupplierId(presetSupplierId);
    setPurchaseDraft(null);
    setPurchaseDraftNonce((n) => n + 1);
    setIsPurchaseFormOpen(true);
  };

  const openEditPurchaseForm = (purchase: Purchase) => {
    setEditingPurchase(purchase);
    setPurchasePresetSupplierId(undefined);
    setPurchaseDraft(null);
    setPurchaseDraftNonce((n) => n + 1);
    setIsPurchaseFormOpen(true);
  };

  const handlePurchaseFormCancel = () => {
    setIsPurchaseFormOpen(false);
    setEditingPurchase(null);
    setPurchasePresetSupplierId(undefined);
    setPurchaseDraft(null);
  };

  const handlePurchaseFormSaved = (_purchaseId: string, _isEdit: boolean) => {
    setIsPurchaseFormOpen(false);
    setEditingPurchase(null);
    setPurchasePresetSupplierId(undefined);
    setPurchaseDraft(null);
  };

  const handleRequestNewSupplierFromPurchase = (draft: PurchaseFormDraft) => {
    setPurchaseDraft(draft);
    openNewSupplierForm(true);
  };

  const handleDeletePurchase = async (purchaseId: string) => {
    const targetPurchase = purchases.find((p) => p.id === purchaseId);
    const candidateVehicleIds = targetPurchase?.vehicleId
      ? [targetPurchase.vehicleId]
      : undefined;
    await deletePurchase(purchaseId);
    await Promise.all([
      removeGeneralExpensesBySupplierPurchaseId(purchaseId, { candidateVehicleIds }),
      removeRepairTasksBySupplierPurchaseId(purchaseId, { candidateVehicleIds }),
    ]);
    setConfirmDeletePurchaseId(null);
  };

  const renderAttachmentBadge = (
    name: string,
    url?: string,
    iconType: 'invoice' | 'doc' = 'doc',
    maxWidthClass = 'max-w-[135px]'
  ) => {
    const hasFile = Boolean(url && (url.startsWith('data:') || url.startsWith('http')));
    const Icon = iconType === 'invoice' ? FileCheck : FileText;
    if (hasFile && url) {
      return (
        <button
          type="button"
          onClick={() => setPreviewDoc({ name, url })}
          className={`inline-flex items-center gap-1.5 text-xs font-medium text-[var(--primary)] hover:underline text-left ${maxWidthClass} cursor-pointer`}
          title={name}
        >
          <Icon className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{name}</span>
          <Eye className="w-3 h-3 shrink-0 opacity-80" />
        </button>
      );
    }
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-xs text-[var(--secondary-foreground)] ${maxWidthClass}`}
        title={name}
      >
        <Icon className="w-3.5 h-3.5 shrink-0 text-[var(--muted-foreground)]" />
        <span className="truncate">{name}</span>
      </span>
    );
  };

  return (
    <div data-testid="suppliers-view" className="space-y-4">
      {isSupplierFormOpen ? (
        <SupplierFormPage
          key={editingSupplier?.id || 'new-supplier'}
          editingSupplier={editingSupplier}
          userId={userId}
          activeGarageId={activeGarageId}
          returnTargetLabel={
            returnToPurchaseForm
              ? pickLocalized(lang, {
                  fr: 'Retour à l’achat',
                  ru: 'Назад к оформлению закупки',
                  hy: 'Վերադառնալ գնմանը',
                  ka: 'დაბრუნება შესყიდვაზე',
                })
              : openedSupplierSummary
              ? pickLocalized(lang, {
                  fr: `Retour à ${openedSupplierSummary.supplier.name}`,
                  ru: `Назад к карточке (${openedSupplierSummary.supplier.name})`,
                  hy: `Վերադառնալ (${openedSupplierSummary.supplier.name})`,
                  ka: `დაბრუნება (${openedSupplierSummary.supplier.name})`,
                })
              : undefined
          }
          onCancel={handleSupplierFormCancel}
          onSaved={handleSupplierFormSaved}
        />
      ) : isPurchaseFormOpen ? (
        <PurchaseFormPage
          key={`${editingPurchase?.id || 'new-purchase'}-${purchaseDraftNonce}`}
          editingPurchase={editingPurchase}
          presetSupplierId={purchasePresetSupplierId}
          initialDraft={purchaseDraft}
          suppliers={suppliers}
          vehicles={vehicles}
          userId={userId}
          activeGarageId={activeGarageId}
          returnTargetLabel={
            openedSupplierSummary
              ? pickLocalized(lang, {
                  fr: `Retour à ${openedSupplierSummary.supplier.name}`,
                  ru: `Назад к карточке (${openedSupplierSummary.supplier.name})`,
                  hy: `Վերադառնալ (${openedSupplierSummary.supplier.name})`,
                  ka: `დაბრუნება (${openedSupplierSummary.supplier.name})`,
                })
              : undefined
          }
          onCancel={handlePurchaseFormCancel}
          onSaved={handlePurchaseFormSaved}
          onRequestNewSupplier={handleRequestNewSupplierFromPurchase}
          onPreviewDocument={setPreviewDoc}
        />
      ) : openedSupplierSummary ? (
        <SupplierDetailPage
          summary={openedSupplierSummary}
          purchases={purchases}
          vehicles={vehicles}
          activeGarageId={activeGarageId}
          onBack={() => {
            setOpenedSupplierId(null);
            setSelectedSupplierId(null);
          }}
          onEditSupplier={openEditSupplierForm}
          onDeleteSupplier={handleDeleteSupplier}
          onNewPurchase={(supId) => openNewPurchaseForm(supId)}
          onEditPurchase={openEditPurchaseForm}
          onDeletePurchase={handleDeletePurchase}
          onSelectVehicle={onSelectVehicle}
          onPreviewDocument={setPreviewDoc}
        />
      ) : (
        <>
          {/* Page Header */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 flex items-center justify-center text-[var(--primary)] shrink-0">
              <Handshake className="w-4 h-4" />
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[var(--foreground)]">
              {t('suppliersTitle')}
            </h1>
          </div>
          <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
            {t('suppliersSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
          {suppliers.length === 0 && (
            <button
              type="button"
              data-testid="seed-suppliers-btn"
              onClick={handleSeed}
              disabled={isSeeding}
              className="inline-flex items-center gap-1.5 h-9 px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--surface-muted)] text-[var(--primary)] border border-[var(--border)] hover:opacity-90 transition cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isSeeding ? t('loading') : t('seedSuppliersBtn')}</span>
            </button>
          )}
          <button
            type="button"
            data-testid="new-supplier-btn"
            onClick={() => openNewSupplierForm(false)}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] hover:bg-[var(--card)] transition cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span>{t('newSupplierBtn')}</span>
          </button>
          <button
            type="button"
            data-testid="new-purchase-btn"
            onClick={() => openNewPurchaseForm()}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm hover:opacity-95 transition cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t('newPurchaseBtn')}</span>
          </button>
        </div>
      </div>

      {/* Top Channel Sourcing & Profitability Strip */}
      <section
        data-testid="suppliers-channel-overview"
        className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[var(--primary)] shrink-0" />
            <h2 className="text-sm sm:text-base font-bold text-[var(--foreground)]">
              {t('channelOverviewTitle')}
            </h2>
          </div>
          {channelAnalytics.bestVehicleChannel && (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[var(--ag-profit-color)]/10 border border-[var(--ag-profit-color)]/25 text-xs">
              <Award className="w-3.5 h-3.5 text-[var(--ag-profit-color)] shrink-0" />
              <span className="text-[var(--muted-foreground)]">{t('channelBestBadge')}:</span>
              <span className="font-bold text-[var(--ag-profit-color)]">
                {pickLocalized(lang, {
                  fr: channelAnalytics.bestVehicleChannel.labelFr,
                  ru: channelAnalytics.bestVehicleChannel.labelRu,
                  hy: channelAnalytics.bestVehicleChannel.labelHy,
                  ka: channelAnalytics.bestVehicleChannel.labelKa,
                })}
              </span>
              <span className="font-bold text-[var(--foreground)] tabular-nums">
                ({formatEuro(channelAnalytics.bestVehicleChannel.realizedNetProfit)}
                {channelAnalytics.bestVehicleChannel.roiPercent !== null
                  ? ` · ROI ${channelAnalytics.bestVehicleChannel.roiPercent.toFixed(1)}%`
                  : ''}
                )
              </span>
            </div>
          )}
        </div>

        {/* 6 Channel Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {channelAnalytics.channels.map((ch) => {
            const isBest = channelAnalytics.bestVehicleChannel?.type === ch.type;
            const isActiveFilter = typeFilter === ch.type;
            return (
              <button
                key={ch.type}
                type="button"
                data-testid={`channel-card-${ch.type}`}
                onClick={() => setTypeFilter(isActiveFilter ? 'all' : ch.type)}
                className={`text-left rounded-xl p-3.5 border transition cursor-pointer ${
                  isActiveFilter
                    ? 'bg-[var(--primary)]/10 border-[var(--primary)]'
                    : isBest
                    ? 'bg-[var(--background)] border-[var(--ag-profit-color)]/40 hover:border-[var(--ag-profit-color)]/70'
                    : 'bg-[var(--background)] border-[var(--border)] hover:border-[var(--primary)]/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--foreground)]">
                    <span className="text-[var(--primary)]">{getSupplierTypeIcon(ch.type)}</span>
                    <span>
                      {pickLocalized(lang, {
                        fr: ch.labelFr,
                        ru: ch.labelRu,
                        hy: ch.labelHy,
                        ka: ch.labelKa,
                      })}
                    </span>
                  </span>
                  <span className="text-[11px] font-medium text-[var(--muted-foreground)] tabular-nums">
                    {ch.suppliersCount}{' '}
                    {pickLocalized(lang, {
                      fr: 'fourn.',
                      ru: 'пост.',
                      hy: 'մատ.',
                      ka: 'მომწ.',
                    })}{' '}
                    · {ch.purchasesCount}{' '}
                    {pickLocalized(lang, {
                      fr: 'ach.',
                      ru: 'сдел.',
                      hy: 'գործ.',
                      ka: 'შესყ.',
                    })}
                  </span>
                </div>

                <div className="mt-2.5 flex items-baseline justify-between gap-3">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">
                      {t('channelTotalSpend')}
                    </div>
                    <div className="text-base font-extrabold text-[var(--foreground)] tabular-nums">
                      {formatEuro(ch.totalSpent)}
                    </div>
                  </div>

                  {ch.isVehicleSource ? (
                    <div className="text-right">
                      <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">
                        {t('channelNetProfit')}
                      </div>
                      <div
                        className={`text-sm font-bold tabular-nums ${
                          ch.soldVehiclesCount === 0
                            ? 'text-[var(--muted-foreground)]'
                            : ch.realizedNetProfit >= 0
                            ? 'text-[var(--ag-profit-color)]'
                            : 'text-[var(--ag-expense-color)]'
                        }`}
                      >
                        {ch.soldVehiclesCount > 0 ? formatEuro(ch.realizedNetProfit) : '—'}
                      </div>
                    </div>
                  ) : (
                    <div className="text-right">
                      <div className="text-[10px] uppercase tracking-wider text-[var(--muted-foreground)]">
                        {pickLocalized(lang, {
                          fr: 'Activité',
                          ru: 'Доля операций',
                          hy: 'Ակտիվություն',
                          ka: 'აქტივობა',
                        })}
                      </div>
                      <div className="text-xs font-semibold text-[var(--secondary-foreground)] tabular-nums">
                        {pickLocalized(lang, {
                          fr: `${ch.purchasesCount} ${ch.purchasesCount <= 1 ? 'achat' : 'achats'}`,
                          ru: formatRussianPurchasesCount(ch.purchasesCount),
                          hy: `${ch.purchasesCount} գնում`,
                          ka: `${ch.purchasesCount} შესყიდვა`,
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {ch.isVehicleSource && (
                  <div className="mt-2 pt-2 border-t border-[var(--border)] flex items-center justify-between text-[11px] text-[var(--muted-foreground)] tabular-nums">
                    <span>
                      {t('channelVehiclesSourced')}: <strong className="text-[var(--foreground)]">{ch.linkedVehiclesCount}</strong>
                      {' · '}
                      {t('channelSoldCount')}: <strong className="text-[var(--foreground)]">{ch.soldVehiclesCount}</strong>
                    </span>
                    <span>
                      {ch.roiPercent !== null ? (
                        <strong className="text-[var(--ag-profit-color)]">
                          ROI {ch.roiPercent.toFixed(1)}%
                        </strong>
                      ) : (
                        'ROI —'
                      )}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Workspace Tabs + Filters */}
      <div className="flex flex-col gap-3">
        <div
          role="tablist"
          aria-label={t('suppliersTitle')}
          className="flex sm:inline-flex items-center gap-0.5 sm:gap-1 w-full sm:w-fit bg-[var(--card)] border border-[var(--border)] rounded-xl p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'purchases'}
            data-testid="tab-purchases"
            title={t('tabPurchases').replace('{count}', String(purchases.length))}
            onClick={() => setActiveTab('purchases')}
            className={`flex-auto sm:flex-none px-1.5 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-sm font-bold truncate text-center transition cursor-pointer ${
              activeTab === 'purchases'
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
            }`}
          >
            {t('tabPurchases').replace('{count}', String(purchases.length))}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'suppliers'}
            data-testid="tab-suppliers"
            title={t('tabSuppliers').replace('{count}', String(suppliers.length))}
            onClick={() => {
              setActiveTab('suppliers');
              setSelectedSupplierId(null);
            }}
            className={`flex-auto sm:flex-none px-1.5 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-sm font-bold truncate text-center transition cursor-pointer ${
              activeTab === 'suppliers'
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
            }`}
          >
            {t('tabSuppliers').replace('{count}', String(suppliers.length))}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'channels'}
            data-testid="tab-channels"
            title={t('tabChannels')}
            onClick={() => setActiveTab('channels')}
            className={`flex-auto sm:flex-none px-1.5 sm:px-3.5 py-2 rounded-lg text-[11px] sm:text-sm font-bold truncate text-center transition cursor-pointer ${
              activeTab === 'channels'
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
            }`}
          >
            {t('tabChannels')}
          </button>
        </div>

        {/* Search & Filter Controls */}
        {activeTab !== 'channels' && (
          <div
            data-testid="suppliers-filter-bar"
            className="flex flex-wrap lg:flex-nowrap items-center gap-2.5 w-full"
          >
            <div className="relative w-full lg:w-auto lg:flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                data-testid="suppliers-search-input"
                {...getNoAutofillProps('suppliers-search', 'standard')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('purchasesSearchPlaceholder')}
                className="w-full pl-8 pr-3 py-1.5 rounded-[var(--ag-button-radius)] bg-[var(--card)] border border-[var(--border)] text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
              />
            </div>

            <div className="shrink-0">
              <ThemedSelect
                testId="filter-supplier-type"
                ariaLabel={t('allSupplierTypes')}
                value={typeFilter}
                onChange={(val) => setTypeFilter(val as 'all' | SupplierType)}
                options={[
                  { value: 'all', label: t('allSupplierTypes') },
                  ...SUPPLIER_TYPES.map((st) => ({
                    value: st.id,
                    label: getSupplierTypeLabel(st.id, lang),
                  })),
                ]}
                triggerClassName="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-button-radius)] px-2.5 py-1.5 text-xs font-medium text-[var(--foreground)] whitespace-nowrap"
              />
            </div>

            {activeTab === 'purchases' && (
              <>
                <div className="shrink-0">
                  <ThemedSelect
                    testId="filter-purchase-category"
                    ariaLabel={t('allCategoriesFilter')}
                    value={categoryFilter}
                    onChange={(val) => setCategoryFilter(val as 'all' | PurchaseCategory)}
                    options={[
                      { value: 'all', label: t('allCategoriesFilter') },
                      ...PURCHASE_CATEGORIES.map((c) => ({
                        value: c.id,
                        label: getPurchaseCategoryLabel(c.id, lang),
                      })),
                    ]}
                    triggerClassName="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-button-radius)] px-2.5 py-1.5 text-xs font-medium text-[var(--foreground)] whitespace-nowrap"
                  />
                </div>
                <div className="shrink-0">
                  <ThemedSelect
                    testId="filter-payment-method"
                    ariaLabel={t('allPaymentsFilter')}
                    value={paymentFilter}
                    onChange={(val) => setPaymentFilter(val as 'all' | PurchasePaymentMethod)}
                    options={[
                      { value: 'all', label: t('allPaymentsFilter') },
                      ...PAYMENT_METHODS.map((pm) => ({
                        value: pm.id,
                        label: getPaymentMethodLabel(pm.id, lang),
                      })),
                    ]}
                    triggerClassName="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-button-radius)] px-2.5 py-1.5 text-xs font-medium text-[var(--foreground)] whitespace-nowrap"
                  />
                </div>
              </>
            )}

            {(typeFilter !== 'all' ||
              categoryFilter !== 'all' ||
              paymentFilter !== 'all' ||
              searchQuery.trim() !== '') && (
              <button
                type="button"
                onClick={() => {
                  setTypeFilter('all');
                  setCategoryFilter('all');
                  setPaymentFilter('all');
                  setSearchQuery('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--primary)] border border-[var(--border)] hover:opacity-90 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Filter className="w-3 h-3" />
                <span>
                  {pickLocalized(lang, {
                    fr: 'Réinit.',
                    ru: 'Сброс',
                    hy: 'Զրոյացնել',
                    ka: 'განულება',
                  })}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* TAB 1: PURCHASES LEDGER */}
      {activeTab === 'purchases' && (
        <div
          data-testid="purchases-ledger-section"
          className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] overflow-hidden"
        >
          {filteredPurchases.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Package className="w-8 h-8 text-[var(--muted-foreground)] mx-auto opacity-60" />
              <p className="text-sm font-semibold text-[var(--foreground)]">
                {t('noPurchasesFound')}
              </p>
              <div className="flex items-center justify-center gap-2 pt-1">
                {suppliers.length === 0 && (
                  <button
                    type="button"
                    onClick={handleSeed}
                    disabled={isSeeding}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--surface-muted)] text-[var(--primary)] border border-[var(--border)] cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{t('seedSuppliersBtn')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => openNewPurchaseForm()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('newPurchaseBtn')}</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Mobile & Narrow Tablet Card Stack (< 768px) */}
              <div
                data-testid="purchases-mobile-cards"
                className="block md:hidden p-3 space-y-2.5"
              >
                {filteredPurchases.map((p) => {
                  const supplier = supplierMap.get(p.supplierId);
                  const effectiveType = supplier?.type || p.supplierType;
                  const linkedVehicle = p.vehicleId ? vehicleMap.get(p.vehicleId) : undefined;
                  const isConfirmingDelete = confirmDeletePurchaseId === p.id;
                  const metaLine = [
                    p.date,
                    getPaymentMethodLabel(p.paymentMethod, lang),
                    p.invoiceNumber ? `№ ${p.invoiceNumber}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <div
                      key={p.id}
                      data-testid={`purchase-card-${p.id}`}
                      className="rounded-xl border border-[var(--border)] bg-[var(--background)] p-3.5 space-y-2"
                    >
                      {/* Top row: Supplier + Category badge | Price + Edit/Delete */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (supplier) {
                                setSelectedSupplierId(supplier.id);
                                setOpenedSupplierId(supplier.id);
                                setActiveTab('suppliers');
                              }
                            }}
                            className="font-bold text-xs text-[var(--foreground)] hover:text-[var(--primary)] text-left truncate block max-w-full cursor-pointer"
                          >
                            {supplier?.name || p.supplierName}
                          </button>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] text-[10px] font-semibold text-[var(--secondary-foreground)]">
                              <span className="text-[var(--primary)]">
                                {getSupplierTypeIcon(effectiveType)}
                              </span>
                              <span>{getPurchaseCategoryLabel(p.category, lang)}</span>
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-sm font-extrabold text-[var(--foreground)] tabular-nums whitespace-nowrap">
                            {formatEuro(p.amount)}
                          </span>
                          {isConfirmingDelete ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleDeletePurchase(p.id)}
                                className="px-2 py-1 rounded-md text-[10px] font-bold bg-red-600 text-white hover:bg-red-500 cursor-pointer"
                              >
                                {pickLocalized(lang, {
                                  fr: 'Suppr.',
                                  ru: 'Удалить',
                                  hy: 'Ջնջել',
                                  ka: 'წაშლა',
                                })}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePurchaseId(null)}
                                className="px-1.5 py-1 rounded-md text-[10px] font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] cursor-pointer"
                              >
                                {t('cancelBtn')}
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-0.5">
                              <button
                                type="button"
                                onClick={() => openEditPurchaseForm(p)}
                                aria-label={`${pickLocalized(lang, {
                                  fr: 'Modifier',
                                  ru: 'Изменить',
                                  hy: 'Փոփոխել',
                                  ka: 'შეცვლა',
                                })} ${p.description}`}
                                title={pickLocalized(lang, {
                                  fr: 'Modifier',
                                  ru: 'Изменить',
                                  hy: 'Փոփոխել',
                                  ka: 'შეცვლა',
                                })}
                                className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePurchaseId(p.id)}
                                aria-label={`${t('deleteTooltip')} ${p.description}`}
                                title={t('deleteTooltip')}
                                className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Middle row: Description + Linked car badge */}
                      <div className="space-y-1">
                        <div className="text-xs font-semibold text-[var(--foreground)] leading-snug">
                          {p.description}
                        </div>
                        {(linkedVehicle || p.vehicleLabel) && (
                          <div>
                            {linkedVehicle ? (
                              <button
                                type="button"
                                onClick={() => onSelectVehicle(linkedVehicle)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--primary)]/10 border border-[var(--primary)]/25 text-[11px] font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                              >
                                <span>
                                  {linkedVehicle.make} {linkedVehicle.model}
                                </span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </button>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] text-[11px] text-[var(--secondary-foreground)]">
                                {p.vehicleLabel}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Bottom row: Metadata line + Clickable PDF chip(s) */}
                      <div className="pt-2 border-t border-[var(--border)]/60 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-[var(--muted-foreground)] tabular-nums">
                          {metaLine}
                        </span>
                        {(p.invoiceProofName ||
                          (p.vehicleDocuments && p.vehicleDocuments.length > 0)) && (
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            {p.invoiceProofName &&
                              renderAttachmentBadge(
                                p.invoiceProofName,
                                p.invoiceProofUrl,
                                'invoice',
                                'max-w-[230px]'
                              )}
                            {p.vehicleDocuments?.map((docItem) => (
                              <React.Fragment key={docItem.id}>
                                {renderAttachmentBadge(
                                  docItem.name,
                                  docItem.url,
                                  'doc',
                                  'max-w-[230px]'
                                )}
                              </React.Fragment>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table View (>= 768px) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="hidden md:table w-full text-left border-collapse">
                  <thead>
                    <tr
                      style={{ backgroundColor: 'var(--ag-table-header-bg)' }}
                      className="border-b border-[var(--border)] text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
                    >
                      <th className="py-3 px-3 whitespace-nowrap">{t('thPurchaseDate')}</th>
                      <th className="py-3 px-3">{t('thSupplierAndType')}</th>
                      <th className="py-3 px-3 min-w-[200px]">{t('thPurchaseItem')}</th>
                      <th className="py-3 px-3">{t('thPaymentMethod')}</th>
                      <th className="py-3 px-3">{t('thInvoiceAndDocs')}</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">{t('thSupplierPurchasePrice')}</th>
                      <th className="py-3 px-3 text-right whitespace-nowrap">
                        {pickLocalized(lang, {
                          fr: 'Actions',
                          ru: 'Действия',
                          hy: 'Գործողություններ',
                          ka: 'მოქმედებები',
                        })}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)] text-xs">
                    {filteredPurchases.map((p) => {
                      const supplier = supplierMap.get(p.supplierId);
                      const effectiveType = supplier?.type || p.supplierType;
                      const linkedVehicle = p.vehicleId ? vehicleMap.get(p.vehicleId) : undefined;
                      const isConfirmingDelete = confirmDeletePurchaseId === p.id;
                      return (
                        <tr
                          key={p.id}
                          data-testid={`purchase-row-${p.id}`}
                          className="hover:bg-[var(--ag-table-row-hover)] transition-colors"
                        >
                          <td className="py-3 px-3 whitespace-nowrap font-medium text-[var(--foreground)] tabular-nums align-top">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0" />
                              <span>{p.date}</span>
                            </span>
                          </td>

                          <td className="py-3 px-3 align-top">
                            <button
                              type="button"
                              onClick={() => {
                                if (supplier) {
                                  setSelectedSupplierId(supplier.id);
                                  setOpenedSupplierId(supplier.id);
                                  setActiveTab('suppliers');
                                }
                              }}
                              className="font-bold text-[var(--foreground)] hover:text-[var(--primary)] text-left transition cursor-pointer"
                            >
                              {supplier?.name || p.supplierName}
                            </button>
                            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
                              <span className="text-[var(--primary)]">
                                {getSupplierTypeIcon(effectiveType)}
                              </span>
                              <span>{getSupplierTypeLabel(effectiveType, lang)}</span>
                            </div>
                          </td>

                          <td className="py-3 px-3 align-top min-w-[200px]">
                            <div className="font-semibold text-[var(--foreground)] leading-snug">
                              {p.description}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--muted-foreground)]">
                              <span>{getPurchaseCategoryLabel(p.category, lang)}</span>
                              {(linkedVehicle || p.vehicleLabel) && (
                                <>
                                  <span>·</span>
                                  {linkedVehicle ? (
                                    <button
                                      type="button"
                                      onClick={() => onSelectVehicle(linkedVehicle)}
                                      className="inline-flex items-center gap-1 font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                                    >
                                      <span>
                                        {linkedVehicle.make} {linkedVehicle.model}
                                      </span>
                                      <ExternalLink className="w-3 h-3" />
                                    </button>
                                  ) : (
                                    <span>{p.vehicleLabel}</span>
                                  )}
                                </>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-3 align-top">
                            <span className="inline-flex items-center gap-1 text-[var(--secondary-foreground)]">
                              <CreditCard className="w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0" />
                              <span>{getPaymentMethodLabel(p.paymentMethod, lang)}</span>
                            </span>
                          </td>

                          <td className="py-3 px-3 align-top space-y-1">
                            {p.invoiceNumber && (
                              <div className="text-[11px] font-semibold text-[var(--foreground)] tabular-nums">
                                № {p.invoiceNumber}
                              </div>
                            )}
                            {p.invoiceProofName && (
                              <div>
                                {renderAttachmentBadge(
                                  p.invoiceProofName,
                                  p.invoiceProofUrl,
                                  'invoice'
                                )}
                              </div>
                            )}
                            {p.vehicleDocuments && p.vehicleDocuments.length > 0 && (
                              <div className="pt-0.5 space-y-0.5">
                                {p.vehicleDocuments.map((docItem) => (
                                  <div key={docItem.id}>
                                    {renderAttachmentBadge(docItem.name, docItem.url, 'doc')}
                                  </div>
                                ))}
                              </div>
                            )}
                            {!p.invoiceNumber &&
                              !p.invoiceProofName &&
                              (!p.vehicleDocuments || p.vehicleDocuments.length === 0) && (
                                <span className="text-[11px] text-[var(--muted-foreground)]">—</span>
                              )}
                          </td>

                          <td className="py-3 px-3 text-right whitespace-nowrap font-extrabold text-[var(--foreground)] tabular-nums align-top">
                            {formatEuro(p.amount)}
                          </td>

                          <td className="py-3 px-3 text-right whitespace-nowrap align-top">
                            {isConfirmingDelete ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleDeletePurchase(p.id)}
                                  className="px-2 py-1 rounded-md text-[11px] font-bold bg-red-600 text-white hover:bg-red-500 cursor-pointer"
                                >
                                  {pickLocalized(lang, {
                                    fr: 'Suppr.',
                                    ru: 'Удалить',
                                    hy: 'Ջնջել',
                                    ka: 'წაშლა',
                                  })}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePurchaseId(null)}
                                  className="px-2 py-1 rounded-md text-[11px] font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] cursor-pointer"
                                >
                                  {t('cancelBtn')}
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditPurchaseForm(p)}
                                  aria-label={`${pickLocalized(lang, {
                                    fr: 'Modifier',
                                    ru: 'Изменить',
                                    hy: 'Փոփոխել',
                                    ka: 'შეცვლა',
                                  })} ${p.description}`}
                                  title={pickLocalized(lang, {
                                    fr: 'Modifier',
                                    ru: 'Изменить',
                                    hy: 'Փոփոխել',
                                    ka: 'შეცვლა',
                                  })}
                                  className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePurchaseId(p.id)}
                                  aria-label={`${t('deleteTooltip')} ${p.description}`}
                                  title={t('deleteTooltip')}
                                  className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 transition cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 2: SUPPLIERS DIRECTORY & DEAL HISTORY */}
      {activeTab === 'suppliers' && (
        <div
          data-testid="suppliers-directory-section"
          className="grid grid-cols-1 lg:grid-cols-12 gap-4"
        >
          {/* Left: Suppliers List */}
          <div className="lg:col-span-5 bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3 sm:p-4 space-y-2.5 self-start">
            <div className="flex items-center justify-between px-1 pb-1">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                {t('tabSuppliers').replace('{count}', String(filteredSupplierSummaries.length))}
              </span>
              <button
                type="button"
                onClick={() => openNewSupplierForm(false)}
                className="text-xs font-bold text-[var(--primary)] hover:underline cursor-pointer"
              >
                + {t('newSupplierBtn')}
              </button>
            </div>

            {filteredSupplierSummaries.length === 0 ? (
              <div className="py-8 text-center text-xs text-[var(--muted-foreground)]">
                {t('noSuppliersFound')}
              </div>
            ) : (
              <div className="space-y-2 max-h-[600px] overflow-y-auto pr-0.5">
                {filteredSupplierSummaries.map((sum) => {
                  const isSelected = sum.supplier.id === selectedSupplierId;
                  return (
                    <button
                      key={sum.supplier.id}
                      type="button"
                      data-testid={`supplier-list-item-${sum.supplier.id}`}
                      onClick={() => {
                        setSelectedSupplierId(sum.supplier.id);
                        setOpenedSupplierId(sum.supplier.id);
                      }}
                      className={`w-full text-left p-3 rounded-xl border transition cursor-pointer group ${
                        isSelected
                          ? 'bg-[var(--primary)]/10 border-[var(--primary)]'
                          : 'bg-[var(--background)] border-[var(--border)] hover:border-[var(--primary)]/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-[var(--foreground)] truncate flex items-center gap-1.5">
                            <span className="truncate">{sum.supplier.name}</span>
                            {sum.supplier.isConsignor && (
                              <span className="px-1.5 py-0.5 rounded bg-[var(--warning)]/15 text-[var(--warning)] text-[10px] font-bold shrink-0">
                                {pickLocalized(lang, {
                                  fr: 'Déposant',
                                  ru: 'Комитент',
                                  hy: 'Կոմիտենտ',
                                  ka: 'კომიტენტი',
                                })}
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--muted-foreground)]">
                            <span className="inline-flex items-center gap-1 text-[var(--primary)] font-medium">
                              {getSupplierTypeIcon(sum.supplier.type)}
                              <span>{getSupplierTypeLabel(sum.supplier.type, lang)}</span>
                            </span>
                            {(sum.supplier.postalCode || sum.supplier.city) && (
                              <>
                                <span>·</span>
                                <span>
                                  {[sum.supplier.postalCode, sum.supplier.city]
                                    .filter(Boolean)
                                    .join(' ')}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-extrabold text-[var(--foreground)] tabular-nums">
                            {formatEuro(sum.totalSpent)}
                          </div>
                          <div className="text-[11px] text-[var(--muted-foreground)] tabular-nums">
                            {sum.purchasesCount}{' '}
                            {pickLocalized(lang, {
                              fr: 'achats',
                              ru: 'сделок',
                              hy: 'գնում',
                              ka: 'შესყიდვა',
                            })}
                          </div>
                        </div>
                      </div>
                      <div className="mt-2 pt-2 border-t border-[var(--border)] flex items-center justify-between gap-2 text-[11px] tabular-nums">
                        {sum.soldVehiclesCount > 0 ? (
                          <span className="text-[var(--muted-foreground)]">
                            {pickLocalized(lang, {
                              fr: 'Profit',
                              ru: 'Прибыль',
                              hy: 'Շահույթ',
                              ka: 'მოგება',
                            })}
                            : <strong className="text-[var(--ag-profit-color)]">{formatEuro(sum.realizedNetProfit)}</strong>
                            {sum.roiPercent !== null ? (
                              <strong className="text-[var(--ag-profit-color)]">
                                {` · ROI ${sum.roiPercent.toFixed(1)}%`}
                              </strong>
                            ) : null}
                          </span>
                        ) : (
                          <span className="text-[var(--muted-foreground)]">
                            {sum.linkedVehicleIds.length > 0
                              ? `${sum.linkedVehicleIds.length} VO`
                              : getSupplierTypeLabel(sum.supplier.type, lang)}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 font-bold text-[var(--primary)] group-hover:underline">
                          <span>
                            {pickLocalized(lang, {
                              fr: 'Ouvrir la fiche',
                              ru: 'Открыть карточку',
                              hy: 'Բացել քարտը',
                              ka: 'ბარათის გახსნა',
                            })}
                          </span>
                          <ExternalLink className="w-3 h-3" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Supplier Deal History Panel */}
          <div
            data-testid="supplier-deal-history-panel"
            className={`${
              selectedSupplierSummary ? 'block' : 'hidden lg:block'
            } lg:col-span-7 bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 space-y-4`}
          >
            {!selectedSupplierSummary ? (
              <div className="py-12 text-center space-y-2">
                <History className="w-8 h-8 text-[var(--muted-foreground)] mx-auto opacity-60" />
                <p className="text-sm text-[var(--muted-foreground)] max-w-md mx-auto">
                  {t('supplierSelectPrompt')}
                </p>
              </div>
            ) : (
              <>
                {/* Supplier Header & Actions */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[var(--border)]">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[var(--primary)]">
                        {getSupplierTypeIcon(selectedSupplierSummary.supplier.type)}
                      </span>
                      <span className="text-xs font-bold text-[var(--primary)]">
                        {getSupplierTypeLabel(selectedSupplierSummary.supplier.type, lang)}
                      </span>
                    </div>
                    <h3 className="text-lg font-extrabold text-[var(--foreground)]">
                      {selectedSupplierSummary.supplier.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--muted-foreground)]">
                      {selectedSupplierSummary.supplier.contactPerson && (
                        <span className="inline-flex items-center gap-1">
                          <User className="w-3.5 h-3.5" />
                          <span>{selectedSupplierSummary.supplier.contactPerson}</span>
                        </span>
                      )}
                      {selectedSupplierSummary.supplier.phone && (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Phone className="w-3.5 h-3.5" />
                          <span>{selectedSupplierSummary.supplier.phone}</span>
                        </span>
                      )}
                      {selectedSupplierSummary.supplier.email && (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="w-3.5 h-3.5" />
                          <span>{selectedSupplierSummary.supplier.email}</span>
                        </span>
                      )}
                      {selectedSupplierSummary.supplier.city && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          <span>
                            {selectedSupplierSummary.supplier.city}
                            {selectedSupplierSummary.supplier.address
                              ? ` · ${selectedSupplierSummary.supplier.address}`
                              : ''}
                          </span>
                        </span>
                      )}
                      {selectedSupplierSummary.supplier.siret && (
                        <span className="tabular-nums">
                          SIRET: {selectedSupplierSummary.supplier.siret}
                        </span>
                      )}
                    </div>
                    {selectedSupplierSummary.supplier.notes && (
                      <p className="text-xs text-[var(--secondary-foreground)] pt-1">
                        {selectedSupplierSummary.supplier.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      data-testid="open-supplier-detail-btn"
                      onClick={() => setOpenedSupplierId(selectedSupplierSummary.supplier.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-95 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>
                        {pickLocalized(lang, {
                          fr: 'Ouvrir la fiche fournisseur',
                          ru: 'Открыть страницу поставщика',
                          hy: 'Բացել մատակարարի էջը',
                          ka: 'მომწოდებლის გვერდის გახსნა',
                        })}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditSupplierForm(selectedSupplierSummary.supplier)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] hover:opacity-90 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>
                        {pickLocalized(lang, {
                          fr: 'Modifier',
                          ru: 'Изменить',
                          hy: 'Փոփոխել',
                          ka: 'შეცვლა',
                        })}
                      </span>
                    </button>
                    {confirmDeleteSupplierId === selectedSupplierSummary.supplier.id ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            handleDeleteSupplier(selectedSupplierSummary.supplier.id)
                          }
                          className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-red-600 text-white hover:bg-red-500 cursor-pointer"
                        >
                          {pickLocalized(lang, {
                            fr: 'Confirmer',
                            ru: 'Удалить',
                            hy: 'Ջնջել',
                            ka: 'წაშლა',
                          })}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSupplierId(null)}
                          className="px-2 py-1.5 rounded-lg text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] cursor-pointer"
                        >
                          {t('cancelBtn')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmDeleteSupplierId(selectedSupplierSummary.supplier.id)
                        }
                        aria-label={`${t('deleteTooltip')} ${selectedSupplierSummary.supplier.name}`}
                        className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 border border-[var(--border)] transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Supplier KPI Summary Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)]">
                    <div className="text-[11px] text-[var(--muted-foreground)]">
                      {t('channelTotalSpend')}
                    </div>
                    <div className="mt-0.5 text-base font-extrabold text-[var(--foreground)] tabular-nums">
                      {formatEuro(selectedSupplierSummary.totalSpent)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)]">
                    <div className="text-[11px] text-[var(--muted-foreground)]">
                      {pickLocalized(lang, {
                        fr: 'Transactions',
                        ru: 'Всего сделок',
                        hy: 'Ընդամենը գործարք',
                        ka: 'სულ გარიგებები',
                      })}
                    </div>
                    <div className="mt-0.5 text-base font-extrabold text-[var(--foreground)] tabular-nums">
                      {selectedSupplierSummary.purchasesCount}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)]">
                    <div className="text-[11px] text-[var(--muted-foreground)]">
                      {t('channelNetProfit')}
                    </div>
                    <div
                      className={`mt-0.5 text-base font-extrabold tabular-nums ${
                        selectedSupplierSummary.soldVehiclesCount > 0
                          ? 'text-[var(--ag-profit-color)]'
                          : 'text-[var(--muted-foreground)]'
                      }`}
                    >
                      {selectedSupplierSummary.soldVehiclesCount > 0
                        ? formatEuro(selectedSupplierSummary.realizedNetProfit)
                        : '—'}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)]">
                    <div className="text-[11px] text-[var(--muted-foreground)]">
                      {t('channelRoi')}
                    </div>
                    <div
                      className={`mt-0.5 text-base font-extrabold tabular-nums ${
                        selectedSupplierSummary.roiPercent !== null
                          ? 'text-[var(--ag-profit-color)]'
                          : 'text-[var(--muted-foreground)]'
                      }`}
                    >
                      {selectedSupplierSummary.roiPercent !== null
                        ? `${selectedSupplierSummary.roiPercent.toFixed(1)}%`
                        : '—'}
                    </div>
                  </div>
                </div>

                {/* Deal History List */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <History className="w-4 h-4 text-[var(--primary)]" />
                      <h4 className="text-sm font-bold text-[var(--foreground)]">
                        {t('supplierDealHistoryTitle')}
                      </h4>
                    </div>
                    <button
                      type="button"
                      data-testid="supplier-new-deal-btn"
                      onClick={() => openNewPurchaseForm(selectedSupplierSummary.supplier.id)}
                      className="text-xs font-bold text-[var(--primary)] hover:underline cursor-pointer"
                    >
                      {t('supplierNewDealHere')}
                    </button>
                  </div>

                  {selectedSupplierSummary.deals.length === 0 ? (
                    <div className="p-6 rounded-xl bg-[var(--background)] border border-[var(--border)] text-center text-xs text-[var(--muted-foreground)]">
                      {t('noPurchasesFound')}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {selectedSupplierSummary.deals.map((deal) => {
                        const veh = deal.vehicleId ? vehicleMap.get(deal.vehicleId) : undefined;
                        return (
                          <div
                            key={deal.id}
                            data-testid={`supplier-deal-${deal.id}`}
                            className="p-3.5 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-2"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <div className="font-bold text-xs sm:text-sm text-[var(--foreground)]">
                                  {deal.description}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--muted-foreground)] tabular-nums">
                                  <span>{deal.date}</span>
                                  <span>·</span>
                                  <span>{getPurchaseCategoryLabel(deal.category, lang)}</span>
                                  <span>·</span>
                                  <span>{getPaymentMethodLabel(deal.paymentMethod, lang)}</span>
                                  {deal.invoiceNumber && (
                                    <>
                                      <span>·</span>
                                      <span className="font-semibold text-[var(--foreground)]">
                                        № {deal.invoiceNumber}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <div className="text-sm font-extrabold text-[var(--foreground)] tabular-nums">
                                  {formatEuro(deal.amount)}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => openEditPurchaseForm(deal)}
                                  className="text-[11px] font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                                >
                                  {pickLocalized(lang, {
                                    fr: 'Modifier',
                                    ru: 'Изменить',
                                    hy: 'Փոփոխել',
                                    ka: 'შეცვლა',
                                  })}
                                </button>
                              </div>
                            </div>

                            {(veh ||
                              deal.invoiceProofName ||
                              (deal.vehicleDocuments && deal.vehicleDocuments.length > 0)) && (
                              <div className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center gap-3">
                                {veh && (
                                  <button
                                    type="button"
                                    onClick={() => onSelectVehicle(veh)}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                                  >
                                    <span>
                                      {veh.make} {veh.model} ({veh.year})
                                    </span>
                                    <ExternalLink className="w-3 h-3" />
                                  </button>
                                )}
                                {deal.invoiceProofName &&
                                  renderAttachmentBadge(
                                    deal.invoiceProofName,
                                    deal.invoiceProofUrl,
                                    'invoice'
                                  )}
                                {deal.vehicleDocuments?.map((docItem) => (
                                  <React.Fragment key={docItem.id}>
                                    {renderAttachmentBadge(docItem.name, docItem.url, 'doc')}
                                  </React.Fragment>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: FULL CHANNEL PROFITABILITY COMPARISON TABLE */}
      {activeTab === 'channels' && (
        <div
          data-testid="channels-profitability-table"
          className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] overflow-hidden"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr
                  style={{ backgroundColor: 'var(--ag-table-header-bg)' }}
                  className="border-b border-[var(--border)] text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
                >
                  <th className="py-3 px-4">
                    {pickLocalized(lang, {
                      fr: 'Canal d’approvisionnement',
                      ru: 'Канал закупки',
                      hy: 'Գնման ալիք',
                      ka: 'შესყიდვის არხი',
                    })}
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    {pickLocalized(lang, {
                      fr: 'Fournisseurs',
                      ru: 'Поставщиков',
                      hy: 'Մատակարարներ',
                      ka: 'მომწოდებლები',
                    })}
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    {pickLocalized(lang, {
                      fr: 'Achats',
                      ru: 'Сделок',
                      hy: 'Գործարքներ',
                      ka: 'გარიგებები',
                    })}
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    {t('channelVehiclesSourced')}
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">{t('channelSoldCount')}</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">{t('channelTotalSpend')}</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">{t('channelNetProfit')}</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">{t('channelAvgProfit')}</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">{t('channelRoi')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] text-xs tabular-nums">
                {channelAnalytics.channels.map((ch) => {
                  const isBest = channelAnalytics.bestVehicleChannel?.type === ch.type;
                  return (
                    <tr
                      key={ch.type}
                      className="hover:bg-[var(--ag-table-row-hover)] transition-colors"
                    >
                      <td className="py-3.5 px-4 font-bold text-[var(--foreground)]">
                        <div className="flex items-center gap-2">
                          <span className="text-[var(--primary)]">
                            {getSupplierTypeIcon(ch.type)}
                          </span>
                          <span>
                            {pickLocalized(lang, {
                              fr: ch.labelFr,
                              ru: ch.labelRu,
                              hy: ch.labelHy,
                              ka: ch.labelKa,
                            })}
                          </span>
                          {isBest && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--ag-profit-color)]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{t('channelBestBadge')}</span>
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right text-[var(--foreground)]">
                        {ch.suppliersCount}
                      </td>
                      <td className="py-3.5 px-4 text-right text-[var(--foreground)]">
                        {ch.purchasesCount}
                      </td>
                      <td className="py-3.5 px-4 text-right font-semibold text-[var(--foreground)]">
                        {ch.isVehicleSource ? ch.linkedVehiclesCount : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right text-[var(--foreground)]">
                        {ch.isVehicleSource ? ch.soldVehiclesCount : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold text-[var(--foreground)]">
                        {formatEuro(ch.totalSpent)}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-extrabold ${
                          ch.soldVehiclesCount === 0
                            ? 'text-[var(--muted-foreground)]'
                            : ch.realizedNetProfit >= 0
                            ? 'text-[var(--ag-profit-color)]'
                            : 'text-[var(--ag-expense-color)]'
                        }`}
                      >
                        {ch.soldVehiclesCount > 0 ? formatEuro(ch.realizedNetProfit) : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-semibold text-[var(--foreground)]">
                        {ch.averageNetProfitPerCar !== null
                          ? formatEuro(ch.averageNetProfitPerCar)
                          : '—'}
                      </td>
                      <td
                        className={`py-3.5 px-4 text-right font-extrabold ${
                          ch.roiPercent !== null
                            ? 'text-[var(--ag-profit-color)]'
                            : 'text-[var(--muted-foreground)]'
                        }`}
                      >
                        {ch.roiPercent !== null ? `${ch.roiPercent.toFixed(1)}%` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
        </>
      )}

      {/* INLINE DOCUMENT PREVIEW MODAL (Avoids window.open inside iFrame) */}
      {previewDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewDoc.name}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <div className="w-full max-w-2xl bg-[var(--ag-modal-bg)] text-[var(--foreground)] border border-[var(--border)] rounded-[var(--ag-card-radius)] shadow-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-[var(--primary)] shrink-0" />
                <span className="text-sm font-bold truncate">{previewDoc.name}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewDoc.url}
                  download={previewDoc.name}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {pickLocalized(lang, {
                      fr: 'Télécharger',
                      ru: 'Скачать',
                      hy: 'Ներբեռնել',
                      ka: 'ჩამოტვირთვა',
                    })}
                  </span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  aria-label={t('closeForm')}
                  className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="max-h-[70vh] overflow-auto rounded-xl bg-[var(--background)] border border-[var(--border)] flex items-center justify-center p-2">
              {previewDoc.url.startsWith('data:image/') ? (
                <img
                  src={previewDoc.url}
                  alt={previewDoc.name}
                  className="max-w-full max-h-[65vh] object-contain rounded-lg"
                />
              ) : (
                <iframe
                  src={previewDoc.url}
                  title={previewDoc.name}
                  className="w-full h-[65vh] rounded-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
