import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveMobileBottomNavItems,
  resolveMobileHeaderTitle,
} from './mobileNavUtils';

describe('mobileNavUtils', () => {
  it('resolves localized compact header titles across active views and vehicle detail', () => {
    assert.equal(
      resolveMobileHeaderTitle({
        activeView: 'desktop',
        hasSelectedVehicle: false,
        lang: 'ru',
      }),
      'Склад'
    );
    assert.equal(
      resolveMobileHeaderTitle({
        activeView: 'desktop',
        hasSelectedVehicle: true,
        selectedVehicleTitle: 'Volkswagen Golf VII',
        lang: 'ru',
      }),
      'Volkswagen Golf VII'
    );
    assert.equal(
      resolveMobileHeaderTitle({
        activeView: 'suppliers',
        hasSelectedVehicle: false,
        lang: 'ru',
      }),
      'Поставщики'
    );
    assert.equal(
      resolveMobileHeaderTitle({
        activeView: 'analytics',
        hasSelectedVehicle: false,
        lang: 'fr',
      }),
      'Finances & P&L'
    );
  });

  it('builds 4 mobile bottom navigation items and highlights active route cleanly', () => {
    const ownerItems = resolveMobileBottomNavItems({
      activeView: 'suppliers',
      mobileSidebarOpen: false,
      hasOpenedGarage: true,
      canSeeOwnerFinances: true,
      featureFlags: { expenseAnalytics: true },
      permissions: { canCreateDocsAndWarranty: true },
      lang: 'ru',
    });

    assert.equal(ownerItems.length, 4);
    assert.deepEqual(
      ownerItems.map((i) => i.label),
      ['Склад', 'Контакты', 'Финансы', 'Меню']
    );
    assert.equal(ownerItems[1].active, true);
    assert.equal(ownerItems[2].target, 'analytics');
    assert.equal(ownerItems[2].disabled, false);

    const restrictedEmployee = resolveMobileBottomNavItems({
      activeView: 'desktop',
      mobileSidebarOpen: false,
      hasOpenedGarage: true,
      canSeeOwnerFinances: false,
      featureFlags: { expenseAnalytics: true },
      permissions: { canCreateDocsAndWarranty: false },
      lang: 'ru',
    });
    assert.equal(restrictedEmployee[0].active, true);
    assert.equal(restrictedEmployee[2].disabled, true);

    const drawerOpenItems = resolveMobileBottomNavItems({
      activeView: 'desktop',
      mobileSidebarOpen: true,
      hasOpenedGarage: true,
      canSeeOwnerFinances: true,
      featureFlags: { expenseAnalytics: true },
      permissions: { canCreateDocsAndWarranty: true },
      lang: 'ru',
    });
    assert.equal(drawerOpenItems[0].active, false);
    assert.equal(drawerOpenItems[3].active, true);
  });
});
