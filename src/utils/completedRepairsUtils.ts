import { formatIsoToLocaleDate, parseLocaleDateToIso } from './dateInputUtils';
import { Language } from './i18nUtils';
import { normalizeSearchKey } from './vehicleEquipmentCatalog';

export interface CompletedRepairTemplate {
  id: string;
  name: string;
  isDefault?: boolean;
  isDeleted?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ParsedCompletedRepair {
  raw: string;
  label: string;
  dateIso?: string;
  displayDate?: string;
}

export const MAX_COMPLETED_REPAIRS = 30;
export const MAX_COMPLETED_REPAIR_LENGTH = 100;
export const MAX_REPAIR_LABEL_LENGTH = 75;
export const MAX_REPAIR_TEMPLATES = 50;

export const STARTER_REPAIR_TEMPLATES: readonly { id: string; name: string }[] = [
  { id: 'tpl_rep_kit_distribution', name: 'Kit distribution' },
  { id: 'tpl_rep_disques_freins', name: 'Disques et freins' },
  { id: 'tpl_rep_vidange_filtres', name: 'Vidange et filtres' },
  { id: 'tpl_rep_batterie', name: 'Batterie' },
  { id: 'tpl_rep_embrayage', name: 'Embrayage' },
  { id: 'tpl_rep_pneus', name: 'Pneus' },
  { id: 'tpl_rep_amortisseurs', name: 'Amortisseurs' },
  { id: 'tpl_rep_boite_vitesses', name: 'Boîte de vitesses' },
  { id: 'tpl_rep_carrosserie', name: 'Carrosserie' },
  { id: 'tpl_rep_climatisation', name: 'Climatisation' },
  { id: 'tpl_rep_echappement', name: 'Échappement' },
  { id: 'tpl_rep_freins', name: 'Freins' },
  { id: 'tpl_rep_peinture', name: 'Peinture' },
  { id: 'tpl_rep_suspension', name: 'Suspension' },
] as const;

export const DEFAULT_REPAIR_TEMPLATE_IDS = new Set<string>(
  STARTER_REPAIR_TEMPLATES.map((t) => t.id)
);

const TRAILING_DATE_PATTERN =
  /^(.*?)\s*[—–-]\s*(\d{1,2}[./-]\d{1,2}[./-]\d{4}|\d{4}[./-]\d{1,2}[./-]\d{1,2})\s*$/;

function cleanRepairLabel(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, MAX_REPAIR_LABEL_LENGTH);
}

export function normalizeRepairIsoDate(rawDate?: string | null): string | undefined {
  if (typeof rawDate !== 'string') return undefined;
  const trimmed = rawDate.trim();
  if (!trimmed) return undefined;
  const iso = parseLocaleDateToIso(trimmed);
  return iso || undefined;
}

export function formatCompletedRepairDisplayDate(
  dateIso: string,
  lang: Language = 'fr'
): string {
  const normalized = normalizeRepairIsoDate(dateIso);
  if (!normalized) return '';
  return formatIsoToLocaleDate(normalized, lang);
}

export function formatCompletedRepairEntry(rawLabel: string, rawDateIso?: string | null): string {
  const label = cleanRepairLabel(rawLabel);
  if (!label) return '';
  const dateIso = normalizeRepairIsoDate(rawDateIso);
  if (!dateIso) return label;
  const canonicalDisplay = formatIsoToLocaleDate(dateIso, 'fr');
  return `${label} — ${canonicalDisplay}`.slice(0, MAX_COMPLETED_REPAIR_LENGTH);
}

export function parseCompletedRepairEntry(
  rawEntry: string,
  lang: Language = 'fr'
): ParsedCompletedRepair {
  const cleaned = typeof rawEntry === 'string' ? rawEntry.trim().replace(/\s+/g, ' ') : '';
  if (!cleaned) {
    return { raw: '', label: '' };
  }

  const match = TRAILING_DATE_PATTERN.exec(cleaned);
  if (match) {
    const candidateLabel = cleanRepairLabel(match[1]);
    const dateIso = parseLocaleDateToIso(match[2]);
    if (candidateLabel && dateIso) {
      return {
        raw: cleaned,
        label: candidateLabel,
        dateIso,
        displayDate: formatIsoToLocaleDate(dateIso, lang),
      };
    }
  }

  return {
    raw: cleaned,
    label: cleanRepairLabel(cleaned),
  };
}

export function sanitizeCompletedRepairsList(
  raw: unknown,
  maxItems = MAX_COMPLETED_REPAIRS,
  maxItemLength = MAX_COMPLETED_REPAIR_LENGTH
): string[] {
  if (!Array.isArray(raw)) return [];
  const seenLabels = new Set<string>();
  const result: string[] = [];

  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const parsed = parseCompletedRepairEntry(entry);
    if (!parsed.label) continue;
    const labelKey = normalizeSearchKey(parsed.label);
    if (seenLabels.has(labelKey)) continue;
    seenLabels.add(labelKey);

    const formatted = parsed.dateIso
      ? formatCompletedRepairEntry(parsed.label, parsed.dateIso)
      : parsed.label;
    const bounded = formatted.slice(0, maxItemLength).trim();
    if (!bounded) continue;
    result.push(bounded);
    if (result.length >= maxItems) break;
  }

  return result;
}

