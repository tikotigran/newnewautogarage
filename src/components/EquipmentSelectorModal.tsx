import React, { useEffect, useMemo, useState } from 'react';
import { Check, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import {
  clearEquipmentCategory,
  EQUIPMENT_CATALOG,
  EQUIPMENT_CATEGORY_KEYS,
  EquipmentCategoryKey,
  filterEquipmentByCategoryAndSearch,
  getEquipmentCountByCategory,
  sanitizeStringList,
  toggleEquipmentItem,
} from '../utils/vehicleEquipmentCatalog';

interface EquipmentSelectorModalProps {
  isOpen: boolean;
  selected: readonly string[];
  onConfirm: (nextSelected: string[]) => void;
  onClose: () => void;
  testIdPrefix?: string;
}

export const EquipmentSelectorModal: React.FC<EquipmentSelectorModalProps> = ({
  isOpen,
  selected,
  onConfirm,
  onClose,
  testIdPrefix = 'equipment-modal',
}) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });

  const [activeCategory, setActiveCategory] = useState<EquipmentCategoryKey>('Extérieur');
  const [searchQuery, setSearchQuery] = useState('');
  const [draftSelected, setDraftSelected] = useState<string[]>(() => sanitizeStringList(selected));

  useEffect(() => {
    if (!isOpen) return;
    setDraftSelected(sanitizeStringList(selected));
    setSearchQuery('');
    setActiveCategory('Extérieur');
  }, [isOpen, selected]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const countsByCategory = useMemo(
    () => getEquipmentCountByCategory(draftSelected),
    [draftSelected]
  );

  const visibleOptions = useMemo(
    () => filterEquipmentByCategoryAndSearch(activeCategory, searchQuery),
    [activeCategory, searchQuery]
  );

  const otherCategoryMatches = useMemo(() => {
    if (!searchQuery.trim() || visibleOptions.length > 0) return [];
    return EQUIPMENT_CATEGORY_KEYS.filter((cat) => cat !== activeCategory)
      .map((cat) => ({
        category: cat,
        items: filterEquipmentByCategoryAndSearch(cat, searchQuery),
      }))
      .filter((entry) => entry.items.length > 0);
  }, [activeCategory, searchQuery, visibleOptions.length]);

  const selectedSet = useMemo(
    () => new Set(draftSelected.map((s) => s.toLowerCase())),
    [draftSelected]
  );

  if (!isOpen) return null;

  const activeCategoryCount = countsByCategory[activeCategory] || 0;
  const activeCategoryTotal = EQUIPMENT_CATALOG[activeCategory].length;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-5 bg-black/65 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${testIdPrefix}-title`}
        data-testid={`${testIdPrefix}-dialog`}
        className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-[var(--ag-modal-bg)] border border-[var(--border)] rounded-[var(--ag-card-radius)] shadow-2xl overflow-hidden text-[var(--foreground)]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3 shrink-0 bg-[var(--card)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[var(--ag-button-radius)] bg-[var(--primary)]/15 border border-[var(--primary)]/30 text-[var(--primary)] flex items-center justify-center shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3
                  id={`${testIdPrefix}-title`}
                  className="text-sm sm:text-base font-bold text-[var(--foreground)] truncate"
                >
                  {L(
                    'Équipements et options',
                    'Оснащение и опции',
                    'Համալրում և ընտրանքներ',
                    'აღჭურვილობა და ოფციები'
                  )}
                </h3>
                <span
                  data-testid={`${testIdPrefix}-total-count`}
                  className="px-2 py-0.5 rounded-md bg-[var(--primary)]/15 text-[var(--primary)] text-[11px] font-bold tabular-nums shrink-0"
                >
                  {draftSelected.length}
                </span>
              </div>
              <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                {L(
                  'Sélectionnez les équipements présents sur le véhicule par catégorie',
                  'Выберите установленные опции по категориям',
                  'Ընտրեք առկա ընտրանքները ըստ կատեգորիաների',
                  'აირჩიეთ ავტომობილის ოფციები კატეგორიების მიხედვით'
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid={`${testIdPrefix}-close-btn`}
            aria-label={L('Fermer', 'Закрыть', 'Փակել', 'დახურვა')}
            onClick={onClose}
            className="w-8 h-8 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--surface-muted)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] inline-flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search + Category Tabs */}
        <div className="px-5 pt-4 pb-3 border-b border-[var(--border)] bg-[var(--card)]/60 space-y-3 shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                data-testid={`${testIdPrefix}-search-input`}
                aria-label={L(
                  'Rechercher un équipement',
                  'Поиск опции',
                  'Փնտրել ընտրանք',
                  'ოფციის ძიება'
                )}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={L(
                  'Rechercher un équipement (ex. LED, CarPlay, ABS...)',
                  'Быстрый поиск (напр. LED, CarPlay, ABS...)',
                  'Արագ որոնում (օր.՝ LED, CarPlay, ABS...)',
                  'სწრაფი ძიება (მაგ. LED, CarPlay, ABS...)'
                )}
                className="w-full h-10 pl-9 pr-9 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-sm text-[var(--foreground)] placeholder-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)] transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label={L('Effacer la recherche', 'Очистить поиск', 'Մաքրել որոնումը', 'ძიების გასუფთავება')}
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] hover:text-[var(--foreground)] p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              data-testid={`${testIdPrefix}-clear-category-btn`}
              disabled={activeCategoryCount === 0}
              onClick={() =>
                setDraftSelected((prev) => clearEquipmentCategory(prev, activeCategory))
              }
              className="h-10 px-3.5 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--ag-expense-color)]/10 hover:border-[var(--ag-expense-color)]/40 hover:text-[var(--ag-expense-color)] text-xs font-semibold text-[var(--secondary-foreground)] inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Tout effacer</span>
            </button>
          </div>

          {/* 6 Category Tabs */}
          <div
            role="tablist"
            aria-label={L(
              'Catégories d’équipements',
              'Категории оснащения',
              'Կատեգորիաներ',
              'კատեგორიები'
            )}
            className="flex flex-wrap gap-1.5"
          >
            {EQUIPMENT_CATEGORY_KEYS.map((category) => {
              const isActive = category === activeCategory;
              const catCount = countsByCategory[category] || 0;
              return (
                <button
                  key={category}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  data-testid={`${testIdPrefix}-tab-${category}`}
                  onClick={() => setActiveCategory(category)}
                  className={`h-8 px-3 rounded-[var(--ag-button-radius)] border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] shadow-xs'
                      : 'bg-[var(--background)] text-[var(--secondary-foreground)] border-[var(--border)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)]'
                  }`}
                >
                  <span>{category}</span>
                  {catCount > 0 && (
                    <span
                      data-testid={`${testIdPrefix}-tab-count-${category}`}
                      className={`px-1.5 py-0.2 rounded-md text-[10px] font-bold tabular-nums ${
                        isActive
                          ? 'bg-white/20 text-[var(--primary-foreground)]'
                          : 'bg-[var(--primary)]/15 text-[var(--primary)]'
                      }`}
                    >
                      {catCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Checkbox Grid Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 text-xs text-[var(--muted-foreground)]">
            <span className="font-semibold text-[var(--foreground)]">{activeCategory}</span>
            <span className="tabular-nums">
              {activeCategoryCount} / {activeCategoryTotal}{' '}
              {L('sélectionné(s)', 'выбрано', 'ընտրված', 'არჩეული')}
            </span>
          </div>

          {visibleOptions.length > 0 ? (
            <div
              data-testid={`${testIdPrefix}-grid`}
              className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5"
            >
              {visibleOptions.map((option) => {
                const isChecked = selectedSet.has(option.toLowerCase());
                return (
                  <label
                    key={option}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-[var(--ag-button-radius)] border text-xs font-medium transition cursor-pointer select-none ${
                      isChecked
                        ? 'bg-[var(--primary)]/12 border-[var(--primary)] text-[var(--foreground)]'
                        : 'bg-[var(--background)] border-[var(--border)] text-[var(--secondary-foreground)] hover:border-[var(--primary)]/50 hover:text-[var(--foreground)]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() =>
                        setDraftSelected((prev) => toggleEquipmentItem(prev, option))
                      }
                      className="w-4 h-4 rounded accent-[var(--primary)] shrink-0 cursor-pointer"
                    />
                    <span className="leading-snug">{option}</span>
                  </label>
                );
              })}
            </div>
          ) : (
            <div className="rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--background)]/70 p-4 text-center space-y-3">
              <p className="text-xs text-[var(--muted-foreground)]">
                {L(
                  `Aucun équipement trouvé dans « ${activeCategory} » pour "${searchQuery}".`,
                  `В категории «${activeCategory}» ничего не найдено по запросу «${searchQuery}».`,
                  `«${activeCategory}» բաժնում արդյունք չկա «${searchQuery}» հարցման համար։`,
                  `«${activeCategory}» კატეგორიაში ვერაფერი მოიძებნა: «${searchQuery}».`
                )}
              </p>
              {otherCategoryMatches.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <span className="text-[11px] text-[var(--muted-foreground)]">
                    {L('Disponible dans :', 'Найдено в категориях:', 'Առկա է՝', 'ნაპოვნია:')}
                  </span>
                  {otherCategoryMatches.map((entry) => (
                    <button
                      key={entry.category}
                      type="button"
                      onClick={() => setActiveCategory(entry.category)}
                      className="px-2.5 py-1 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--card)] hover:border-[var(--primary)] text-xs font-semibold text-[var(--foreground)] transition cursor-pointer"
                    >
                      {entry.category} ({entry.items.length})
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--border)] bg-[var(--card)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-[var(--muted-foreground)] tabular-nums">
            {draftSelected.length === 0
              ? L(
                  'Aucun équipement sélectionné',
                  'Опции не выбраны',
                  'Ընտրանքներ ընտրված չեն',
                  'ოფციები არჩეული არ არის'
                )
              : L(
                  `${draftSelected.length} équipement${draftSelected.length > 1 ? 's' : ''} sélectionné${draftSelected.length > 1 ? 's' : ''}`,
                  `Выбрано опций: ${draftSelected.length}`,
                  `Ընտրված է ${draftSelected.length} ընտրանք`,
                  `არჩეულია ${draftSelected.length} ოფცია`
                )}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid={`${testIdPrefix}-cancel-btn`}
              onClick={onClose}
              className="h-9 px-4 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--secondary-foreground)] hover:text-[var(--foreground)] transition cursor-pointer"
            >
              {L('Annuler', 'Отмена', 'Չեղարկել', 'გაუქმება')}
            </button>
            <button
              type="button"
              data-testid={`${testIdPrefix}-confirm-btn`}
              onClick={() => {
                onConfirm(sanitizeStringList(draftSelected));
                onClose();
              }}
              className="h-9 px-4 rounded-[var(--ag-button-radius)] bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-95 text-xs font-bold inline-flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Valider</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
