import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Check,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import { ThemedSelect } from './ThemedSelect';
import { LocaleDateInput } from './LocaleDateInput';
import { EquipmentSelectorModal } from './EquipmentSelectorModal';
import {
  normalizeSearchKey,
  sanitizeStringList,
  toggleEquipmentItem,
  VEHICLE_CONDITION_OPTIONS,
  VEHICLE_PAINT_TYPE_OPTIONS,
  VEHICLE_SEAT_MATERIAL_OPTIONS,
} from '../utils/vehicleEquipmentCatalog';
import {
  CompletedRepairTemplate,
  isCompletedRepairSelected,
  parseCompletedRepairEntry,
  removeCompletedRepairEntry,
  sanitizeCompletedRepairsList,
  toggleCompletedRepairTemplate,
  updateCompletedRepairDate,
  upsertCompletedRepairEntry,
} from '../utils/completedRepairsUtils';
import {
  createRepairTemplateInSettings,
  deleteRepairTemplateInSettings,
  readRepairTemplatesSnapshot,
  renameRepairTemplateInSettings,
  restoreDefaultRepairTemplatesInSettings,
} from '../services/repairTemplatesService';

interface VehicleSpecsAndRepairsFieldsProps {
  vehicleCondition: string;
  onVehicleConditionChange: (value: string) => void;
  exteriorColor: string;
  onExteriorColorChange: (value: string) => void;
  paintType: string;
  onPaintTypeChange: (value: string) => void;
  interiorColor: string;
  onInteriorColorChange: (value: string) => void;
  seatMaterial: string;
  onSeatMaterialChange: (value: string) => void;
  completedRepairs: string[];
  onCompletedRepairsChange: (next: string[]) => void;
  equipments: string[];
  onEquipmentsChange: (next: string[]) => void;
  compact?: boolean;
  testIdPrefix?: string;
}

