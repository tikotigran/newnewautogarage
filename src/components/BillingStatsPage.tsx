import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Building2,
  Coins,
  FileText,
  Package,
  TrendingUp,
  User,
  Wrench,
} from 'lucide-react';
import { BillingDocument } from '../types/garage';
import {
  computeBillingStatistics,
  getBillingTypeLabel,
  getMonthNames,
} from '../utils/billing';
import { formatEuro } from '../utils/finance';
import { formatBillingNumber } from '../utils/billing';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import { SensitiveAmount } from './SensitiveAmount';
import { ThemedSelect } from './ThemedSelect';

interface BillingStatsPageProps {
  documents: BillingDocument[];
  initialYear: number;
  initialMonth: number;
  hideSensitivePrices?: boolean;
  onBack: () => void;
}

export const BillingStatsPage: React.FC<BillingStatsPageProps> = ({
  documents,
  initialYear,
  initialMonth,
  hideSensitivePrices = false,
  onBack,
}) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });

  const [mode, setMode] = useState<'month' | 'year' | 'all'>('month');
  const [year, setYear] = useState<number>(initialYear);
  const [month, setMonth] = useState<number>(initialMonth);

  const monthNames = useMemo(() => getMonthNames(lang), [lang]);

  const availableYears = useMemo(() => {
    const years = new Set<number>([new Date().getFullYear(), initialYear]);
    for (const d of documents) {
      const m = /^(\d{4})/.exec(d.issueDate || '');
      if (m) years.add(Number(m[1]));
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [documents, initialYear]);

  const stats = useMemo(
    () => computeBillingStatistics(documents, { mode, year, month }),
    [documents, mode, year, month]
  );

  const maxMonthlyTtc = useMemo(
    () => Math.max(1, ...stats.monthlySeries.map((m) => m.caTtc)),
    [stats.monthlySeries]
  );

  const periodSubtitle =
    mode === 'all'
      ? L('Tout l’historique', 'За всё время', 'Ամբողջ ժամանակաշրջանը', 'მთელი პერიოდი')
      : mode === 'year'
      ? `${L('Année', 'Год', 'Տարի', 'წელი')} ${year}`
      : `${monthNames[month - 1]} ${year}`;

  const categoryRows = [
    {
      id: 'labor',
      label: L('Main d’œuvre', 'Работы (MO)', 'Աշխատանք', 'სამუშაო'),
      amount: stats.revenueByCategory.laborHt,
      color: 'bg-[var(--warning)]',
    },
    {
      id: 'parts',
      label: L('Pièces détachées', 'Запчасти', 'Պահեստամասեր', 'ნაწილები'),
      amount: stats.revenueByCategory.partsHt,
      color: 'bg-[var(--ag-info-color)]',
    },
    {
      id: 'forfaits',
      label: L('Forfaits', 'Пакеты (Forfaits)', 'Փաթեթներ', 'პაკეტები'),
      amount: stats.revenueByCategory.forfaitsHt,
      color: 'bg-[var(--primary)]',
    },
  ];
  const categoryDenominator = Math.max(1, stats.revenueByCategory.totalHt);

  return (
    <div data-testid="billing-stats-page" className="space-y-5 scroll-mt-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/12 border border-[var(--primary)]/25 text-[var(--primary)] flex items-center justify-center shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--foreground)] tracking-tight truncate">
              {L('Statistiques Prestations', 'Статистика: Сметы и Счета', 'Վիճակագրություն', 'სტატისტიკა')}
            </h1>
            <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
              {L('Activité atelier', 'Активность мастерской и сервиса', 'Արհեստանոցի ակտիվություն', 'სერვისის აქტივობა')} · {periodSubtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          data-testid="stats-back-btn"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[var(--ag-button-radius)] bg-[var(--card)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[var(--muted-foreground)]" />
          <span>{L('Retour documents', 'Назад к документам', 'Վերադառնալ փաստաթղթերին', 'დოკუმენტებზე დაბრუნება')}</span>
        </button>
      </div>

      {/* Period Selector */}
      <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5 flex flex-wrap items-end gap-3">
        <div className="w-36">
          <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
            {L('Période', 'Период', 'Ժամանակահատված', 'პერიოდი')}
          </label>
          <ThemedSelect
            testId="stats-mode-select"
            value={mode}
            onChange={(val) => setMode(val as 'month' | 'year' | 'all')}
            options={[
              { value: 'month', label: L('Mois', 'Месяц', 'Ամիս', 'თვე') },
              { value: 'year', label: L('Année', 'Год', 'Տարի', 'წელი') },
              { value: 'all', label: L('Tout', 'Всё время', 'Ամբողջը', 'სულ') },
            ]}
          />
        </div>

        {mode !== 'all' && (
          <div className="w-28">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
              {L('Année', 'Год', 'Տարի', 'წელი')}
            </label>
            <ThemedSelect
              testId="stats-year-select"
              value={String(year)}
              onChange={(val) => setYear(Number(val))}
              options={availableYears.map((y) => ({ value: String(y), label: String(y) }))}
            />
          </div>
        )}

        {mode === 'month' && (
          <div className="w-40">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
              {L('Mois', 'Месяц', 'Ամիս', 'თვე')}
            </label>
            <ThemedSelect
              testId="stats-month-select"
              value={String(month)}
              onChange={(val) => setMonth(Number(val))}
              options={monthNames.map((mName, idx) => ({
                value: String(idx + 1),
                label: mName,
              }))}
            />
          </div>
        )}
      </div>

      {/* 6 KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            {L('CA Facturé TTC', 'Выставлено TTC', 'Հաշիվներ TTC', 'დარიცხული TTC')}
          </div>
          <div className="mt-1 text-lg font-black text-[var(--foreground)] tabular-nums">
            <SensitiveAmount hidden={hideSensitivePrices}>{formatEuro(stats.caFactureTtc)}</SensitiveAmount>
          </div>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            {L('CA Net TTC (hors SIV)', 'Чистый оборот TTC', 'Զուտ շրջանառություն', 'წმინდა ბრუნვა TTC')}
          </div>
          <div className="mt-1 text-lg font-black text-[var(--ag-profit-color)] tabular-nums">
            <SensitiveAmount hidden={hideSensitivePrices}>{formatEuro(stats.caNetTtc)}</SensitiveAmount>
          </div>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            {L('Nb Factures', 'Кол-во счетов', 'Հաշիվների քանակ', 'ინვოისები')}
          </div>
          <div className="mt-1 text-lg font-black text-[var(--foreground)] tabular-nums">
            {stats.facturesCount}
          </div>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            {L('Panier moyen TTC', 'Средний чек TTC', 'Միջին կտրոն TTC', 'საშუალო ჩეკი TTC')}
          </div>
          <div className="mt-1 text-lg font-black text-[var(--ag-info-color)] tabular-nums">
            <SensitiveAmount hidden={hideSensitivePrices}>{formatEuro(stats.avgBasketTtc)}</SensitiveAmount>
          </div>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            {L('Conversion Devis', 'Конверсия смет', 'Կոնվերսիա', 'კონვერსია')}
          </div>
          <div className="mt-1 text-lg font-black text-[var(--primary)] tabular-nums">
            {formatBillingNumber(stats.conversionRatePercent, 1)} %
          </div>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            {L('Documents total', 'Всего документов', 'Ընդամենը փաստաթուղթ', 'სულ დოკუმენტი')}
          </div>
          <div className="mt-1 text-lg font-black text-[var(--foreground)] tabular-nums">
            {stats.totalDocumentsCount}
          </div>
        </div>
      </div>

      {/* Known-Cost Margin Block */}
      <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Coins className="w-4 h-4 text-[var(--primary)]" />
            <h2 className="text-sm font-bold text-[var(--foreground)]">
              {L('Marge sur coûts connus', 'Маржа по известной себестоимости', 'Մարժա հայտնի ինքնարժեքով', 'მარჟა ცნობილი თვითღირებულებით')}
            </h2>
          </div>
          {stats.knownCostMargin.hasData && (
            <span className="text-[11px] font-semibold text-[var(--muted-foreground)]">
              {stats.knownCostMargin.coveredLinesCount} / {stats.knownCostMargin.totalInvoiceLinesCount}{' '}
              {L('lignes avec prix d’achat figé', 'строк с зафиксированной закупкой', 'տող ինքնարժեքով', 'სტრიქონი თვითღირებულებით')}
            </span>
          )}
        </div>

        {!stats.knownCostMargin.hasData ? (
          <p className="text-xs text-[var(--muted-foreground)] leading-relaxed">
            {L(
              'Aucun coût d’achat n’est connu sur les factures de cette période. Renseignez le prix d’achat de vos pièces dans le catalogue : il sera figé sur chaque ligne au moment où vous établissez le document, et votre marge réelle apparaîtra ici.',
              'В счетах за этот период нет строк с зафиксированной закупочной ценой. Укажите закупочную цену запчастей в каталоге — при добавлении в документ она фиксируется на строке для точного расчёта маржи.',
              'Այս ժամանակահատվածի հաշիվներում գնման գին նշված չէ։ Լրացրեք գնման գները կատալոգում։',
              'ამ პერიოდის ინვოისებში შესყიდვის ფასი მითითებული არ არის. შეავსეთ კატალոგში.'
            )}
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div className="rounded-lg bg-[var(--surface-muted)]/50 border border-[var(--border)] p-3">
              <div className="text-[10px] font-bold uppercase text-[var(--muted-foreground)]">
                {L('Ventes HT (lignes connues)', 'Продажи HT', 'Վաճառք HT', 'გაყიდვა HT')}
              </div>
              <div className="mt-1 text-sm font-extrabold text-[var(--foreground)] tabular-nums">
                {formatEuro(stats.knownCostMargin.revenueHt)}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--surface-muted)]/50 border border-[var(--border)] p-3">
              <div className="text-[10px] font-bold uppercase text-[var(--muted-foreground)]">
                {L('Coût d’achat HT', 'Себестоимость HT', 'Ինքնարժեք HT', 'თვითღირებულება HT')}
              </div>
              <div className="mt-1 text-sm font-extrabold text-[var(--foreground)] tabular-nums">
                <SensitiveAmount hidden={hideSensitivePrices}>
                  {formatEuro(stats.knownCostMargin.costHt)}
                </SensitiveAmount>
              </div>
            </div>
            <div className="rounded-lg bg-[var(--surface-muted)]/50 border border-[var(--border)] p-3">
              <div className="text-[10px] font-bold uppercase text-[var(--muted-foreground)]">
                {L('Marge brute HT', 'Валовая маржа HT', 'Համախառն մարժա HT', 'მთლიანი მარჟა HT')}
              </div>
              <div className="mt-1 text-sm font-extrabold text-[var(--ag-profit-color)] tabular-nums">
                <SensitiveAmount hidden={hideSensitivePrices}>
                  {formatEuro(stats.knownCostMargin.marginHt)}
                </SensitiveAmount>
              </div>
            </div>
            <div className="rounded-lg bg-[var(--surface-muted)]/50 border border-[var(--border)] p-3">
              <div className="text-[10px] font-bold uppercase text-[var(--muted-foreground)]">
                {L('Taux de marge', 'Маржинальность', 'Մարժայի տոկոս', 'მარჟინალობა')}
              </div>
              <div className="mt-1 text-sm font-extrabold text-[var(--ag-profit-color)] tabular-nums">
                <SensitiveAmount hidden={hideSensitivePrices}>
                  {formatBillingNumber(stats.knownCostMargin.marginPercent, 1)} %
                </SensitiveAmount>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Category Breakdown & Monthly Dynamics */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Revenue Breakdown by Category */}
        <div className="lg:col-span-5 bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--foreground)]">
              {L('Répartition CA facturé HT', 'Структура выручки HT', 'Հասույթի կառուցվածք HT', 'შემოსავლის სტრუქტურა HT')}
            </h2>
            <span className="text-xs font-bold text-[var(--muted-foreground)] tabular-nums">
              {formatEuro(stats.revenueByCategory.totalHt)}
            </span>
          </div>

          {/* Stacked visual bar */}
          <div className="h-3 w-full rounded-full bg-[var(--surface-muted)] overflow-hidden flex">
            {categoryRows.map((row) => {
              const pct = stats.revenueByCategory.totalHt > 0 ? (row.amount / categoryDenominator) * 100 : 0;
              if (pct <= 0) return null;
              return (
                <div
                  key={row.id}
                  style={{ width: `${pct}%` }}
                  className={`${row.color} h-full transition-all`}
                  title={`${row.label}: ${formatEuro(row.amount)}`}
                />
              );
            })}
          </div>

          <div className="space-y-2.5">
            {categoryRows.map((row) => {
              const pct =
                stats.revenueByCategory.totalHt > 0 ? (row.amount / categoryDenominator) * 100 : 0;
              return (
                <div key={row.id} className="flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${row.color}`} />
                    <span className="font-semibold text-[var(--foreground)] truncate">{row.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    <span className="text-[var(--muted-foreground)]">{formatBillingNumber(pct, 1)}%</span>
                    <span className="font-bold text-[var(--foreground)] w-20 text-right">
                      {formatEuro(row.amount)}
                    </span>
                  </div>
                </div>
              );
            })}
            {stats.revenueByCategory.sivTotal > 0 && (
              <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--muted-foreground)]">
                <span>{L('Taxes SIV / Carte grise (débours)', 'Госпошлины SIV (без НДС)', 'SIV տուրքեր', 'SIV გადასახადები')}</span>
                <span className="font-semibold tabular-nums">{formatEuro(stats.revenueByCategory.sivTotal)}</span>
              </div>
            )}
          </div>
        </div>

        {/* 12-Month Bar Chart */}
        <div className="lg:col-span-7 bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--foreground)]">
              {L(`CA factures TTC par mois — ${year}`, `Выручка по месяцам TTC — ${year}`, `Ամսական հասույթ TTC — ${year}`, `თვიური ბრუნვა TTC — ${year}`)}
            </h2>
            <TrendingUp className="w-4 h-4 text-[var(--primary)] shrink-0" />
          </div>

          <div className="grid grid-cols-12 gap-1.5 sm:gap-2 items-end h-44 pt-4">
            {stats.monthlySeries.map((slot) => {
              const heightPct = slot.caTtc > 0 ? Math.max(8, Math.round((slot.caTtc / maxMonthlyTtc) * 100)) : 4;
              const isSelectedMonth = mode === 'month' && slot.month === month;
              return (
                <div
                  key={slot.month}
                  className="flex flex-col items-center justify-end h-full gap-1.5 group"
                  title={`${monthNames[slot.month - 1]}: ${formatEuro(slot.caTtc)} (${slot.facturesCount})`}
                >
                  <div className="w-full flex-1 flex items-end justify-center">
                    <div
                      style={{ height: `${heightPct}%` }}
                      className={`w-full max-w-[26px] rounded-t-md transition-all ${
                        slot.caTtc === 0
                          ? 'bg-[var(--surface-muted)]/60'
                          : isSelectedMonth
                          ? 'bg-[var(--primary)] shadow-sm'
                          : 'bg-[var(--primary)]/55 group-hover:bg-[var(--primary)]'
                      }`}
                    />
                  </div>
                  <span
                    className={`text-[10px] font-semibold ${
                      isSelectedMonth ? 'text-[var(--primary)] font-bold' : 'text-[var(--muted-foreground)]'
                    }`}
                  >
                    {monthNames[slot.month - 1].slice(0, 3)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Summary by Document Type */}
      <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--border)] flex items-center gap-2">
          <FileText className="w-4 h-4 text-[var(--primary)]" />
          <h2 className="text-sm font-bold text-[var(--foreground)]">
            {L('Récapitulatif par type de document', 'Сводка по типам документов', 'Ամփոփում ըստ փաստաթղթի տեսակի', 'შეჯამება დოკუმენტის ტიპების მიხედვით')}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)]/40 text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                <th className="py-2.5 px-4">{L('Type', 'Тип документа', 'Տեսակ', 'ტიპი')}</th>
                <th className="py-2.5 px-4 text-right">{L('Nombre', 'Количество', 'Քանակ', 'რაოდენობა')}</th>
                <th className="py-2.5 px-4 text-right">{L('Total HT', 'Сумма HT', 'Ընդամենը HT', 'ჯამი HT')}</th>
                <th className="py-2.5 px-4 text-right">{L('Total TTC', 'Сумма TTC', 'Ընդամենը TTC', 'ჯამი TTC')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] text-xs">
              {stats.byTypeSummary.map((row) => (
                <tr key={row.type}>
                  <td className="py-2.5 px-4 font-bold text-[var(--foreground)]">
                    {getBillingTypeLabel(row.type, lang)}
                  </td>
                  <td className="py-2.5 px-4 text-right tabular-nums text-[var(--muted-foreground)]">
                    {row.count}
                  </td>
                  <td className="py-2.5 px-4 text-right tabular-nums text-[var(--foreground)]">
                    {formatEuro(row.totalHt)}
                  </td>
                  <td className="py-2.5 px-4 text-right tabular-nums font-bold text-[var(--primary)]">
                    {formatEuro(row.totalTtc)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Top 10 Clients / Top Parts / Top Forfaits */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Top Clients */}
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 space-y-3 min-w-0">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-[var(--primary)]" />
            <h3 className="text-sm font-bold text-[var(--foreground)]">
              {L('Top 10 Clients (TTC)', 'Топ-10 клиентов (TTC)', 'Թոփ 10 հաճախորդներ', 'ტოპ 10 კლიენტი')}
            </h3>
          </div>
          {stats.topClients.length === 0 ? (
            <p className="text-xs text-[var(--muted-foreground)]">
              {L('Aucune facture sur la période.', 'За период нет выставленных счетов.', 'Հաշիվներ չկան։', 'ინვოისები არ არის.')}
            </p>
          ) : (
            <div className="space-y-2">
              {stats.topClients.map((c, idx) => (
                <div
                  key={c.clientKey}
                  className="flex items-center justify-between gap-2 text-xs py-1 border-b border-[var(--border)]/60 last:border-none"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-5 h-5 rounded-full bg-[var(--surface-muted)] text-[10px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    {c.clientType === 'company' && (
                      <Building2 className="w-3.5 h-3.5 text-[var(--warning)] shrink-0" />
                    )}
                    <span className="font-semibold text-[var(--foreground)] truncate">{c.clientName}</span>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <span className="font-bold text-[var(--foreground)]">{formatEuro(c.totalTtc)}</span>
                    <span className="ml-1.5 text-[10px] text-[var(--muted-foreground)]">
                      ({c.facturesCount})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Parts Sold */}
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 space-y-3 min-w-0">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-[var(--ag-info-color)]" />
            <h3 className="text-sm font-bold text-[var(--foreground)]">
              {L('Top Pièces vendues', 'Топ проданных запчастей', 'Թոփ պահեստամասեր', 'ტოპ გაყიდული ნაწილები')}
            </h3>
          </div>
          {stats.topParts.length === 0 ? (
            <p className="text-xs text-[var(--muted-foreground)]">
              {L('Aucune pièce facturée.', 'Нет проданных запчастей.', 'Պահեստամասեր չկան։', 'ნაწილები არ არის.')}
            </p>
          ) : (
            <div className="space-y-2">
              {stats.topParts.map((p) => (
                <div
                  key={p.key}
                  className="flex items-center justify-between gap-2 text-xs py-1 border-b border-[var(--border)]/60 last:border-none"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--foreground)] truncate">{p.designation}</div>
                    <div className="text-[10px] text-[var(--muted-foreground)]">
                      {p.ref ? `${p.ref} · ` : ''}
                      {L('Qté :', 'Кол-во:', 'Քանակ՝', 'რაოდ.:')} {p.qty}
                    </div>
                  </div>
                  <span className="font-bold text-[var(--foreground)] tabular-nums shrink-0">
                    {formatEuro(p.totalHt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Forfaits Sold */}
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 space-y-3 min-w-0">
          <div className="flex items-center gap-2">
            <Wrench className="w-4 h-4 text-[var(--primary)]" />
            <h3 className="text-sm font-bold text-[var(--foreground)]">
              {L('Top Forfaits vendus', 'Топ проданных пакетов', 'Թոփ փաթեթներ', 'ტოპ გაყიდული პაკეტები')}
            </h3>
          </div>
          {stats.topForfaits.length === 0 ? (
            <p className="text-xs text-[var(--muted-foreground)]">
              {L('Aucun forfait facturé.', 'Нет проданных пакетов.', 'Փաթեթներ չկան։', 'პაკეტები არ არის.')}
            </p>
          ) : (
            <div className="space-y-2">
              {stats.topForfaits.map((f) => (
                <div
                  key={f.key}
                  className="flex items-center justify-between gap-2 text-xs py-1 border-b border-[var(--border)]/60 last:border-none"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--foreground)] truncate">{f.designation}</div>
                    <div className="text-[10px] text-[var(--muted-foreground)]">
                      {f.ref ? `${f.ref} · ` : ''}
                      {L('Qté :', 'Кол-во:', 'Քանակ՝', 'რაოდ.:')} {f.qty}
                    </div>
                  </div>
                  <span className="font-bold text-[var(--foreground)] tabular-nums shrink-0">
                    {formatEuro(f.totalHt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
