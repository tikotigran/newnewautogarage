import { FeatureFlagsConfig, TeamPermissions } from '../types/garage';

export type ContactsNavTarget = 'clients' | 'suppliers';
export type DocsLegalNavTarget = 'documents' | 'police_book' | 'warranty';
export type GearMenuNavTarget = 'settings' | 'exports' | 'admin';

export const CONTACTS_VIEWS: readonly ContactsNavTarget[] = [
  'clients',
  'suppliers',
];

export const DOCS_LEGAL_VIEWS: readonly DocsLegalNavTarget[] = [
  'documents',
  'police_book',
  'warranty',
];

export const GEAR_MENU_VIEWS: readonly GearMenuNavTarget[] = [
  'settings',
  'exports',
  'admin',
];

export function isContactsActiveView(view: string): boolean {
  return (CONTACTS_VIEWS as readonly string[]).includes(view);
}

export function isDocsLegalActiveView(view: string): boolean {
  return (DOCS_LEGAL_VIEWS as readonly string[]).includes(view);
}

export function isGearMenuActiveView(view: string): boolean {
  return (GEAR_MENU_VIEWS as readonly string[]).includes(view);
}

export interface SidebarSectionVisibility {
  visibleContactsIds: ContactsNavTarget[];
  showContactsGroup: boolean;
  visibleDocsLegalIds: DocsLegalNavTarget[];
  showDocsLegalGroup: boolean;
  showShowroomItem: boolean;
  showSoldVehiclesItem: boolean;
  visibleGearMenuIds: GearMenuNavTarget[];
  showGearButton: boolean;
}

export function resolveSidebarSectionVisibility(params: {
  hasOpenedGarage: boolean;
  featureFlags: Pick<
    FeatureFlagsConfig,
    'documentsModule' | 'exportsBackup' | 'suppliersModule'
  >;
  isEmployee: boolean;
  isSuperAdmin: boolean;
  canSeeOwnerFinances: boolean;
  permissions: Pick<
    TeamPermissions,
    'canCreateDocsAndWarranty' | 'canEditAndSellVehicles'
  >;
}): SidebarSectionVisibility {
  const {
    hasOpenedGarage,
    featureFlags,
    isEmployee,
    isSuperAdmin,
    canSeeOwnerFinances,
    permissions,
  } = params;

  const visibleContactsIds: ContactsNavTarget[] = [];
  if (hasOpenedGarage) {
    visibleContactsIds.push('clients');
  }
  if (hasOpenedGarage && featureFlags.suppliersModule && canSeeOwnerFinances) {
    visibleContactsIds.push('suppliers');
  }

  const visibleDocsLegalIds: DocsLegalNavTarget[] = [];
  if (hasOpenedGarage && featureFlags.documentsModule) {
    visibleDocsLegalIds.push('documents');
  }
  if (hasOpenedGarage && canSeeOwnerFinances) {
    visibleDocsLegalIds.push('police_book');
  }
  if (hasOpenedGarage && permissions.canCreateDocsAndWarranty) {
    visibleDocsLegalIds.push('warranty');
  }

  const visibleGearMenuIds: GearMenuNavTarget[] = [];
  if (!isEmployee) {
    visibleGearMenuIds.push('settings');
  }
  if (hasOpenedGarage && featureFlags.exportsBackup && canSeeOwnerFinances) {
    visibleGearMenuIds.push('exports');
  }
  if (isSuperAdmin && !isEmployee) {
    visibleGearMenuIds.push('admin');
  }

  return {
    visibleContactsIds,
    showContactsGroup: visibleContactsIds.length > 0,
    visibleDocsLegalIds,
    showDocsLegalGroup: visibleDocsLegalIds.length > 0,
    showShowroomItem:
      hasOpenedGarage && (!isEmployee || Boolean(permissions.canEditAndSellVehicles)),
    showSoldVehiclesItem: hasOpenedGarage,
    visibleGearMenuIds,
    showGearButton: visibleGearMenuIds.length > 0,
  };
}
