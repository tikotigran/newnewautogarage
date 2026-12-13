import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isContactsActiveView,
  isDocsLegalActiveView,
  isGearMenuActiveView,
  resolveSidebarSectionVisibility,
} from './sidebarNavUtils';

describe('sidebarNavUtils', () => {
  it('identifies active views belonging to Contacts, Documents & Law, and Gear menu', () => {
    assert.equal(isContactsActiveView('clients'), true);
    assert.equal(isContactsActiveView('suppliers'), true);
    assert.equal(isContactsActiveView('desktop'), false);
    assert.equal(isContactsActiveView('documents'), false);

    assert.equal(isDocsLegalActiveView('documents'), true);
    assert.equal(isDocsLegalActiveView('police_book'), true);
    assert.equal(isDocsLegalActiveView('warranty'), true);
    assert.equal(isDocsLegalActiveView('desktop'), false);
    assert.equal(isDocsLegalActiveView('showroom'), false);

    assert.equal(isGearMenuActiveView('settings'), true);
    assert.equal(isGearMenuActiveView('exports'), true);
    assert.equal(isGearMenuActiveView('admin'), true);
    assert.equal(isGearMenuActiveView('documents'), false);
  });

  it('resolves Contacts, Documents & Law, and bottom gear menu visibility for owner and superadmin', () => {
    const ownerRes = resolveSidebarSectionVisibility({
      hasOpenedGarage: true,
      featureFlags: { documentsModule: true, exportsBackup: true, suppliersModule: true },
      isEmployee: false,
      isSuperAdmin: false,
      canSeeOwnerFinances: true,
      permissions: { canCreateDocsAndWarranty: true, canEditAndSellVehicles: true },
    });

    assert.deepEqual(ownerRes.visibleContactsIds, ['clients', 'suppliers']);
    assert.equal(ownerRes.showContactsGroup, true);
    assert.deepEqual(ownerRes.visibleDocsLegalIds, ['documents', 'police_book', 'warranty']);
    assert.equal(ownerRes.showDocsLegalGroup, true);
    assert.equal(ownerRes.showShowroomItem, true);
    assert.deepEqual(ownerRes.visibleGearMenuIds, ['settings', 'exports']);
    assert.equal(ownerRes.showGearButton, true);

    const superAdminRes = resolveSidebarSectionVisibility({
      hasOpenedGarage: true,
      featureFlags: { documentsModule: true, exportsBackup: true, suppliersModule: false },
      isEmployee: false,
      isSuperAdmin: true,
      canSeeOwnerFinances: true,
      permissions: { canCreateDocsAndWarranty: true, canEditAndSellVehicles: true },
    });
    assert.deepEqual(superAdminRes.visibleContactsIds, ['clients']);
    assert.deepEqual(superAdminRes.visibleGearMenuIds, ['settings', 'exports', 'admin']);
  });

  it('respects employee permissions for Contacts, Documents & Law, Showroom, and bottom gear menu', () => {
    const restrictedEmployee = resolveSidebarSectionVisibility({
      hasOpenedGarage: true,
      featureFlags: { documentsModule: true, exportsBackup: true, suppliersModule: true },
      isEmployee: true,
      isSuperAdmin: false,
      canSeeOwnerFinances: false,
      permissions: { canCreateDocsAndWarranty: true, canEditAndSellVehicles: false },
    });

    assert.deepEqual(restrictedEmployee.visibleContactsIds, ['clients']);
    assert.equal(restrictedEmployee.showContactsGroup, true);
    assert.deepEqual(restrictedEmployee.visibleDocsLegalIds, ['documents', 'warranty']);
    assert.equal(restrictedEmployee.showShowroomItem, false);
    assert.deepEqual(restrictedEmployee.visibleGearMenuIds, []);
    assert.equal(restrictedEmployee.showGearButton, false);

    const financeEmployee = resolveSidebarSectionVisibility({
      hasOpenedGarage: true,
      featureFlags: { documentsModule: true, exportsBackup: true, suppliersModule: true },
      isEmployee: true,
      isSuperAdmin: true,
      canSeeOwnerFinances: true,
      permissions: { canCreateDocsAndWarranty: false, canEditAndSellVehicles: true },
    });

    assert.deepEqual(financeEmployee.visibleContactsIds, ['clients', 'suppliers']);
    assert.deepEqual(financeEmployee.visibleDocsLegalIds, ['documents', 'police_book']);
    assert.equal(financeEmployee.showShowroomItem, true);
    assert.deepEqual(financeEmployee.visibleGearMenuIds, ['exports']);
    assert.equal(financeEmployee.showGearButton, true);
  });
});
