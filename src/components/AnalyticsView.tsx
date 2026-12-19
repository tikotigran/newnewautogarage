import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  Car,
  ChevronDown,
  ChevronUp,
  Clock,
  Coins,
  Filter,
  Package,
  PieChart,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  AppUserProfileType,
  DynamicExpenseCategory,
  FeatureFlagsConfig,
  GeneralExpense,
  Purchase,
  RepairTask,
  Vehicle,
} from '../types/garage';
import {
  AnalyticsTimeRange,
  computeDealershipAnalytics,
  CustomDateRange,
  formatVehicleDisplayName,
  NormalizedSaleChannelId,
  StockAgeBracketId,
} from '../utils/analytics';
import {
  getGarageSettings,
  subscribeAllFleetExpensesAndRepairs,
} from '../services/garageService';
import { subscribeDynamicExpenseCategories } from '../services/adminService';
import { DEFAULT_DYNAMIC_EXPENSE_CATEGORIES } from '../utils/adminUtils';
import { formatDate, formatEuro } from '../utils/finance';
import { InventoryTransactionFilter } from '../utils/inventoryUtils';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import { SensitiveAmount } from './SensitiveAmount';
import { LocaleDateInput } from './LocaleDateInput';
import { ThemedSelect } from './ThemedSelect';

