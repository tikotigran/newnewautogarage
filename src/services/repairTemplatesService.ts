import { auth } from './firebase';
import {
  getActiveGarageId,
  getGarageSettings,
  saveGarageSettings,
} from './garageService';
import { getActiveTeamSession } from './teamService';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';
import {
  CompletedRepairTemplate,
  createRepairTemplateRecord,
  deleteRepairTemplateRecord,
  hasDeletedDefaultRepairTemplates,
  mergeRepairTemplatesWithDefaults,
  renameRepairTemplateRecord,
  restoreDefaultRepairTemplatesRecord,
  sanitizeRepairTemplates,
} from '../utils/completedRepairsUtils';

export interface RepairTemplatesSnapshot {
  rawTemplates: CompletedRepairTemplate[];
  templates: CompletedRepairTemplate[];
  hasDeletedDefaults: boolean;
  canManageTemplates: boolean;
}

export function resolveRepairTemplatesScope(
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

export function readRepairTemplatesSnapshot(
  userIdOverride?: string,
  garageIdOverride?: string
): RepairTemplatesSnapshot {
  const { garageId, canManageTemplates } = resolveRepairTemplatesScope(
    userIdOverride,
    garageIdOverride
  );
  const settings = getGarageSettings(garageId);
  const rawTemplates = sanitizeRepairTemplates(settings.completedRepairTemplates);

  return {
    rawTemplates,
    templates: mergeRepairTemplatesWithDefaults(rawTemplates),
    hasDeletedDefaults: hasDeletedDefaultRepairTemplates(rawTemplates),
    canManageTemplates,
  };
}

async function persistRepairTemplates(
  nextStored: CompletedRepairTemplate[],
  userIdOverride?: string,
  garageIdOverride?: string
): Promise<void> {
  const { ownerUid, garageId, canManageTemplates } = resolveRepairTemplatesScope(
    userIdOverride,
    garageIdOverride
  );
  if (!canManageTemplates) return;

  const current = getGarageSettings(garageId);
  await saveGarageSettings(
    {
      ...current,
      completedRepairTemplates: nextStored,
    },
    ownerUid,
    garageId
  );
}

export async function createRepairTemplateInSettings(
  name: string,
  userIdOverride?: string,
  garageIdOverride?: string
): Promise<
  | { ok: true; template: CompletedRepairTemplate }
  | { ok: false; error: 'empty_name' | 'duplicate_name' | 'limit_reached' }
> {
  const snapshot = readRepairTemplatesSnapshot(userIdOverride, garageIdOverride);
  const result = createRepairTemplateRecord(snapshot.rawTemplates, name);
  if (!result.ok) return result;
  await persistRepairTemplates(result.nextStored, userIdOverride, garageIdOverride);
  return { ok: true, template: result.template };
}

export async function renameRepairTemplateInSettings(
  templateId: string,
  nextName: string,
  userIdOverride?: string,
  garageIdOverride?: string
): Promise<
  | { ok: true; previousName: string; nextName: string }
  | { ok: false; error: 'empty_name' | 'duplicate_name' | 'not_found' }
> {
  const snapshot = readRepairTemplatesSnapshot(userIdOverride, garageIdOverride);
  const result = renameRepairTemplateRecord(snapshot.rawTemplates, templateId, nextName);
  if (!result.ok) return result;
  await persistRepairTemplates(result.nextStored, userIdOverride, garageIdOverride);
  return {
    ok: true,
    previousName: result.previousName,
    nextName: result.nextName,
  };
}

export async function deleteRepairTemplateInSettings(
  templateId: string,
  userIdOverride?: string,
  garageIdOverride?: string
): Promise<void> {
  const snapshot = readRepairTemplatesSnapshot(userIdOverride, garageIdOverride);
  const nextStored = deleteRepairTemplateRecord(snapshot.rawTemplates, templateId);
  await persistRepairTemplates(nextStored, userIdOverride, garageIdOverride);
}

export async function restoreDefaultRepairTemplatesInSettings(
  userIdOverride?: string,
  garageIdOverride?: string
): Promise<void> {
  const snapshot = readRepairTemplatesSnapshot(userIdOverride, garageIdOverride);
  const nextStored = restoreDefaultRepairTemplatesRecord(snapshot.rawTemplates);
  await persistRepairTemplates(nextStored, userIdOverride, garageIdOverride);
}
