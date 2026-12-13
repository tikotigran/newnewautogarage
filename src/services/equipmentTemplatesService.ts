import { auth } from './firebase';
import {
  getActiveGarageId,
  getGarageSettings,
  saveGarageSettings,
} from './garageService';
import { getActiveTeamSession } from './teamService';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';
import {
  addCustomEquipmentRecord,
  createEquipmentTemplateRecord,
  CustomEquipmentOption,
  deleteEquipmentTemplateRecord,
  EquipmentCategoryKey,
  EquipmentTemplate,
  hasDeletedDefaultEquipmentTemplates,
  mergeEquipmentTemplatesWithDefaults,
  removeCustomEquipmentRecord,
  renameEquipmentTemplateRecord,
  restoreDefaultEquipmentTemplatesRecord,
  sanitizeCustomEquipments,
  sanitizeEquipmentTemplates,
  updateEquipmentTemplateItemsRecord,
} from '../utils/vehicleEquipmentCatalog';
import { Language } from '../utils/i18nUtils';

export interface EquipmentSettingsSnapshot {
  rawTemplates: EquipmentTemplate[];
  templates: EquipmentTemplate[];
  customEquipments: CustomEquipmentOption[];
  hasDeletedDefaults: boolean;
  canManageTemplates: boolean;
}

export function resolveEquipmentSettingsScope(
  userIdOverride?: string,
  garageIdOverride?: string
): {
  ownerUid: string | undefined;
  garageId: string;
  canManageTemplates: boolean;
} {
  const garageId = garageIdOverride || getActiveGarageId() || DEFAULT_GARAGE_ID;
  const session = getActiveTeamSession();
  if (session && session.role === 'employee') {
    return {
      ownerUid: undefined,
      garageId,
      canManageTemplates: false,
    };
  }
  const currentUid = auth.currentUser?.uid;
  const ownerUid =
    userIdOverride && userIdOverride === currentUid ? userIdOverride : currentUid;
  return {
    ownerUid,
    garageId,
    canManageTemplates: true,
  };
}

export function readEquipmentSettingsSnapshot(
  lang: Language,
  userIdOverride?: string,
  garageIdOverride?: string
): EquipmentSettingsSnapshot {
  const { garageId, canManageTemplates } = resolveEquipmentSettingsScope(
    userIdOverride,
    garageIdOverride
  );
  const settings = getGarageSettings(garageId);
  const rawTemplates = sanitizeEquipmentTemplates(settings.equipmentTemplates);
  const customEquipments = sanitizeCustomEquipments(settings.customEquipments);

  return {
    rawTemplates,
    templates: mergeEquipmentTemplatesWithDefaults(rawTemplates, lang),
    customEquipments,
    hasDeletedDefaults: hasDeletedDefaultEquipmentTemplates(rawTemplates),
    canManageTemplates,
  };
}

async function persistEquipmentPatch(
  patch: {
    equipmentTemplates?: EquipmentTemplate[];
    customEquipments?: CustomEquipmentOption[];
  },
  userIdOverride?: string,
  garageIdOverride?: string
): Promise<void> {
  const { ownerUid, garageId, canManageTemplates } = resolveEquipmentSettingsScope(
    userIdOverride,
    garageIdOverride
  );
  if (!canManageTemplates) return;

  const current = getGarageSettings(garageId);
  await saveGarageSettings(
    {
      ...current,
      ...patch,
    },
    ownerUid,
    garageId
  );
}

export async function createEquipmentTemplateInSettings(
  name: string,
  items: readonly string[],
  lang: Language,
  userIdOverride?: string,
  garageIdOverride?: string
): Promise<
  | { ok: true; template: EquipmentTemplate }
  | { ok: false; error: 'empty_name' | 'duplicate_name' | 'empty_items' }
