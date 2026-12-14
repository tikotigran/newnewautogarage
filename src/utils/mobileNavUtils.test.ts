import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildQuickVehicleSelectOptions,
  formatQuickVehicleOptionLabel,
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

  it('builds 5 mobile bottom navigation items and highlights active action or route cleanly', () => {
    const ownerItems = resolveMobileBottomNavItems({
      activeView: 'desktop',
      mobileSidebarOpen: false,
      activeQuickModal: null,
      hasOpenedGarage: true,
      canSeeOwnerFinances: true,
      featureFlags: { expenseAnalytics: true },
      permissions: {
        canAddVehicles: true,
        canEditAndSellVehicles: true,
        canCreateDocsAndWarranty: true,
        canUseChecklistAndReminders: true,
      },
      lang: 'ru',
    });

    assert.equal(ownerItems.length, 5);
    assert.deepEqual(
      ownerItems.map((i) => i.label),
      ['Склад', '+ Расход', 'Задача', 'Напоминание', 'Меню']
    );
    assert.deepEqual(
      ownerItems.map((i) => i.id),
      ['inventory', 'expenses', 'task', 'reminder', 'menu']
    );
    assert.equal(ownerItems[0].active, true);
    assert.equal(ownerItems.every((i) => !i.disabled), true);

    const taskModalOpen = resolveMobileBottomNavItems({
      activeView: 'desktop',
      mobileSidebarOpen: false,
      activeQuickModal: 'task',
      hasOpenedGarage: true,
      canSeeOwnerFinances: true,
      featureFlags: { expenseAnalytics: true },
      permissions: {
        canAddVehicles: true,
        canEditAndSellVehicles: true,
        canCreateDocsAndWarranty: true,
        canUseChecklistAndReminders: true,
      },
      lang: 'ru',
    });
    assert.equal(taskModalOpen[0].active, false);
    assert.equal(taskModalOpen[2].active, true);

    const restrictedEmployee = resolveMobileBottomNavItems({
      activeView: 'desktop',
      mobileSidebarOpen: false,
      hasOpenedGarage: true,
      canSeeOwnerFinances: false,
      featureFlags: { expenseAnalytics: true },
      permissions: {
        canAddVehicles: false,
        canEditAndSellVehicles: false,
        canCreateDocsAndWarranty: false,
        canUseChecklistAndReminders: false,
      },
      lang: 'ru',
    });
    assert.equal(restrictedEmployee[0].active, true);
    assert.equal(restrictedEmployee[1].disabled, true);
    assert.equal(restrictedEmployee[2].disabled, true);
    assert.equal(restrictedEmployee[3].disabled, true);
    assert.equal(restrictedEmployee[4].disabled, false);

    const sheetOpenItems = resolveMobileBottomNavItems({
      activeView: 'desktop',
      mobileSidebarOpen: true,
      hasOpenedGarage: true,
      canSeeOwnerFinances: true,
      featureFlags: { expenseAnalytics: true },
      permissions: {
        canAddVehicles: true,
        canEditAndSellVehicles: true,
        canCreateDocsAndWarranty: true,
        canUseChecklistAndReminders: true,
      },
      lang: 'ru',
    });
    assert.equal(sheetOpenItems[0].active, false);
    assert.equal(sheetOpenItems[4].active, true);
  });

  it('formats vehicle dropdown options with make, model, plate and leading unlinked option', () => {
    assert.equal(
      formatQuickVehicleOptionLabel({
        make: 'Peugeot',
        model: '308',
        registrationNumber: 'AA-123-BB',
      }),
      'Peugeot 308 · AA-123-BB'
    );
    assert.equal(
      formatQuickVehicleOptionLabel({
        make: 'Renault',
        model: 'Clio',
        registrationNumber: '',
      }),
      'Renault Clio'
    );

    const options = buildQuickVehicleSelectOptions(
      [
        { id: 'v1', make: 'Audi', model: 'A3', registrationNumber: 'CC-333-DD', status: 'sold' },
        { id: 'v2', make: 'BMW', model: '320d', registrationNumber: 'BB-222-CC', status: 'for_sale' },
      ],
      '— Без привязки к авто —'
    );
    assert.deepEqual(options, [
      { value: '', label: '— Без привязки к авто —' },
      { value: 'v2', label: 'BMW 320d · BB-222-CC' },
      { value: 'v1', label: 'Audi A3 · CC-333-DD' },
    ]);
  });
});

