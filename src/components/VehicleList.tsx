import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  PlusCircle,
  Car,
  Wrench,
  Archive,
  Sparkles,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Tag,
  Clock,
  LayoutGrid,
  List,
  Edit,
  Crown,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import {
  ActiveTeamSession,
  AppUserProfileType,
  FeatureFlagsConfig,
  GeneralExpense,
  RepairTask,
  TeamPermissions,
  Vehicle,
  VehicleStatus,
} from '../types/garage';
import { canSessionSeeOwnerFinances, getEffectiveTeamPermissions, isEmployeeSession } from '../utils/teamAccess';
import { DEFAULT_FEATURE_FLAGS } from '../utils/adminUtils';
import { VehicleCard } from './VehicleCard';
import { useI18n } from '../i18n/I18nContext';
import { formatEuro } from '../utils/finance';
import {
  computeActiveInventoryStatusCounts,
  computeInventorySummaryTotals,
  computeVehicleInventoryFinancials,
  filterVehiclesByInventoryScope,
  formatMileageKm,
  formatVehicleDisplayName,
  getVehicleTransactionBadgeInfo,
  InventoryScope,
  InventorySortField,
  InventoryTableSortColumn,
  InventoryTableSortState,
  InventoryTransactionFilter,
  matchesVehicleSearch,
  matchesVehicleTransactionType,
  sortInventoryVehicles,
  sortInventoryVehiclesByColumn,
  toggleTableSortState,
  VehicleInventoryFinancials,
} from '../utils/inventoryUtils';
import { ThemedSelect } from './ThemedSelect';
import { pickLocalized } from '../utils/i18nUtils';
import { resolveVehicleQuickFlags } from '../utils/quickListUtils';
import { QuickVehicleExpenseModal } from './QuickVehicleExpenseModal';
import { getNoAutofillProps } from '../utils/formAutofillUtils';
import { useVoDeskStatuses } from '../hooks/useVoDeskStatuses';
import {
  buildVehicleStatusDropdownOptions,
  computeDynamicInventoryStatusCounts,
  resolveVoStatusDisplayLabel,
} from '../utils/voStatusUtils';
import { getGarageSettings } from '../services/garageService';
import { SensitiveAmount } from './SensitiveAmount';

interface VehicleListProps {
  vehicles: Vehicle[];
  repairs?: RepairTask[];
  expenses?: GeneralExpense[];
  onSelectVehicle: (vehicle: Vehicle) => void;
  onEditVehicle?: (vehicle: Vehicle) => void;
  onNewVehicle: () => void;
  onQuickStatusChange: (vehicleId: string, newStatus: VehicleStatus) => void;
  onQuickToggleField?: (
    vehicleId: string,
    field: 'ctPassed' | 'docsCompleted',
    value: boolean
  ) => void | Promise<void>;
  onAddQuickExpense?: (
    vehicleId: string,
    payload: { category: string; description: string; amount: number; date: string }
  ) => Promise<void>;
  onDeleteQuickExpense?: (vehicleId: string, expenseId: string) => Promise<void>;
  onDeleteQuickRepair?: (vehicleId: string, repairId: string) => Promise<void>;
  onOpenSellModal: (vehicle: Vehicle) => void;
  onOpenCerfa?: (vehicle: Vehicle) => void;
  onSeedData: () => void;
  isSeeding: boolean;
  featureFlags?: FeatureFlagsConfig;
  vehicleLimit?: number;
  totalOwnedVehiclesCount?: number;
  currentPlanName?: string;
  upgradePlanName?: string;
  onOpenUpgradePlan?: () => void;
  profileType?: AppUserProfileType;
  inventoryScope?: InventoryScope;
  activeGarageId?: string | null;
  activeTeamSession?: ActiveTeamSession | null;
  teamPermissions?: TeamPermissions;
  canViewOwnerFinances?: boolean;
  loadError?: 'permission_denied' | 'error' | null;
  ownerUid?: string | null;
}

const VIEW_MODE_STORAGE_KEY = 'autogarage_inventory_view';