export function isCompletedRepairSelected(
  selected: readonly string[],
  label: string
): boolean {
  const targetKey = normalizeSearchKey(label);
  if (!targetKey) return false;
  return sanitizeCompletedRepairsList(selected).some(
    (entry) => normalizeSearchKey(parseCompletedRepairEntry(entry).label) === targetKey
  );
}

export function toggleCompletedRepairTemplate(
  selected: readonly string[],
  templateLabel: string,
  dateIso?: string | null
): string[] {
  const clean = sanitizeCompletedRepairsList(selected);
  const label = cleanRepairLabel(templateLabel);
  if (!label) return clean;
  const targetKey = normalizeSearchKey(label);

  const exists = clean.some(
    (entry) => normalizeSearchKey(parseCompletedRepairEntry(entry).label) === targetKey
  );
  if (exists) {
    return clean.filter(
      (entry) => normalizeSearchKey(parseCompletedRepairEntry(entry).label) !== targetKey
    );
  }

  const formatted = formatCompletedRepairEntry(label, dateIso);
  if (!formatted) return clean;
  return sanitizeCompletedRepairsList([...clean, formatted]);
}

export function upsertCompletedRepairEntry(
  selected: readonly string[],
  rawLabel: string,
  dateIso?: string | null
): string[] {
  const clean = sanitizeCompletedRepairsList(selected);
  const parsedIncoming = parseCompletedRepairEntry(rawLabel);
  const label = parsedIncoming.label;
  if (!label) return clean;

  const resolvedDate = normalizeRepairIsoDate(dateIso) ?? parsedIncoming.dateIso;
  const formatted = formatCompletedRepairEntry(label, resolvedDate);
  if (!formatted) return clean;

  const targetKey = normalizeSearchKey(label);
  const existingIdx = clean.findIndex(
    (entry) => normalizeSearchKey(parseCompletedRepairEntry(entry).label) === targetKey
  );

  if (existingIdx >= 0) {
    return sanitizeCompletedRepairsList(
      clean.map((entry, idx) => (idx === existingIdx ? formatted : entry))
    );
  }

  return sanitizeCompletedRepairsList([...clean, formatted]);
}

export function updateCompletedRepairDate(
  selected: readonly string[],
  rawEntryOrLabel: string,
  nextDateIso?: string | null
): string[] {
  const clean = sanitizeCompletedRepairsList(selected);
  const targetLabel = parseCompletedRepairEntry(rawEntryOrLabel).label;
  if (!targetLabel) return clean;
  const targetKey = normalizeSearchKey(targetLabel);

  return sanitizeCompletedRepairsList(
    clean.map((entry) => {
      const parsed = parseCompletedRepairEntry(entry);
      if (normalizeSearchKey(parsed.label) !== targetKey) return entry;
      return formatCompletedRepairEntry(parsed.label, nextDateIso);
    })
  );
}

export function removeCompletedRepairEntry(
  selected: readonly string[],
  rawEntryOrLabel: string
): string[] {
  const clean = sanitizeCompletedRepairsList(selected);
  const targetLabel = parseCompletedRepairEntry(rawEntryOrLabel).label;
  if (!targetLabel) return clean;
  const targetKey = normalizeSearchKey(targetLabel);
  return clean.filter(
    (entry) => normalizeSearchKey(parseCompletedRepairEntry(entry).label) !== targetKey
  );
}

export function getDefaultRepairTemplates(): CompletedRepairTemplate[] {
  return STARTER_REPAIR_TEMPLATES.map((tpl) => ({
    id: tpl.id,
    name: tpl.name,
    isDefault: true,
  }));
}