export const VehicleSpecsAndRepairsFields: React.FC<VehicleSpecsAndRepairsFieldsProps> = ({
  vehicleCondition,
  onVehicleConditionChange,
  exteriorColor,
  onExteriorColorChange,
  paintType,
  onPaintTypeChange,
  interiorColor,
  onInteriorColorChange,
  seatMaterial,
  onSeatMaterialChange,
  completedRepairs,
  onCompletedRepairsChange,
  equipments,
  onEquipmentsChange,
  compact = false,
  testIdPrefix = 'vehicle-specs',
}) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });

  const [isEquipmentModalOpen, setIsEquipmentModalOpen] = useState(false);

  // Repair templates state (persisted via GarageSettings)
  const [repairTemplates, setRepairTemplates] = useState<CompletedRepairTemplate[]>(
    () => readRepairTemplatesSnapshot().templates
  );
  const [hasDeletedDefaults, setHasDeletedDefaults] = useState<boolean>(
    () => readRepairTemplatesSnapshot().hasDeletedDefaults
  );
  const [canManageTemplates, setCanManageTemplates] = useState<boolean>(
    () => readRepairTemplatesSnapshot().canManageTemplates
  );
  const [isManagingTemplates, setIsManagingTemplates] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [templateError, setTemplateError] = useState('');
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [editingTemplateName, setEditingTemplateName] = useState('');

  // Manual one-off repair input + optional date
  const [manualRepairLabel, setManualRepairLabel] = useState('');
  const [manualRepairDate, setManualRepairDate] = useState('');

  // Inline optional date editor for a selected repair entry
  const [editingDateForKey, setEditingDateForKey] = useState<string | null>(null);

  const refreshTemplatesFromStore = () => {
    const snap = readRepairTemplatesSnapshot();
    setRepairTemplates(snap.templates);
    setHasDeletedDefaults(snap.hasDeletedDefaults);
    setCanManageTemplates(snap.canManageTemplates);
  };

  useEffect(() => {
    const handleSettingsUpdated = () => refreshTemplatesFromStore();
    window.addEventListener('autogarage_settings_updated', handleSettingsUpdated);
    return () => window.removeEventListener('autogarage_settings_updated', handleSettingsUpdated);
  }, []);

  const cleanRepairs = sanitizeCompletedRepairsList(completedRepairs, 30, 100);
  const cleanEquipments = sanitizeStringList(equipments, 150, 80);

  const labelClass = 'block text-xs font-semibold text-[var(--secondary-foreground)] mb-1.5';
  const inputClass =
    'w-full h-[42px] px-3.5 py-2 bg-[var(--background)] border border-[var(--border)] rounded-[var(--ag-button-radius)] text-sm text-[var(--foreground)] placeholder-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)] transition';

  const notSpecifiedLabel = L(
    'Non précisé',
    'Не указано',
    'Նշված չէ',
    'მითითებული არ არის'
  );

  const visibleEquipmentTags = cleanEquipments.slice(0, compact ? 8 : 14);
  const hiddenEquipmentCount = Math.max(0, cleanEquipments.length - visibleEquipmentTags.length);

  const handleAddTemplate = async () => {
    setTemplateError('');
    const result = await createRepairTemplateInSettings(newTemplateName);
    if (!result.ok) {
      if (result.error === 'duplicate_name') {
        setTemplateError(
          L(
            'Ce modèle existe déjà',
            'Такой шаблон уже существует',
            'Նման ձևանմուշ արդեն գոյություն ունի',
            'ასეთი შაბლონი უკვე არსებობს'
          )
        );
      } else if (result.error === 'limit_reached') {
        setTemplateError(
          L(
            'Limite de modèles atteinte',
            'Достигнут лимит шаблонов',
            'Ձևանմուշների սահմանաչափը լրացել է',
            'შაბლონების ლიმიტი ამოწურულია'
          )
        );
      } else {
        setTemplateError(
          L(
            'Saisissez un nom de travail',
            'Введите название работы',
            'Մուտքագրեք աշխատանքի անվանումը',
            'შეიყვანეთ სამუშაოს დასახელება'
          )
        );
      }
      return;
    }
    setNewTemplateName('');
    refreshTemplatesFromStore();
  };

  const handleSaveRenameTemplate = async (templateId: string) => {
    setTemplateError('');
    const result = await renameRepairTemplateInSettings(templateId, editingTemplateName);
    if (!result.ok) {
      if (result.error === 'duplicate_name') {
        setTemplateError(
          L(
            'Ce nom de modèle existe déjà',
            'Шаблон с таким названием уже есть',
            'Այս անվամբ ձևանմուշ արդեն կա',
            'ამ სახელით შაბლონი უკვე არსებობს'
          )
        );
      } else {
        setTemplateError(
          L(
            'Le nom ne peut pas être vide',
            'Название не может быть пустым',
            'Անվանումը չի կարող դատարկ լինել',
            'დასახელება ვერ იქნება ცარიელი'
          )
        );
      }
      return;
    }
    setEditingTemplateId(null);
    setEditingTemplateName('');
    refreshTemplatesFromStore();
  };

  const handleDeleteTemplate = async (templateId: string) => {
    setTemplateError('');
    await deleteRepairTemplateInSettings(templateId);
    if (editingTemplateId === templateId) {
      setEditingTemplateId(null);
      setEditingTemplateName('');
    }
    refreshTemplatesFromStore();
  };

  const handleRestoreDefaults = async () => {
    setTemplateError('');
    await restoreDefaultRepairTemplatesInSettings();
    refreshTemplatesFromStore();
  };

  const handleAddManualRepair = () => {
    const trimmed = manualRepairLabel.trim();
    if (!trimmed) return;
    onCompletedRepairsChange(
      upsertCompletedRepairEntry(cleanRepairs, trimmed, manualRepairDate || undefined)
    );
    setManualRepairLabel('');
    setManualRepairDate('');
  };

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      {/* Condition, Exterior & Interior Characteristics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <div>
          <label htmlFor={`${testIdPrefix}-condition`} className={labelClass}>
            {L('État du véhicule', 'Состояние автомобиля', 'Ավտոմեքենայի վիճակ', 'ავტომობილის მდგომარეობა')}
          </label>
          <ThemedSelect
            id={`${testIdPrefix}-condition`}
            testId={`${testIdPrefix}-condition-select`}
            ariaLabel={L(
              'État du véhicule',
              'Состояние автомобиля',
              'Ավտոմեքենայի վիճակ',
              'ავტომობილის მდგომარეობა'
            )}
            value={vehicleCondition}
            onChange={onVehicleConditionChange}
            options={[
              { value: '', label: notSpecifiedLabel },
              ...VEHICLE_CONDITION_OPTIONS.map((opt) => ({ value: opt, label: opt })),
              ...(vehicleCondition &&
              !(VEHICLE_CONDITION_OPTIONS as readonly string[]).includes(vehicleCondition)
                ? [{ value: vehicleCondition, label: vehicleCondition }]
                : []),
            ]}
            triggerClassName={inputClass}
          />
        </div>

        <div>
          <label htmlFor={`${testIdPrefix}-exterior-color`} className={labelClass}>
            {L('Couleur extérieure', 'Цвет кузова', 'Արտաքին գույն', 'გარე ფერი')}
          </label>
          <input
            id={`${testIdPrefix}-exterior-color`}
            data-testid={`${testIdPrefix}-exterior-color-input`}
            type="text"
            value={exteriorColor}
            onChange={(e) => onExteriorColorChange(e.target.value)}
            placeholder={L('ex. Gris Artense, Noir...', 'напр. Серый металлик...', 'օր.՝ Մոխրագույն...', 'მაგ. ნაცრისფერი...')}
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor={`${testIdPrefix}-paint-type`} className={labelClass}>
            {L('Type de peinture', 'Тип краски', 'Ներկի տեսակ', 'საღებავის ტიპი')}
          </label>
          <ThemedSelect
            id={`${testIdPrefix}-paint-type`}
            testId={`${testIdPrefix}-paint-type-select`}
            ariaLabel={L(
              'Type de peinture',
              'Тип краски',
              'Ներկի տեսակ',
              'საღებავის ტიპი'
            )}
            value={paintType}
            onChange={onPaintTypeChange}
            options={[
              { value: '', label: notSpecifiedLabel },
              ...VEHICLE_PAINT_TYPE_OPTIONS.map((opt) => ({ value: opt, label: opt })),
              ...(paintType &&
              !(VEHICLE_PAINT_TYPE_OPTIONS as readonly string[]).includes(paintType)
                ? [{ value: paintType, label: paintType }]
                : []),
            ]}
            triggerClassName={inputClass}
          />
        </div>

        <div>
          <label htmlFor={`${testIdPrefix}-interior-color`} className={labelClass}>
            {L('Couleur intérieure', 'Цвет салона', 'Սրահի գույն', 'სალონის ფერი')}
          </label>
          <input
            id={`${testIdPrefix}-interior-color`}
            data-testid={`${testIdPrefix}-interior-color-input`}
            type="text"
            value={interiorColor}
            onChange={(e) => onInteriorColorChange(e.target.value)}
            placeholder={L('ex. Noir, Anthracite, Beige...', 'напр. Чёрный, Бежевый...', 'օր.՝ Սև, Բեժ...', 'მაგ. შავი, ბეჟი...')}
            className={inputClass}
          />
        </div>

        <div className="sm:col-span-2 xl:col-span-2">
          <label htmlFor={`${testIdPrefix}-seat-material`} className={labelClass}>
            {L('Matière des sièges', 'Материал сидений', 'Նստատեղերի նյութ', 'სავარძლების მასალა')}
          </label>
          <ThemedSelect
            id={`${testIdPrefix}-seat-material`}
            testId={`${testIdPrefix}-seat-material-select`}
            ariaLabel={L(
              'Matière des sièges',
              'Материал сидений',
              'Նստատեղերի նյութ',
              'სავარძლების მასალა'
            )}
            value={seatMaterial}
            onChange={onSeatMaterialChange}
            options={[
              { value: '', label: notSpecifiedLabel },
              ...VEHICLE_SEAT_MATERIAL_OPTIONS.map((opt) => ({ value: opt, label: opt })),
              ...(seatMaterial &&
              !(VEHICLE_SEAT_MATERIAL_OPTIONS as readonly string[]).includes(seatMaterial)
                ? [{ value: seatMaterial, label: seatMaterial }]
                : []),
            ]}
            triggerClassName={inputClass}
          />
        </div>
      </div>

      {/* Réparations effectuées (Templates + Optional Date + Manual One-Off Entry) */}
      <div className="pt-2 border-t border-[var(--border)] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Wrench className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
            <span className="text-xs font-semibold text-[var(--secondary-foreground)]">
              {L(
                'Réparations effectuées',
                'Выполненные ремонты',
                'Կատարված վերանորոգումներ',
                'შესრულებული რემონტები'
              )}
            </span>
            {cleanRepairs.length > 0 && (
              <span
                data-testid={`${testIdPrefix}-repairs-count`}
                className="px-2 py-0.5 rounded-md bg-[var(--primary)]/15 text-[var(--primary)] text-[11px] font-bold tabular-nums"
              >
                {cleanRepairs.length}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManageTemplates && (
              <button
                type="button"
                data-testid={`${testIdPrefix}-repairs-manage-templates-btn`}
                aria-expanded={isManagingTemplates}
                onClick={() => {
                  setTemplateError('');
                  setEditingTemplateId(null);
                  setIsManagingTemplates((prev) => !prev);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ag-button-radius)] border text-[11px] font-semibold transition cursor-pointer ${
                  isManagingTemplates
                    ? 'bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)]'
                    : 'bg-[var(--background)] border-[var(--border)] text-[var(--secondary-foreground)] hover:border-[var(--primary)]/50 hover:text-[var(--foreground)]'
                }`}
              >
                <SlidersHorizontal className="w-3 h-3 shrink-0" />
                <span>
                  {isManagingTemplates
                    ? L('Terminer', 'Готово', 'Պատրաստ է', 'მზადაა')
                    : L('Gérer les modèles', 'Шаблоны', 'Ձևանմուշներ', 'შაბლონები')}
                </span>
              </button>
            )}

            {cleanRepairs.length > 0 && (
              <button
                type="button"
                data-testid={`${testIdPrefix}-repairs-clear`}
                onClick={() => {
                  setEditingDateForKey(null);
                  onCompletedRepairsChange([]);
                }}
                className="text-[11px] font-semibold text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] transition cursor-pointer"
              >
                {L('Tout effacer', 'Очистить', 'Մաքրել բոլորը', 'გასუფთავება')}
              </button>
            )}
          </div>
        </div>

        {/* Template quick-select chips OR inline Template Management view */}
        {!isManagingTemplates ? (
          <div
            data-testid={`${testIdPrefix}-repairs-chips`}
            className="flex flex-wrap gap-1.5"
          >
            {repairTemplates.map((tpl) => {
              const isSelected = isCompletedRepairSelected(cleanRepairs, tpl.name);
              return (
                <button
                  key={tpl.id}
                  type="button"
                  aria-pressed={isSelected}
                  data-testid={`${testIdPrefix}-repair-chip-${tpl.name}`}
                  onClick={() =>
                    onCompletedRepairsChange(toggleCompletedRepairTemplate(cleanRepairs, tpl.name))
                  }
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--ag-button-radius)] border text-xs font-medium transition cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)] font-semibold'
                      : 'bg-[var(--background)] border-[var(--border)] text-[var(--secondary-foreground)] hover:border-[var(--primary)]/50 hover:text-[var(--foreground)]'
                  }`}
                >
                  {isSelected && <Check className="w-3 h-3 shrink-0 stroke-[2.5]" />}
                  <span>{tpl.name}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div
            data-testid={`${testIdPrefix}-repairs-template-manager`}
            className="p-3 rounded-[var(--ag-button-radius)] bg-[var(--surface-muted)]/60 border border-[var(--border)] space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-semibold text-[var(--muted-foreground)]">
                {L(
                  'Ajoutez, renommez ou supprimez vos modèles de travaux',
                  'Добавляйте, переименовывайте или удаляйте любые шаблоны работ',
                  'Ավելացրեք, վերանվանեք կամ հեռացրեք աշխատանքների ձևանմուշները',
                  'დაამატეთ, გადაარქვით ან წაშალეთ სამუშაოების შაბლონები'
                )}
              </p>
              {hasDeletedDefaults && (
                <button
                  type="button"
                  data-testid={`${testIdPrefix}-repairs-restore-defaults`}
                  onClick={() => void handleRestoreDefaults()}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>
                    {L(
                      'Restaurer par défaut',
                      'Восстановить стандартные',
                      'Վերականգնել ստանդարտները',
                      'სტანდარტულების აღდგენა'
                    )}
                  </span>
                </button>
              )}
            </div>

            {repairTemplates.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {repairTemplates.map((tpl) => {
                  const isEditingThis = editingTemplateId === tpl.id;
                  if (isEditingThis) {
                    return (
                      <div
                        key={tpl.id}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--primary)]"
                      >
                        <input
                          type="text"
                          aria-label={L(
                            `Renommer le modèle ${tpl.name}`,
                            `Новое название для ${tpl.name}`,
                            `Վերանվանել ${tpl.name}`,
                            `სახელის შეცვლა ${tpl.name}`
                          )}
                          data-testid={`${testIdPrefix}-repair-template-rename-input`}
                          value={editingTemplateName}
                          onChange={(e) => setEditingTemplateName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleSaveRenameTemplate(tpl.id);
                            } else if (e.key === 'Escape') {
                              setEditingTemplateId(null);
                            }
                          }}
                          className="w-36 bg-transparent text-xs text-[var(--foreground)] focus:outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          aria-label={L('Enregistrer', 'Сохранить', 'Պահպանել', 'შენახვა')}
                          data-testid={`${testIdPrefix}-repair-template-rename-save`}
                          onClick={() => void handleSaveRenameTemplate(tpl.id)}
                          className="p-0.5 text-[var(--primary)] hover:opacity-80 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={L('Annuler', 'Отмена', 'Չեղարկել', 'გაუქმება')}
                          onClick={() => {
                            setEditingTemplateId(null);
                            setEditingTemplateName('');
                          }}
                          className="p-0.5 text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={tpl.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)]"
                    >
                      <span>{tpl.name}</span>
                      <button
                        type="button"
                        aria-label={L(
                          `Modifier le modèle ${tpl.name}`,
                          `Изменить шаблон ${tpl.name}`,
                          `Խմբագրել ձևանմուշը ${tpl.name}`,
                          `შაბლონის რედაქტირება ${tpl.name}`
                        )}
                        onClick={() => {
                          setTemplateError('');
                          setEditingTemplateId(tpl.id);
                          setEditingTemplateName(tpl.name);
                        }}
                        className="p-0.5 text-[var(--muted-foreground)] hover:text-[var(--primary)] transition cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label={L(
                          `Supprimer le modèle ${tpl.name}`,
                          `Удалить шаблон ${tpl.name}`,
                          `Հեռացնել ձևանմուշը ${tpl.name}`,
                          `შაბლონის წაშლა ${tpl.name}`
                        )}
                        onClick={() => void handleDeleteTemplate(tpl.id)}
                        className="p-0.5 text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] transition cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <input
                type="text"
                aria-label={L(
                  'Nom du nouveau modèle de travail',
                  'Название нового шаблона работы',
                  'Աշխատանքի նոր ձևանմուշի անվանում',
                  'სამუშაოს ახალი შაბლონის სახელი'
                )}
                data-testid={`${testIdPrefix}-repair-template-new-input`}
                value={newTemplateName}
                onChange={(e) => {
                  setNewTemplateName(e.target.value);
                  if (templateError) setTemplateError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddTemplate();
                  }
                }}
                placeholder={L(
                  'Nouveau modèle (ex. Contrôle technique, Turbo...)',
                  'Новый шаблон (напр. Замена турбины, ТО...)',
                  'Նոր ձևանմուշ (օր.՝ Տուրբինի փոխարինում...)',
                  'ახალი შაბლონი (მაგ. ტურბინის შეცვლა...)'
                )}
                className="flex-1 min-w-[180px] h-[36px] px-3 bg-[var(--background)] border border-[var(--border)] rounded-[var(--ag-button-radius)] text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)] transition"
              />
              <button
                type="button"
                data-testid={`${testIdPrefix}-repair-template-add-btn`}
                onClick={() => void handleAddTemplate()}
                className="h-[36px] px-3 rounded-[var(--ag-button-radius)] bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{L('Ajouter modèle', 'Добавить шаблон', 'Ավելացնել ձևանմուշ', 'შაბლონის დამატება')}</span>
              </button>
            </div>

            {templateError && (
              <p className="text-[11px] font-medium text-[var(--ag-expense-color)]">
                {templateError}
              </p>
            )}
          </div>
        )}

        {/* Quick manual one-off work entry (with optional date) */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <input
            type="text"
            aria-label={L(
              'Ajouter une réparation ponctuelle',
              'Добавить разовую работу вручную',
              'Ավելացնել մեկանգամյա աշխատանք',
              'ერთჯერადი სამუშაოს დამატება'
            )}
            data-testid={`${testIdPrefix}-manual-repair-input`}
            value={manualRepairLabel}
            onChange={(e) => setManualRepairLabel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddManualRepair();
              }
            }}
            placeholder={L(
              'Ajouter une réparation ponctuelle (sans modèle)...',
              'Разовая работа вручную (напр. Замена генератора)...',
              'Ձեռքով մեկանգամյա աշխատանք...',
              'ხელით ერთჯერადი სამუშაო...'
            )}
            className="flex-1 min-w-[180px] h-[38px] px-3 bg-[var(--background)] border border-[var(--border)] rounded-[var(--ag-button-radius)] text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)] transition"
          />

          <div className="w-full sm:w-[152px] shrink-0">
            <LocaleDateInput
              id={`${testIdPrefix}-manual-repair-date`}
              testId={`${testIdPrefix}-manual-repair-date`}
              ariaLabel={L(
                'Date du travail (optionnel)',
                'Дата работы (необязательно)',
                'Աշխատանքի ամսաթիվ (ոչ պարտադիր)',
                'სამუშაოს თარიღი (არასავალდებულო)'
              )}
              value={manualRepairDate}
              onChange={setManualRepairDate}
              className="w-full h-[38px] px-3 bg-[var(--background)] border border-[var(--border)] rounded-[var(--ag-button-radius)] text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)] transition"
            />
          </div>

          <button
            type="button"
            data-testid={`${testIdPrefix}-manual-repair-add-btn`}
            onClick={handleAddManualRepair}
            disabled={!manualRepairLabel.trim()}
            className="h-[38px] px-3 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] hover:border-[var(--primary)]/60 hover:bg-[var(--surface-muted)] disabled:opacity-50 text-xs font-semibold text-[var(--foreground)] inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span>{L('Ajouter', 'Добавить', 'Ավելացնել', 'დამატება')}</span>
          </button>
        </div>

        {/* Selected repairs list with optional per-item date attach / edit / clear */}
        {cleanRepairs.length > 0 && (
          <div
            data-testid={`${testIdPrefix}-selected-repairs-list`}
            className="flex flex-wrap items-center gap-1.5 pt-0.5"
          >
            {cleanRepairs.map((rawEntry) => {
              const parsed = parseCompletedRepairEntry(rawEntry, lang);
              const itemKey = normalizeSearchKey(parsed.label);
              const isEditingDate = editingDateForKey === itemKey;

              return (
                <span
                  key={rawEntry}
                  className="inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-[var(--ag-button-radius)] bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-medium text-[var(--foreground)]"
                >
                  <span>{parsed.label}</span>

                  {isEditingDate ? (
                    <span className="inline-flex items-center gap-1">
                      <span className="w-[136px]">
                        <LocaleDateInput
                          testId={`${testIdPrefix}-selected-repair-date-${parsed.label}`}
                          ariaLabel={L(
                            `Date pour ${parsed.label}`,
                            `Дата для ${parsed.label}`,
                            `Ամսաթիվ՝ ${parsed.label}`,
                            `თარიღი ${parsed.label}`
                          )}
                          value={parsed.dateIso || ''}
                          onChange={(nextIso) => {
                            onCompletedRepairsChange(
                              updateCompletedRepairDate(cleanRepairs, rawEntry, nextIso || undefined)
                            );
                          }}
                          className="w-full h-[28px] px-2 bg-[var(--background)] border border-[var(--primary)]/60 rounded-md text-[11px] text-[var(--foreground)] focus:outline-none"
                        />
                      </span>
                      {parsed.dateIso && (
                        <button
                          type="button"
                          aria-label={L(
                            `Supprimer la date de ${parsed.label}`,
                            `Убрать дату у ${parsed.label}`,
                            `Հեռացնել ամսաթիվը՝ ${parsed.label}`,
                            `თარიღის წაშლა ${parsed.label}`
                          )}
                          onClick={() => {
                            onCompletedRepairsChange(
                              updateCompletedRepairDate(cleanRepairs, rawEntry, undefined)
                            );
                            setEditingDateForKey(null);
                          }}
                          className="p-0.5 text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] transition cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={L('Fermer', 'Готово', 'Պատրաստ է', 'მზადაა')}
                        onClick={() => setEditingDateForKey(null)}
                        className="p-0.5 text-[var(--primary)] hover:opacity-80 transition cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                      </button>
                    </span>
                  ) : parsed.displayDate ? (
                    <button
                      type="button"
                      aria-label={L(
                        `Modifier la date de ${parsed.label}`,
                        `Изменить дату для ${parsed.label}`,
                        `Փոխել ամսաթիվը՝ ${parsed.label}`,
                        `თარიღის შეცვლა ${parsed.label}`
                      )}
                      onClick={() => setEditingDateForKey(itemKey)}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--primary)]/12 border border-[var(--primary)]/30 text-[11px] font-semibold text-[var(--primary)] tabular-nums hover:bg-[var(--primary)]/20 transition cursor-pointer"
                    >
                      <span>{parsed.displayDate}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={L(
                        `Ajouter une date pour ${parsed.label}`,
                        `Указать дату для ${parsed.label}`,
                        `Նշել ամսաթիվ՝ ${parsed.label}`,
                        `თარიღის მითითება ${parsed.label}`
                      )}
                      title={L(
                        'Ajouter une date (optionnel)',
                        'Указать дату (необязательно)',
                        'Նշել ամսաթիվ (ոչ պարտադիր)',
                        'თარიღის მითითება (არასავალდებულო)'
                      )}
                      onClick={() => setEditingDateForKey(itemKey)}
                      className="p-0.5 text-[var(--muted-foreground)] hover:text-[var(--primary)] transition cursor-pointer"
                    >
                      <Calendar className="w-3 h-3" />
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label={`Retirer ${parsed.label}`}
                    onClick={() => {
                      if (editingDateForKey === itemKey) setEditingDateForKey(null);
                      onCompletedRepairsChange(removeCompletedRepairEntry(cleanRepairs, rawEntry));
                    }}
                    className="text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] transition cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              );
            })}
          </div>
        )}
      </div>

      {/* Équipements et options Button + Selected Tags */}
      <div className="pt-2 border-t border-[var(--border)] space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-[var(--secondary-foreground)]">
              {L(
                'Équipements et options',
                'Оснащение и опции',
                'Համալրում և ընտրանքներ',
                'აღჭურვილობა და ოფციები'
              )}
            </p>
            <p className="text-[11px] text-[var(--muted-foreground)]">
              {cleanEquipments.length === 0
                ? L(
                    'Aucun équipement sélectionné pour le moment',
                    'Опции пока не выбраны',
                    'Ընտրանքներ դեռ ընտրված չեն',
                    'ოფციები ჯერ არ არის არჩეული'
                  )
                : L(
                    `${cleanEquipments.length} équipement${cleanEquipments.length > 1 ? 's' : ''} sélectionné${cleanEquipments.length > 1 ? 's' : ''}`,
                    `Выбрано опций: ${cleanEquipments.length}`,
                    `Ընտրված է ${cleanEquipments.length} ընտրանք`,
                    `არჩეულია ${cleanEquipments.length} ოფცია`
                  )}
            </p>
          </div>

          <button
            type="button"
            data-testid={`${testIdPrefix}-open-equipments-btn`}
            onClick={() => setIsEquipmentModalOpen(true)}
            className="h-10 px-4 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--background)] hover:bg-[var(--surface-muted)] hover:border-[var(--primary)]/60 text-xs font-bold text-[var(--foreground)] inline-flex items-center gap-2 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span>Équipements et options</span>
            <span
              data-testid={`${testIdPrefix}-equipments-count`}
              className={`px-1.5 py-0.5 rounded-md text-[11px] font-bold tabular-nums ${
                cleanEquipments.length > 0
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                  : 'bg-[var(--surface-muted)] text-[var(--muted-foreground)]'
              }`}
            >
              {cleanEquipments.length}
            </span>
          </button>
        </div>

        {cleanEquipments.length > 0 && (
          <div
            data-testid={`${testIdPrefix}-selected-equipment-tags`}
            className="flex flex-wrap items-center gap-1.5 pt-1"
          >
            {visibleEquipmentTags.map((item) => (
              <span
                key={item}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--ag-button-radius)] bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-medium text-[var(--foreground)]"
              >
                <span>{item}</span>
                <button
                  type="button"
                  aria-label={`Retirer ${item}`}
                  onClick={() => onEquipmentsChange(toggleEquipmentItem(cleanEquipments, item))}
                  className="text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] transition cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
            {hiddenEquipmentCount > 0 && (
              <button
                type="button"
                onClick={() => setIsEquipmentModalOpen(true)}
                className="px-2.5 py-1 rounded-[var(--ag-button-radius)] bg-[var(--primary)]/12 border border-[var(--primary)]/35 text-xs font-bold text-[var(--primary)] hover:bg-[var(--primary)]/20 transition cursor-pointer"
              >
                +{hiddenEquipmentCount}
              </button>
            )}
          </div>
        )}
      </div>

      <EquipmentSelectorModal
        isOpen={isEquipmentModalOpen}
        selected={cleanEquipments}
        onConfirm={(next) => onEquipmentsChange(next)}
        onClose={() => setIsEquipmentModalOpen(false)}
        testIdPrefix={`${testIdPrefix}-equipment-modal`}
      />
    </div>
  );
};
