import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  CheckSquare,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import {
  areEquipmentListsEqual,
  applyEquipmentTemplate,
  clearEquipmentCategory,
  CustomEquipmentOption,
  EQUIPMENT_CATEGORY_KEYS,
  EquipmentCategoryKey,
  EquipmentTemplate,
  filterEquipmentByCategoryAndSearch,
  filterEquipmentSubgroupsByCategoryAndSearch,
  getCategoryAllItems,
  getEquipmentCountByCategory,
  normalizeSearchKey,
  sanitizeStringList,
  selectAllEquipmentInCategory,
  toggleEquipmentItem,
} from '../utils/vehicleEquipmentCatalog';
import {
  addCustomEquipmentInSettings,
  createEquipmentTemplateInSettings,
  deleteEquipmentTemplateInSettings,
  readEquipmentSettingsSnapshot,
  removeCustomEquipmentInSettings,
  renameEquipmentTemplateInSettings,
  resolveEquipmentSettingsScope,
  restoreDefaultEquipmentTemplatesInSettings,
  updateEquipmentTemplateItemsInSettings,
} from '../services/equipmentTemplatesService';
import { fetchGarageSettingsFromCloud } from '../services/garageService';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

interface EquipmentSelectorModalProps {
  isOpen: boolean;
  selected: readonly string[];
  onConfirm: (nextSelected: string[]) => void;
  onClose: () => void;
  testIdPrefix?: string;
  userId?: string;
  garageId?: string;
}