export function sanitizeRepairTemplates(raw: unknown): CompletedRepairTemplate[] {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const result: CompletedRepairTemplate[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Partial<CompletedRepairTemplate>;
    const id =
      typeof record.id === 'string' && record.id.trim()
        ? record.id.trim().slice(0, 80)
        : `tpl_rep_${result.length}_${Date.now()}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const isDefault = Boolean(record.isDefault || DEFAULT_REPAIR_TEMPLATE_IDS.has(id));
    const isDeleted = Boolean(record.isDeleted);
    const name = typeof record.name === 'string' ? cleanRepairLabel(record.name) : '';

    if (!name && !isDeleted) continue;

    result.push({
      id,
      name: name || id,
      ...(isDefault ? { isDefault: true } : {}),
      ...(isDeleted ? { isDeleted: true } : {}),
      ...(typeof record.createdAt === 'string'
        ? { createdAt: record.createdAt.slice(0, 50) }
        : {}),
      ...(typeof record.updatedAt === 'string'
        ? { updatedAt: record.updatedAt.slice(0, 50) }
        : {}),
    });
    if (result.length >= MAX_REPAIR_TEMPLATES) break;
  }

  return result;
}

export function mergeRepairTemplatesWithDefaults(stored: unknown): CompletedRepairTemplate[] {
  const defaults = getDefaultRepairTemplates();
  const cleanedStored = sanitizeRepairTemplates(stored);
  const storedById = new Map<string, CompletedRepairTemplate>();
  for (const tpl of cleanedStored) {
    storedById.set(tpl.id, tpl);
  }

  const merged: CompletedRepairTemplate[] = [];
  for (const def of defaults) {
    const override = storedById.get(def.id);
    if (override) {
      if (!override.isDeleted) {
        merged.push({
          ...def,
          ...override,
          isDefault: true,
        });
      }
      storedById.delete(def.id);
    } else {
      merged.push(def);
    }
  }

  for (const custom of storedById.values()) {
    if (!custom.isDeleted) {
      merged.push(custom);
    }
  }

  return merged;
}

export function hasDeletedDefaultRepairTemplates(stored: unknown): boolean {
  return sanitizeRepairTemplates(stored).some(
    (tpl) => DEFAULT_REPAIR_TEMPLATE_IDS.has(tpl.id) && tpl.isDeleted
  );
}

export function createRepairTemplateRecord(
  stored: unknown,
  rawName: string
):
  | { ok: true; template: CompletedRepairTemplate; nextStored: CompletedRepairTemplate[] }
  | { ok: false; error: 'empty_name' | 'duplicate_name' | 'limit_reached' } {
  const name = cleanRepairLabel(rawName);
  if (!name) return { ok: false, error: 'empty_name' };

  const visible = mergeRepairTemplatesWithDefaults(stored);
  if (visible.length >= MAX_REPAIR_TEMPLATES) {
    return { ok: false, error: 'limit_reached' };
  }

  const nameKey = normalizeSearchKey(name);
  if (visible.some((tpl) => normalizeSearchKey(tpl.name) === nameKey)) {
    return { ok: false, error: 'duplicate_name' };
  }

  const now = new Date().toISOString();
  const template: CompletedRepairTemplate = {
    id: `tpl_rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    isDefault: false,
    createdAt: now,
    updatedAt: now,
  };

  const cleanedStored = sanitizeRepairTemplates(stored);
  return {
    ok: true,
    template,
    nextStored: [...cleanedStored, template].slice(0, MAX_REPAIR_TEMPLATES),
  };
}

export function renameRepairTemplateRecord(
  stored: unknown,
  templateId: string,
  rawNextName: string
):
  | { ok: true; previousName: string; nextName: string; nextStored: CompletedRepairTemplate[] }
  | { ok: false; error: 'empty_name' | 'duplicate_name' | 'not_found' } {
  const nextName = cleanRepairLabel(rawNextName);
  if (!nextName) return { ok: false, error: 'empty_name' };

  const visible = mergeRepairTemplatesWithDefaults(stored);
  const target = visible.find((tpl) => tpl.id === templateId);
  if (!target) return { ok: false, error: 'not_found' };

  const nameKey = normalizeSearchKey(nextName);
  if (visible.some((tpl) => tpl.id !== templateId && normalizeSearchKey(tpl.name) === nameKey)) {
    return { ok: false, error: 'duplicate_name' };
  }

  const now = new Date().toISOString();
  const cleanedStored = sanitizeRepairTemplates(stored);
  const existingIdx = cleanedStored.findIndex((tpl) => tpl.id === templateId);
  const updated: CompletedRepairTemplate = {
    ...target,
    name: nextName,
    updatedAt: now,
  };

  const nextStored =
    existingIdx >= 0
      ? cleanedStored.map((tpl, idx) => (idx === existingIdx ? updated : tpl))
      : [...cleanedStored, updated];

  return {
    ok: true,
    previousName: target.name,
    nextName,
    nextStored,
  };
}

export function deleteRepairTemplateRecord(
  stored: unknown,
  templateId: string
): CompletedRepairTemplate[] {
  const cleanedStored = sanitizeRepairTemplates(stored);
  const isDefault = DEFAULT_REPAIR_TEMPLATE_IDS.has(templateId);

  if (!isDefault) {
    return cleanedStored.filter((tpl) => tpl.id !== templateId);
  }

  const def = getDefaultRepairTemplates().find((t) => t.id === templateId);
  const existing = cleanedStored.find((t) => t.id === templateId);
  const tombstone: CompletedRepairTemplate = {
    id: templateId,
    name: existing?.name || def?.name || templateId,
    isDefault: true,
    isDeleted: true,
    updatedAt: new Date().toISOString(),
  };

  return [...cleanedStored.filter((tpl) => tpl.id !== templateId), tombstone];
}

export function restoreDefaultRepairTemplatesRecord(
  stored: unknown
): CompletedRepairTemplate[] {
  return sanitizeRepairTemplates(stored).filter(
    (tpl) => !(DEFAULT_REPAIR_TEMPLATE_IDS.has(tpl.id) && tpl.isDeleted)
  );
}
