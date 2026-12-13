import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  History,
  Loader2,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  ToggleRight,
  XCircle,
} from 'lucide-react';
import { FeatureFlagsConfig } from '../types/garage';
import {
  FEATURE_FLAG_CATALOG,
  FeatureFlagDescriptor,
  getFeatureFlagsSummaryCounts,
} from '../utils/platformAdminSettings';
import { getNoAutofillProps } from '../utils/formAutofillUtils';
import { pickLocalized } from '../utils/i18nUtils';
import { useI18n } from '../i18n/I18nContext';

interface AdminFeatureFlagsSectionProps {
  featureFlags: FeatureFlagsConfig;
  isSaving: boolean;
  togglingKey: keyof FeatureFlagsConfig | null;
  onToggleFlag: (key: keyof FeatureFlagsConfig) => void;
  onSaveAll: () => void;
  onResetAll: () => void;
  onOpenAuditLog: () => void;
}

export const AdminFeatureFlagsSection: React.FC<AdminFeatureFlagsSectionProps> = ({
  featureFlags,
  isSaving,
  togglingKey,
  onToggleFlag,
  onSaveAll,
  onResetAll,
  onOpenAuditLog,
}) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T): T => pickLocalized(lang, { fr, ru, hy, ka });

  const [categoryFilter, setCategoryFilter] = useState<'all' | FeatureFlagDescriptor['category']>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const summary = useMemo(() => getFeatureFlagsSummaryCounts(featureFlags), [featureFlags]);

  const filteredCatalog = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return FEATURE_FLAG_CATALOG.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      const title = L(item.titleFr, item.titleRu, item.titleHy, item.titleKa).toLowerCase();
      const desc = L(item.descFr, item.descRu, item.descHy, item.descKa).toLowerCase();
      return (
        item.key.toLowerCase().includes(q) ||
        item.moduleCode.toLowerCase().includes(q) ||
        title.includes(q) ||
        desc.includes(q)
      );
    });
  }, [categoryFilter, searchQuery, lang]);

  return (
    <div data-testid="admin-feature-flags-section" className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] border border-[var(--primary)]/25 text-[11px] font-bold">
              <ToggleRight className="w-3.5 h-3.5" />
              <span>/admin/platform-settings/feature-flags</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--success)]/10 text-[var(--success)] border border-[var(--success)]/25 text-[11px] font-semibold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                {summary.active}/{summary.total}{' '}
                {L('actifs', 'активно', 'ակտիվ', 'აქტიური')}
              </span>
            </span>
          </div>
          <h1 className="text-xl font-bold text-[var(--foreground)] mt-2">
            {L(
              'Contrôle Global des Fonctions (Feature Flags)',
              'Управление функциями платформы (Feature Flags)',
              'Հարթակի գործառույթների կառավարում (Feature Flags)',
              'პლატფორმის ფუნქციების მართვა (Feature Flags)'
            )}
          </h1>
          <p className="text-xs text-[var(--muted-foreground)] mt-1">
            {L(
              'Activez ou désactivez instantanément les modules pour tous les utilisateurs sans redéploiement.',
              'Мгновенное включение и отключение модулей платформы для всех пользователей без повторного деплоя.',
              'Միացրեք կամ անջատեք հարթակի մոդուլները բոլոր օգտատերերի համար ակնթարթորեն։',
              'მყისიერად ჩართეთ ან გამორთეთ პლატფორმის მოდულები ყველა მომხმარებლისთვის.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            data-testid="admin-open-audit-from-flags-btn"
            onClick={onOpenAuditLog}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--card)] hover:bg-[var(--surface-muted)] text-[var(--secondary-foreground)] border border-[var(--border)] transition"
          >
            <History className="w-3.5 h-3.5" />
            <span>{L('Journal d’audit', 'Журнал аудита', 'Աուդիտի մատյան', 'აუდიტის ჟურნალი')}</span>
          </button>
          <button
            type="button"
            data-testid="admin-reset-feature-flags-btn"
            onClick={onResetAll}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--surface-muted)] hover:opacity-90 text-[var(--foreground)] border border-[var(--border)] transition disabled:opacity-60"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{L('Tout activer', 'Включить все', 'Միացնել բոլորը', 'ყველას ჩართვა')}</span>
          </button>
          <button
            type="button"
            data-testid="admin-save-feature-flags-btn"
            onClick={onSaveAll}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] shadow-sm transition disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{L('Synchroniser', 'Сохранить и применить', 'Պահպանել', 'შენახვა')}</span>
          </button>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', fr: 'Tous', ru: 'Все модули', hy: 'Բոլորը', ka: 'ყველა' },
              { id: 'modules', fr: 'Modules', ru: 'Операционные', hy: 'Մոդուլներ', ka: 'მოდულები' },
              { id: 'financial', fr: 'Finance & P&L', ru: 'Финансы и P&L', hy: 'Ֆինանսներ', ka: 'ფინანსები' },
              { id: 'documents', fr: 'Docs & Exports', ru: 'Документы и экспорт', hy: 'Փաստաթղթեր', ka: 'დოკუმენტები' },
            ] as const
          ).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                categoryFilter === cat.id
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                  : 'bg-[var(--background)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] border border-[var(--border)]'
              }`}
            >
              {L(cat.fr, cat.ru, cat.hy, cat.ka)}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            {...getNoAutofillProps('admin-flags-search', 'standard')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={L('Rechercher un module...', 'Поиск модуля или ключа...', 'Որոնել մոդուլ...', 'მოდულის ძებნა...')}
            className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
          />
        </div>
      </div>

      {/* Feature Flags Structured Table */}
      <div className="bg-[var(--card)] border border-[var(--border)] rounded-2xl overflow-hidden">
        <div className="hidden md:grid md:grid-cols-12 gap-4 px-5 py-3 border-b border-[var(--border)] bg-[var(--background)]/60 text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
          <div className="col-span-4">{L('Module & Clé', 'Модуль и ключ', 'Մոդուլ և բանալի', 'მოდული და გასაღები')}</div>
          <div className="col-span-5">{L('Portée globale', 'Описание влияния', 'Նկարագրություն', 'აღწერა')}</div>
          <div className="col-span-1 text-center">{L('Statut', 'Статус', 'Կարգավիճակ', 'სტატუსი')}</div>
          <div className="col-span-2 text-right">{L('État', 'Переключатель', 'Անջատիչ', 'გადამრთველი')}</div>
        </div>

        <div className="divide-y divide-[var(--border)]">
          {filteredCatalog.map((item) => {
            const enabled = Boolean(featureFlags[item.key]);
            const isToggling = togglingKey === item.key;
            const title = L(item.titleFr, item.titleRu, item.titleHy, item.titleKa);
            const desc = L(item.descFr, item.descRu, item.descHy, item.descKa);

            return (
              <div
                key={item.key}
                data-testid={`feature-flag-row-${item.key}`}
                className={`p-4 md:px-5 md:py-4 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 items-center transition ${
                  enabled ? 'hover:bg-[var(--surface-muted)]/30' : 'bg-[var(--ag-expense-color)]/[0.04]'
                }`}
              >
                <div className="md:col-span-4 space-y-1 min-w-0">
                  <div className="text-sm font-bold text-[var(--foreground)]">{title}</div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <code className="px-2 py-0.5 rounded-md bg-[var(--background)] border border-[var(--border)] text-[10px] font-mono text-[var(--primary)]">
                      {item.key}
                    </code>
                    <span className="text-[10px] font-mono text-[var(--muted-foreground)]">
                      {item.moduleCode}
                    </span>
                  </div>
                </div>

                <div className="md:col-span-5 text-xs text-[var(--muted-foreground)] leading-relaxed">
                  {desc}
                </div>

                <div className="md:col-span-1 flex md:justify-center">
                  <span
                    data-testid={`feature-flag-status-${item.key}`}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                      enabled
                        ? 'bg-[var(--success)]/12 text-[var(--success)] border-[var(--success)]/30'
                        : 'bg-[var(--ag-expense-color)]/12 text-[var(--ag-expense-color)] border-[var(--ag-expense-color)]/30'
                    }`}
                  >
                    {enabled ? (
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                    ) : (
                      <XCircle className="w-3 h-3 shrink-0" />
                    )}
                    <span>
                      {enabled
                        ? L('Actif', 'Активно', 'Ակտիվ', 'აქტიური')
                        : L('Désactivé', 'Отключено', 'Անջատված', 'გამორთული')}
                    </span>
                  </span>
                </div>

                <div className="md:col-span-2 flex items-center justify-between md:justify-end gap-2">
                  {isToggling && <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--primary)]" />}
                  <button
                    type="button"
                    role="switch"
                    data-testid={`feature-flag-switch-${item.key}`}
                    aria-checked={enabled}
                    aria-label={title}
                    disabled={isSaving}
                    onClick={() => onToggleFlag(item.key)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/40 disabled:opacity-60 ${
                      enabled ? 'bg-[var(--primary)]' : 'bg-[var(--surface-muted)]'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                        enabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
