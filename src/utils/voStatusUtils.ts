import { Vehicle, VoDeskStatusItem } from '../types/garage';
import { Language, pickLocalized } from './i18nUtils';

export const DEFAULT_BRAND_PRIMARY_COLOR = '#294E7A';
export const DEFAULT_BRAND_SECONDARY_COLOR = '#f0f7ff';
export const MAX_VO_DESK_STATUSES = 10;

export const FIXED_VO_STATUS_IDS = ['preparation', 'repair', 'for_sale'] as const;
export type FixedVoStatusId = (typeof FIXED_VO_STATUS_IDS)[number];

export function isFixedVoStatusId(id: string): id is FixedVoStatusId {
  return (FIXED_VO_STATUS_IDS as readonly string[]).includes(id);
}

export function getFixedVoStatusDefaultLabel(id: FixedVoStatusId, lang: Language = 'fr'): string {
  switch (id) {
    case 'preparation':
      return pickLocalized(lang, {
        fr: 'En préparation',
        ru: 'В подготовке',
        hy: 'Նախապատրաստում',
        ka: 'მომზადება',
      });
    case 'repair':
      return pickLocalized(lang, {
        fr: 'En réparation',
        ru: 'В ремонте',
        hy: 'Վերանորոգում',
        ka: 'რემონტი',
      });
    case 'for_sale':
      return pickLocalized(lang, {
        fr: 'En vente',
        ru: 'В продаже',
        hy: 'Վաճառքում',
        ka: 'იყიდება',
      });
  }
}

export function getDefaultVoDeskStatuses(lang: Language = 'fr'): VoDeskStatusItem[] {
  return FIXED_VO_STATUS_IDS.map((id) => ({
    id,
    label: getFixedVoStatusDefaultLabel(id, lang),
    visible: true,
    type: 'fixe',
  }));
}

function sanitizeCustomStatusId(raw: string): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return cleaned;
}

export function buildCustomVoStatusId(label: string, existingIds: Set<string>): string {
  const slug = sanitizeCustomStatusId(label);
  const base = slug ? `vo_${slug}` : 'vo_custom';
  if (!existingIds.has(base) && base !== 'sold' && base !== 'all') {
    return base;
  }
  let counter = 2;
  while (counter < 1000) {
    const candidate = `${base.slice(0, 44)}_${counter}`;
    if (!existingIds.has(candidate)) {
      return candidate;
    }
    counter += 1;
  }
  return `vo_custom_${Date.now()}`;
}

export function normalizeVoDeskStatuses(
  raw?: VoDeskStatusItem[] | null,
  lang: Language = 'fr'
): VoDeskStatusItem[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return getDefaultVoDeskStatuses(lang);
  }

  const seenIds = new Set<string>();
  const result: VoDeskStatusItem[] = [];

  for (const item of raw) {
    if (!item || typeof item.id !== 'string') continue;
    const id = item.id.trim();
    if (!id || id === 'sold' || id === 'all' || seenIds.has(id)) continue;

    if (isFixedVoStatusId(id)) {
      seenIds.add(id);
      result.push({
        id,
        label: getFixedVoStatusDefaultLabel(id, lang),
        visible: typeof item.visible === 'boolean' ? item.visible : true,
        type: 'fixe',
      });
      continue;
    }

    const label = typeof item.label === 'string' ? item.label.trim() : '';
    if (!label) continue;
    if (!/^[a-zA-Z0-9_-]{1,64}$/.test(id)) continue;

    seenIds.add(id);
    result.push({
      id,
      label: label.slice(0, 48),
      visible: typeof item.visible === 'boolean' ? item.visible : true,
      type: 'libre',
    });

    if (result.length >= MAX_VO_DESK_STATUSES) break;
  }

  // Guarantee all fixed statuses are always present (cannot be removed)
  for (const fixedId of FIXED_VO_STATUS_IDS) {
    if (!seenIds.has(fixedId)) {
      seenIds.add(fixedId);
      const fixedItem: VoDeskStatusItem = {
        id: fixedId,
        label: getFixedVoStatusDefaultLabel(fixedId, lang),
        visible: true,
        type: 'fixe',
      };
      if (result.length < MAX_VO_DESK_STATUSES) {
        result.push(fixedItem);
      } else {
        // Replace last custom item if somehow full without fixed status
        const lastCustomIdx = [...result].reverse().findIndex((x) => x.type === 'libre');
        if (lastCustomIdx !== -1) {
          result.splice(result.length - 1 - lastCustomIdx, 1, fixedItem);
        }
      }
    }
  }

  return result.slice(0, MAX_VO_DESK_STATUSES);
}

