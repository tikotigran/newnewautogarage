import React, { useState } from 'react';
import { Check, SlidersHorizontal, Wrench, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import { ThemedSelect } from './ThemedSelect';
import { EquipmentSelectorModal } from './EquipmentSelectorModal';
import {
  sanitizeStringList,
  toggleEquipmentItem,
  VEHICLE_CONDITION_OPTIONS,
  VEHICLE_PAINT_TYPE_OPTIONS,
  VEHICLE_REPAIRS_OPTIONS,
  VEHICLE_SEAT_MATERIAL_OPTIONS,
} from '../utils/vehicleEquipmentCatalog';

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

  const cleanRepairs = sanitizeStringList(completedRepairs, 30, 60);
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

      {/* Réparations effectuées (Multi-select chips) */}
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

          {cleanRepairs.length > 0 && (
            <button
              type="button"
              data-testid={`${testIdPrefix}-repairs-clear`}
              onClick={() => onCompletedRepairsChange([])}
              className="text-[11px] font-semibold text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] transition cursor-pointer"
            >
              Tout effacer
            </button>
          )}
        </div>

        <div
          data-testid={`${testIdPrefix}-repairs-chips`}
          className="flex flex-wrap gap-1.5"
        >
          {VEHICLE_REPAIRS_OPTIONS.map((repair) => {
            const isSelected = cleanRepairs.some(
              (item) => item.toLowerCase() === repair.toLowerCase()
            );
            return (
              <button
                key={repair}
                type="button"
                aria-pressed={isSelected}
                data-testid={`${testIdPrefix}-repair-chip-${repair}`}
                onClick={() => onCompletedRepairsChange(toggleEquipmentItem(cleanRepairs, repair))}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[var(--ag-button-radius)] border text-xs font-medium transition cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)] font-semibold'
                    : 'bg-[var(--background)] border-[var(--border)] text-[var(--secondary-foreground)] hover:border-[var(--primary)]/50 hover:text-[var(--foreground)]'
                }`}
              >
                {isSelected && <Check className="w-3 h-3 shrink-0 stroke-[2.5]" />}
                <span>{repair}</span>
              </button>
            );
          })}
        </div>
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
