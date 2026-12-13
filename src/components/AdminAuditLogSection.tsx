import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  History,
  Percent,
  Search,
  ShieldCheck,
  ToggleRight,
} from 'lucide-react';
import { PlatformAuditLogEntry, PlatformAuditSection } from '../types/garage';
import { getNoAutofillProps } from '../utils/formAutofillUtils';
import { pickLocalized } from '../utils/i18nUtils';
import { useI18n } from '../i18n/I18nContext';

interface AdminAuditLogSectionProps {
  logs: PlatformAuditLogEntry[];
}

export const AdminAuditLogSection: React.FC<AdminAuditLogSectionProps> = ({ logs }) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T): T => pickLocalized(lang, { fr, ru, hy, ka });

  const [sectionFilter, setSectionFilter] = useState<'all' | PlatformAuditSection>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return logs.filter((entry) => {
      if (sectionFilter !== 'all' && entry.section !== sectionFilter) {
        return false;
      }
      if (!q) return true;
      return (
        entry.actorEmail.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.targetDoc.toLowerCase().includes(q) ||
        entry.changes.some(
          (c) =>
            c.field.toLowerCase().includes(q) ||
            c.label.toLowerCase().includes(q) ||
            c.oldValue.toLowerCase().includes(q) ||
            c.newValue.toLowerCase().includes(q)
        )
      );
    });
  }, [logs, sectionFilter, searchQuery]);

  const formatTimestamp = (iso: string) => {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return iso;
    const locale = lang === 'ru' ? 'ru-RU' : 'fr-FR';
    return date.toLocaleString(locale, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  return (
    <div data-testid="admin-audit-log-section" className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] border border-[var(--primary)]/25 text-[11px] font-bold">
            <History className="w-3.5 h-3.5" />
            <span>/admin/platform-settings/audit-log</span>
          </span>
          <h1 className="text-xl font-bold text-[var(--foreground)] mt-2">
            {L(
              'Journal d’audit des paramètres plateforme',
              'Журнал аудита системных настроек',
              'Համակարգային կարգավորումների աուդիտի մատյան',
              'სისტემური პარამეტრების აუდიტის ჟურნალი'
            )}
          </h1>
          <p className="text-xs text-[var(--muted-foreground)] mt-1">
            {L(
              'Historique immuable : qui a modifié, quand et quelles valeurs exactes ont changé.',
              'Неизменяемая история изменений Feature Flags и налоговых тарифов: кто, когда и какие значения изменил.',
              'Անփոփոխ պատմություն․ ով, երբ և ինչ արժեքներ է փոխել։',
              'უცვლელი ისტორია: ვინ, როდის და რა მნიშვნელობები შეცვალა.'
            )}
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs font-semibold text-[var(--secondary-foreground)] self-start">
          <ShieldCheck className="w-4 h-4 text-[var(--success)]" />
          <span className="tabular-nums">
            {logs.length} {L('entrées', 'записей', 'գրանցում', 'ჩანაწერი')}
          </span>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', fr: 'Tout', ru: 'Все разделы', hy: 'Բոլորը', ka: 'ყველა' },
              { id: 'feature_flags', fr: 'Feature Flags', ru: 'Feature Flags', hy: 'Feature Flags', ka: 'Feature Flags' },
              { id: 'tax_defaults', fr: 'Fiscalité France', ru: 'Налоговые тарифы', hy: 'Հարկային դրույքներ', ka: 'საგადასახადო განაკვეთები' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setSectionFilter(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                sectionFilter === f.id
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                  : 'bg-[var(--background)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] border border-[var(--border)]'
              }`}
            >
              {L(f.fr, f.ru, f.hy, f.ka)}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            {...getNoAutofillProps('admin-audit-search', 'standard')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={L('Filtrer par admin ou champ...', 'Поиск по email или полю...', 'Որոնել...', 'ძებნა...')}
            className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
          />
        </div>
      </div>

      {/* Audit Log List */}
      {filteredLogs.length === 0 ? (
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-10 text-center space-y-2">
          <History className="w-8 h-8 text-[var(--muted-foreground)] mx-auto opacity-60" />
          <p className="text-sm font-semibold text-[var(--foreground)]">
            {L('Aucune modification enregistrée pour le moment', 'Записи аудита пока отсутствуют', 'Աուդիտի գրանցումներ դեռ չկան', 'აუდიტის ჩანაწერები ჯერ არ არის')}
          </p>
          <p className="text-xs text-[var(--muted-foreground)]">
            {L(
              'Chaque changement dans Feature Flags ou Tax Defaults apparaîtra ici automatiquement.',
              'Любое изменение Feature Flags или налоговых параметров автоматически фиксируется в этом журнале.',
              'Feature Flags-ի կամ հարկային կարգավորումների ցանկացած փոփոխություն կգրանցվի այստեղ։',
              'Feature Flags-ის ან საგადასახადო პარამეტრების ნებისმიერი ცვლილება აქ აისახება.'
            )}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredLogs.map((entry) => {
            const isFlags = entry.section === 'feature_flags';
            return (
              <div
                key={entry.id}
                data-testid={`audit-log-entry-${entry.id}`}
                className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                        isFlags
                          ? 'bg-[var(--primary)]/10 text-[var(--primary)] border-[var(--primary)]/25'
                          : 'bg-[var(--ag-profit-color)]/10 text-[var(--ag-profit-color)] border-[var(--ag-profit-color)]/25'
                      }`}
                    >
                      {isFlags ? <ToggleRight className="w-3.5 h-3.5" /> : <Percent className="w-3.5 h-3.5" />}
                      <span>{isFlags ? 'Feature Flags' : 'French Tax Defaults'}</span>
                    </span>
                    <span className="text-xs font-bold text-[var(--foreground)]">{entry.summary}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--muted-foreground)]">
                    <span className="inline-flex items-center gap-1 font-medium text-[var(--secondary-foreground)]">
                      <Clock className="w-3 h-3" />
                      {formatTimestamp(entry.timestamp)}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-[var(--background)] border border-[var(--border)] font-mono text-[10px]">
                      {entry.actorEmail} ({entry.actorRole})
                    </span>
                  </div>
                </div>

                {entry.changes.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2 border-t border-[var(--border)]">
                    {entry.changes.map((diff, idx) => (
                      <div
                        key={`${entry.id}-${diff.field}-${idx}`}
                        className="px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-semibold text-[var(--secondary-foreground)]">
                          {diff.label}
                        </span>
                        <div className="flex items-center gap-1.5 font-mono text-[11px]">
                          <span className="px-1.5 py-0.5 rounded bg-[var(--ag-expense-color)]/10 text-[var(--ag-expense-color)]">
                            {diff.oldValue}
                          </span>
                          <ArrowRight className="w-3 h-3 text-[var(--muted-foreground)]" />
                          <span className="px-1.5 py-0.5 rounded bg-[var(--success)]/12 text-[var(--success)] font-bold">
                            {diff.newValue}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