export function resolveVoStatusDisplayLabel(
  item: Pick<VoDeskStatusItem, 'id' | 'label' | 'type'>,
  lang: Language = 'fr',
  translateFixed?: (key: 'statusPreparation' | 'statusRepair' | 'statusForSale') => string
): string {
  if (item.id === 'preparation') {
    return translateFixed ? translateFixed('statusPreparation') : getFixedVoStatusDefaultLabel('preparation', lang);
  }
  if (item.id === 'repair') {
    return translateFixed ? translateFixed('statusRepair') : getFixedVoStatusDefaultLabel('repair', lang);
  }
  if (item.id === 'for_sale') {
    return translateFixed ? translateFixed('statusForSale') : getFixedVoStatusDefaultLabel('for_sale', lang);
  }
  return item.label || item.id;
}

export function toggleVoDeskStatusVisibility(
  list: VoDeskStatusItem[],
  id: string
): VoDeskStatusItem[] {
  return list.map((item) =>
    item.id === id ? { ...item, visible: !item.visible } : item
  );
}

export function moveVoDeskStatus(
  list: VoDeskStatusItem[],
  id: string,
  direction: 'up' | 'down'
): { list: VoDeskStatusItem[]; moved: boolean } {
  const index = list.findIndex((item) => item.id === id);
  if (index === -1) return { list, moved: false };
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= list.length) {
    return { list, moved: false };
  }
  const next = [...list];
  const [movedItem] = next.splice(index, 1);
  next.splice(targetIndex, 0, movedItem);
  return { list: next, moved: true };
}

export type AddVoStatusErrorCode = 'empty' | 'limit_reached' | 'duplicate';

export function addCustomVoDeskStatus(
  list: VoDeskStatusItem[],
  rawLabel: string,
  lang: Language = 'fr'
):
  | { ok: true; list: VoDeskStatusItem[]; added: VoDeskStatusItem }
  | { ok: false; errorCode: AddVoStatusErrorCode } {
  const normalized = normalizeVoDeskStatuses(list, lang);
  const label = rawLabel.trim();
  if (!label) {
    return { ok: false, errorCode: 'empty' };
  }
  if (normalized.length >= MAX_VO_DESK_STATUSES) {
    return { ok: false, errorCode: 'limit_reached' };
  }
  const lower = label.toLowerCase();
  const hasDuplicate = normalized.some(
    (item) =>
      item.label.trim().toLowerCase() === lower ||
      resolveVoStatusDisplayLabel(item, lang).trim().toLowerCase() === lower
  );
  if (hasDuplicate) {
    return { ok: false, errorCode: 'duplicate' };
  }

  const existingIds = new Set(normalized.map((item) => item.id));
  const id = buildCustomVoStatusId(label, existingIds);
  const added: VoDeskStatusItem = {
    id,
    label: label.slice(0, 48),
    visible: true,
    type: 'libre',
  };

  return {
    ok: true,
    list: [...normalized, added],
    added,
  };
}

export function countVehiclesInVoStatus(
  vehicles: ReadonlyArray<Pick<Vehicle, 'status'> & { archived?: boolean }>,
  statusId: string
): number {
  const targetId = statusId.trim();
  if (!targetId) return 0;
  let count = 0;
  for (const v of vehicles) {
    if (!v || v.archived === true) continue;
    if (typeof v.status === 'string' && v.status.trim() === targetId) {
      count += 1;
    }
  }
  return count;
}

export function formatVoStatusDeleteBlockedMessage(count: number): string {
  return `✗ Impossible de supprimer : ${count} VO sont encore dans ce statut. Déplacez-les d'abord vers un autre statut.`;
}

export type RemoveVoStatusErrorCode = 'not_found' | 'fixed' | 'in_use';

export function removeCustomVoDeskStatus(
  list: VoDeskStatusItem[],
  id: string,
  vehicles: ReadonlyArray<Pick<Vehicle, 'status'> & { archived?: boolean }> = []
):
  | { ok: true; list: VoDeskStatusItem[]; vehicleCount: 0 }
  | { ok: false; list: VoDeskStatusItem[]; errorCode: RemoveVoStatusErrorCode; vehicleCount: number } {
  const target = list.find((item) => item.id === id);
  if (!target) {
    return { ok: false, list, errorCode: 'not_found', vehicleCount: 0 };
  }
  if (target.type === 'fixe' || isFixedVoStatusId(id)) {
    return { ok: false, list, errorCode: 'fixed', vehicleCount: 0 };
  }
  const vehicleCount = countVehiclesInVoStatus(vehicles, id);
  if (vehicleCount > 0) {
    return { ok: false, list, errorCode: 'in_use', vehicleCount };
  }
  return {
    ok: true,
    list: list.filter((item) => item.id !== id),
    vehicleCount: 0,
  };
}

