import React, { useEffect, useMemo, useState } from 'react';
import { Car, Loader2, Plus, Receipt, Trash2, Wrench, X } from 'lucide-react';
import { ActiveTeamSession, GeneralExpense, RepairTask, Vehicle } from '../types/garage';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import { formatEuro } from '../utils/finance';
import { ThemedSelect } from './ThemedSelect';
import {
  mergeVehicleCostRows,
  QUICK_EXPENSE_CATEGORIES,
  QUICK_EXPENSE_PRESETS,
  QuickExpensePreset,
  UnifiedVehicleCostRow,
  validateQuickExpenseInput,
} from '../utils/quickListUtils';
import { FORM_NO_AUTOFILL_PROPS, getNoAutofillProps } from '../utils/formAutofillUtils';
import {
  canSessionSeeOwnerFinances,
  canSessionViewExpenseRowAmount,
  isEmployeeSession,
  isExpenseCreatedByEmployee,
  resolveExpenseAuthorLabel,
} from '../utils/teamAccess';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

interface QuickVehicleExpenseModalProps {
  isOpen: boolean;
  vehicle: Vehicle | null;
  expenses: GeneralExpense[];
  repairs: RepairTask[];
  totalExpenses: number;
  totalInvested: number;
  activeTeamSession?: ActiveTeamSession | null;
  canViewOwnerFinances?: boolean;
  onClose: () => void;
  onAddExpense: (
    vehicleId: string,
    payload: { category: string; description: string; amount: number; date: string }
  ) => Promise<void>;
  onDeleteExpense: (vehicleId: string, expenseId: string) => Promise<void>;
  onDeleteRepair?: (vehicleId: string, repairId: string) => Promise<void>;
}