export const EquipmentSelectorModal: React.FC<EquipmentSelectorModalProps> = ({
  isOpen,
  selected,
  onConfirm,
  onClose,
  testIdPrefix = 'equipment-modal',
  userId,
  garageId,
}) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });

  const [activeCategory, setActiveCategory] = useState<EquipmentCategoryKey>('Extérieur');
  const [searchQuery, setSearchQuery] = useState('');
  const [draftSelected, setDraftSelected] = useState<string[]>(() => sanitizeStringList(selected));

  useBodyScrollLock(isOpen);

  // Persisted templates & custom options state
  const [templates, setTemplates] = useState<EquipmentTemplate[]>(() =>
    readEquipmentSettingsSnapshot(lang, userId, garageId).templates
  );
  const [customEquipments, setCustomEquipments] = useState<CustomEquipmentOption[]>(() =>
    readEquipmentSettingsSnapshot(lang, userId, garageId).customEquipments
  );
  const [hasDeletedDefaults, setHasDeletedDefaults] = useState<boolean>(() =>
    readEquipmentSettingsSnapshot(lang, userId, garageId).hasDeletedDefaults
  );
  const [canManageTemplates, setCanManageTemplates] = useState<boolean>(() =>
    readEquipmentSettingsSnapshot(lang, userId, garageId).canManageTemplates
  );

  // Template UI states
  const [activeTemplateId, setActiveTemplateId] = useState<string | null>(null);
  const [isCreatingTemplate, setIsCreatingTemplate] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [renamingTemplateId, setRenamingTemplateId] = useState<string | null>(null);
  const [renameTemplateValue, setRenameTemplateValue] = useState('');
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [templateFeedback, setTemplateFeedback] = useState<string | null>(null);

  // Custom option UI states
  const [isAddingCustomOption, setIsAddingCustomOption] = useState(false);
  const [customOptionLabel, setCustomOptionLabel] = useState('');
  const [customOptionCategory, setCustomOptionCategory] =
    useState<EquipmentCategoryKey>('Extérieur');
  const [customOptionError, setCustomOptionError] = useState<string | null>(null);

  const reloadEquipmentSettings = useCallback(() => {
    const snap = readEquipmentSettingsSnapshot(lang, userId, garageId);
    setTemplates(snap.templates);
    setCustomEquipments(snap.customEquipments);
    setHasDeletedDefaults(snap.hasDeletedDefaults);
    setCanManageTemplates(snap.canManageTemplates);
  }, [lang, userId, garageId]);

  useEffect(() => {
    if (!isOpen) return;
    setDraftSelected(sanitizeStringList(selected));
    setSearchQuery('');
    setActiveCategory('Extérieur');
    setCustomOptionCategory('Extérieur');
    setActiveTemplateId(null);
    setIsCreatingTemplate(false);
    setNewTemplateName('');
    setRenamingTemplateId(null);
    setRenameTemplateValue('');
    setTemplateError(null);
    setTemplateFeedback(null);
    setIsAddingCustomOption(false);
    setCustomOptionLabel('');
    setCustomOptionError(null);
    reloadEquipmentSettings();

    const scope = resolveEquipmentSettingsScope(userId, garageId);
    if (scope.ownerUid) {
      fetchGarageSettingsFromCloud(scope.ownerUid, scope.garageId)
        .then(() => reloadEquipmentSettings())
        .catch(() => {});
    }
  }, [isOpen, selected, userId, garageId, reloadEquipmentSettings]);

  useEffect(() => {
    if (!isOpen) return;
    const handleSettingsUpdated = () => reloadEquipmentSettings();
    window.addEventListener('autogarage_settings_updated', handleSettingsUpdated);
    return () =>
      window.removeEventListener('autogarage_settings_updated', handleSettingsUpdated);
  }, [isOpen, reloadEquipmentSettings]);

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
    () => getEquipmentCountByCategory(draftSelected, customEquipments),
    [draftSelected, customEquipments]
  );

  const visibleSubgroups = useMemo(
    () =>
      filterEquipmentSubgroupsByCategoryAndSearch(
        activeCategory,
        searchQuery,
        customEquipments,
        lang
      ),
    [activeCategory, searchQuery, customEquipments, lang]
  );

  const visibleOptionsFlat = useMemo(
    () => visibleSubgroups.flatMap((group) => group.items),
    [visibleSubgroups]
  );

  const otherCategoryMatches = useMemo(() => {
    if (!searchQuery.trim()) return [];
    return EQUIPMENT_CATEGORY_KEYS.filter((cat) => cat !== activeCategory)
      .map((cat) => ({
        category: cat,
        items: filterEquipmentByCategoryAndSearch(cat, searchQuery, customEquipments),
      }))
      .filter((entry) => entry.items.length > 0);
  }, [activeCategory, searchQuery, customEquipments]);

  const selectedSet = useMemo(
    () => new Set(draftSelected.map((s) => normalizeSearchKey(s))),
    [draftSelected]
  );

  const customLabelSet = useMemo(
    () => new Set(customEquipments.map((c) => normalizeSearchKey(c.label))),
    [customEquipments]
  );

  if (!isOpen) return null;

  const activeCategoryAllItems = getCategoryAllItems(activeCategory, customEquipments);
  const activeCategoryCount = countsByCategory[activeCategory] || 0;
  const activeCategoryTotal = activeCategoryAllItems.length;

  const flashTemplateFeedback = (message: string) => {
    setTemplateFeedback(message);
    window.setTimeout(() => {
      setTemplateFeedback((prev) => (prev === message ? null : prev));
    }, 2400);
  };

  const handleApplyTemplate = (tpl: EquipmentTemplate) => {
    setDraftSelected(applyEquipmentTemplate(tpl));
    setActiveTemplateId(tpl.id);
    setTemplateError(null);
    flashTemplateFeedback(
      L(
        `Modèle « ${tpl.name} » appliqué`,
        `Применён шаблон «${tpl.name}»`,
        `«${tpl.name}» ձևանմուշը կիրառվեց`,
        `შაბლონი «${tpl.name}» გამოყენებულია`
      )
    );
  };

  const handleCreateTemplate = async () => {
    setTemplateError(null);
    const res = await createEquipmentTemplateInSettings(
      newTemplateName,
      draftSelected,
      lang,
      userId,
      garageId
    );
    if (!res.ok) {
      if (res.error === 'empty_items') {
        setTemplateError(
          L(
            'Sélectionnez au moins un équipement avant de créer un modèle.',
            'Выберите хотя бы одну опцию перед сохранением шаблона.',
            'Ձևանմուշ ստեղծելու համար ընտրեք առնվազն մեկ ընտրանք։',
            'შაბლონის შესაქმნელად აირჩიეთ მინიმუმ ერთი ოფცია.'
          )
        );
      } else if (res.error === 'duplicate_name') {
        setTemplateError(
          L(
            'Un modèle portant ce nom existe déjà.',
            'Шаблон с таким названием уже существует.',
            'Այս անվամբ ձևանմուշ արդեն գոյություն ունի։',
            'ამ სახელწოდებით შაბლონი უკვე არსებობს.'
          )
        );
      } else {
        setTemplateError(
          L(
            'Saisissez un nom de modèle.',
            'Введите название шаблона.',
            'Մուտքագրեք ձևանմուշի անունը։',
            'შეიყვანეთ შაბლონის სახელი.'
          )
        );
      }
      return;
    }

    reloadEquipmentSettings();
    setActiveTemplateId(res.template.id);
    setIsCreatingTemplate(false);
    setNewTemplateName('');
    flashTemplateFeedback(
      L(
        `Modèle « ${res.template.name} » enregistré`,
        `Шаблон «${res.template.name}» сохранён`,
        `«${res.template.name}» ձևանմուշը պահպանվեց`,
        `შაბლონი «${res.template.name}» შენახულია`
      )
    );
  };

  const handleRenameTemplate = async (templateId: string) => {
    setTemplateError(null);
    const res = await renameEquipmentTemplateInSettings(
      templateId,
      renameTemplateValue,
      lang,
      userId,
      garageId
    );
    if (!res.ok) {
      setTemplateError(
        res.error === 'duplicate_name'
          ? L(
              'Un modèle portant ce nom existe déjà.',
              'Шаблон с таким названием уже существует.',
              'Այս անվամբ ձևանմուշ արդեն գոյություն ունի։',
              'ამ სახელწოდებით შაბლონი უკვე არსებობს.'
            )
          : L(
              'Saisissez un nom valide.',
              'Введите корректное название.',
              'Մուտքագրեք վավեր անուն։',
              'შეიყვანეთ სწორი სახელი.'
            )
      );
      return;
    }
    reloadEquipmentSettings();
    setRenamingTemplateId(null);
    setRenameTemplateValue('');
  };

  const handleUpdateTemplateItems = async (tpl: EquipmentTemplate) => {
    setTemplateError(null);
    const res = await updateEquipmentTemplateItemsInSettings(
      tpl.id,
      draftSelected,
      lang,
      userId,
      garageId
    );
    if (!res.ok) {
      setTemplateError(
        L(
          'Sélectionnez au moins un équipement pour mettre à jour le modèle.',
          'Выберите хотя бы одну опцию для обновления шаблона.',
          'Ձևանմուշը թարմացնելու համար ընտրեք առնվազն մեկ ընտրանք։',
          'შაბლონის განახლებისთვის აირჩიეთ მინიმუმ ერთი ოფცია.'
        )
      );
      return;
    }
    reloadEquipmentSettings();
    flashTemplateFeedback(
      L(
        `Modèle « ${tpl.name} » mis à jour`,
        `Шаблон «${tpl.name}» обновлён`,
        `«${tpl.name}» ձևանմուշը թարմացվեց`,
        `შაბლონი «${tpl.name}» განახლდა`
      )
    );
  };

  const handleDeleteTemplate = async (tpl: EquipmentTemplate) => {
    setTemplateError(null);
    await deleteEquipmentTemplateInSettings(tpl.id, lang, userId, garageId);
    if (activeTemplateId === tpl.id) setActiveTemplateId(null);
    if (renamingTemplateId === tpl.id) {
      setRenamingTemplateId(null);
      setRenameTemplateValue('');
    }
    reloadEquipmentSettings();
  };

  const handleRestoreDefaultTemplates = async () => {
    setTemplateError(null);
    await restoreDefaultEquipmentTemplatesInSettings(lang, userId, garageId);
    reloadEquipmentSettings();
  };

  const handleAddCustomOption = async (prefillLabel?: string) => {
    setCustomOptionError(null);
    const targetLabel = prefillLabel !== undefined ? prefillLabel : customOptionLabel;
    const targetCategory = prefillLabel !== undefined ? activeCategory : customOptionCategory;
    const res = await addCustomEquipmentInSettings(
      targetLabel,
      targetCategory,
      lang,
      userId,
      garageId
    );
    if (!res.ok) {
      setCustomOptionError(
        res.error === 'duplicate_label'
          ? L(
              'Cette option existe déjà dans le catalogue.',
              'Такая опция уже есть в списке.',
              'Այս ընտրանքն արդեն առկա է ցանկում։',
              'ეს ოფცია უკვე არსებობს სიაში.'
            )
          : L(
              "Saisissez le nom de l'option.",
              'Введите название новой опции.',
              'Մուտքագրեք նոր ընտրանքի անվանումը։',
              'შეიყვანეთ ახალი ოფციის სახელი.'
            )
      );
      return;
    }

    reloadEquipmentSettings();
    setDraftSelected((prev) => sanitizeStringList([...prev, res.item.label], 150, 80));
    setActiveCategory(targetCategory);
    setCustomOptionLabel('');
    if (prefillLabel !== undefined) {
      setSearchQuery('');
    }
  };

  const handleRemoveCustomOption = async (optionLabel: string) => {
    await removeCustomEquipmentInSettings(optionLabel, lang, userId, garageId);
    setDraftSelected((prev) =>
      prev.filter((item) => normalizeSearchKey(item) !== normalizeSearchKey(optionLabel))
    );
    reloadEquipmentSettings();
  };

  const allVisibleSelected =
    visibleOptionsFlat.length > 0 &&
    visibleOptionsFlat.every((opt) => selectedSet.has(normalizeSearchKey(opt)));

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-5 bg-black/65 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) e.stopPropagation();
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${testIdPrefix}-title`}
        data-testid={`${testIdPrefix}-dialog`}
        className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-[var(--ag-modal-bg)] border border-[var(--border)] rounded-[var(--ag-card-radius)] shadow-2xl overflow-hidden text-[var(--foreground)]"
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
                  'Appliquez un modèle ou sélectionnez les équipements par catégorie et sous-groupe',
                  'Примените шаблон комплектации или отметьте опции по категориям и подгруппам',
                  'Կիրառեք ձևանմուշ կամ ընտրեք ընտրանքները ըստ կատեգորիաների և ենթախմբերի',
                  'გამოიყენეთ შაბლონი ან მონიშნეთ ოფციები კატეგორიებისა და ქვეჯგუფების მიხედვით'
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

        {/* Search + Quick Actions + Category Tabs */}
        <div className="px-5 pt-3.5 pb-3 border-b border-[var(--border)] bg-[var(--card)]/60 space-y-2.5 shrink-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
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
                  'Быстрый поиск по названию опции (напр. LED, CarPlay, ABS...)',
                  'Արագ որոնում անվամբ (օր.՝ LED, CarPlay, ABS...)',
                  'სწრაფი ძიება სახელით (მაგ. LED, CarPlay, ABS...)'
                )}
                className="w-full h-9 pl-9 pr-9 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-sm text-[var(--foreground)] placeholder-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)] transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label={L(
                    'Effacer la recherche',
                    'Очистить поиск',
                    'Մաքրել որոնումը',
                    'ძიების გასუფთავება'
                  )}
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] hover:text-[var(--foreground)] p-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid={`${testIdPrefix}-select-category-btn`}
                disabled={visibleOptionsFlat.length === 0 || allVisibleSelected}
                onClick={() =>
                  setDraftSelected((prev) =>
                    selectAllEquipmentInCategory(
                      prev,
                      activeCategory,
                      customEquipments,
                      searchQuery.trim() ? visibleOptionsFlat : undefined
                    )
                  )
                }
                className="h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--background)] hover:border-[var(--primary)]/50 hover:text-[var(--primary)] text-xs font-semibold text-[var(--secondary-foreground)] inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <CheckSquare className="w-3.5 h-3.5" />
                <span>
                  {searchQuery.trim()
                    ? L('Tout cocher', 'Выбрать найденные', 'Ընտրել գտնվածները', 'მონიშვნა')
                    : L('Tout cocher', 'Выбрать все', 'Ընտրել բոլորը', 'ყველას არჩევა')}
                </span>
              </button>

              <button
                type="button"
                data-testid={`${testIdPrefix}-clear-category-btn`}
                disabled={activeCategoryCount === 0}
                onClick={() =>
                  setDraftSelected((prev) =>
                    clearEquipmentCategory(prev, activeCategory, customEquipments)
                  )
                }
                className="h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--ag-expense-color)]/10 hover:border-[var(--ag-expense-color)]/40 hover:text-[var(--ag-expense-color)] text-xs font-semibold text-[var(--secondary-foreground)] inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{L('Effacer catégorie', 'Очистить', 'Մաքրել', 'გასუფთავება')}</span>
              </button>
            </div>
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
                  onClick={() => {
                    setActiveCategory(category);
                    setCustomOptionCategory(category);
                  }}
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

        {/* Scrollable Body: Templates Block + Subgrouped Options + Custom Option Adder */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Equipment Templates Section */}
          <section
            data-testid={`${testIdPrefix}-templates-section`}
            className="rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)]/70 p-3.5 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Layers className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                <h4 className="text-xs font-bold text-[var(--foreground)]">
                  {L(
                    'Modèles de configuration',
                    'Шаблоны комплектаций',
                    'Համալրման ձևանմուշներ',
                    'კომპლექტაციის შაბლոնები'
                  )}
                </h4>
                {templateFeedback && (
                  <span className="text-[11px] font-semibold text-[var(--primary)]">
                    · {templateFeedback}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {canManageTemplates && hasDeletedDefaults && (
                  <button
                    type="button"
                    data-testid={`${testIdPrefix}-restore-templates-btn`}
                    onClick={handleRestoreDefaultTemplates}
                    className="h-7 px-2.5 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--surface-muted)] text-[11px] font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] inline-flex items-center gap-1 transition cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>
                      {L('Restaurer par défaut', 'Восстановить стандартные', 'Վերականգնել', 'აღდგენა')}
                    </span>
                  </button>
                )}

                {canManageTemplates && !isCreatingTemplate && (
                  <button
                    type="button"
                    data-testid={`${testIdPrefix}-create-template-btn`}
                    onClick={() => {
                      setIsCreatingTemplate(true);
                      setRenamingTemplateId(null);
                      setTemplateError(null);
                    }}
                    className="h-7 px-2.5 rounded-[var(--ag-button-radius)] border border-[var(--primary)]/40 bg-[var(--primary)]/10 hover:bg-[var(--primary)]/18 text-[11px] font-bold text-[var(--primary)] inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>
                      {L(
                        'Créer un modèle',
                        'Сохранить как шаблон',
                        'Պահպանել որպես ձևանմուշ',
                        'შაბლონად შენახვა'
                      )}
                    </span>
                  </button>
                )}
              </div>
            </div>

            {templates.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {templates.map((tpl) => {
                  const isActive = activeTemplateId === tpl.id;
                  const isExactMatch = areEquipmentListsEqual(draftSelected, tpl.items);
                  const isRenamingThis = renamingTemplateId === tpl.id;

                  if (isRenamingThis) {
                    return (
                      <div
                        key={tpl.id}
                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[var(--ag-button-radius)] border border-[var(--primary)] bg-[var(--background)]"
                      >
                        <input
                          type="text"
                          data-testid={`${testIdPrefix}-rename-template-input-${tpl.id}`}
                          aria-label={L(
                            `Nouveau nom pour ${tpl.name}`,
                            `Новое название для ${tpl.name}`,
                            `Նոր անուն՝ ${tpl.name}`,
                            `ახალი სახელი ${tpl.name}`
                          )}
                          value={renameTemplateValue}
                          onChange={(e) => setRenameTemplateValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleRenameTemplate(tpl.id);
                            } else if (e.key === 'Escape') {
                              setRenamingTemplateId(null);
                              setRenameTemplateValue('');
                            }
                          }}
                          autoFocus
                          className="h-6 w-36 px-2 rounded bg-[var(--card)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                        />
                        <button
                          type="button"
                          data-testid={`${testIdPrefix}-rename-template-save-${tpl.id}`}
                          aria-label={L('Enregistrer le nom', 'Сохранить название', 'Պահպանել', 'შენახვა')}
                          onClick={() => handleRenameTemplate(tpl.id)}
                          className="h-6 px-2 rounded bg-[var(--primary)] text-[var(--primary-foreground)] text-[11px] font-bold cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={L('Annuler', 'Отмена', 'Չեղարկել', 'გაუქმება')}
                          onClick={() => {
                            setRenamingTemplateId(null);
                            setRenameTemplateValue('');
                          }}
                          className="h-6 px-1.5 rounded border border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={tpl.id}
                      className={`inline-flex items-center rounded-[var(--ag-button-radius)] border transition ${
                        isActive || isExactMatch
                          ? 'bg-[var(--primary)]/12 border-[var(--primary)] text-[var(--foreground)]'
                          : 'bg-[var(--background)] border-[var(--border)] text-[var(--secondary-foreground)] hover:border-[var(--primary)]/50'
                      }`}
                    >
                      <button
                        type="button"
                        data-testid={`${testIdPrefix}-template-${tpl.id}`}
                        onClick={() => handleApplyTemplate(tpl)}
                        className="h-8 px-2.5 inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer"
                      >
                        <span>{tpl.name}</span>
                        <span className="px-1.5 py-0.2 rounded bg-[var(--surface-muted)] text-[var(--muted-foreground)] text-[10px] font-bold tabular-nums">
                          {tpl.items.length}
                        </span>
                      </button>

                      {canManageTemplates && (
                        <div className="flex items-center pr-1 gap-0.5 border-l border-[var(--border)]/70 pl-1">
                          {isActive && !isExactMatch && draftSelected.length > 0 && (
                            <button
                              type="button"
                              data-testid={`${testIdPrefix}-update-template-${tpl.id}`}
                              title={L(
                                'Mettre à jour avec la sélection actuelle',
                                'Обновить состав шаблона текущими опциями',
                                'Թարմացնել ընթացիկ ընտրանքներով',
                                'მიმდინარე ოფციებით განახლება'
                              )}
                              aria-label={L(
                                `Mettre à jour ${tpl.name}`,
                                `Обновить шаблон ${tpl.name}`,
                                `Թարմացնել ${tpl.name}`,
                                `განახლება ${tpl.name}`
                              )}
                              onClick={() => handleUpdateTemplateItems(tpl)}
                              className="w-6 h-6 rounded inline-flex items-center justify-center text-[var(--primary)] hover:bg-[var(--primary)]/15 transition cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" />
                            </button>
                          )}

                          <button
                            type="button"
                            data-testid={`${testIdPrefix}-rename-template-${tpl.id}`}
                            title={L('Renommer', 'Переименовать', 'Վերանվանել', 'სახელის შეცვლა')}
                            aria-label={L(
                              `Renommer ${tpl.name}`,
                              `Переименовать шаблон ${tpl.name}`,
                              `Վերանվանել ${tpl.name}`,
                              `გადარქმევა ${tpl.name}`
                            )}
                            onClick={() => {
                              setRenamingTemplateId(tpl.id);
                              setRenameTemplateValue(tpl.name);
                              setIsCreatingTemplate(false);
                              setTemplateError(null);
                            }}
                            className="w-6 h-6 rounded inline-flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>

                          <button
                            type="button"
                            data-testid={`${testIdPrefix}-delete-template-${tpl.id}`}
                            title={L('Supprimer', 'Удалить', 'Հեռացնել', 'წაშლა')}
                            aria-label={L(
                              `Supprimer ${tpl.name}`,
                              `Удалить шаблон ${tpl.name}`,
                              `Հեռացնել ${tpl.name}`,
                              `წაშლა ${tpl.name}`
                            )}
                            onClick={() => handleDeleteTemplate(tpl)}
                            className="w-6 h-6 rounded inline-flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 transition cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-[11px] text-[var(--muted-foreground)]">
                {L(
                  'Aucun modèle enregistré. Sélectionnez des options puis cliquez sur « Créer un modèle ».',
                  'Нет сохранённых шаблонов. Отметьте нужные опции и нажмите «Сохранить как шаблон».',
                  'Պահպանված ձևանմուշներ չկան։ Ընտրեք ընտրանքները և սեղմեք «Պահպանել որպես ձևանմուշ»։',
                  'შენახული შაბლոնები არ არის. აირჩიეთ ოფციები და დააჭირეთ «შაბლონად შენახვა».'
                )}
              </p>
            )}

            {/* Inline Create Template Form */}
            {canManageTemplates && isCreatingTemplate && (
              <div className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  data-testid={`${testIdPrefix}-new-template-input`}
                  aria-label={L(
                    'Nom du nouveau modèle',
                    'Название нового шаблона',
                    'Նոր ձևանմուշի անվանում',
                    'ახალი შაბლონის სახელი'
                  )}
                  value={newTemplateName}
                  onChange={(e) => {
                    setNewTemplateName(e.target.value);
                    if (templateError) setTemplateError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleCreateTemplate();
                    } else if (e.key === 'Escape') {
                      setIsCreatingTemplate(false);
                      setNewTemplateName('');
                      setTemplateError(null);
                    }
                  }}
                  placeholder={L(
                    'Nom du modèle (ex. Pack GT Line, SUV Premium...)',
                    'Название шаблона (напр. Городская, Бизнес, S-Line...)',
                    'Ձևանմուշի անվանումը...',
                    'შაბლონის სახელი...'
                  )}
                  autoFocus
                  className="flex-1 min-w-[200px] h-8 px-3 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                />
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-save-template-btn`}
                  onClick={handleCreateTemplate}
                  className="h-8 px-3 rounded-[var(--ag-button-radius)] bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {L('Enregistrer', 'Сохранить', 'Պահպանել', 'შენახვა')} ({draftSelected.length})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsCreatingTemplate(false);
                    setNewTemplateName('');
                    setTemplateError(null);
                  }}
                  className="h-8 px-2.5 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--background)] text-xs font-semibold text-[var(--secondary-foreground)] hover:text-[var(--foreground)] cursor-pointer"
                >
                  {L('Annuler', 'Отмена', 'Չեղարկել', 'გაუქმება')}
                </button>
              </div>
            )}

            {templateError && (
              <p className="text-[11px] font-semibold text-[var(--ag-expense-color)]">
                {templateError}
              </p>
            )}
          </section>

          {/* Active Category Summary + Quick Add Custom Option Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted-foreground)]">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[var(--foreground)]">{activeCategory}</span>
              <span className="tabular-nums">
                ({activeCategoryCount} / {activeCategoryTotal}{' '}
                {L('sélectionné(s)', 'выбрано', 'ընտրված', 'არჩეული')})
              </span>
            </div>

            {canManageTemplates && (
              <button
                type="button"
                data-testid={`${testIdPrefix}-toggle-custom-option-btn`}
                onClick={() => {
                  setIsAddingCustomOption((prev) => !prev);
                  setCustomOptionCategory(activeCategory);
                  setCustomOptionError(null);
                }}
                className="h-7 px-2.5 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--background)] hover:border-[var(--primary)]/50 hover:text-[var(--primary)] text-[11px] font-semibold text-[var(--secondary-foreground)] inline-flex items-center gap-1 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {L(
                    'Ajouter une option',
                    'Добавить свою опцию',
                    'Ավելացնել ընտրանք',
                    'ოფციის დამატება'
                  )}
                </span>
              </button>
            )}
          </div>

          {/* Inline Add Custom Option Bar */}
          {canManageTemplates && isAddingCustomOption && (
            <div
              data-testid={`${testIdPrefix}-custom-option-form`}
              className="rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)]/70 p-3 space-y-2"
            >
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  data-testid={`${testIdPrefix}-custom-option-input`}
                  aria-label={L(
                    'Nom de la nouvelle option',
                    'Название новой опции',
                    'Նոր ընտրանքի անվանում',
                    'ახალი ოფციის სახელი'
                  )}
                  value={customOptionLabel}
                  onChange={(e) => {
                    setCustomOptionLabel(e.target.value);
                    if (customOptionError) setCustomOptionError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCustomOption();
                    }
                  }}
                  placeholder={L(
                    'Ex. Pare-brise acoustique, Suspension sport...',
                    'Введите название опции (напр. Подогрев лобового стекла)...',
                    'Մուտքագրեք ընտրանքի անվանումը...',
                    'შეიყვანეთ ოფციის სახელი...'
                  )}
                  autoFocus
                  className="flex-1 min-w-[200px] h-8 px-3 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                />

                <select
                  data-testid={`${testIdPrefix}-custom-option-category`}
                  aria-label={L('Catégorie', 'Категория', 'Կատեգորիա', 'კատեგორია')}
                  value={customOptionCategory}
                  onChange={(e) =>
                    setCustomOptionCategory(e.target.value as EquipmentCategoryKey)
                  }
                  className="h-8 px-2.5 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)] cursor-pointer"
                >
                  {EQUIPMENT_CATEGORY_KEYS.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  data-testid={`${testIdPrefix}-custom-option-submit`}
                  onClick={() => handleAddCustomOption()}
                  className="h-8 px-3 rounded-[var(--ag-button-radius)] bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{L('Ajouter', 'Добавить', 'Ավելացնել', 'დამატება')}</span>
                </button>
              </div>
              {customOptionError && (
                <p className="text-[11px] font-semibold text-[var(--ag-expense-color)]">
                  {customOptionError}
                </p>
              )}
            </div>
          )}

          {/* Cross-category search hint when searching */}
          {searchQuery.trim() && visibleSubgroups.length > 0 && otherCategoryMatches.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
              <span>{L('Aussi dans :', 'Также найдено в:', 'Նաև կա՝', 'ასევე ნაპოვნია:')}</span>
              {otherCategoryMatches.map((entry) => (
                <button
                  key={entry.category}
                  type="button"
                  onClick={() => {
                    setActiveCategory(entry.category);
                    setCustomOptionCategory(entry.category);
                  }}
                  className="px-2 py-0.5 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--background)] hover:border-[var(--primary)] text-[11px] font-semibold text-[var(--foreground)] transition cursor-pointer"
                >
                  {entry.category} ({entry.items.length})
                </button>
              ))}
            </div>
          )}

          {/* Subgrouped Options Grid */}
          {visibleSubgroups.length > 0 ? (
            <div data-testid={`${testIdPrefix}-grid`} className="space-y-5">
              {visibleSubgroups.map((subgroup) => (
                <div
                  key={subgroup.id}
                  data-testid={`${testIdPrefix}-subgroup-${subgroup.id}`}
                  className="space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--border)]">
                    <h5 className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                      {subgroup.label}
                    </h5>
                    <span className="text-[11px] font-semibold text-[var(--muted-foreground)] tabular-nums">
                      {subgroup.items.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {subgroup.items.map((option) => {
                      const normKey = normalizeSearchKey(option);
                      const isChecked = selectedSet.has(normKey);
                      const isCustomOption = Boolean(subgroup.isCustom && customLabelSet.has(normKey));
                      return (
                        <div
                          key={option}
                          className={`flex items-center justify-between gap-1.5 px-3 py-2 rounded-[var(--ag-button-radius)] border text-xs font-medium transition ${
                            isChecked
                              ? 'bg-[var(--primary)]/12 border-[var(--primary)] text-[var(--foreground)]'
                              : 'bg-[var(--background)] border-[var(--border)] text-[var(--secondary-foreground)] hover:border-[var(--primary)]/50 hover:text-[var(--foreground)]'
                          }`}
                        >
                          <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer select-none">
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

                          {isCustomOption && canManageTemplates && (
                            <button
                              type="button"
                              aria-label={L(
                                `Supprimer l'option ${option}`,
                                `Удалить опцию ${option}`,
                                `Հեռացնել ${option}`,
                                `წაშლა ${option}`
                              )}
                              onClick={() => handleRemoveCustomOption(option)}
                              className="p-1 rounded text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 transition cursor-pointer shrink-0"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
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
                      onClick={() => {
                        setActiveCategory(entry.category);
                        setCustomOptionCategory(entry.category);
                      }}
                      className="px-2.5 py-1 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--card)] hover:border-[var(--primary)] text-xs font-semibold text-[var(--foreground)] transition cursor-pointer"
                    >
                      {entry.category} ({entry.items.length})
                    </button>
                  ))}
                </div>
              )}

              {canManageTemplates && searchQuery.trim() && (
                <div className="pt-1">
                  <button
                    type="button"
                    data-testid={`${testIdPrefix}-quick-add-from-search-btn`}
                    onClick={() => handleAddCustomOption(searchQuery)}
                    className="h-8 px-3 rounded-[var(--ag-button-radius)] border border-[var(--primary)]/40 bg-[var(--primary)]/10 hover:bg-[var(--primary)]/18 text-xs font-bold text-[var(--primary)] inline-flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {L(
                        `Ajouter « ${searchQuery.trim()} » dans ${activeCategory}`,
                        `Добавить «${searchQuery.trim()}» в ${activeCategory}`,
                        `Ավելացնել «${searchQuery.trim()}»՝ ${activeCategory}`,
                        `დამატება «${searchQuery.trim()}» (${activeCategory})`
                      )}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--border)] bg-[var(--card)] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 flex-wrap">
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

            {draftSelected.length > 0 && (
              <button
                type="button"
                data-testid={`${testIdPrefix}-clear-all-btn`}
                onClick={() => {
                  setDraftSelected([]);
                  setActiveTemplateId(null);
                }}
                className="text-[11px] font-semibold text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] transition cursor-pointer"
              >
                {L('Tout désélectionner', 'Сбросить все', 'Չեղարկել բոլորը', 'ყველას გაუქმება')}
              </button>
            )}
          </div>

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