export function getVisibleVoDeskStatuses(
  raw: VoDeskStatusItem[] | undefined | null,
  lang: Language = 'fr'
): VoDeskStatusItem[] {
  return normalizeVoDeskStatuses(raw, lang).filter((item) => item.visible);
}

export function computeDynamicInventoryStatusCounts(
  vehicles: ReadonlyArray<Pick<Vehicle, 'status'>>,
  statuses: ReadonlyArray<Pick<VoDeskStatusItem, 'id'>>
): { all: number; byStatus: Record<string, number> } {
  const byStatus: Record<string, number> = {};
  for (const s of statuses) {
    byStatus[s.id] = 0;
  }
  let all = 0;
  for (const v of vehicles) {
    if (v.status === 'sold') continue;
    all += 1;
    byStatus[v.status] = (byStatus[v.status] || 0) + 1;
  }
  return { all, byStatus };
}

export function buildVehicleStatusDropdownOptions(
  voStatuses: ReadonlyArray<VoDeskStatusItem>,
  currentStatus: string,
  lang: Language,
  translate: (key: 'statusPreparation' | 'statusRepair' | 'statusForSale' | 'statusSold') => string
): Array<{ value: Vehicle['status']; label: string }> {
  const options: Array<{ value: Vehicle['status']; label: string }> = voStatuses.map((item) => {
    const displayLabel = resolveVoStatusDisplayLabel(item, lang, translate);
    const prefix =
      item.id === 'preparation'
        ? '🛠️ '
        : item.id === 'repair'
        ? '🔧 '
        : item.id === 'for_sale'
        ? '🏷️ '
        : '📌 ';
    return {
      value: item.id as Vehicle['status'],
      label: `${prefix}${displayLabel}`,
    };
  });

  if (
    currentStatus &&
    currentStatus !== 'sold' &&
    !options.some((opt) => opt.value === currentStatus)
  ) {
    options.push({
      value: currentStatus as Vehicle['status'],
      label: `📌 ${currentStatus}`,
    });
  }

  options.push({
    value: 'sold',
    label: `✅ ${translate('statusSold')}`,
  });
  return options;
}

export function resolveVehicleStatusBadge(
  status: Vehicle['status'],
  voStatuses: ReadonlyArray<VoDeskStatusItem>,
  lang: Language,
  translate: (key: 'statusPreparation' | 'statusRepair' | 'statusForSale' | 'statusSold') => string
): { label: string; bg: string; dot: string } {
  switch (status) {
    case 'preparation':
      return {
        label: translate('statusPreparation'),
        bg: 'bg-[var(--warning)]/15 text-[var(--warning)] border-[var(--warning)]/35',
        dot: 'bg-[var(--warning)]',
      };
    case 'repair':
      return {
        label: translate('statusRepair'),
        bg: 'bg-[var(--ag-info-color)]/15 text-[var(--ag-info-color)] border-[var(--ag-info-color)]/35',
        dot: 'bg-[var(--ag-info-color)]',
      };
    case 'for_sale':
      return {
        label: translate('statusForSale'),
        bg: 'bg-[var(--success)]/15 text-[var(--success)] border-[var(--success)]/35',
        dot: 'bg-[var(--success)]',
      };
    case 'sold':
      return {
        label: translate('statusSold'),
        bg: 'bg-[var(--primary)]/15 text-[var(--primary)] border-[var(--primary)]/35',
        dot: 'bg-[var(--primary)]',
      };
    default: {
      const matched = voStatuses.find((item) => item.id === status);
      return {
        label: matched ? matched.label : status,
        bg: matched
          ? 'bg-[var(--surface-muted)] text-[var(--foreground)] border-[var(--border)]'
          : 'bg-[var(--surface-muted)] text-[var(--muted-foreground)] border-[var(--border)]',
        dot: matched ? 'bg-[var(--primary)]' : 'bg-[var(--muted-foreground)]',
      };
    }
  }
}
