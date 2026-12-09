import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  Car,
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
    switch (id) {
      case '0_30':
        return '0–30 j';
      case '31_60':
        return '31–60 j';
      case '61_90':
        return '61–90 j';
      case '90_plus':
        return '90+ j';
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

  const displayedContributors = useMemo(() => {
    if (!activeCategoryBreakdown) {
      const byVehicle = new Map<
        string,
        { vehicleId: string; vehicleName: string; totalAmount: number; entriesCount: number }
      >();
      for (const entry of report.expenseBreakdown.entries) {
        const veh = vehicleById.get(entry.vehicleId);
        const fallbackName = veh
          ? `${veh.make} ${veh.model}${veh.registrationNumber ? ` (${veh.registrationNumber})` : ''}`
          : entry.vehicleId;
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
      vehicleName: c.vehicleName,
      totalAmount: c.amount,
      entriesCount: c.entryCount,
      sharePercent: c.percentageOfCategory,
    }));
  }, [activeCategoryBreakdown, report.expenseBreakdown, vehicleById]);

  return (
    <div data-testid="analytics-view" className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-900 border border-slate-800 rounded-[var(--ag-card-radius)] p-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">{t('analyticsTitle')}</h1>
              <p className="text-xs text-slate-400 mt-0.5">{t('analyticsSubtitle')}</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Period selector */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {timeRangeOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTimeRange(opt.id)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                  timeRange === opt.id
                    ? 'bg-amber-500 text-slate-950 border-amber-500'
                    : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Transaction scope filter */}
          <div className="min-w-[155px]">
            <ThemedSelect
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
            />
          </div>
        </div>
      </div>

      {timeRange === 'custom' && (
        <div className="bg-slate-900 border border-slate-800 rounded-[var(--ag-card-radius)] p-4 flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Calendar className="w-4 h-4 text-amber-400" />
            <span>{t('customDateStart')}:</span>
            <LocaleDateInput
              value={customRange.startDate || ''}
              onChange={(iso) => setCustomRange((prev) => ({ ...prev, startDate: iso }))}
            />
          </div>
          <div className="flex items-center gap-2 text-xs text-slate-400">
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
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-amber-400" />
            {t('analyticsPillarsHeading')}
          </h2>
          <span className="text-xs text-slate-400">
            {report.salesPerformance.soldCount > 0
              ? t('pillarRevenueHint').replace('{count}', String(report.salesPerformance.soldCount))
              : t('analyticsNoSalesPeriod')}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-[var(--ag-card-radius)] p-5">
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
              {t('pillarRevenueLabel')}
            </div>
            <div className="text-2xl font-extrabold text-white mt-2">
              <SensitiveAmount hidden={hideSensitive}>
                {formatEuro(report.salesPerformance.revenue)}
              </SensitiveAmount>
            </div>
            <div className="text-xs text-slate-400 mt-1.5">
              {t('pillarRevenueHint').replace('{count}', String(report.salesPerformance.soldCount))}
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-[var(--ag-card-radius)] p-5">
            <div className="text-xs font-semibold text-slate-400 uppercase tracking-wide">
              {t('pillarGrossProfitLabel')}
            </div>
            <div
              className={`text-2xl font-extrabold mt-2 ${
                report.salesPerformance.grossProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              <SensitiveAmount hidden={hideSensitive}>
                {formatEuro(report.salesPerformance.grossProfit)}
              </SensitiveAmount>
            </div>
            <div className="text-xs text-slate-400 mt-1.5 flex items-center justify-between gap-2">
              <span>{t('pillarGrossProfitHint')}</span>
              <span className="font-semibold text-slate-300">
                {report.salesPerformance.grossMarginPercent.toFixed(1)}%
              </span>
            </div>
          </div>

          <div className="bg-slate-900 border border-amber-500/30 rounded-[var(--ag-card-radius)] p-5">
            <div className="text-xs font-semibold text-amber-400 uppercase tracking-wide">
              {t('pillarNetProfitLabel')}
            </div>
            <div
              className={`text-2xl font-extrabold mt-2 ${
                report.salesPerformance.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
              }`}
            >
              <SensitiveAmount hidden={hideSensitive}>
                {formatEuro(report.salesPerformance.netProfit)}
              </SensitiveAmount>
            </div>
            <div className="text-xs text-slate-400 mt-1.5 flex items-center justify-between gap-2">
              <span>
                {t('pillarNetProfitHint')
                  .replace('{regime}', report.salesPerformance.taxLabel)
                  .replace('{tax}', formatEuro(report.salesPerformance.taxAmount))}
              </span>
              <span className="font-semibold text-amber-400">
                {report.salesPerformance.netMarginPercent.toFixed(1)}%
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Inventory Valuation + Monthly Snapshot KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-[var(--ag-card-radius)] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{t('analyticsStockValueTitle')}</span>
            <Car className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-xl font-bold text-white mt-2">
            <SensitiveAmount hidden={hideSensitive}>
              {formatEuro(report.inventory.totalStockValue)}
            </SensitiveAmount>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {t('analyticsStockValueHint').replace('{count}', String(report.inventory.activeCount))}
          </div>
          {report.inventory.unpricedCount > 0 && (
            <div className="text-[11px] text-amber-400 mt-0.5">
              {t('analyticsUnpricedNote').replace('{count}', String(report.inventory.unpricedCount))}
            </div>
          )}
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-[var(--ag-card-radius)] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{t('analyticsInvestedTitle')}</span>
            <Wallet className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-xl font-bold text-white mt-2">
            <SensitiveAmount hidden={hideSensitive}>
              {formatEuro(report.inventory.totalInvestedInStock)}
            </SensitiveAmount>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">{t('analyticsInvestedHint')}</div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-[var(--ag-card-radius)] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{t('analyticsPotentialProfitTitle')}</span>
            <Coins className="w-4 h-4 text-emerald-400" />
          </div>
          <div
            className={`text-xl font-bold mt-2 ${
              report.inventory.totalPotentialProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
            }`}
          >
            <SensitiveAmount hidden={hideSensitive}>
              {formatEuro(report.inventory.totalPotentialProfit)}
            </SensitiveAmount>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {t('analyticsPotentialProfitHint').replace(
              '{count}',
              String(report.inventory.pricedCount)
            )}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-[var(--ag-card-radius)] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>{t('analyticsAvgSaleTimeTitle')}</span>
            <Clock className="w-4 h-4 text-violet-400" />
          </div>
          <div className="text-xl font-bold text-white mt-2">
            {report.salesPerformance.averageDaysToSell !== null
              ? t('analyticsDaysUnit').replace(
                  '{days}',
                  String(report.salesPerformance.averageDaysToSell)
                )
              : '—'}
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {report.averageDaysInStock !== null
              ? t('analyticsAvgStockAgeHint').replace('{days}', String(report.averageDaysInStock))
              : t('analyticsAllStockFresh')}
          </div>
        </div>
      </div>

      {/* 30-Day Snapshot + Avg Margin */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-[var(--ag-card-radius)] p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-400">{t('analyticsMonthlyRevenueTitle')}</div>
            <div className="text-lg font-bold text-white mt-1">
              <SensitiveAmount hidden={hideSensitive}>
                {formatEuro(report.monthlySnapshot.monthlyRevenue)}
              </SensitiveAmount>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {t('analyticsMonthlyRevenueHint').replace(
                '{count}',
                String(report.monthlySnapshot.monthlySoldCount)
              )}
            </div>
          </div>
          <ArrowUpRight className="w-5 h-5 text-emerald-400" />
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-[var(--ag-card-radius)] p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-400">{t('analyticsMonthlyExpensesTitle')}</div>
            <div className="text-lg font-bold text-white mt-1">
              <SensitiveAmount hidden={hideSensitive}>
                {formatEuro(report.monthlySnapshot.monthlyExpenses)}
              </SensitiveAmount>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {t('analyticsMonthlyExpensesHint')}
            </div>
          </div>
          <ArrowDownRight className="w-5 h-5 text-red-400" />
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-[var(--ag-card-radius)] p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-400">{t('analyticsAvgMarginTitle')}</div>
            <div className="text-lg font-bold text-emerald-400 mt-1">
              <SensitiveAmount hidden={hideSensitive}>
                {formatEuro(report.salesPerformance.averageNetMarginEuro)}
              </SensitiveAmount>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {t('analyticsAvgMarginHint').replace(
                '{gross}',
                formatEuro(report.salesPerformance.averageGrossMarginEuro)
              )}
            </div>
          </div>
          <Activity className="w-5 h-5 text-amber-400" />
        </div>
      </div>

      {/* Cash Flow & Stock Age Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 bg-slate-900 border border-slate-800 rounded-[var(--ag-card-radius)] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-white">{t('analyticsCashFlowTitle')}</h3>
              <p className="text-xs text-slate-400">{t('analyticsCashFlowSubtitle')}</p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <div>
                <span className="text-slate-400">{t('analyticsCashInflow')}: </span>
                <span className="font-bold text-emerald-400">
                  <SensitiveAmount hidden={hideSensitive}>
                    {formatEuro(report.cashFlow.inflow)}
                  </SensitiveAmount>
                </span>
              </div>
              <div>
                <span className="text-slate-400">{t('analyticsCashOutflow')}: </span>
                <span className="font-bold text-red-400">
                  <SensitiveAmount hidden={hideSensitive}>
                    {formatEuro(report.cashFlow.outflow)}
                  </SensitiveAmount>
                </span>
              </div>
              <div>
                <span className="text-slate-400">{t('analyticsCashNet')}: </span>
                <span
                  className={`font-bold ${
                    report.cashFlow.netCashFlow >= 0 ? 'text-emerald-400' : 'text-red-400'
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
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
              <div className="text-slate-400">{t('analyticsOutflowPurchases')}</div>
              <div className="font-bold text-white mt-1">
                <SensitiveAmount hidden={hideSensitive}>
                  {formatEuro(report.cashFlow.vehiclePurchasesOutflow)}
                </SensitiveAmount>
              </div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
              <div className="text-slate-400">{t('analyticsOutflowRepairs')}</div>
              <div className="font-bold text-white mt-1">
                <SensitiveAmount hidden={hideSensitive}>
                  {formatEuro(report.cashFlow.repairsOutflow)}
                </SensitiveAmount>
              </div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
              <div className="text-slate-400">{t('analyticsOutflowExpenses')}</div>
              <div className="font-bold text-white mt-1">
                <SensitiveAmount hidden={hideSensitive}>
                  {formatEuro(report.cashFlow.generalExpensesOutflow)}
                </SensitiveAmount>
              </div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
              <div className="text-slate-400">{t('analyticsOutflowTaxes')}</div>
              <div className="font-bold text-white mt-1">
                <SensitiveAmount hidden={hideSensitive}>
                  {formatEuro(report.cashFlow.taxesOutflow)}
                </SensitiveAmount>
              </div>
            </div>
          </div>

          {report.cashFlow.series.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
              {t('analyticsNoExpensesPeriod')}
            </div>
          ) : (
            <div className="flex items-end gap-2 h-44 pt-4 overflow-x-auto pb-1">
              {report.cashFlow.series.map((bucket) => {
                const inflowPct = Math.round((bucket.inflow / maxCashFlowValue) * 100);
                const outflowPct = Math.round((bucket.outflow / maxCashFlowValue) * 100);
                return (
                  <div
                    key={bucket.key}
                    className="flex-1 min-w-[44px] flex flex-col items-center gap-1.5 h-full justify-end"
                    title={`${bucket.label} — +${formatEuro(bucket.inflow)} / -${formatEuro(bucket.outflow)}`}
                  >
                    <div className="w-full flex items-end justify-center gap-1 h-32">
                      <div
                        className="w-3 rounded-t bg-emerald-500/80 transition-all"
                        style={{ height: `${Math.max(bucket.inflow > 0 ? 6 : 0, inflowPct)}%` }}
                      />
                      <div
                        className="w-3 rounded-t bg-red-400/80 transition-all"
                        style={{ height: `${Math.max(bucket.outflow > 0 ? 6 : 0, outflowPct)}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-slate-400 font-medium">{bucket.label}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Stock Age Distribution */}
        <div className="bg-slate-900 border border-slate-800 rounded-[var(--ag-card-radius)] p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-white">
              {L('Âge du stock actif', 'Возраст активного стока', 'Ակտիվ պահեստի տարիքը', 'აქტიური მარაგის ასაკი')}
            </h3>
            <p className="text-xs text-slate-400">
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
              <div key={bracket.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">{getStockAgeLabel(bracket.id)}</span>
                  <span className="text-slate-400">
                    {bracket.vehicleCount} véh. ·{' '}
                    <SensitiveAmount hidden={hideSensitive}>
                      {formatEuro(bracket.totalInvested)}
                    </SensitiveAmount>
                  </span>
                </div>
                <div className="h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
                  <div
                    className={`h-full rounded-full ${
                      bracket.id === '90_plus'
                        ? 'bg-red-500'
                        : bracket.id === '61_90'
                        ? 'bg-amber-500'
                        : bracket.id === '31_60'
                        ? 'bg-sky-500'
                        : 'bg-emerald-500'
                    }`}
                    style={{ width: `${Math.min(100, bracket.sharePercent)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Expense Breakdown & Vehicle Contributors */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-slate-900 border border-slate-800 rounded-[var(--ag-card-radius)] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <PieChart className="w-4 h-4 text-amber-400" />
                {t('analyticsBreakdownTitle')}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                {t('analyticsTotalSpent')}:{' '}
                <span className="font-bold text-white">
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
                className="inline-flex items-center gap-1 text-xs text-amber-400 hover:underline"
              >
                <Filter className="w-3.5 h-3.5" />
                {t('analyticsResetFilter')}
              </button>
            )}
          </div>

          {report.expenseBreakdown.categories.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
              {t('analyticsNoExpensesPeriod')}
            </div>
          ) : (
            <div className="space-y-3">
              {report.expenseBreakdown.categories.map((cat) => {
                const isSelected = selectedCategoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() =>
                      setSelectedCategoryId((prev) => (prev === cat.id ? 'all' : cat.id))
                    }
                    className={`w-full text-left p-3 rounded-xl border transition-colors ${
                      isSelected
                        ? 'bg-amber-500/10 border-amber-500/50'
                        : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-semibold text-white">{getCategoryLabel(cat)}</span>
                      <span className="font-bold text-slate-200">
                        <SensitiveAmount hidden={hideSensitive}>
                          {formatEuro(cat.amount)}
                        </SensitiveAmount>{' '}
                        <span className="text-slate-400 font-normal">({cat.percentage.toFixed(1)}%)</span>
                      </span>
                    </div>
                    <div className="h-2 bg-slate-900 rounded-full overflow-hidden">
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
              })}
            </div>
          )}
        </div>

        {/* Vehicle Expense Contributors */}
        <div className="bg-slate-900 border border-slate-800 rounded-[var(--ag-card-radius)] p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-white">{t('analyticsContributorsTitle')}</h3>
            <p className="text-xs text-slate-400">
              {activeCategoryBreakdown
                ? getCategoryLabel(activeCategoryBreakdown)
                : t('analyticsContributorsSubtitle')}
            </p>
          </div>

          {displayedContributors.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
              {t('analyticsNoExpensesPeriod')}
            </div>
          ) : (
            <div className="divide-y divide-slate-800">
              {displayedContributors.map((row) => {
                const targetVehicle = vehicleById.get(row.vehicleId);
                return (
                  <div
                    key={row.vehicleId}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">{row.vehicleName}</div>
                      <div className="text-[11px] text-slate-400">
                        {t('analyticsEntriesCount').replace('{count}', String(row.entriesCount))} ·{' '}
                        {row.sharePercent.toFixed(1)}%
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-bold text-slate-200">
                        <SensitiveAmount hidden={hideSensitive}>
                          {formatEuro(row.totalAmount)}
                        </SensitiveAmount>
                      </span>
                      {targetVehicle && (
                        <button
                          type="button"
                          onClick={() => onSelectVehicle(targetVehicle)}
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-400 font-semibold"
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
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-slate-900 border border-slate-800 rounded-[var(--ag-card-radius)] p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-white">{t('analyticsTopProfitableTitle')}</h3>
            <p className="text-xs text-slate-400">{t('analyticsTopProfitableSubtitle')}</p>
          </div>

          {report.mostProfitableVehicles.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
              {t('analyticsNoSalesPeriod')}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-2 font-semibold">
                      {L('Véhicule', 'Автомобиль', 'Մեքենա', 'ავტომობილი')}
                    </th>
                    <th className="py-2 px-2 font-semibold text-right">{t('analyticsColRevenue')}</th>
                    <th className="py-2 px-2 font-semibold text-right">{t('analyticsColGross')}</th>
                    <th className="py-2 pl-2 font-semibold text-right">{t('analyticsColNet')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {report.mostProfitableVehicles.slice(0, 8).map((row) => {
                    const targetVehicle = vehicleById.get(row.vehicleId);
                    return (
                      <tr key={row.vehicleId} className="hover:bg-slate-800/40">
                        <td className="py-2.5 pr-2">
                          <button
                            type="button"
                            disabled={!targetVehicle}
                            onClick={() => targetVehicle && onSelectVehicle(targetVehicle)}
                            className="text-left font-semibold text-white hover:text-amber-400 transition-colors"
                          >
                            {row.vehicleName}
                          </button>
                          <div className="text-[11px] text-slate-400">
                            {formatDate(row.saleDate)}
                            {row.daysToSell !== null
                              ? ` · ${t('analyticsSoldInDays').replace('{days}', String(row.daysToSell))}`
                              : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right text-slate-200 font-medium">
                          <SensitiveAmount hidden={hideSensitive}>
                            {formatEuro(row.revenue)}
                          </SensitiveAmount>
                        </td>
                        <td className="py-2.5 px-2 text-right text-slate-300">
                          <SensitiveAmount hidden={hideSensitive}>
                            {formatEuro(row.grossProfit)}
                          </SensitiveAmount>
                        </td>
                        <td
                          className={`py-2.5 pl-2 text-right font-bold ${
                            row.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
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
        <div className="bg-slate-900 border border-slate-800 rounded-[var(--ag-card-radius)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                {t('analyticsAgingStockTitle')}
              </h3>
              <p className="text-xs text-slate-400">
                {t('analyticsAgingStockSubtitle').replace('{count}', String(report.slowMovingCount))}
              </p>
            </div>
          </div>

          {report.agingUnsoldVehicles.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-800 rounded-xl">
              {t('analyticsAllStockFresh')}
            </div>
          ) : (
            <div className="divide-y divide-slate-800">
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
                        className="font-semibold text-white hover:text-amber-400 truncate block text-left"
                      >
                        {row.vehicleName}
                      </button>
                      <div className="text-[11px] text-slate-400">
                        {t('analyticsDaysInStock').replace('{days}', String(row.daysInStock))} ·{' '}
                        <SensitiveAmount hidden={hideSensitive}>
                          {formatEuro(row.totalInvested)}
                        </SensitiveAmount>
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                        row.ageTier === 'critical'
                          ? 'bg-red-500/15 text-red-400'
                          : row.ageTier === 'aging'
                          ? 'bg-amber-500/15 text-amber-400'
                          : row.ageTier === 'watch'
                          ? 'bg-sky-500/15 text-sky-400'
                          : 'bg-emerald-500/15 text-emerald-400'
                      }`}
                    >
                      {row.daysInStock} j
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
        <div className="bg-slate-900 border border-slate-800 rounded-[var(--ag-card-radius)] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-amber-400" />
            <h3 className="text-base font-bold text-white">{t('channelOverviewTitle')}</h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {report.salesChannels.map((ch) => (
              <div
                key={ch.channelId}
                className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-1.5 text-xs"
              >
                <div className="font-bold text-white">{getChannelLabel(ch.channelId)}</div>
                <div className="text-slate-400">
                  {t('channelSoldCount')}: <span className="text-white font-semibold">{ch.salesCount}</span>
                </div>
                <div className="text-slate-400">
                  {t('analyticsColRevenue')}:{' '}
                  <span className="text-white font-semibold">
                    <SensitiveAmount hidden={hideSensitive}>{formatEuro(ch.revenue)}</SensitiveAmount>
                  </span>
                </div>
                <div className="text-slate-400">
                  {t('channelNetProfit')}:{' '}
                  <span
                    className={`font-bold ${
                      ch.netProfit >= 0 ? 'text-emerald-400' : 'text-red-400'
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
