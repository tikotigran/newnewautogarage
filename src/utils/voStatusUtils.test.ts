import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_BRAND_PRIMARY_COLOR,
  DEFAULT_BRAND_SECONDARY_COLOR,
  MAX_VO_DESK_STATUSES,
  addCustomVoDeskStatus,
  buildVehicleStatusDropdownOptions,
  computeDynamicInventoryStatusCounts,
  countVehiclesInVoStatus,
  formatVoStatusDeleteBlockedMessage,
  getDefaultVoDeskStatuses,
  getVisibleVoDeskStatuses,
  moveVoDeskStatus,
  normalizeVoDeskStatuses,
  removeCustomVoDeskStatus,
  resolveVehicleStatusBadge,
  toggleVoDeskStatusVisibility,
} from './voStatusUtils';

test('default brand color constants match requested defaults', () => {
  assert.equal(DEFAULT_BRAND_PRIMARY_COLOR, '#294E7A');
  assert.equal(DEFAULT_BRAND_SECONDARY_COLOR, '#f0f7ff');
});

test('getDefaultVoDeskStatuses returns 3 fixed visible statuses', () => {
  const list = getDefaultVoDeskStatuses('ru');
  assert.equal(list.length, 3);
  assert.deepEqual(
    list.map((s) => ({ id: s.id, type: s.type, visible: s.visible })),
    [
      { id: 'preparation', type: 'fixe', visible: true },
      { id: 'repair', type: 'fixe', visible: true },
      { id: 'for_sale', type: 'fixe', visible: true },
    ]
  );
});

test('moveVoDeskStatus reorders statuses up and down safely', () => {
  const initial = getDefaultVoDeskStatuses('ru');
  const upStart = moveVoDeskStatus(initial, 'preparation', 'up');
  assert.equal(upStart.moved, false);

  const movedUp = moveVoDeskStatus(initial, 'for_sale', 'up');
  assert.equal(movedUp.moved, true);
  assert.deepEqual(
    movedUp.list.map((s) => s.id),
    ['preparation', 'for_sale', 'repair']
  );

  const movedDown = moveVoDeskStatus(movedUp.list, 'preparation', 'down');
  assert.equal(movedDown.moved, true);
  assert.deepEqual(
    movedDown.list.map((s) => s.id),
    ['for_sale', 'preparation', 'repair']
  );
});

test('toggleVoDeskStatusVisibility hides and shows statuses in visible list', () => {
  const initial = getDefaultVoDeskStatuses('ru');
  const toggled = toggleVoDeskStatusVisibility(initial, 'repair');
  const visible = getVisibleVoDeskStatuses(toggled, 'ru');
  assert.deepEqual(
    visible.map((s) => s.id),
    ['preparation', 'for_sale']
  );
});

test('addCustomVoDeskStatus enforces 10-status limit and prevents duplicates/empty', () => {
  let list = getDefaultVoDeskStatuses('ru');

  const emptyRes = addCustomVoDeskStatus(list, '   ', 'ru');
  assert.equal(emptyRes.ok, false);
  if (!emptyRes.ok) assert.equal(emptyRes.errorCode, 'empty');

  const dupFixed = addCustomVoDeskStatus(list, 'В продаже', 'ru');
  assert.equal(dupFixed.ok, false);
  if (!dupFixed.ok) assert.equal(dupFixed.errorCode, 'duplicate');

  for (let i = 1; i <= 7; i++) {
    const res = addCustomVoDeskStatus(list, `Статус ${i}`, 'ru');
    assert.equal(res.ok, true);
    if (res.ok) {
      assert.equal(res.added.type, 'libre');
      assert.equal(res.added.visible, true);
      assert.match(res.added.id, /^[a-zA-Z0-9_-]+$/);
      list = res.list;
    }
  }
  assert.equal(list.length, MAX_VO_DESK_STATUSES);

  const overflow = addCustomVoDeskStatus(list, 'Лишний статус', 'ru');
  assert.equal(overflow.ok, false);
  if (!overflow.ok) assert.equal(overflow.errorCode, 'limit_reached');
});