> {
  const snapshot = readEquipmentSettingsSnapshot(lang, userIdOverride, garageIdOverride);
  const result = createEquipmentTemplateRecord(snapshot.rawTemplates, name, items, lang);
  if (!result.ok) return result;
  await persistEquipmentPatch(
    { equipmentTemplates: result.nextStored },
    userIdOverride,
    garageIdOverride
  );
  return { ok: true, template: result.template };
}

export async function renameEquipmentTemplateInSettings(
  templateId: string,
  nextName: string,
  lang: Language,
  userIdOverride?: string,
  garageIdOverride?: string
): Promise<{ ok: true } | { ok: false; error: 'empty_name' | 'duplicate_name' | 'not_found' }> {
  const snapshot = readEquipmentSettingsSnapshot(lang, userIdOverride, garageIdOverride);
  const result = renameEquipmentTemplateRecord(snapshot.rawTemplates, templateId, nextName, lang);
  if (!result.ok) return result;
  await persistEquipmentPatch(
    { equipmentTemplates: result.nextStored },
    userIdOverride,
    garageIdOverride
  );
  return { ok: true };
}

export async function updateEquipmentTemplateItemsInSettings(
  templateId: string,
  items: readonly string[],
  lang: Language,
  userIdOverride?: string,
  garageIdOverride?: string
): Promise<{ ok: true } | { ok: false; error: 'empty_items' | 'not_found' }> {
  const snapshot = readEquipmentSettingsSnapshot(lang, userIdOverride, garageIdOverride);
  const result = updateEquipmentTemplateItemsRecord(snapshot.rawTemplates, templateId, items, lang);
  if (!result.ok) return result;
  await persistEquipmentPatch(
    { equipmentTemplates: result.nextStored },
    userIdOverride,
    garageIdOverride
  );
  return { ok: true };
}

export async function deleteEquipmentTemplateInSettings(
  templateId: string,
  lang: Language,
  userIdOverride?: string,
  garageIdOverride?: string
): Promise<void> {
  const snapshot = readEquipmentSettingsSnapshot(lang, userIdOverride, garageIdOverride);
  const nextStored = deleteEquipmentTemplateRecord(snapshot.rawTemplates, templateId, lang);
  await persistEquipmentPatch(
    { equipmentTemplates: nextStored },
    userIdOverride,
    garageIdOverride
  );
}

export async function restoreDefaultEquipmentTemplatesInSettings(
  lang: Language,
  userIdOverride?: string,
  garageIdOverride?: string
): Promise<void> {
  const snapshot = readEquipmentSettingsSnapshot(lang, userIdOverride, garageIdOverride);
  const nextStored = restoreDefaultEquipmentTemplatesRecord(snapshot.rawTemplates);
  await persistEquipmentPatch(
    { equipmentTemplates: nextStored },
    userIdOverride,
    garageIdOverride
  );
}

export async function addCustomEquipmentInSettings(
  label: string,
  category: EquipmentCategoryKey,
  lang: Language,
  userIdOverride?: string,
  garageIdOverride?: string
): Promise<
  | { ok: true; item: CustomEquipmentOption }
  | { ok: false; error: 'empty_label' | 'duplicate_label' }
> {
  const snapshot = readEquipmentSettingsSnapshot(lang, userIdOverride, garageIdOverride);
  const result = addCustomEquipmentRecord(snapshot.customEquipments, label, category);
  if (!result.ok) return result;
  await persistEquipmentPatch(
    { customEquipments: result.nextStored },
    userIdOverride,
    garageIdOverride
  );
  return { ok: true, item: result.item };
}

export async function removeCustomEquipmentInSettings(
  idOrLabel: string,
  lang: Language,
  userIdOverride?: string,
  garageIdOverride?: string
): Promise<void> {
  const snapshot = readEquipmentSettingsSnapshot(lang, userIdOverride, garageIdOverride);
  const nextStored = removeCustomEquipmentRecord(snapshot.customEquipments, idOrLabel);
  await persistEquipmentPatch(
    { customEquipments: nextStored },
    userIdOverride,
    garageIdOverride
  );
}