export const QuickVehicleExpenseModal: React.FC<QuickVehicleExpenseModalProps> = ({
  isOpen,
  vehicle,
  expenses,
  repairs,
  totalExpenses,
  totalInvested,
  activeTeamSession = null,
  canViewOwnerFinances,
  onClose,
  onAddExpense,
  onDeleteExpense,
  onDeleteRepair,
}) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });

  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [category, setCategory] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useBodyScrollLock(isOpen && Boolean(vehicle));

  useEffect(() => {
    if (!isOpen) return;
    setActivePresetId(null);
    setCategory('');
    setDescription('');
    setAmount('');
    setErrorMsg(null);
    setIsSubmitting(false);
    setDeletingId(null);
  }, [isOpen, vehicle?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const isEmployee = isEmployeeSession(activeTeamSession);
  const canSeeOwnerFinances =
    canViewOwnerFinances !== undefined
      ? canViewOwnerFinances
      : canSessionSeeOwnerFinances(activeTeamSession);

  const expenseById = useMemo(
    () => new Map(expenses.map((e) => [e.id, e])),
    [expenses]
  );

  const costRows = useMemo(() => {
    if (!vehicle) return [];
    return mergeVehicleCostRows(vehicle.id, expenses, repairs);
  }, [vehicle, expenses, repairs]);

  if (!isOpen || !vehicle) return null;

  const categoryOptions = [
    {
      value: '',
      label: L(
        'Choisir une catégorie...',
        'Выберите категорию...',
        'Ընտրեք կատեգորիա...',
        'აირჩიეთ კատեգორია...'
      ),
    },
    ...QUICK_EXPENSE_CATEGORIES.map((c) => ({
      value: c.value,
      label: c.label[lang] || c.label.fr,
    })),
  ];

  const parsedAmountValue = Number(amount.replace(',', '.').trim());
  const canSubmit =
    Boolean(category.trim()) &&
    Number.isFinite(parsedAmountValue) &&
    parsedAmountValue > 0;

  const getCategoryDisplay = (row: UnifiedVehicleCostRow): string => {
    if (row.source === 'repair') {
      return L('Atelier', 'Ремонт / Сервис', 'Արհեստանոց', 'სერვისი');
    }
    const found = QUICK_EXPENSE_CATEGORIES.find((c) => c.value === row.category);
    return found ? found.label[lang] || found.label.fr : row.category;
  };

  const handlePresetClick = (preset: QuickExpensePreset) => {
    setActivePresetId(preset.id);
    setCategory(preset.category);
    setDescription(preset.description[lang] || preset.description.fr);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const validation = validateQuickExpenseInput({
      category,
      description,
      rawAmount: amount,
      lang,
    });

    if (!validation.valid || !validation.normalized) {
      setErrorMsg(validation.error || L('Erreur de saisie', 'Ошибка ввода', 'Սխալ մուտք', 'შეყვანის შეცდომა'));
      return;
    }

    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      await onAddExpense(vehicle.id, validation.normalized);
      setActivePresetId(null);
      setCategory('');
      setDescription('');
      setAmount('');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteRow = async (row: UnifiedVehicleCostRow) => {
    if (deletingId) return;
    setDeletingId(row.id);
    try {
      if (row.source === 'expense') {
        await onDeleteExpense(vehicle.id, row.id);
      } else if (onDeleteRepair) {
        await onDeleteRepair(vehicle.id, row.id);
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      data-testid="quick-expense-modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) e.stopPropagation();
      }}
      onClick={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        data-testid="quick-expense-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] shadow-2xl overflow-hidden flex flex-col max-h-[90vh] max-h-[90dvh]"
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-[var(--border)] bg-[var(--ag-table-header-bg)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 text-[var(--primary)] flex items-center justify-center shrink-0">
              <Receipt className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-extrabold text-[var(--foreground)] truncate">
                  {vehicle.make} {vehicle.model}
                </h2>
                {vehicle.registrationNumber && (
                  <span className="px-1.5 py-0.5 rounded bg-[var(--surface-muted)] border border-[var(--border)] font-mono text-[10px] font-bold text-[var(--foreground)]">
                    {vehicle.registrationNumber}
                  </span>
                )}
              </div>
              {canSeeOwnerFinances ? (
                <p className="text-[11px] text-[var(--muted-foreground)] font-mono tabular-nums mt-0.5">
                  {L('Dépenses :', 'Расходы:', 'Ծախսեր՝', 'ხარჯები:')}{' '}
                  <span
                    data-testid="quick-expense-modal-total"
                    className="font-bold text-[var(--foreground)]"
                  >
                    {formatEuro(totalExpenses)}
                  </span>{' '}
                  · {L('Total investi :', 'Вложено:', 'Ընդամենը՝', 'სულ:')}{' '}
                  <span
                    data-testid="quick-expense-modal-invested"
                    className="font-bold text-[var(--primary)]"
                  >
                    {formatEuro(totalInvested)}
                  </span>
                </p>
              ) : (
                <p
                  data-testid="quick-expense-employee-privacy-hint"
                  className="text-[11px] text-[var(--ag-info-color)] font-medium mt-0.5"
                >
                  {L(
                    'Travaux visibles · Montants propriétaire masqués (•••• €)',
                    'Работы видны · Суммы владельца скрыты (•••• €)',
                    'Աշխատանքները տեսանելի են · Սեփականատիրոջ գումարները թաքցված են (•••• €)',
                    'სამუშაოები ჩანს · მფლობელის თანხები დამალულია (•••• €)'
                  )}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            data-testid="quick-expense-close-btn"
            onClick={onClose}
            aria-label={L('Fermer', 'Закрыть', 'Փակել', 'დახურვა')}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto overflow-x-hidden">
          {/* Quick Presets */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] block">
              {L('Modèles rapides', 'Быстрые шаблоны', 'Արագ ձևանմուշներ', 'სწრაფი შაბლონები')}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_EXPENSE_PRESETS.map((preset) => {
                const active = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`quick-expense-preset-${preset.id}`}
                    onClick={() => handlePresetClick(preset)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                      active
                        ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] shadow-sm'
                        : 'bg-[var(--surface-muted)]/70 hover:bg-[var(--surface-muted)] text-[var(--foreground)] border-[var(--border)]'
                    }`}
                  >
                    {preset.chipLabel[lang] || preset.chipLabel.fr}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Add Expense Form */}
          <form
            onSubmit={handleSubmit}
            {...FORM_NO_AUTOFILL_PROPS}
            className="space-y-3 bg-[var(--background)]/70 border border-[var(--border)] rounded-xl p-3 min-w-0 max-w-full overflow-hidden"
          >
            <div className="flex flex-wrap gap-2.5 min-w-0">
              {/* 1. Category (Mobile: row 1 full width; Desktop >=768px: row 1 left) */}
              <div className="w-full md:w-[calc(50%-5px)] order-1 md:order-1 min-w-0">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                  {L('Catégorie', 'Категория', 'Կատեգորիա', 'კատեგორია')}
                </label>
                <ThemedSelect
                  testId="quick-expense-category-select"
                  value={category}
                  onChange={(val) => {
                    setCategory(val);
                    setActivePresetId(null);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  options={categoryOptions}
                  triggerClassName="w-full h-10 md:h-9 px-2.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-base md:text-xs font-semibold text-[var(--foreground)]"
                />
              </div>

              {/* Amount (Mobile: row 3 flex-1 next to button; Desktop >=768px: row 1 right) */}
              <div className="flex-1 min-w-0 order-3 md:flex-none md:w-[calc(50%-5px)] md:order-2">
                <label
                  htmlFor="quick-expense-amount"
                  className="block text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1"
                >
                  {L('Montant (€)', 'Сумма (€)', 'Գումար (€)', 'თანხა (€)')}
                </label>
                <input
                  id="quick-expense-amount"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  data-testid="quick-expense-amount-input"
                  {...getNoAutofillProps('quick-expense-amount', 'standard')}
                  value={amount}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setAmount(nextVal);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="0"
                  className="w-full min-w-0 max-w-full h-10 md:h-9 px-2.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-base md:text-xs font-mono font-bold text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)] transition"
                />
              </div>

              {/* 2. Description (Mobile: row 2 full width; Desktop >=768px: row 2 flex-1 next to button) */}
              <div className="w-full min-w-0 order-2 md:flex-1 md:order-3">
                <label
                  htmlFor="quick-expense-description"
                  className="block text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1"
                >
                  {L('Description', 'Описание', 'Նկարագրություն', 'აღწერა')}
                </label>
                <input
                  id="quick-expense-description"
                  type="text"
                  data-testid="quick-expense-description-input"
                  {...getNoAutofillProps('quick-expense-description', 'standard')}
                  value={description}
                  onChange={(e) => {
                    setDescription(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder={L(
                    'Ex: Contrôle Technique, Pneus...',
                    'Например: Техосмотр CT, шины...',
                    'Օրինակ՝ Տեխզննում, անվադողեր...',
                    'მაგ: ტექდათვალიერება, საბურავები...'
                  )}
                  className="w-full min-w-0 max-w-full h-10 md:h-9 px-2.5 rounded-lg bg-[var(--card)] border border-[var(--border)] text-base md:text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)] transition"
                />
              </div>

              {/* Add button (Mobile: row 3 right; Desktop >=768px: row 2 right) */}
              <button
                type="submit"
                data-testid="quick-expense-submit-btn"
                disabled={isSubmitting || !canSubmit}
                className="order-4 self-end inline-flex items-center justify-center gap-1.5 h-10 md:h-9 px-3.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-95 transition shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>{L('Ajouter', 'Добавить', 'Ավելացնել', 'დამატება')}</span>
              </button>
            </div>

            {errorMsg && (
              <p
                data-testid="quick-expense-error"
                className="text-[11px] font-semibold text-[var(--ag-expense-color)]"
              >
                {errorMsg}
              </p>
            )}
          </form>

          {/* Existing Vehicle Expenses List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                {L(
                  'Dépenses enregistrées',
                  'Записанные расходы',
                  'Գրանցված ծախսեր',
                  'ჩაწერილი ხარჯები'
                )}{' '}
                ({costRows.length})
              </span>
            </div>

            {costRows.length === 0 ? (
              <div
                data-testid="quick-expense-empty"
                className="border border-dashed border-[var(--border)] rounded-xl py-5 px-3 text-center space-y-1"
              >
                <Car className="w-5 h-5 text-[var(--muted-foreground)] mx-auto opacity-60" />
                <p className="text-xs text-[var(--muted-foreground)]">
                  {L(
                    'Aucune dépense enregistrée pour ce véhicule.',
                    'По этому автомобилю пока нет расходов.',
                    'Այս մեքենայի համար դեռ ծախսեր չկան։',
                    'ამ ავტომობილზე ხარჯები ჯერ არ არის.'
                  )}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)]/70 border border-[var(--border)] rounded-xl overflow-hidden bg-[var(--background)]/40 max-h-56 overflow-y-auto">
                {costRows.map((row) => {
                  const sourceExpense = row.source === 'expense' ? expenseById.get(row.id) : undefined;
                  const canViewAmount = canSessionViewExpenseRowAmount({
                    source: row.source,
                    expense: sourceExpense,
                    session: activeTeamSession,
                    canViewOwnerFinances: canSeeOwnerFinances,
                  });
                  const canDelete =
                    canSeeOwnerFinances
                      ? row.source === 'expense' || Boolean(onDeleteRepair)
                      : row.source === 'expense' &&
                        Boolean(sourceExpense) &&
                        isExpenseCreatedByEmployee(sourceExpense!, activeTeamSession);
                  const authorInfo =
                    !isEmployee && sourceExpense
                      ? resolveExpenseAuthorLabel(sourceExpense, lang)
                      : null;
                  return (
                    <div
                      key={`${row.source}-${row.id}`}
                      data-testid={`quick-expense-row-${row.id}`}
                      className="px-3 py-2 flex items-center justify-between gap-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
                            row.source === 'repair'
                              ? 'bg-[var(--warning)]/15 text-[var(--warning)]'
                              : 'bg-[var(--surface-muted)] text-[var(--primary)]'
                          }`}
                        >
                          {row.source === 'repair' ? (
                            <Wrench className="w-3 h-3" />
                          ) : (
                            <Receipt className="w-3 h-3" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p className="font-semibold text-[var(--foreground)] truncate">
                              {row.title}
                            </p>
                            {authorInfo && (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 border ${
                                  authorInfo.role === 'employee'
                                    ? 'bg-[var(--ag-info-color)]/15 text-[var(--ag-info-color)] border-[var(--ag-info-color)]/30'
                                    : 'bg-[var(--surface-muted)] text-[var(--muted-foreground)] border-[var(--border)]'
                                }`}
                              >
                                {authorInfo.label}
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] text-[var(--muted-foreground)] truncate">
                            {getCategoryDisplay(row)}
                            {row.date ? ` · ${row.date}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {canViewAmount ? (
                          <span className="font-mono font-bold text-[var(--foreground)] tabular-nums">
                            {formatEuro(row.amount)}
                          </span>
                        ) : (
                          <span
                            data-testid={`quick-expense-masked-amount-${row.id}`}
                            className="font-mono font-bold text-[var(--muted-foreground)] select-none tabular-nums"
                          >
                            •••• €
                          </span>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            data-testid={`quick-expense-delete-${row.id}`}
                            disabled={deletingId === row.id}
                            onClick={() => handleDeleteRow(row)}
                            aria-label={L('Supprimer', 'Удалить', 'Ջնջել', 'წაშლა')}
                            title={L('Supprimer', 'Удалить', 'Ջնջել', 'წაშლა')}
                            className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 transition cursor-pointer disabled:opacity-50"
                          >
                            {deletingId === row.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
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
      </div>
    </div>
  );
};