test('removeCustomVoDeskStatus blocks FIXE statuses and blocks libre statuses with active vehicles', () => {
  const base = getDefaultVoDeskStatuses('fr');
  const addedRes = addCustomVoDeskStatus(base, 'Réservé', 'fr');
  assert.equal(addedRes.ok, true);
  if (!addedRes.ok) return;

  const customId = addedRes.added.id;

  // Fixed statuses cannot be removed
  const delFixed = removeCustomVoDeskStatus(addedRes.list, 'preparation', []);
  assert.equal(delFixed.ok, false);
  if (!delFixed.ok) assert.equal(delFixed.errorCode, 'fixed');
  assert.equal(delFixed.list.length, 4);

  // Libre status with 2 active/non-archived vehicles is blocked with exact count
  const activeFleet = [
    { status: customId },
    { status: customId, archived: false },
    { status: 'preparation' },
    { status: customId, archived: true },
  ];
  assert.equal(countVehiclesInVoStatus(activeFleet, customId), 2);
  assert.equal(
    formatVoStatusDeleteBlockedMessage(2),
    "✗ Impossible de supprimer : 2 VO sont encore dans ce statut. Déplacez-les d'abord vers un autre statut."
  );

  const delBlocked = removeCustomVoDeskStatus(addedRes.list, customId, activeFleet);
  assert.equal(delBlocked.ok, false);
  if (!delBlocked.ok) {
    assert.equal(delBlocked.errorCode, 'in_use');
    assert.equal(delBlocked.vehicleCount, 2);
  }
  assert.equal(delBlocked.list.length, 4);

  // Once vehicles are moved away (0 remaining non-archived), deletion succeeds
  const movedFleet = [
    { status: 'for_sale' },
    { status: 'preparation' },
    { status: customId, archived: true },
  ];
  const delCustom = removeCustomVoDeskStatus(addedRes.list, customId, movedFleet);
  assert.equal(delCustom.ok, true);
  assert.equal(delCustom.list.length, 3);
});

test('normalizeVoDeskStatuses restores missing fixed statuses and deduplicates', () => {
  const normalized = normalizeVoDeskStatuses(
    [
      { id: 'for_sale', label: 'Vente', visible: false, type: 'libre' },
      { id: 'vo_sav', label: 'SAV', visible: true, type: 'libre' },
    ],
    'fr'
  );
  assert.equal(normalized.length, 4);
  assert.equal(normalized[0].id, 'for_sale');
  assert.equal(normalized[0].type, 'fixe');
  assert.equal(normalized[0].visible, false);
  assert.equal(normalized[1].id, 'vo_sav');
  assert.equal(normalized[1].type, 'libre');
  assert.ok(normalized.some((s) => s.id === 'preparation' && s.type === 'fixe'));
  assert.ok(normalized.some((s) => s.id === 'repair' && s.type === 'fixe'));
});

test('computeDynamicInventoryStatusCounts counts active vehicles across custom statuses', () => {
  const statuses = [
    ...getDefaultVoDeskStatuses('ru'),
    { id: 'vo_reserve', label: 'Réservé', visible: true, type: 'libre' as const },
  ];
  const counts = computeDynamicInventoryStatusCounts(
    [
      { status: 'preparation' },
      { status: 'vo_reserve' },
      { status: 'vo_reserve' },
      { status: 'sold' },
    ],
    statuses
  );
  assert.equal(counts.all, 3);
  assert.equal(counts.byStatus.preparation, 1);
  assert.equal(counts.byStatus.repair, 0);
  assert.equal(counts.byStatus.for_sale, 0);
  assert.equal(counts.byStatus.vo_reserve, 2);
});

test('buildVehicleStatusDropdownOptions and resolveVehicleStatusBadge include custom libre statuses', () => {
  const statuses = [
    ...getDefaultVoDeskStatuses('fr'),
    { id: 'vo_reserve', label: 'Réservé', visible: true, type: 'libre' as const },
  ];
  const mockTranslate = (k: 'statusPreparation' | 'statusRepair' | 'statusForSale' | 'statusSold') =>
    ({
      statusPreparation: 'En préparation',
      statusRepair: 'En réparation',
      statusForSale: 'En vente',
      statusSold: 'Vendu',
    })[k];

  const options = buildVehicleStatusDropdownOptions(statuses, 'vo_reserve', 'fr', mockTranslate);
  assert.deepEqual(
    options.map((o) => o.value),
    ['preparation', 'repair', 'for_sale', 'vo_reserve', 'sold']
  );

  const badge = resolveVehicleStatusBadge('vo_reserve', statuses, 'fr', mockTranslate);
  assert.equal(badge.label, 'Réservé');
});