interface AnalyticsViewProps {
  vehicles: Vehicle[];
  purchases?: Purchase[];
  fleetRepairs?: RepairTask[];
  fleetExpenses?: GeneralExpense[];
  featureFlags?: FeatureFlagsConfig;
  activeGarageId?: string | null;
  profileType?: AppUserProfileType;
  onSelectVehicle: (vehicle: Vehicle) => void;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  vehicles,
  purchases = [],
  fleetRepairs: propFleetRepairs,
  fleetExpenses: propFleetExpenses,
  activeGarageId = null,
  profileType,
  onSelectVehicle,
}) => {
  const { lang, t } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });

  const [timeRange, setTimeRange] = useState<AnalyticsTimeRange>('month');
  const [customRange, setCustomRange] = useState<CustomDateRange>(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);
    const end = now.toISOString().slice(0, 10);
    return { startDate: start, endDate: end };
  });
  const [transactionFilter, setTransactionFilter] = useState<InventoryTransactionFilter>('all');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [showZeroCategories, setShowZeroCategories] = useState(false);

  const [fleetData, setFleetData] = useState<{
    repairs: RepairTask[];
    expenses: GeneralExpense[];
  }>({ repairs: [], expenses: [] });

  const [dynamicCategories, setDynamicCategories] = useState<DynamicExpenseCategory[]>(
    DEFAULT_DYNAMIC_EXPENSE_CATEGORIES
  );

  const [garageSettings, setGarageSettings] = useState(() =>
    getGarageSettings(activeGarageId || undefined)
  );

  useEffect(() => {
    const refresh = () => setGarageSettings(getGarageSettings(activeGarageId || undefined));
    refresh();
    window.addEventListener('autogarage_settings_updated', refresh);
    return () => window.removeEventListener('autogarage_settings_updated', refresh);
  }, [activeGarageId]);

  const hasPreloadedFleetData =
    propFleetRepairs !== undefined && propFleetExpenses !== undefined;

  useEffect(() => {
    if (hasPreloadedFleetData) {
      setFleetData({
        repairs: propFleetRepairs || [],
        expenses: propFleetExpenses || [],
      });
      return;
    }
    if (vehicles.length === 0) {
      setFleetData({ repairs: [], expenses: [] });
      return;
    }
    const unsub = subscribeAllFleetExpensesAndRepairs(vehicles, setFleetData);
    return () => unsub();
  }, [vehicles, hasPreloadedFleetData, propFleetRepairs, propFleetExpenses]);

  useEffect(() => {
    const unsub = subscribeDynamicExpenseCategories((cats) => {
      setDynamicCategories(cats);
    });
    return () => unsub();
  }, []);

  const hideSensitive = Boolean(garageSettings.hideSensitivePrices);

  const report = useMemo(
    () =>
      computeDealershipAnalytics({
        vehicles,
        repairs: fleetData.repairs,
        expenses: fleetData.expenses,
        purchases,
        timeRange,
        customRange,
        dynamicCategories,
        taxRegime: garageSettings.taxRegime,
        taxRatePercent: garageSettings.taxRatePercent,
        frenchTaxConfig: garageSettings.frenchTaxConfig,
        transactionTypeFilter: transactionFilter,
        profileType,
      }),
    [
      vehicles,
      fleetData.repairs,
      fleetData.expenses,
      purchases,
      timeRange,
      customRange,
      dynamicCategories,
      garageSettings.taxRegime,
      garageSettings.taxRatePercent,
      garageSettings.frenchTaxConfig,
      transactionFilter,
      profileType,
    ]
  );

  const vehicleById = useMemo(
    () => new Map(vehicles.map((v) => [v.id, v])),
    [vehicles]
  );

  const purchaseById = useMemo(
    () => new Map(purchases.map((p) => [p.id, p])),
    [purchases]
  );

  const timeRangeOptions: { id: AnalyticsTimeRange; label: string }[] = [
    { id: 'today', label: t('periodToday') },
    { id: 'week', label: t('periodWeek') },
    { id: 'month', label: t('periodMonth') },
    { id: '3months', label: t('period3Months') },
    { id: '6months', label: t('period6Months') },
    { id: 'quarter', label: t('periodQuarter') },
    { id: 'year', label: t('periodYear') },
    { id: 'all', label: t('periodAll') },
    { id: 'custom', label: t('periodCustom') },
  ];

  const getCategoryLabel = (cat: {
    id: string;
    labelFr: string;
    labelRu: string;
    labelHy: string;
    labelKa: string;
  }) =>
    pickLocalized(lang, {
      fr: cat.labelFr,
      ru: cat.labelRu,
      hy: cat.labelHy,
      ka: cat.labelKa,
    });

  const getChannelLabel = (channelId: NormalizedSaleChannelId) => {
    switch (channelId) {
      case 'leboncoin':
        return 'Leboncoin';
      case 'direct':
        return L('Vente directe', 'Прямая продажа', 'Ուղիղ վաճառք', 'პირდაპირი გაყიდვა');
      case 'referral':
        return L('Recommandation', 'Рекомендация', 'Երաշխավորություն', 'რეკომენდაცია');
      default:
        return L('Autres canaux', 'Другие каналы', 'Այլ ուղիներ', 'სხვა არხები');
    }
  };

  const getStockAgeLabel = (id: StockAgeBracketId) => {
    const unit = L('j', 'дн.', 'օր', 'დღე');
    switch (id) {
      case '0_30':
        return `0–30 ${unit}`;
      case '31_60':
        return `31–60 ${unit}`;
      case '61_90':
        return `61–90 ${unit}`;
      case '90_plus':
        return `90+ ${unit}`;
    }
  };

  const maxCashFlowValue = useMemo(() => {
    let maxVal = 1;
    for (const b of report.cashFlow.series) {
      maxVal = Math.max(maxVal, b.inflow, b.outflow);
    }
    return maxVal;
  }, [report.cashFlow.series]);

  const activeCategoryBreakdown = useMemo(() => {
    if (selectedCategoryId === 'all') return null;
    return report.expenseBreakdown.categories.find((c) => c.id === selectedCategoryId) || null;
  }, [report.expenseBreakdown.categories, selectedCategoryId]);

  const resolveContributorName = (rawVehicleId: string, candidateName?: string) => {
    const veh = vehicleById.get(rawVehicleId);
    if (veh) {
      return `${formatVehicleDisplayName(veh.make, veh.model)}${veh.registrationNumber ? ` (${veh.registrationNumber})` : ''}`;
    }
    if (rawVehicleId.startsWith('__standalone_purchase__:')) {
      const pid = rawVehicleId.slice('__standalone_purchase__:'.length);
      const pur = purchaseById.get(pid);
      if (pur) {
        return pur.supplierName
          ? `${pur.supplierName} — ${pur.description || L('Achat fournisseur', 'Закупка у поставщика', 'Գնում', 'შესყიդვა')}`
          : pur.description || L('Achat fournisseur', 'Закупка у поставщика', 'Գնում', 'შესყიդვა');
      }
      if (candidateName && !candidateName.startsWith('__standalone_purchase__:')) {
        return candidateName;
      }
      return L('Achat fournisseur', 'Закупка у поставщика', 'Գնում մատակարարից', 'მომწოდებლის შესყიդვა');
    }
    if (candidateName && !candidateName.startsWith('__standalone_purchase__:')) {
      return candidateName;
    }
    return L('Dépense générale', 'Общий расход', 'Ընդհանուր ծախս', 'ზოგადი ხარჯი');
  };

  const displayedContributors = useMemo(() => {
    if (!activeCategoryBreakdown) {
      const byVehicle = new Map<
        string,
        { vehicleId: string; vehicleName: string; totalAmount: number; entriesCount: number }
      >();
      for (const entry of report.expenseBreakdown.entries) {
        const fallbackName = resolveContributorName(entry.vehicleId, entry.description);
        const existing = byVehicle.get(entry.vehicleId) || {
          vehicleId: entry.vehicleId,
          vehicleName: fallbackName,
          totalAmount: 0,
          entriesCount: 0,
        };
        existing.totalAmount += entry.amount;
        existing.entriesCount += 1;
        byVehicle.set(entry.vehicleId, existing);
      }
      return Array.from(byVehicle.values())
        .sort((a, b) => b.totalAmount - a.totalAmount)
        .slice(0, 8)
        .map((row) => ({
          ...row,
          sharePercent:
            report.expenseBreakdown.totalSpent > 0
              ? Math.round((row.totalAmount / report.expenseBreakdown.totalSpent) * 1000) / 10
              : 0,
        }));
    }
    return activeCategoryBreakdown.vehicleContributions.slice(0, 8).map((c) => ({
      vehicleId: c.vehicleId,
      vehicleName: resolveContributorName(c.vehicleId, c.vehicleName),
      totalAmount: c.amount,
      entriesCount: c.entryCount,
      sharePercent: c.percentageOfCategory,
    }));
  }, [activeCategoryBreakdown, report.expenseBreakdown, vehicleById, purchaseById, lang]);

  return (
    <div data-testid="analytics-view" className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 text-[var(--primary)] flex items-center justify-center">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[var(--foreground)]">{t('analyticsTitle')}</h1>
              <p className="text-xs text-[var(--muted-foreground)] mt-0.5">{t('analyticsSubtitle')}</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Period selector dropdown */}
          <div className="min-w-[170px]">
            <ThemedSelect
              testId="analytics-period-select"
              ariaLabel={L('Période d’analyse', 'Период анализа', 'Վերլուծության ժամանակահատված', 'ანალიზის პერიოდი')}
              value={timeRange}
              onChange={(val) => setTimeRange(val as AnalyticsTimeRange)}
              options={timeRangeOptions.map((opt) => ({
                value: opt.id,
                label: opt.label,
              }))}
              triggerClassName="w-full h-9 px-3 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] hover:border-[var(--primary)]/60"
            />
          </div>

          {/* Transaction scope filter */}
          <div className="min-w-[165px]">
            <ThemedSelect
              testId="analytics-transaction-select"
              ariaLabel={L('Périmètre des opérations', 'Фильтр операций', 'Գործարքների զտիչ', 'ოპერაციების ფილტრი')}
              value={transactionFilter}
              onChange={(val) => setTransactionFilter(val as InventoryTransactionFilter)}
              options={[
                {
                  value: 'all',
                  label: L('Toutes activités', 'Все операции', 'Բոլոր գործարքները', 'ყველა ოპერაცია'),
                },
                {
                  value: 'micro',
                  label: L('Activité Pro / Micro', 'Бизнес / Micro', 'Բիզնես / Micro', 'ბიზნესი / Micro'),
                },
                {
                  value: 'particulier',
                  label: L('Particulier', 'Частные', 'Անձնական', 'პირადი'),
                },
              ]}
              triggerClassName="w-full h-9 px-3 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] hover:border-[var(--primary)]/60"
            />
          </div>
        </div>
      </div>

      {timeRange === 'custom' && (
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
            <Calendar className="w-4 h-4 text-[var(--primary)]" />
            <span>{t('customDateStart')}:</span>
            <LocaleDateInput
              value={customRange.startDate || ''}
              onChange={(iso) => setCustomRange((prev) => ({ ...prev, startDate: iso }))}
            />
          </div>
          <div className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
            <span>{t('customDateEnd')}:</span>
            <LocaleDateInput
              value={customRange.endDate || ''}
              onChange={(iso) => setCustomRange((prev) => ({ ...prev, endDate: iso }))}
            />
          </div>
        </div>
      )}

      {/* 3 Pillars: Revenue / Gross Profit / Net Profit */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--secondary-foreground)] flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[var(--muted-foreground)]" />
            {t('analyticsPillarsHeading')}
          </h2>
          <span className="text-xs text-[var(--muted-foreground)]">
            {report.salesPerformance.soldCount > 0
              ? t('pillarRevenueHint').replace('{count}', String(report.salesPerformance.soldCount))
              : t('analyticsNoSalesPeriod')}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5">
            <div className="text-[11px] font-medium text-[var(--muted-foreground)]/75">
              {t('pillarRevenueLabel')}
            </div>
            <div className="text-2xl font-extrabold text-[var(--foreground)] mt-1.5 tabular-nums">
              <SensitiveAmount hidden={hideSensitive}>
                {formatEuro(report.salesPerformance.revenue)}
              </SensitiveAmount>
            </div>
            <div className="text-[11px] text-[var(--muted-foreground)]/70 mt-1">
              {t('pillarRevenueHint').replace('{count}', String(report.salesPerformance.soldCount))}
            </div>
          </div>

          <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5">
            <div className="text-[11px] font-medium text-[var(--muted-foreground)]/75">
              {t('pillarGrossProfitLabel')}
            </div>
            <div className="text-2xl font-extrabold text-[var(--foreground)] mt-1.5 tabular-nums">
              <SensitiveAmount hidden={hideSensitive}>
                {formatEuro(report.salesPerformance.grossProfit)}
              </SensitiveAmount>
            </div>
            <div className="text-[11px] text-[var(--muted-foreground)]/70 mt-1 flex items-center justify-between gap-2">
              <span className="truncate">{t('pillarGrossProfitHint')}</span>
              <span className="font-bold text-[var(--foreground)] tabular-nums shrink-0">
                {report.salesPerformance.grossMarginPercent.toFixed(1)}%
              </span>
            </div>
          </div>

          <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5">
            <div className="text-[11px] font-medium text-[var(--muted-foreground)]/75">
              {t('pillarNetProfitLabel')}
            </div>
            <div className="text-2xl font-extrabold text-[var(--foreground)] mt-1.5 tabular-nums">
              <SensitiveAmount hidden={hideSensitive}>
                {formatEuro(report.salesPerformance.netProfit)}
              </SensitiveAmount>
            </div>
            <div className="text-[11px] text-[var(--muted-foreground)]/70 mt-1 flex items-center justify-between gap-2">
              <span className="truncate">
                {t('pillarNetProfitHint')
                  .replace('{regime}', report.salesPerformance.taxLabel)
                  .replace('{tax}', formatEuro(report.salesPerformance.taxAmount))}
              </span>
              <span className="font-bold text-[var(--foreground)] tabular-nums shrink-0">
                {report.salesPerformance.netMarginPercent.toFixed(1)}%
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Inventory Valuation + Monthly Snapshot KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4">
          <div className="flex items-center justify-between text-[11px] font-medium text-[var(--muted-foreground)]/75">
            <span>{t('analyticsStockValueTitle')}</span>
            <Car className="w-3.5 h-3.5 text-[var(--muted-foreground)]/70" />
          </div>
          <div className="text-xl font-bold text-[var(--foreground)] mt-1.5 tabular-nums">
            <SensitiveAmount hidden={hideSensitive}>
              {formatEuro(report.inventory.totalStockValue)}
            </SensitiveAmount>
          </div>
          <div className="text-[11px] text-[var(--muted-foreground)]/70 mt-1">
            {t('analyticsStockValueHint').replace('{count}', String(report.inventory.activeCount))}
          </div>
          {report.inventory.unpricedCount > 0 && (
            <div className="text-[11px] text-[var(--muted-foreground)]/70 mt-0.5">
              {t('analyticsUnpricedNote').replace('{count}', String(report.inventory.unpricedCount))}
            </div>
          )}
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4">
          <div className="flex items-center justify-between text-[11px] font-medium text-[var(--muted-foreground)]/75">
            <span>{t('analyticsInvestedTitle')}</span>
            <Wallet className="w-3.5 h-3.5 text-[var(--muted-foreground)]/70" />
          </div>
          <div className="text-xl font-bold text-[var(--foreground)] mt-1.5 tabular-nums">
            <SensitiveAmount hidden={hideSensitive}>
              {formatEuro(report.inventory.totalInvestedInStock)}
            </SensitiveAmount>
          </div>
          <div className="text-[11px] text-[var(--muted-foreground)]/70 mt-1">{t('analyticsInvestedHint')}</div>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4">
          <div className="flex items-center justify-between text-[11px] font-medium text-[var(--muted-foreground)]/75">
            <span>{t('analyticsPotentialProfitTitle')}</span>
            <Coins className="w-3.5 h-3.5 text-[var(--muted-foreground)]/70" />
          </div>
          <div className="text-xl font-bold text-[var(--foreground)] mt-1.5 tabular-nums">
            <SensitiveAmount hidden={hideSensitive}>
              {formatEuro(report.inventory.totalPotentialProfit)}
            </SensitiveAmount>
          </div>
          <div className="text-[11px] text-[var(--muted-foreground)]/70 mt-1">
            {t('analyticsPotentialProfitHint').replace(
              '{count}',
              String(report.inventory.pricedCount)
            )}
          </div>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4">
          <div className="flex items-center justify-between text-[11px] font-medium text-[var(--muted-foreground)]/75">
            <span>{t('analyticsAvgSaleTimeTitle')}</span>
            <Clock className="w-3.5 h-3.5 text-[var(--muted-foreground)]/70" />
          </div>
          <div className="text-xl font-bold text-[var(--foreground)] mt-1.5 tabular-nums">
            {report.salesPerformance.averageDaysToSell !== null
              ? t('analyticsDaysUnit').replace(
                  '{days}',
                  String(report.salesPerformance.averageDaysToSell)
                )
              : '—'}
          </div>
          <div className="text-[11px] text-[var(--muted-foreground)]/70 mt-1">
            {report.averageDaysInStock !== null
              ? t('analyticsAvgStockAgeHint').replace('{days}', String(report.averageDaysInStock))
              : t('analyticsAllStockFresh')}
          </div>
        </div>
      </div>

      {/* 30-Day Snapshot + Avg Margin */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-[var(--muted-foreground)]/75">{t('analyticsMonthlyRevenueTitle')}</div>
            <div className="text-lg font-bold text-[var(--foreground)] mt-0.5 tabular-nums">
              <SensitiveAmount hidden={hideSensitive}>
                {formatEuro(report.monthlySnapshot.monthlyRevenue)}
              </SensitiveAmount>
            </div>
            <div className="text-[11px] text-[var(--muted-foreground)]/70 mt-0.5">
              {t('analyticsMonthlyRevenueHint').replace(
                '{count}',
                String(report.monthlySnapshot.monthlySoldCount)
              )}
            </div>
          </div>
          <ArrowUpRight className="w-4 h-4 text-[var(--success)]/80 shrink-0" />
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-[var(--muted-foreground)]/75">{t('analyticsMonthlyExpensesTitle')}</div>
            <div className="text-lg font-bold text-[var(--foreground)] mt-0.5 tabular-nums">
              <SensitiveAmount hidden={hideSensitive}>
                {formatEuro(report.monthlySnapshot.monthlyExpenses)}
              </SensitiveAmount>
            </div>
            <div className="text-[11px] text-[var(--muted-foreground)]/70 mt-0.5">
              {t('analyticsMonthlyExpensesHint')}
            </div>
          </div>
          <ArrowDownRight className="w-4 h-4 text-[var(--ag-expense-color)]/80 shrink-0" />
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-medium text-[var(--muted-foreground)]/75">{t('analyticsAvgMarginTitle')}</div>
            <div className="text-lg font-bold text-[var(--ag-profit-color)] mt-0.5 tabular-nums">
              <SensitiveAmount hidden={hideSensitive}>
                {formatEuro(report.salesPerformance.averageNetMarginEuro)}
              </SensitiveAmount>
            </div>
            <div className="text-[11px] text-[var(--muted-foreground)]/70 mt-0.5">
              {t('analyticsAvgMarginHint').replace(
                '{gross}',
                formatEuro(report.salesPerformance.averageGrossMarginEuro)
              )}
            </div>
          </div>
          <Activity className="w-4 h-4 text-[var(--muted-foreground)]/70 shrink-0" />
        </div>
      </div>

      {/* Cash Flow & Stock Age Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <div className="xl:col-span-2 bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[var(--foreground)]">{t('analyticsCashFlowTitle')}</h3>
              <p className="text-xs text-[var(--muted-foreground)]">{t('analyticsCashFlowSubtitle')}</p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <div>
                <span className="text-[var(--muted-foreground)]">{t('analyticsCashInflow')}: </span>
                <span className="font-bold text-[var(--ag-profit-color)]">
                  <SensitiveAmount hidden={hideSensitive}>
                    {formatEuro(report.cashFlow.inflow)}
                  </SensitiveAmount>
                </span>
              </div>
              <div>
                <span className="text-[var(--muted-foreground)]">{t('analyticsCashOutflow')}: </span>
                <span className="font-bold text-[var(--ag-expense-color)]">
                  <SensitiveAmount hidden={hideSensitive}>
                    {formatEuro(report.cashFlow.outflow)}
                  </SensitiveAmount>
                </span>
              </div>
              <div>
                <span className="text-[var(--muted-foreground)]">{t('analyticsCashNet')}: </span>
                <span
                  className={`font-bold ${
                    report.cashFlow.netCashFlow >= 0 ? 'text-[var(--ag-profit-color)]' : 'text-[var(--ag-expense-color)]'
                  }`}
                >
                  <SensitiveAmount hidden={hideSensitive}>
                    {formatEuro(report.cashFlow.netCashFlow)}
                  </SensitiveAmount>
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="bg-[var(--ag-metric-bg)] border border-[var(--border)] rounded-xl p-3">
              <div className="text-[var(--muted-foreground)]">{t('analyticsOutflowPurchases')}</div>
              <div className="font-bold text-[var(--foreground)] mt-1">
                <SensitiveAmount hidden={hideSensitive}>
                  {formatEuro(report.cashFlow.vehiclePurchasesOutflow)}
                </SensitiveAmount>
              </div>
            </div>
            <div className="bg-[var(--ag-metric-bg)] border border-[var(--border)] rounded-xl p-3">
              <div className="text-[var(--muted-foreground)]">{t('analyticsOutflowRepairs')}</div>
              <div className="font-bold text-[var(--foreground)] mt-1">
                <SensitiveAmount hidden={hideSensitive}>
                  {formatEuro(report.cashFlow.repairsOutflow)}
                </SensitiveAmount>
              </div>
            </div>
            <div className="bg-[var(--ag-metric-bg)] border border-[var(--border)] rounded-xl p-3">
              <div className="text-[var(--muted-foreground)]">{t('analyticsOutflowExpenses')}</div>
              <div className="font-bold text-[var(--foreground)] mt-1">
                <SensitiveAmount hidden={hideSensitive}>
                  {formatEuro(report.cashFlow.generalExpensesOutflow)}
                </SensitiveAmount>
              </div>
            </div>
            <div className="bg-[var(--ag-metric-bg)] border border-[var(--border)] rounded-xl p-3">
              <div className="text-[var(--muted-foreground)]">{t('analyticsOutflowTaxes')}</div>
              <div className="font-bold text-[var(--foreground)] mt-1">
                <SensitiveAmount hidden={hideSensitive}>
                  {formatEuro(report.cashFlow.taxesOutflow)}
                </SensitiveAmount>
              </div>
            </div>
          </div>

          {(() => {
            const series = report.cashFlow.series;
            const hasCashFlowActivity = series.some((b) => b.inflow > 0 || b.outflow > 0);
            if (series.length === 0 || !hasCashFlowActivity) {
              return (
                <div className="py-5 px-3 flex flex-col items-center justify-center gap-1.5 text-center border border-dashed border-[var(--border)] rounded-xl bg-[var(--background)]/40">
                  <Activity className="w-4 h-4 text-[var(--muted-foreground)]/60" />
                  <span className="text-xs text-[var(--muted-foreground)]">
                    {t('analyticsNoExpensesPeriod')}
                  </span>
                </div>
              );
            }
            const isSparse = series.length <= 4;
            return (
              <div className="space-y-2">
                <div className="flex items-center justify-end gap-4 text-[11px] text-[var(--muted-foreground)]/80">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-sm bg-[var(--ag-profit-color)]/85" />
                    {t('analyticsCashInflow')}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-sm bg-[var(--ag-expense-color)]/85" />
                    {t('analyticsCashOutflow')}
                  </span>
                </div>

                <div className="relative flex gap-2.5 pt-1">
                  {/* Quiet Y-axis reference labels */}
                  <div className="hidden sm:flex flex-col justify-between h-36 text-[10px] text-[var(--muted-foreground)]/70 text-right tabular-nums select-none pr-1 shrink-0 min-w-[54px]">
                    <span>
                      <SensitiveAmount hidden={hideSensitive}>{formatEuro(maxCashFlowValue)}</SensitiveAmount>
                    </span>
                    <span>
                      <SensitiveAmount hidden={hideSensitive}>{formatEuro(Math.round(maxCashFlowValue / 2))}</SensitiveAmount>
                    </span>
                    <span>0 €</span>
                  </div>

                  {/* Chart area with subtle horizontal dashed gridlines */}
                  <div className="relative flex-1 min-w-0">
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-36 flex flex-col justify-between">
                      <div className="border-t border-dashed border-[var(--border)]/60" />
                      <div className="border-t border-dashed border-[var(--border)]/60" />
                      <div className="border-t border-[var(--border)]" />
                    </div>

                    <div
                      className={`relative z-10 flex items-end overflow-x-auto pb-1 ${
                        isSparse ? 'justify-center gap-6 sm:gap-10' : 'gap-2'
                      }`}
                    >
                      {series.map((bucket) => {
                        const inflowPct = Math.round((bucket.inflow / maxCashFlowValue) * 100);
                        const outflowPct = Math.round((bucket.outflow / maxCashFlowValue) * 100);
                        return (
                          <div
                            key={bucket.key}
                            className={`${
                              isSparse ? 'flex-none min-w-[72px] max-w-[120px]' : 'flex-1 min-w-[44px]'
                            } flex flex-col items-center gap-1.5`}
                            title={`${bucket.label} — +${formatEuro(bucket.inflow)} / -${formatEuro(bucket.outflow)}`}
                          >
                            <div className="w-full flex items-end justify-center gap-1.5 h-36">
                              <div
                                className={`${
                                  isSparse ? 'w-5 sm:w-6' : 'w-3'
                                } rounded-t bg-[var(--ag-profit-color)]/85 transition-all`}
                                style={{ height: `${Math.max(bucket.inflow > 0 ? 4 : 0, inflowPct)}%` }}
                              />
                              <div
                                className={`${
                                  isSparse ? 'w-5 sm:w-6' : 'w-3'
                                } rounded-t bg-[var(--ag-expense-color)]/85 transition-all`}
                                style={{ height: `${Math.max(bucket.outflow > 0 ? 4 : 0, outflowPct)}%` }}
                              />
                            </div>
                            <span className="text-[10px] text-[var(--muted-foreground)] font-medium whitespace-nowrap">
                              {bucket.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Stock Age Distribution */}
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-[var(--foreground)]">
              {L('Âge du stock actif', 'Возраст активного стока', 'Ակտիվ պահեստի տարիքը', 'აქტიური მარაგის ასაკი')}
            </h3>
            <p className="text-xs text-[var(--muted-foreground)]">
              {L(
                'Répartition par ancienneté d’achat',
                'Распределение по сроку в наличии',
                'Բաշխում ըստ պահեստում մնալու ժամկետի',
                'განაწილება მარაგში ყოფნის ვადის მიხედვით'
              )}
            </p>
          </div>
          <div className="space-y-3">
            {report.stockAgeDistribution.map((bracket) => (
              <div
                key={bracket.id}
                className="space-y-1"
                title={`${bracket.sharePercent.toFixed(1)}% ${L('véh.', 'авто', 'ավտո', 'მანք.')} · ${bracket.capitalSharePercent.toFixed(1)}% ${L('du capital', 'вложений', 'ներդրումների', 'ინვესტიციის')}`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--foreground)]">{getStockAgeLabel(bracket.id)}</span>
                  <span className="text-[var(--muted-foreground)]">
                    {bracket.vehicleCount} {L('véh.', 'авто', 'ավտո', 'მანք.')} ·{' '}
                    <SensitiveAmount hidden={hideSensitive}>
                      {formatEuro(bracket.totalInvested)}
                    </SensitiveAmount>
                  </span>
                </div>
                <div className="h-2 bg-[var(--background)] rounded-full overflow-hidden border border-[var(--border)]">
                  <div
                    className={`h-full rounded-full ${
                      bracket.id === '90_plus'
                        ? 'bg-[var(--ag-expense-color)]'
                        : bracket.id === '61_90'
                        ? 'bg-[var(--warning)]'
                        : bracket.id === '31_60'
                        ? 'bg-[var(--ag-info-color)]'
                        : 'bg-[var(--success)]'
                    }`}
                    style={{ width: `${Math.min(100, bracket.sharePercent)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="pt-2.5 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted-foreground)]">
            <span>
              {L('Total actif', 'Итого в стоке', 'Ընդամենը պահեստում', 'სულ მარაგში')}:{' '}
              <strong className="text-[var(--foreground)]">
                {report.inventory.activeCount} {L('véh.', 'авто', 'ավտո', 'მანք.')}
              </strong>
              {report.averageDaysInStock !== null && (
                <>
                  {' '}
                  · {L('moy.', 'ср.', 'միջ.', 'საშ.')}{' '}
                  <strong className="text-[var(--foreground)]">
                    {report.averageDaysInStock} {L('j', 'дн.', 'օր', 'დღე')}
                  </strong>
                </>
              )}
            </span>
            <strong className="text-[var(--foreground)]">
              <SensitiveAmount hidden={hideSensitive}>
                {formatEuro(report.inventory.totalInvestedInStock)}
              </SensitiveAmount>
            </strong>
          </div>
        </div>
      </div>

      {/* Expense Breakdown & Vehicle Contributors */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-[var(--foreground)] flex items-center gap-2">
                <PieChart className="w-4 h-4 text-[var(--primary)]" />
                {t('analyticsBreakdownTitle')}
              </h3>
              <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
                {t('analyticsTotalSpent')}:{' '}
                <span className="font-bold text-[var(--foreground)]">
                  <SensitiveAmount hidden={hideSensitive}>
                    {formatEuro(report.expenseBreakdown.totalSpent)}
                  </SensitiveAmount>
                </span>{' '}
                · {t('analyticsEntriesCount').replace('{count}', String(report.expenseBreakdown.totalEntries))}
              </p>
            </div>
            {selectedCategoryId !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedCategoryId('all')}
                className="inline-flex items-center gap-1 text-xs text-[var(--primary)] hover:underline"
              >
                <Filter className="w-3.5 h-3.5" />
                {t('analyticsResetFilter')}
              </button>
            )}
          </div>

          {(() => {
            const nonZeroCats = [...report.expenseBreakdown.categories]
              .filter((c) => c.amount > 0 || c.id === selectedCategoryId)
              .sort((a, b) => b.amount - a.amount);
            const zeroCats = report.expenseBreakdown.categories.filter(
              (c) => c.amount <= 0 && c.id !== selectedCategoryId
            );
            const visibleCats = showZeroCategories ? [...nonZeroCats, ...zeroCats] : nonZeroCats;

            if (report.expenseBreakdown.categories.length === 0) {
              return (
                <div className="py-4 px-3 text-center text-xs text-[var(--muted-foreground)] border border-dashed border-[var(--border)] rounded-xl">
                  {t('analyticsNoExpensesPeriod')}
                </div>
              );
            }

            return (
              <div className="space-y-2.5">
                {visibleCats.length === 0 ? (
                  <div className="py-4 px-3 text-center text-xs text-[var(--muted-foreground)] border border-dashed border-[var(--border)] rounded-xl">
                    {t('analyticsNoExpensesPeriod')}
                  </div>
                ) : (
                  visibleCats.map((cat) => {
                    const isSelected = selectedCategoryId === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          setSelectedCategoryId((prev) => (prev === cat.id ? 'all' : cat.id))
                        }
                        className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--primary)]/40 ${
                          isSelected
                            ? 'bg-[var(--primary)]/12 border-[var(--primary)]'
                            : 'bg-[var(--background)] border-[var(--border)]/50 hover:border-[var(--border)]'
                        } ${cat.amount <= 0 ? 'opacity-65' : ''}`}
                      >
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className="font-semibold text-[var(--foreground)]">{getCategoryLabel(cat)}</span>
                          <span className="font-bold text-[var(--foreground)]">
                            <SensitiveAmount hidden={hideSensitive}>
                              {formatEuro(cat.amount)}
                            </SensitiveAmount>{' '}
                            <span className="text-[var(--muted-foreground)] font-normal">({cat.percentage.toFixed(1)}%)</span>
                          </span>
                        </div>
                        <div className="h-1.5 bg-[var(--surface-muted)] rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.min(100, cat.percentage)}%`,
                              backgroundColor: cat.barColorHex,
                            }}
                          />
                        </div>
                      </button>
                    );
                  })
                )}

                {zeroCats.length > 0 && (
                  <button
                    type="button"
                    data-testid="analytics-toggle-zero-categories"
                    onClick={() => setShowZeroCategories((prev) => !prev)}
                    className="w-full py-1.5 px-3 rounded-lg border border-dashed border-[var(--border)] hover:border-[var(--primary)]/60 text-[11px] font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {showZeroCategories ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" />
                        <span>
                          {L(
                            `Masquer les catégories à 0 € (${zeroCats.length})`,
                            `Скрыть категории с 0 € (${zeroCats.length})`,
                            `Թաքցնել 0 € կատեգորիաները (${zeroCats.length})`,
                            `0 € კატეგორიების დამალვა (${zeroCats.length})`
                          )}
                        </span>
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" />
                        <span>
                          {L(
                            `Afficher les catégories à 0 € (${zeroCats.length})`,
                            `Показать категории с 0 € (${zeroCats.length})`,
                            `Ցուցադրել 0 € կատեգորիաները (${zeroCats.length})`,
                            `0 € კატეგორიების ჩვენება (${zeroCats.length})`
                          )}
                        </span>
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })()}
        </div>

        {/* Vehicle Expense Contributors */}
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-[var(--foreground)]">{t('analyticsContributorsTitle')}</h3>
            <p className="text-xs text-[var(--muted-foreground)]">
              {activeCategoryBreakdown
                ? getCategoryLabel(activeCategoryBreakdown)
                : t('analyticsContributorsSubtitle')}
            </p>
          </div>

          {displayedContributors.length === 0 ? (
            <div className="py-4 px-3 text-center text-xs text-[var(--muted-foreground)] border border-dashed border-[var(--border)] rounded-xl">
              {t('analyticsNoExpensesPeriod')}
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {displayedContributors.map((row) => {
                const targetVehicle = vehicleById.get(row.vehicleId);
                return (
                  <div
                    key={row.vehicleId}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--foreground)] truncate">{row.vehicleName}</div>
                      <div className="text-[11px] text-[var(--muted-foreground)]">
                        {t('analyticsEntriesCount').replace('{count}', String(row.entriesCount))} ·{' '}
                        {row.sharePercent.toFixed(1)}%
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-bold text-[var(--foreground)]">
                        <SensitiveAmount hidden={hideSensitive}>
                          {formatEuro(row.totalAmount)}
                        </SensitiveAmount>
                      </span>
                      {targetVehicle && (
                        <button
                          type="button"
                          onClick={() => onSelectVehicle(targetVehicle)}
                          className="px-2.5 py-1 rounded-[var(--ag-button-radius)] bg-[var(--surface-muted)] hover:opacity-90 border border-[var(--border)] text-[var(--primary)] font-semibold"
                        >
                          {t('analyticsOpenDossier')}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Top Profitable Vehicles & Aging Unsold Vehicles */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-[var(--foreground)]">{t('analyticsTopProfitableTitle')}</h3>
            <p className="text-xs text-[var(--muted-foreground)]">{t('analyticsTopProfitableSubtitle')}</p>
          </div>

          {report.mostProfitableVehicles.length === 0 ? (
            <div className="py-4 px-3 text-center text-xs text-[var(--muted-foreground)] border border-dashed border-[var(--border)] rounded-xl">
              {t('analyticsNoSalesPeriod')}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="bg-[var(--ag-table-header-bg)] border-b border-[var(--border)] text-[var(--muted-foreground)]">
                    <th className="py-2.5 px-3 font-semibold">
                      {L('Véhicule', 'Автомобиль', 'Մեքենա', 'ავტომობილი')}
                    </th>
                    <th className="py-2.5 px-3 font-semibold text-right">{t('analyticsColRevenue')}</th>
                    <th className="py-2.5 px-3 font-semibold text-right">{t('analyticsColGross')}</th>
                    <th className="py-2.5 px-3 font-semibold text-right">{t('analyticsColNet')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {report.mostProfitableVehicles.slice(0, 8).map((row) => {
                    const targetVehicle = vehicleById.get(row.vehicleId);
                    return (
                      <tr key={row.vehicleId} className="hover:bg-[var(--ag-table-row-hover)] transition-colors">
                        <td className="py-2.5 px-3">
                          <button
                            type="button"
                            disabled={!targetVehicle}
                            onClick={() => targetVehicle && onSelectVehicle(targetVehicle)}
                            className="text-left font-semibold text-[var(--foreground)] hover:text-[var(--primary)] transition-colors"
                          >
                            {row.vehicleName}
                          </button>
                          <div className="text-[11px] text-[var(--muted-foreground)]">
                            {formatDate(row.saleDate)}
                            {row.daysToSell !== null
                              ? ` · ${t('analyticsSoldInDays').replace('{days}', String(row.daysToSell))}`
                              : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right text-[var(--foreground)] font-medium">
                          <SensitiveAmount hidden={hideSensitive}>
                            {formatEuro(row.revenue)}
                          </SensitiveAmount>
                        </td>
                        <td className="py-2.5 px-3 text-right text-[var(--secondary-foreground)]">
                          <SensitiveAmount hidden={hideSensitive}>
                            {formatEuro(row.grossProfit)}
                          </SensitiveAmount>
                        </td>
                        <td
                          className={`py-2.5 px-3 text-right font-bold ${
                            row.netProfit >= 0 ? 'text-[var(--ag-profit-color)]' : 'text-[var(--ag-expense-color)]'
                          }`}
                        >
                          <SensitiveAmount hidden={hideSensitive}>
                            {formatEuro(row.netProfit)}
                          </SensitiveAmount>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Aging Unsold Vehicles */}
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-[var(--foreground)] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[var(--primary)]" />
                {t('analyticsAgingStockTitle')}
              </h3>
              <p className="text-xs text-[var(--muted-foreground)]">
                {t('analyticsAgingStockSubtitle').replace('{count}', String(report.slowMovingCount))}
                {(report.agingOtherActiveOver30Count ?? 0) > 0 && (
                  <span className="ml-1.5 opacity-80">
                    {L(
                      `(+${report.agingOtherActiveOver30Count} hors vente)`,
                      `(+${report.agingOtherActiveOver30Count} в подготовке/ремонте)`,
                      `(+${report.agingOtherActiveOver30Count} նախապատր./վերան.)`,
                      `(+${report.agingOtherActiveOver30Count} მომზ./შეკეთ.)`
                    )}
                  </span>
                )}
              </p>
            </div>
          </div>

          {report.agingUnsoldVehicles.length === 0 ? (
            <div className="py-4 px-3 text-center text-xs text-[var(--muted-foreground)] border border-dashed border-[var(--border)] rounded-xl">
              {t('analyticsAllStockFresh')}
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {report.agingUnsoldVehicles.slice(0, 8).map((row) => {
                const targetVehicle = vehicleById.get(row.vehicleId);
                return (
                  <div
                    key={row.vehicleId}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <button
                        type="button"
                        disabled={!targetVehicle}
                        onClick={() => targetVehicle && onSelectVehicle(targetVehicle)}
                        className="font-semibold text-[var(--foreground)] hover:text-[var(--primary)] truncate block text-left"
                      >
                        {row.vehicleName}
                      </button>
                      <div className="text-[11px] text-[var(--muted-foreground)]">
                        {t('analyticsDaysInStock').replace('{days}', String(row.daysInStock))} ·{' '}
                        <SensitiveAmount hidden={hideSensitive}>
                          {formatEuro(row.totalInvested)}
                        </SensitiveAmount>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                        row.ageTier === 'critical'
                          ? 'bg-[var(--ag-expense-color)]/15 text-[var(--ag-expense-color)]'
                          : row.ageTier === 'aging'
                          ? 'bg-[var(--warning)]/15 text-[var(--warning)]'
                          : row.ageTier === 'watch'
                          ? 'bg-[var(--ag-info-color)]/15 text-[var(--ag-info-color)]'
                          : 'bg-[var(--success)]/15 text-[var(--success)]'
                      }`}
                    >
                      {row.daysInStock} {L('j', 'дн.', 'օր', 'დღე')}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Sales Channels Breakdown */}
      {report.salesChannels.some((c) => c.salesCount > 0) && (
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-[var(--primary)]" />
            <h3 className="text-base font-bold text-[var(--foreground)]">{t('channelOverviewTitle')}</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {report.salesChannels.map((ch) => (
              <div
                key={ch.channelId}
                className="bg-[var(--ag-metric-bg)] border border-[var(--border)] rounded-xl p-3.5 space-y-1.5 text-xs"
              >
                <div className="font-bold text-[var(--foreground)]">{getChannelLabel(ch.channelId)}</div>
                <div className="text-[var(--muted-foreground)]">
                  {t('channelSoldCount')}: <span className="text-[var(--foreground)] font-semibold">{ch.salesCount}</span>
                </div>
                <div className="text-[var(--muted-foreground)]">
                  {t('analyticsColRevenue')}:{' '}
                  <span className="text-[var(--foreground)] font-semibold">
                    <SensitiveAmount hidden={hideSensitive}>{formatEuro(ch.revenue)}</SensitiveAmount>
                  </span>
                </div>
                <div className="text-[var(--muted-foreground)]">
                  {t('channelNetProfit')}:{' '}
                  <span
                    className={`font-bold ${
                      ch.netProfit >= 0 ? 'text-[var(--ag-profit-color)]' : 'text-[var(--ag-expense-color)]'
                    }`}
                  >
                    <SensitiveAmount hidden={hideSensitive}>{formatEuro(ch.netProfit)}</SensitiveAmount>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