export const VehicleList: React.FC<VehicleListProps> = ({
  vehicles,
  repairs = [],
  expenses = [],
  onSelectVehicle,
  onEditVehicle,
  onNewVehicle,
  onQuickStatusChange,
  onQuickToggleField,
  onAddQuickExpense,
  onDeleteQuickExpense,
  onDeleteQuickRepair,
  onOpenSellModal,
  onSeedData,
  isSeeding,
  vehicleLimit,
  totalOwnedVehiclesCount,
  currentPlanName = 'Starter',
  upgradePlanName = 'Pro',
  onOpenUpgradePlan,
  profileType = 'micro_entrepreneur',
  inventoryScope = 'active',
  activeGarageId = null,
  activeTeamSession = null,
  teamPermissions,
  canViewOwnerFinances,
  loadError = null,
  ownerUid = null,
}) => {
  const isSoldView = inventoryScope === 'sold';
  const isEmployee = isEmployeeSession(activeTeamSession);
  const perms = teamPermissions ?? getEffectiveTeamPermissions(activeTeamSession);
  const canSeeOwnerFinances =
    canViewOwnerFinances !== undefined
      ? canViewOwnerFinances
      : canSessionSeeOwnerFinances(activeTeamSession);

  const { t, lang } = useI18n();
  const { voStatuses, visibleVoStatuses } = useVoDeskStatuses(activeGarageId);
  const resolvedGarageId = activeGarageId || undefined;
  const [garageSettings, setGarageSettings] = useState(() => getGarageSettings(resolvedGarageId));

  useEffect(() => {
    setGarageSettings(getGarageSettings(resolvedGarageId));
    const onSettingsUpdated = () => {
      setGarageSettings(getGarageSettings(resolvedGarageId));
    };
    window.addEventListener('autogarage_settings_updated', onSettingsUpdated);
    return () => window.removeEventListener('autogarage_settings_updated', onSettingsUpdated);
  }, [resolvedGarageId]);

  const hideSensitivePrices = canSeeOwnerFinances
    ? Boolean(garageSettings.hideSensitivePrices)
    : false;

  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });
  const [quickExpenseVehicleId, setQuickExpenseVehicleId] = useState<string | null>(null);
  const usedVehiclesCount = totalOwnedVehiclesCount ?? vehicles.length;
  const isFiniteQuota = typeof vehicleLimit === 'number' && vehicleLimit < 9999;
  const isAtVehicleLimit = isFiniteQuota && usedVehiclesCount >= (vehicleLimit as number);
  const handleAddVehicleAction = () => {
    if (isAtVehicleLimit && onOpenUpgradePlan) {
      onOpenUpgradePlan();
      return;
    }
    onNewVehicle();
  };
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [transactionTypeFilter, setTransactionTypeFilter] =
    useState<InventoryTransactionFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<InventorySortField>('date');
  const [tableSort, setTableSort] = useState<InventoryTableSortState | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
    try {
      const saved = localStorage.getItem(VIEW_MODE_STORAGE_KEY);
      if (saved === 'list' || saved === 'grid') return saved;
    } catch {
      // ignore
    }
    return 'grid';
  });

  const handleViewModeChange = (mode: 'grid' | 'list') => {
    setViewMode(mode);
    try {
      localStorage.setItem(VIEW_MODE_STORAGE_KEY, mode);
    } catch {
      // ignore
    }
  };

  const scopedVehicles = useMemo(
    () => filterVehiclesByInventoryScope(vehicles, inventoryScope),
    [vehicles, inventoryScope]
  );

  // Group subcollection repair tasks & general expenses per vehicle without duplicate counting
  const financialsById = useMemo(() => {
    const repairsMap = new Map<string, RepairTask[]>();
    for (const r of repairs) {
      if (!r.vehicleId) continue;
      const list = repairsMap.get(r.vehicleId) || [];
      list.push(r);
      repairsMap.set(r.vehicleId, list);
    }

    const expensesMap = new Map<string, GeneralExpense[]>();
    for (const e of expenses) {
      if (!e.vehicleId) continue;
      const list = expensesMap.get(e.vehicleId) || [];
      list.push(e);
      expensesMap.set(e.vehicleId, list);
    }

    const result = new Map<string, VehicleInventoryFinancials>();
    for (const v of scopedVehicles) {
      result.set(
        v.id,
        computeVehicleInventoryFinancials(
          v,
          repairsMap.get(v.id),
          expensesMap.get(v.id)
        )
      );
    }
    return result;
  }, [scopedVehicles, repairs, expenses]);

  // First apply transaction-type filter (Micro-entreprise vs Particulier)
  const transactionFilteredVehicles = useMemo(
    () =>
      scopedVehicles.filter((v) =>
        matchesVehicleTransactionType(v, transactionTypeFilter, profileType)
      ),
    [scopedVehicles, transactionTypeFilter, profileType]
  );

  // Filter & Sort Logic (supports registration number & mileage search + column header sorting)
  const filteredVehicles = useMemo(() => {
    const filtered = transactionFilteredVehicles.filter((v) => {
      if (!isSoldView && selectedStatus !== 'all' && v.status !== selectedStatus) {
        return false;
      }
      return matchesVehicleSearch(v, searchQuery);
    });
    if (tableSort) {
      return sortInventoryVehiclesByColumn(filtered, tableSort, financialsById);
    }
    const safeSortBy: InventorySortField =
      !canSeeOwnerFinances && (sortBy === 'invested' || sortBy === 'price')
        ? 'date'
        : sortBy;
    return sortInventoryVehicles(filtered, safeSortBy, financialsById);
  }, [
    transactionFilteredVehicles,
    isSoldView,
    selectedStatus,
    searchQuery,
    sortBy,
    tableSort,
    financialsById,
    canSeeOwnerFinances,
  ]);

  const summaryTotals = useMemo(() => {
    const items = filteredVehicles.map(
      (v) => financialsById.get(v.id) || computeVehicleInventoryFinancials(v)
    );
    return computeInventorySummaryTotals(items);
  }, [filteredVehicles, financialsById]);

  useEffect(() => {
    if (
      !isSoldView &&
      selectedStatus !== 'all' &&
      !visibleVoStatuses.some((s) => s.id === selectedStatus)
    ) {
      setSelectedStatus('all');
    }
  }, [isSoldView, selectedStatus, visibleVoStatuses]);

  // Dynamic counts for each active status tab reflecting active transaction-type filter
  const counts = useMemo(
    () => computeDynamicInventoryStatusCounts(transactionFilteredVehicles, voStatuses),
    [transactionFilteredVehicles, voStatuses]
  );

  const renderStatusSelect = (
    v: Vehicle,
    testIdPrefix: string,
    extraTriggerClassName = ''
  ) => {
    if (!perms.canEditAndSellVehicles) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)] whitespace-nowrap">
          {buildVehicleStatusDropdownOptions(voStatuses, v.status, lang, (k) => t(k)).find((o) => o.value === v.status)?.label || v.status}
        </span>
      );
    }
    return (
      <ThemedSelect<VehicleStatus>
        testId={`${testIdPrefix}-status-select-${v.id}`}
        ariaLabel={t('thStatus')}
        stopPropagation
        value={v.status}
        onChange={(newStatus) => {
          if (newStatus === 'sold' && v.status !== 'sold') {
            onOpenSellModal(v);
          } else {
            onQuickStatusChange(v.id, newStatus);
          }
        }}
        options={buildVehicleStatusDropdownOptions(voStatuses, v.status, lang, (k) => t(k))}
        triggerClassName={`text-[11px] font-semibold bg-[var(--background)] text-[var(--foreground)] rounded-lg px-1.5 py-1 border border-[var(--border)] gap-1 ${extraTriggerClassName}`.trim()}
      />
    );
  };

  const yesLabel = L('Oui', 'Да', 'Այո', 'დიახ');
  const noLabel = L('Non', 'Нет', 'Ոչ', 'არა');
  const docsHeaderLabel = L('Dossier', 'Оформлено', 'Ձևակերպված', 'გაფორმებული');

  const renderQuickBoolSelect = (
    v: Vehicle,
    field: 'ctPassed' | 'docsCompleted',
    testIdPrefix: string,
    extraTriggerClassName = ''
  ) => {
    const flags = resolveVehicleQuickFlags(v);
    const active = flags[field];
    if (!perms.canEditAndSellVehicles) {
      return (
        <span
          className={`inline-flex items-center justify-center text-[11px] rounded-lg px-2 py-0.5 border whitespace-nowrap ${
            active
              ? 'font-bold bg-[var(--success)]/15 text-[var(--success)] border-[var(--success)]/35'
              : 'font-semibold bg-[var(--background)] text-[var(--muted-foreground)] border-[var(--border)]'
          }`}
        >
          {active ? yesLabel : noLabel}
        </span>
      );
    }
    return (
      <ThemedSelect<'yes' | 'no'>
        testId={`${testIdPrefix}-${v.id}`}
        ariaLabel={field === 'ctPassed' ? 'CT' : docsHeaderLabel}
        stopPropagation
        value={active ? 'yes' : 'no'}
        onChange={(next) => {
          onQuickToggleField?.(v.id, field, next === 'yes');
        }}
        options={[
          { value: 'yes', label: yesLabel },
          { value: 'no', label: noLabel },
        ]}
        menuClassName="min-w-[108px]"
        triggerClassName={`text-[11px] rounded-lg px-1.5 py-1 border whitespace-nowrap gap-1 ${
          active
            ? 'font-bold bg-[var(--success)]/15 text-[var(--success)] border-[var(--success)]/35'
            : 'font-semibold bg-[var(--background)] text-[var(--muted-foreground)] border-[var(--border)]'
        } ${extraTriggerClassName}`.trim()}
      />
    );
  };

  const quickExpenseVehicle = quickExpenseVehicleId
    ? vehicles.find((v) => v.id === quickExpenseVehicleId) || null
    : null;
  const quickExpenseFinancials = quickExpenseVehicle
    ? financialsById.get(quickExpenseVehicle.id) ||
      computeVehicleInventoryFinancials(quickExpenseVehicle)
    : null;

  return (
    <div className="space-y-4">
      {/* Page Header & Primary Action Row */}
      <div
        data-testid="inventory-page-header"
        className="flex items-center justify-between gap-2.5 sm:gap-3"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 text-[var(--primary)] flex items-center justify-center shrink-0">
            {isSoldView ? <Archive className="w-4 h-4" /> : <Car className="w-4 h-4" />}
          </div>
          <h1
            data-testid="page-header-title"
            className="text-lg sm:text-xl font-extrabold tracking-tight text-[var(--foreground)] leading-tight break-words"
          >
            {isSoldView ? t('navSoldVehicles') : t('navInventory')}
          </h1>
        </div>

        {isSoldView ? (
          <span
            data-testid="sold-vehicles-header-count"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] tabular-nums shrink-0"
          >
            <Archive className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span>
              {L(
                `${summaryTotals.vehicleCount} ${summaryTotals.vehicleCount === 1 ? 'véhicule' : 'véhicules'}`,
                `${summaryTotals.vehicleCount} авто`,
                `${summaryTotals.vehicleCount} մեքենա`,
                `${summaryTotals.vehicleCount} ავტო`
              )}
            </span>
          </span>
        ) : perms.canAddVehicles ? (
          <button
            type="button"
            data-testid="page-header-new-vehicle"
            onClick={handleAddVehicleAction}
            className="hidden md:inline-flex items-center justify-center gap-1.5 w-auto h-9 px-3.5 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-95 shadow-sm transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            <PlusCircle className="w-4 h-4 shrink-0" />
            <span>{t('newVehicle')}</span>
          </button>
        ) : null}
      </div>

      {/* Starter Plan Vehicle Quota Notice (Owner only) */}
      {!isSoldView && !isEmployee && isAtVehicleLimit && (
        <div
          data-testid="vehicle-quota-banner"
          className="bg-[var(--card)] border border-[var(--primary)]/50 rounded-[var(--ag-card-radius)] p-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center shrink-0 mt-0.5">
              <Crown className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[var(--foreground)] tabular-nums">
                {pickLocalized(lang, {
                  fr: `Limite du forfait ${currentPlanName} atteinte (${usedVehiclesCount} / ${vehicleLimit} véhicules)`,
                  ru: `Достигнут лимит тарифа ${currentPlanName} (${usedVehiclesCount} / ${vehicleLimit} авто)`,
                  hy: `${currentPlanName} սակագնի սահմանաչափը սպառվել է (${usedVehiclesCount} / ${vehicleLimit} մեքենա)`,
                  ka: `${currentPlanName} ტარიფის ლიმიტი ამოწურულია (${usedVehiclesCount} / ${vehicleLimit} ავტო)`,
                })}
              </p>
              <p className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                {pickLocalized(lang, {
                  fr: `Passez au forfait ${upgradePlanName} pour un stock élargi, tous les Cerfa et les fournisseurs.`,
                  ru: `Перейдите на тариф ${upgradePlanName} для расширенного склада, всех бланков Cerfa и учёта поставщиков.`,
                  hy: `Անցեք ${upgradePlanName} սակագնին՝ ընդլայնված ավտոպարկի և բոլոր Cerfa ձևաթղթերի համար։`,
                  ka: `გადადით ${upgradePlanName} ტარიფზე გაფართოებული საწყობისა და ყველა Cerfa ფორმისთვის.`,
                })}
              </p>
            </div>
          </div>
          {onOpenUpgradePlan && (
            <button
              type="button"
              data-testid="vehicle-quota-upgrade-btn"
              onClick={onOpenUpgradePlan}
              className="inline-flex items-center justify-center gap-1.5 h-8 px-3.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-95 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>
                {pickLocalized(lang, {
                  fr: `Passer à ${upgradePlanName}`,
                  ru: `Перейти на ${upgradePlanName}`,
                  hy: `Անցնել ${upgradePlanName}-ի`,
                  ka: `${upgradePlanName}-ზე გადასვლა`,
                })}
              </span>
            </button>
          )}
        </div>
      )}

      {/* Controls Bar: Search & Status Filters */}
      <div className="bg-[var(--card)] rounded-[var(--ag-card-radius)] border border-[var(--border)] p-3 md:p-4 shadow-sm space-y-2.5 md:space-y-3">
        {/* Search, Transaction Type, Sort & View Mode Row */}
        <div
          data-testid="inventory-toolbar-row"
          className="flex flex-col md:flex-row gap-2 md:gap-2.5 items-stretch md:items-center justify-between"
        >
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted-foreground)]" />
            <input
              type="text"
              data-testid="inventory-search-input"
              {...getNoAutofillProps('inventory-search-input', 'standard')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className="w-full h-10 md:h-9 pl-9 pr-20 py-1.5 bg-[var(--background)] border border-[var(--border)] rounded-[var(--ag-button-radius)] text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)] transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
              >
                {t('clearSearch')}
              </button>
            )}
          </div>

          {/* Transaction Type Filter, Sort & View Mode Switcher */}
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:flex md:flex-nowrap items-center md:justify-end gap-1.5 md:gap-2 shrink-0">
            <ThemedSelect<InventoryTransactionFilter>
              testId="inventory-transaction-type-filter"
              ariaLabel={L(
                'Filtrer par type de transaction',
                'Фильтр по типу сделки',
                'Զտել ըստ գործարքի տեսակի',
                'გარიგების ტიპის ფილტრი'
              )}
              value={transactionTypeFilter}
              onChange={setTransactionTypeFilter}
              options={[
                {
                  value: 'all',
                  triggerLabel: L('Type : Tous', 'Тип: Все', 'Տեսակ՝ Բոլորը', 'ტიპი: ყველა'),
                  label: L('Tous', 'Все', 'Բոլորը', 'ყველა'),
                },
                {
                  value: 'micro',
                  label: L(
                    'Pro (Micro-entreprise)',
                    'ПРО (Micro-entreprise)',
                    'Ընկերություն (Micro-entreprise)',
                    'ფირმა (Micro-entreprise)'
                  ),
                },
                {
                  value: 'particulier',
                  label: L(
                    'Particulier',
                    'Частные (Particulier)',
                    'Անհատ (Particulier)',
                    'კერძო (Particulier)'
                  ),
                },
              ]}
              menuClassName="min-w-[220px]"
              triggerClassName="w-full md:w-auto h-9 text-xs font-semibold bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)] rounded-[var(--ag-button-radius)] px-2.5 md:px-3 py-1.5 md:max-w-[190px] whitespace-nowrap"
            />

            <div className="flex items-center gap-1.5 min-w-0 shrink-0">
              <span className="hidden md:flex text-xs text-[var(--muted-foreground)] items-center gap-1 shrink-0">
                <ArrowUpDown className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{t('sortBy')}</span>
              </span>
              <ThemedSelect
                testId="vehicle-list-sort-select"
                ariaLabel={t('sortBy')}
                value={sortBy}
                onChange={(val) => {
                  setSortBy(val as InventorySortField);
                  setTableSort(null);
                }}
                options={[
                  { value: 'date', label: t('sortRecent') },
                  ...(canSeeOwnerFinances
                    ? [
                        { value: 'invested', label: t('sortInvested') },
                        { value: 'price', label: t('sortPrice') },
                      ]
                    : [{ value: 'targetPrice', label: t('targetSalePrice') }]),
                  { value: 'mileage', label: t('sortMileage') },
                ]}
                triggerClassName="w-full md:w-auto h-9 text-xs font-semibold bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)] rounded-[var(--ag-button-radius)] px-2.5 md:px-3 py-1.5 md:max-w-[165px] xl:max-w-none"
              />
            </div>

            {/* Grid / List View Switcher */}
            <div className="flex items-center bg-[var(--background)] p-0.5 rounded-[var(--ag-button-radius)] border border-[var(--border)] shrink-0">
              <button
                type="button"
                data-testid="inventory-view-grid-btn"
                onClick={() => handleViewModeChange('grid')}
                aria-label="Grid View"
                className={`flex items-center justify-center gap-1.5 h-8 md:h-auto px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  viewMode === 'grid'
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                    : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                }`}
              >
                <LayoutGrid className="w-4 h-4 md:w-3.5 md:h-3.5" />
                <span className="hidden md:inline">{t('viewGrid')}</span>
              </button>
              <button
                type="button"
                data-testid="inventory-view-list-btn"
                onClick={() => handleViewModeChange('list')}
                aria-label="List View"
                className={`flex items-center justify-center gap-1.5 h-8 md:h-auto px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                    : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                }`}
              >
                <List className="w-4 h-4 md:w-3.5 md:h-3.5" />
                <span className="hidden md:inline">{t('viewList')}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Status Filter Tabs (Active Inventory only) */}
        {!isSoldView && (
          <div
            data-testid="vehicle-status-filter-bar"
            className="flex flex-nowrap md:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar"
          >
            <button
              type="button"
              data-testid="status-filter-all"
              onClick={() => setSelectedStatus('all')}
              className={`px-3.5 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold transition flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                selectedStatus === 'all'
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                  : 'bg-[var(--surface-muted)] text-[var(--secondary-foreground)] hover:text-[var(--foreground)]'
              }`}
            >
              <span>{t('statusAll')}</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                  selectedStatus === 'all'
                    ? 'bg-black/15 text-current'
                    : 'bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)]/60'
                }`}
              >
                {counts.all}
              </span>
            </button>

            {visibleVoStatuses.map((statusItem) => {
              const label = resolveVoStatusDisplayLabel(statusItem, lang, (k) => t(k));
              const tabCount = counts.byStatus[statusItem.id] ?? 0;
              const isSelected = selectedStatus === statusItem.id;
              return (
                <button
                  key={statusItem.id}
                  type="button"
                  data-testid={`status-filter-${statusItem.id}`}
                  onClick={() => setSelectedStatus(statusItem.id)}
                  className={`px-3.5 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold transition flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                      : 'bg-[var(--surface-muted)] text-[var(--secondary-foreground)] hover:text-[var(--foreground)]'
                  }`}
                >
                  {statusItem.id === 'preparation' ? (
                    <Clock className={`w-3 h-3 ${isSelected ? 'text-current' : 'text-[var(--warning)]'}`} />
                  ) : statusItem.id === 'repair' ? (
                    <Wrench className={`w-3 h-3 ${isSelected ? 'text-current' : 'text-[var(--ag-info-color)]'}`} />
                  ) : statusItem.id === 'for_sale' ? (
                    <Tag className={`w-3 h-3 ${isSelected ? 'text-current' : 'text-[var(--success)]'}`} />
                  ) : (
                    <Tag className={`w-3 h-3 ${isSelected ? 'text-current' : 'text-[var(--primary)]'}`} />
                  )}
                  <span>{label}</span>
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${
                      isSelected
                        ? 'bg-black/15 text-current'
                        : 'bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)]/60'
                    }`}
                  >
                    {tabCount}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Grid or List View of Vehicles */}
      {filteredVehicles.length > 0 ? (
        viewMode === 'grid' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
            {filteredVehicles.map((vehicle) => (
              <VehicleCard
                key={vehicle.id}
                vehicle={vehicle}
                voStatuses={voStatuses}
                financials={financialsById.get(vehicle.id)}
                hideSensitivePrices={hideSensitivePrices}
                hideOwnerFinances={!canSeeOwnerFinances}
                canEditAndSell={perms.canEditAndSellVehicles}
                onSelect={onSelectVehicle}
                onEdit={perms.canEditAndSellVehicles ? onEditVehicle : undefined}
                onQuickStatusChange={onQuickStatusChange}
                onOpenSellModal={onOpenSellModal}
              />
            ))}
          </div>
        ) : (
          <>
            {/* Desktop & Tablet Active Inventory Table */}
            <div className="hidden md:block bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] shadow-sm overflow-hidden">
              <div className="overflow-x-auto" data-testid="inventory-table-scroll-wrapper">
                <table
                  data-testid="active-inventory-table"
                  className="w-full text-left border-collapse text-xs"
                >
                  <thead>
                    <tr className="bg-[var(--ag-table-header-bg)] border-b border-[var(--border)] text-[10.5px] uppercase tracking-wide text-[var(--muted-foreground)]">
                      {(
                        [
                          {
                            column: 'vehicle',
                            label: t('thVehicle'),
                            align: 'left',
                            pad: 'px-2.5',
                          },
                          {
                            column: 'mileage',
                            label: L('Km', 'Пробег', 'Վազք', 'გარბენი'),
                            title: t('thMileageKm'),
                            align: 'right',
                            pad: 'px-1.5',
                          },
                          {
                            column: 'status',
                            label: t('thStatus'),
                            align: 'left',
                            pad: 'px-1.5',
                          },
                          {
                            column: 'ct',
                            label: 'CT',
                            align: 'center',
                            pad: 'px-1.5',
                          },
                          {
                            column: 'docs',
                            label: docsHeaderLabel,
                            align: 'center',
                            pad: 'px-1.5',
                          },
                          ...(canSeeOwnerFinances
                            ? [
                                {
                                  column: 'purchasePrice' as InventoryTableSortColumn,
                                  label: L('Achat (€)', 'Покупка (€)', 'Գնում (€)', 'შესყიდვა (€)'),
                                  title: t('thPurchasePriceEur'),
                                  align: 'right' as const,
                                  pad: 'px-1.5',
                                },
                                {
                                  column: 'expenses' as InventoryTableSortColumn,
                                  label: L('Frais (€)', 'Расходы (€)', 'Ծախսեր (€)', 'ხარჯები (€)'),
                                  title: t('thExpensesEur'),
                                  align: 'right' as const,
                                  pad: 'px-1.5',
                                },
                                {
                                  column: 'totalInvested' as InventoryTableSortColumn,
                                  label: L('Total (€)', 'Вложено (€)', 'Ներդրված (€)', 'სულ (€)'),
                                  title: t('thTotalInvestedEur'),
                                  align: 'right' as const,
                                  pad: 'px-2.5',
                                },
                              ]
                            : [
                                {
                                  column: 'targetSalePrice' as InventoryTableSortColumn,
                                  label: L('Prix cible (€)', 'Целевая цена (€)', 'Թիրախային գին (€)', 'სამიზნე ფასი (€)'),
                                  title: t('targetSalePrice'),
                                  align: 'right' as const,
                                  pad: 'px-2',
                                },
                              ]),
                        ] as Array<{
                          column: InventoryTableSortColumn;
                          label: string;
                          title?: string;
                          align: 'left' | 'center' | 'right';
                          pad: string;
                        }>
                      ).map((col) => {
                        const isActive = tableSort?.column === col.column;
                        const ariaSort = isActive
                          ? tableSort.direction === 'asc'
                            ? 'ascending'
                            : 'descending'
                          : 'none';
                        const justifyClass =
                          col.align === 'right'
                            ? 'justify-end'
                            : col.align === 'center'
                            ? 'justify-center'
                            : 'justify-start';
                        return (
                          <th
                            key={col.column}
                            aria-sort={ariaSort}
                            className={`py-2.5 ${col.pad} font-bold whitespace-nowrap ${
                              col.align === 'right'
                                ? 'text-right'
                                : col.align === 'center'
                                ? 'text-center'
                                : 'text-left'
                            }`}
                          >
                            <button
                              type="button"
                              data-testid={`list-sort-header-${col.column}`}
                              title={col.title || col.label}
                              onClick={() =>
                                setTableSort((prev) => toggleTableSortState(prev, col.column))
                              }
                              className={`inline-flex items-center ${justifyClass} gap-0.5 whitespace-nowrap uppercase tracking-wide font-bold transition-colors cursor-pointer select-none ${
                                isActive
                                  ? 'text-[var(--primary)]'
                                  : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                              }`}
                            >
                              <span>{col.label}</span>
                              {isActive ? (
                                tableSort.direction === 'asc' ? (
                                  <ArrowUp className="w-2.5 h-2.5 shrink-0" />
                                ) : (
                                  <ArrowDown className="w-2.5 h-2.5 shrink-0" />
                                )
                              ) : (
                                <ArrowUpDown className="w-2.5 h-2.5 shrink-0 opacity-55" />
                              )}
                            </button>
                          </th>
                        );
                      })}
                      {!canSeeOwnerFinances && onAddQuickExpense && (
                        <th className="py-2.5 px-2.5 text-right font-bold whitespace-nowrap">
                          {L('Mes frais', 'Мои расходы', 'Իմ ծախսերը', 'ჩემი ხარჯები')}
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {filteredVehicles.map((v) => {
                      const fin =
                        financialsById.get(v.id) || computeVehicleInventoryFinancials(v);
                      const hasPhoto = Boolean(v.photos && v.photos.length > 0);
                      const vehicleTitle = formatVehicleDisplayName(v.make, v.model);
                      const txBadge = getVehicleTransactionBadgeInfo(v, lang, profileType);
                      return (
                        <tr
                          key={v.id}
                          data-testid={`inventory-row-${v.id}`}
                          onClick={() => onSelectVehicle(v)}
                          className="hover:bg-[var(--ag-table-row-hover)] transition cursor-pointer group"
                        >
                          {/* 1. Vehicle (photo, brand/model/year/inline tx badge/edit, plate pill + trim/engine) */}
                          <td className="py-2.5 px-2.5">
                            <div className="flex items-center gap-2 min-w-[175px] max-w-[265px] min-[1360px]:max-w-[325px]">
                              {hasPhoto ? (
                                <img
                                  src={v.photos[0]}
                                  alt={`${v.make} ${v.model}`}
                                  className="w-12 h-9 rounded-lg object-cover border border-[var(--border)] shrink-0"
                                />
                              ) : (
                                <div className="w-12 h-9 rounded-lg bg-[var(--background)] border border-[var(--border)] flex items-center justify-center shrink-0 text-[var(--muted-foreground)]">
                                  <Car className="w-4 h-4" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center gap-1.5 flex-nowrap min-w-0">
                                  <span className="font-bold leading-[18px] text-[var(--foreground)] group-hover:text-[var(--primary)] transition-colors truncate">
                                    {vehicleTitle}
                                  </span>
                                  <span className="inline-flex items-center h-[18px] px-1.5 rounded bg-[var(--background)] text-[var(--muted-foreground)] font-mono text-[10.5px] font-medium leading-none tabular-nums shrink-0">
                                    {v.year}
                                  </span>
                                  <span
                                    data-testid={`list-row-tx-inline-badge-${v.id}`}
                                    className={`inline-flex items-center h-[18px] text-[10px] leading-none font-medium px-1.5 rounded border shrink-0 ${
                                      txBadge.mode === 'micro'
                                        ? 'bg-[var(--primary)]/10 text-[var(--primary)] border-[var(--primary)]/25'
                                        : 'bg-[var(--surface-muted)] text-[var(--secondary-foreground)] border-[var(--border)]'
                                    }`}
                                  >
                                    {txBadge.label}
                                  </span>
                                  {onEditVehicle && perms.canEditAndSellVehicles && (
                                    <button
                                      type="button"
                                      data-testid={`inventory-edit-btn-${v.id}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onEditVehicle(v);
                                      }}
                                      aria-label={`${t('editVehicleTitle')}: ${vehicleTitle}`}
                                      title={t('editVehicleTitle')}
                                      className="inline-flex items-center justify-center w-[18px] h-[18px] rounded-md text-[var(--muted-foreground)] hover:text-[var(--primary)] hover:bg-[var(--surface-muted)] transition opacity-70 group-hover:opacity-100 shrink-0"
                                    >
                                      <Edit className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                                {v.registrationNumber && (
                                  <div className="flex items-center min-w-0">
                                    <span
                                      data-testid={`list-row-plate-${v.id}`}
                                      className="inline-flex items-center font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded bg-[var(--background)] text-[var(--secondary-foreground)] border border-[var(--border)] leading-none tabular-nums shrink-0"
                                    >
                                      {v.registrationNumber}
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* 2. Mileage (km) */}
                          <td className="py-2.5 px-1.5 text-right font-mono text-[var(--secondary-foreground)] whitespace-nowrap tabular-nums">
                            {formatMileageKm(v.mileage, lang)}
                          </td>

                          {/* 3. Status */}
                          <td className="py-2.5 px-1.5" onClick={(e) => e.stopPropagation()}>
                            {renderStatusSelect(v, 'list')}
                          </td>

                          {/* 4. CT Quick Toggle */}
                          <td className="py-2.5 px-1.5 text-center" onClick={(e) => e.stopPropagation()}>
                            {renderQuickBoolSelect(v, 'ctPassed', 'list-ct-select')}
                          </td>

                          {/* 5. Docs / Dossier Quick Toggle */}
                          <td className="py-2.5 px-1.5 text-center" onClick={(e) => e.stopPropagation()}>
                            {renderQuickBoolSelect(v, 'docsCompleted', 'list-docs-select')}
                          </td>

                          {/* 6–8. Financial Columns (Owner / Permitted only) */}
                          {canSeeOwnerFinances ? (
                            <>
                              <td className="py-2.5 px-1.5 text-right font-mono font-semibold text-[var(--foreground)] whitespace-nowrap tabular-nums">
                                <SensitiveAmount hidden={hideSensitivePrices}>
                                  {formatEuro(fin.purchasePrice)}
                                </SensitiveAmount>
                              </td>

                              <td
                                className="py-2.5 px-1.5 text-right font-mono text-[var(--secondary-foreground)] whitespace-nowrap tabular-nums"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center justify-end gap-1">
                                  <span data-testid={`list-row-expenses-${v.id}`}>
                                    <SensitiveAmount hidden={hideSensitivePrices}>
                                      {formatEuro(fin.totalExpenses)}
                                    </SensitiveAmount>
                                  </span>
                                  {onAddQuickExpense && (
                                    <button
                                      type="button"
                                      data-testid={`list-quick-expense-btn-${v.id}`}
                                      aria-label={L(
                                        'Ajouter une dépense rapide',
                                        'Быстро добавить расход',
                                        'Ավելացնել արագ ծախս',
                                        'ხარჯის სწრაფად დამატება'
                                      )}
                                      title={L(
                                        'Ajouter une dépense',
                                        'Добавить расход',
                                        'Ավելացնել ծախս',
                                        'ხარჯის დამატება'
                                      )}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setQuickExpenseVehicleId(v.id);
                                      }}
                                      className="w-6 h-6 rounded-md bg-[var(--surface-muted)] hover:bg-[var(--primary)] text-[var(--foreground)] hover:text-[var(--primary-foreground)] border border-[var(--border)] inline-flex items-center justify-center transition cursor-pointer shrink-0"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>

                              <td
                                data-testid={`list-row-invested-${v.id}`}
                                className="py-2.5 px-2.5 text-right font-mono font-extrabold text-[var(--primary)] whitespace-nowrap tabular-nums"
                              >
                                <SensitiveAmount hidden={hideSensitivePrices}>
                                  {formatEuro(fin.totalInvested)}
                                </SensitiveAmount>
                              </td>
                            </>
                          ) : (
                            <>
                              <td
                                data-testid={`list-row-target-price-${v.id}`}
                                className="py-2.5 px-2 text-right font-mono font-bold text-[var(--primary)] whitespace-nowrap tabular-nums"
                              >
                                {Number(v.targetSalePrice) > 0 ? formatEuro(v.targetSalePrice) : '—'}
                              </td>
                              {onAddQuickExpense && (
                                <td
                                  className="py-2.5 px-2.5 text-right whitespace-nowrap"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    data-testid={`list-quick-expense-btn-${v.id}`}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setQuickExpenseVehicleId(v.id);
                                    }}
                                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[var(--surface-muted)] hover:bg-[var(--primary)] text-[var(--foreground)] hover:text-[var(--primary-foreground)] border border-[var(--border)] text-[11px] font-semibold transition cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>{L('Frais', 'Расход', 'Ծախս', 'ხარჯი')}</span>
                                  </button>
                                </td>
                              )}
                            </>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                  {canSeeOwnerFinances && (
                    <tfoot>
                      <tr
                        data-testid="inventory-table-totals"
                        className="bg-[var(--ag-table-header-bg)] border-t-2 border-[var(--border)] font-bold text-xs"
                      >
                        <td colSpan={5} className="py-3 px-2.5 text-[var(--foreground)]">
                          {t('thTotalSummary', { count: summaryTotals.vehicleCount })}
                        </td>
                        <td
                          data-testid="list-total-purchase"
                          className="py-3 px-1.5 text-right font-mono text-[var(--foreground)] whitespace-nowrap tabular-nums"
                        >
                          <SensitiveAmount hidden={hideSensitivePrices}>
                            {formatEuro(summaryTotals.totalPurchasePrice)}
                          </SensitiveAmount>
                        </td>
                        <td
                          data-testid="list-total-expenses"
                          className="py-3 px-1.5 text-right font-mono text-[var(--secondary-foreground)] whitespace-nowrap tabular-nums"
                        >
                          <SensitiveAmount hidden={hideSensitivePrices}>
                            {formatEuro(summaryTotals.totalExpenses)}
                          </SensitiveAmount>
                        </td>
                        <td
                          data-testid="list-total-invested"
                          className="py-3 px-2.5 text-right font-mono font-black text-[var(--primary)] whitespace-nowrap tabular-nums"
                        >
                          <SensitiveAmount hidden={hideSensitivePrices}>
                            {formatEuro(summaryTotals.totalInvested)}
                          </SensitiveAmount>
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            {/* Mobile Responsive List Cards (< md) */}
            <div className="md:hidden space-y-3" data-testid="inventory-mobile-list">
              {filteredVehicles.map((v) => {
                const fin =
                  financialsById.get(v.id) || computeVehicleInventoryFinancials(v);
                const hasPhoto = Boolean(v.photos && v.photos.length > 0);
                const vehicleTitle = formatVehicleDisplayName(v.make, v.model);
                return (
                  <div
                    key={v.id}
                    data-testid={`inventory-mobile-row-${v.id}`}
                    onClick={() => onSelectVehicle(v)}
                    className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3 space-y-3 shadow-sm cursor-pointer"
                  >
                    <div className="flex items-center gap-3">
                      {hasPhoto ? (
                        <img
                          src={v.photos[0]}
                          alt={`${v.make} ${v.model}`}
                          className="w-14 h-11 rounded-lg object-cover border border-[var(--border)] shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-11 rounded-lg bg-[var(--background)] border border-[var(--border)] flex items-center justify-center text-[var(--muted-foreground)] shrink-0">
                          <Car className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-sm leading-[18px] text-[var(--foreground)] truncate">
                            {vehicleTitle}
                          </span>
                          <span className="inline-flex items-center h-[18px] px-1.5 rounded bg-[var(--background)] text-[var(--muted-foreground)] font-mono text-[10.5px] font-medium leading-none tabular-nums shrink-0">
                            {v.year}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] font-mono text-[var(--muted-foreground)] tabular-nums">
                          {v.registrationNumber && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[var(--background)] text-[var(--secondary-foreground)] border border-[var(--border)] leading-none font-semibold tabular-nums">
                              {v.registrationNumber}
                            </span>
                          )}
                          <span>{formatMileageKm(v.mileage, lang)}</span>
                        </div>
                      </div>
                      {onEditVehicle && perms.canEditAndSellVehicles && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditVehicle(v);
                          }}
                          aria-label={`${t('editVehicleTitle')}: ${v.make} ${v.model}`}
                          className="p-2 rounded-lg bg-[var(--surface-muted)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] border border-[var(--border)] shrink-0"
                        >
                          <Edit className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {canSeeOwnerFinances ? (
                      <div className="grid grid-cols-3 gap-2 bg-[var(--surface-muted)] rounded-xl p-2 border border-[var(--border)] text-[11px] tabular-nums">
                        <div>
                          <span className="text-[10px] text-[var(--muted-foreground)] block truncate">
                            {t('cardPurchase')}
                          </span>
                          <span className="font-mono font-bold text-[var(--foreground)]">
                            <SensitiveAmount hidden={hideSensitivePrices}>
                              {formatEuro(fin.purchasePrice)}
                            </SensitiveAmount>
                          </span>
                        </div>
                        <div onClick={(e) => e.stopPropagation()}>
                          <span className="text-[10px] text-[var(--muted-foreground)] block truncate">
                            {t('cardExpenses')}
                          </span>
                          <div className="inline-flex items-center gap-1">
                            <span className="font-mono font-semibold text-[var(--secondary-foreground)]">
                              <SensitiveAmount hidden={hideSensitivePrices}>
                                {formatEuro(fin.totalExpenses)}
                              </SensitiveAmount>
                            </span>
                            {onAddQuickExpense && (
                              <button
                                type="button"
                                onClick={() => setQuickExpenseVehicleId(v.id)}
                                aria-label={L('Ajouter une dépense', 'Добавить расход', 'Ավելացնել ծախս', 'ხარჯის დამატება')}
                                className="w-5 h-5 rounded bg-[var(--card)] border border-[var(--border)] text-[var(--primary)] inline-flex items-center justify-center cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] text-[var(--primary)] font-semibold block truncate">
                            {t('cardTotalInvested')}
                          </span>
                          <span className="font-mono font-extrabold text-[var(--primary)]">
                            <SensitiveAmount hidden={hideSensitivePrices}>
                              {formatEuro(fin.totalInvested)}
                            </SensitiveAmount>
                          </span>
                        </div>
                      </div>
                    ) : (
                      (Number(v.targetSalePrice) > 0 || onAddQuickExpense) && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--border)]/60"
                        >
                          {Number(v.targetSalePrice) > 0 ? (
                            <div
                              data-testid={`mobile-row-target-price-${v.id}`}
                              className="text-xs font-mono tabular-nums"
                            >
                              <span className="text-[10px] text-[var(--muted-foreground)] mr-1.5">
                                {t('targetSalePrice')}
                              </span>
                              <span className="font-extrabold text-[var(--primary)]">
                                {formatEuro(v.targetSalePrice)}
                              </span>
                            </div>
                          ) : (
                            <span />
                          )}
                          {onAddQuickExpense && (
                            <button
                              type="button"
                              onClick={() => setQuickExpenseVehicleId(v.id)}
                              className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] text-[11px] font-semibold text-[var(--primary)] cursor-pointer shrink-0"
                            >
                              <Plus className="w-3 h-3" />
                              <span>{L('Mes frais', 'Добавить расход', 'Իմ ծախսերը', 'ხარჯის დამატება')}</span>
                            </button>
                          )}
                        </div>
                      )
                    )}

                    <div className="space-y-2 pt-0.5" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center justify-between gap-2.5">
                        <div className="min-w-0 flex-1">
                          {renderStatusSelect(v, 'mobile-list', 'w-full')}
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectVehicle(v)}
                          className="text-xs font-bold text-[var(--primary)] px-2 py-1 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {t('dossierBtn')} →
                        </button>
                      </div>

                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="text-[10px] font-bold text-[var(--muted-foreground)] shrink-0">
                            CT
                          </span>
                          {renderQuickBoolSelect(
                            v,
                            'ctPassed',
                            'mobile-list-ct-select',
                            'min-w-[60px] justify-between shrink-0'
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-[10px] font-bold text-[var(--muted-foreground)] whitespace-nowrap shrink-0">
                            {docsHeaderLabel}
                          </span>
                          {renderQuickBoolSelect(
                            v,
                            'docsCompleted',
                            'mobile-list-docs-select',
                            'min-w-[60px] justify-between shrink-0'
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {/* Mobile Totals Summary Bar */}
              {canSeeOwnerFinances && (
                <div className="bg-[var(--ag-table-header-bg)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3 space-y-2">
                  <div className="text-xs font-bold text-[var(--foreground)]">
                    {t('thTotalSummary', { count: summaryTotals.vehicleCount })}
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-[11px] tabular-nums">
                    <div>
                      <span className="text-[10px] text-[var(--muted-foreground)] block">
                        {t('cardPurchase')}
                      </span>
                      <span className="font-mono font-bold text-[var(--foreground)]">
                        <SensitiveAmount hidden={hideSensitivePrices}>
                          {formatEuro(summaryTotals.totalPurchasePrice)}
                        </SensitiveAmount>
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[var(--muted-foreground)] block">
                        {t('cardExpenses')}
                      </span>
                      <span className="font-mono font-semibold text-[var(--secondary-foreground)]">
                        <SensitiveAmount hidden={hideSensitivePrices}>
                          {formatEuro(summaryTotals.totalExpenses)}
                        </SensitiveAmount>
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-[var(--primary)] font-semibold block">
                        {t('cardTotalInvested')}
                      </span>
                      <span className="font-mono font-extrabold text-[var(--primary)]">
                        <SensitiveAmount hidden={hideSensitivePrices}>
                          {formatEuro(summaryTotals.totalInvested)}
                        </SensitiveAmount>
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </>
        )
      ) : loadError === 'permission_denied' ? (
        /* Firestore Permission Diagnostic State */
        <div
          data-testid="inventory-permission-error-state"
          role="alert"
          className="bg-[var(--card)] border border-[var(--ag-expense-color)]/45 rounded-[var(--ag-card-radius)] p-6 text-center max-w-xl mx-auto space-y-3.5 shadow-lg"
        >
          <div className="w-16 h-16 rounded-2xl bg-[var(--ag-expense-color)]/15 border border-[var(--ag-expense-color)]/30 text-[var(--ag-expense-color)] flex items-center justify-center mx-auto">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <h3 className="text-xl font-bold text-[var(--foreground)]">
            {L(
              'Accès refusé à la base du garage (permission-denied)',
              'Нет прав доступа к базе автомобилей владельца (permission-denied)',
              'Մուտքը սեփականատիրոջ ավտոպարկի բազա մերժվել է (permission-denied)',
              'მფლობელის ავტოპარკის ბაზაზე წვდომა უარყოფილია (permission-denied)'
            )}
          </h3>
          <p className="text-sm text-[var(--secondary-foreground)] leading-relaxed">
            {L(
              "Firestore a refusé la lecture des véhicules du propriétaire. Vérifiez que votre accès employé dans team_access est actif et que les règles firestore.rules sont publiées.",
              'Firestore вернул ошибку permission-denied при чтении базы автомобилей владельца. Проверьте активную запись в team_access и опубликованные правила безопасности firestore.rules.',
              'Firestore-ը վերադարձրել է permission-denied սխալ՝ սեփականատիրոջ մեքենաները կարդալիս։ Ստուգեք team_access գրառումը և firestore.rules կանոնները։',
              'Firestore-მა დააბრუნა permission-denied შეცდომა მფლობელის ავტომობილების ჩატვირთვისას. შეამოწმეთ team_access ჩანაწერი და firestore.rules წესები.'
            )}
          </p>
          {ownerUid && (
            <div className="text-[11px] font-mono text-[var(--muted-foreground)] bg-[var(--background)] border border-[var(--border)] rounded-lg px-3 py-1.5 inline-block">
              ownerUid: {ownerUid} · path: vehicles (userId == {ownerUid})
            </div>
          )}
        </div>
      ) : (
        /* Empty State */
        <div
          data-testid={isSoldView ? 'sold-vehicles-empty-state' : 'inventory-empty-state'}
          className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-6 text-center max-w-xl mx-auto space-y-3.5"
        >
          <div className="w-16 h-16 rounded-2xl bg-[var(--primary)]/10 border border-[var(--primary)]/25 text-[var(--primary)] flex items-center justify-center mx-auto">
            {isSoldView ? <Archive className="w-8 h-8" /> : <Car className="w-8 h-8" />}
          </div>
          <h3 className="text-xl font-bold text-[var(--foreground)]">
            {searchQuery || (!isSoldView && selectedStatus !== 'all') || transactionTypeFilter !== 'all'
              ? t('emptyFilteredTitle')
              : isSoldView
              ? L(
                  'Aucun véhicule vendu',
                  'Проданных автомобилей пока нет',
                  'Վաճառված մեքենաներ դեռ չկան',
                  'გაყიდული ავტომობილები ჯერ არ არის'
                )
              : t('emptyTitle')}
          </h3>
          <p className="text-sm text-[var(--muted-foreground)]">
            {searchQuery || (!isSoldView && selectedStatus !== 'all') || transactionTypeFilter !== 'all'
              ? t('emptyFilteredSubtitle')
              : isSoldView
              ? L(
                  'Les véhicules marqués comme « Vendu » apparaîtront automatiquement ici.',
                  'Автомобили со статусом «Продано» будут автоматически переноситься в этот раздел.',
                  '«Վաճառված է» կարգավիճակով մեքենաները ավտոմատ կերպով կհայտնվեն այստեղ։',
                  '«გაყიდული» სტატუსის მქონე ავტომობილები ავტომატურად გადმოვა აქ.'
                )
              : t('emptySubtitle')}
          </p>

          {!isSoldView && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {perms.canAddVehicles && (
                <button
                  type="button"
                  onClick={handleAddVehicleAction}
                  className="px-5 py-2.5 rounded-[var(--ag-button-radius)] text-sm font-bold bg-[var(--primary)] hover:opacity-95 text-[var(--primary-foreground)] shadow-md transition flex items-center gap-2 cursor-pointer"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>{t('addVehicleBtn')}</span>
                </button>
              )}

              {!isEmployee && scopedVehicles.length === 0 && vehicles.length === 0 && (
                <button
                  type="button"
                  onClick={onSeedData}
                  disabled={isSeeding}
                  className="px-5 py-2.5 rounded-[var(--ag-button-radius)] text-sm font-semibold bg-[var(--surface-muted)] hover:bg-[var(--border)] text-[var(--foreground)] border border-[var(--border)] transition flex items-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[var(--primary)]" />
                  <span>{isSeeding ? t('loading') : t('loadDemoBtn')}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {onAddQuickExpense && onDeleteQuickExpense && (
        <QuickVehicleExpenseModal
          isOpen={Boolean(quickExpenseVehicle)}
          vehicle={quickExpenseVehicle}
          expenses={expenses}
          repairs={repairs}
          totalExpenses={quickExpenseFinancials?.totalExpenses ?? 0}
          totalInvested={quickExpenseFinancials?.totalInvested ?? 0}
          activeTeamSession={activeTeamSession}
          canViewOwnerFinances={canSeeOwnerFinances}
          onClose={() => setQuickExpenseVehicleId(null)}
          onAddExpense={onAddQuickExpense}
          onDeleteExpense={onDeleteQuickExpense}
          onDeleteRepair={onDeleteQuickRepair}
        />
      )}
    </div>
  );
};

