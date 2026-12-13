import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCustomEquipmentRecord,
  applyEquipmentTemplate,
  clearEquipmentCategory,
  createEquipmentTemplateRecord,
  deleteEquipmentTemplateRecord,
  EQUIPMENT_CATALOG,
  EQUIPMENT_CATEGORY_KEYS,
  EQUIPMENT_SUBGROUPS,
  filterEquipmentByCategoryAndSearch,
  filterEquipmentSubgroupsByCategoryAndSearch,
  getEquipmentCountByCategory,
  groupEquipmentsByCategory,
  hasDeletedDefaultEquipmentTemplates,
  mergeEquipmentTemplatesWithDefaults,
  removeCustomEquipmentRecord,
  renameEquipmentTemplateRecord,
  resolveEquipmentCategory,
  restoreDefaultEquipmentTemplatesRecord,
  sanitizeStringList,
  selectAllEquipmentInCategory,
  toggleEquipmentItem,
  updateEquipmentTemplateItemsRecord,
  VEHICLE_REPAIRS_OPTIONS,
  VEHICLE_SEAT_MATERIAL_OPTIONS,
} from './vehicleEquipmentCatalog';

test('EQUIPMENT_CATALOG and EQUIPMENT_SUBGROUPS cover all 6 categories without duplicate items', () => {
  assert.deepEqual(EQUIPMENT_CATEGORY_KEYS, [
    'Extérieur',
    'Intérieur',
    'Confort',
    'Sécurité',
    'Antivol',
    'Autres',
  ]);

  const seen = new Set<string>();
  for (const category of EQUIPMENT_CATEGORY_KEYS) {
    const subgroups = EQUIPMENT_SUBGROUPS[category];
    assert.ok(subgroups.length >= 2, `${category} should have at least 2 logical subgroups`);

    const items = EQUIPMENT_CATALOG[category];
    assert.ok(items.length >= 12, `${category} should have expanded items`);
    for (const item of items) {
      const key = item.trim().toLowerCase();
      assert.equal(seen.has(key), false, `Duplicate equipment option: ${item}`);
      seen.add(key);
    }
  }
});

test('VEHICLE_REPAIRS_OPTIONS and VEHICLE_SEAT_MATERIAL_OPTIONS match exact requested values', () => {
  assert.equal(VEHICLE_REPAIRS_OPTIONS.length, 18);
  assert.deepEqual([...VEHICLE_REPAIRS_OPTIONS], [
    'Amortisseurs',
    'Batterie',
    'Boite de vitesses',
    'Carburateur',
    'Carrosserie',
    'Démarreur',
    'Direction',
    'Distribution',
    'Échappement',
    'Embrayage',
    'Freins',
    'Injection',
    'Moteur',
    'Peinture',
    'Pneus',
    'Radiateur',
    'Suspension',
    'Transmission',
  ]);

  assert.deepEqual([...VEHICLE_SEAT_MATERIAL_OPTIONS], [
    'Alcantara',
    'Cuir',
    'Cuir/alcantara',
    'Cuir/tissu',
    'Drap',
    'Simili cuir',
    'Tissu',
  ]);
});

test('sanitizeStringList trims, deduplicates case/accent-insensitively, and ignores invalid entries', () => {
  const cleaned = sanitizeStringList([
    '  ABS ',
    '',
    null,
    'abs',
    'Phares LED',
    'Phares  LED',
    'Climatisation automatique',
  ]);
  assert.deepEqual(cleaned, ['ABS', 'Phares LED', 'Climatisation automatique']);
});

test('getEquipmentCountByCategory, toggleEquipmentItem, selectAllEquipmentInCategory, and clearEquipmentCategory behave accurately', () => {
  let selected: string[] = [];
  selected = toggleEquipmentItem(selected, 'Phares LED');
  selected = toggleEquipmentItem(selected, 'Caméra de recul');
  selected = toggleEquipmentItem(selected, 'ABS');
  selected = toggleEquipmentItem(selected, 'Alarme volumétrique / périmétrique');

  const counts = getEquipmentCountByCategory(selected);
  assert.equal(counts['Extérieur'], 2);
  assert.equal(counts['Sécurité'], 1);
  assert.equal(counts['Antivol'], 1);
  assert.equal(counts['Confort'], 0);

  const afterClearExt = clearEquipmentCategory(selected, 'Extérieur');
  assert.deepEqual(afterClearExt, ['ABS', 'Alarme volumétrique / périmétrique']);

  const afterToggleOff = toggleEquipmentItem(afterClearExt, 'ABS');
  assert.deepEqual(afterToggleOff, ['Alarme volumétrique / périmétrique']);

  const afterSelectAllAntivol = selectAllEquipmentInCategory(afterToggleOff, 'Antivol');
  assert.equal(
    getEquipmentCountByCategory(afterSelectAllAntivol)['Antivol'],
    EQUIPMENT_CATALOG['Antivol'].length
  );
});

test('filterEquipmentByCategoryAndSearch and subgroup filtering perform accent-insensitive filtering', () => {
  const filtered = filterEquipmentByCategoryAndSearch('Extérieur', 'camera');
  assert.ok(filtered.includes('Caméra de recul'));
  assert.ok(filtered.includes('Caméra 360°'));

  const subgroups = filterEquipmentSubgroupsByCategoryAndSearch('Extérieur', 'camera', undefined, 'ru');
  assert.equal(subgroups.length, 1);
  assert.equal(subgroups[0].label, 'Парковка и камеры');
  assert.ok(subgroups[0].items.includes('Caméra de recul'));

  const grouped = groupEquipmentsByCategory([
    'Double des clés',
    'ABS',
    'Phares LED',
    'Option personnalisée',
  ]);
  assert.deepEqual(grouped, [
    { category: 'Extérieur', items: ['Phares LED'] },
    { category: 'Sécurité', items: ['ABS'] },
    { category: 'Autres', items: ['Double des clés', 'Option personnalisée'] },
  ]);
});

test('equipment templates CRUD supports creating, applying, renaming, updating, deleting defaults, and restoring', () => {
  const initial = mergeEquipmentTemplatesWithDefaults([], 'ru');
  assert.deepEqual(
    initial.map((t) => t.name),
    ['Базовая', 'Комфорт', 'Максимальная']
  );

  // Applying a template produces sanitized items
  const applied = applyEquipmentTemplate(initial[0]);
  assert.ok(applied.includes('ABS'));
  assert.ok(applied.includes('Climatisation manuelle'));

  // Validation checks
  assert.deepEqual(createEquipmentTemplateRecord([], '   ', ['ABS'], 'ru'), {
    ok: false,
    error: 'empty_name',
  });
  assert.deepEqual(createEquipmentTemplateRecord([], 'Городской пакет', [], 'ru'), {
    ok: false,
    error: 'empty_items',
  });
  assert.deepEqual(createEquipmentTemplateRecord([], 'базовая', ['ABS'], 'ru'), {
    ok: false,
    error: 'duplicate_name',
  });

  // Create custom template
  const created = createEquipmentTemplateRecord(
    [],
    'Зимний пакет',
    ['Sièges chauffants', 'Volant chauffant', 'Pare-brise chauffant'],
    'ru'
  );
  assert.equal(created.ok, true);
  if (!created.ok) return;

  let stored = created.nextStored;
  let merged = mergeEquipmentTemplatesWithDefaults(stored, 'ru');
  assert.equal(merged.length, 4);
  assert.equal(merged[3].name, 'Зимний пакет');

  // Rename default template and update its items
  const renamed = renameEquipmentTemplateRecord(stored, 'tpl_eq_basic', 'Старт', 'ru');
  assert.equal(renamed.ok, true);
  if (!renamed.ok) return;
  stored = renamed.nextStored;

  const updatedItems = updateEquipmentTemplateItemsRecord(
    stored,
    'tpl_eq_basic',
    ['ABS', 'Phares LED'],
    'ru'
  );
  assert.equal(updatedItems.ok, true);
  if (!updatedItems.ok) return;
  stored = updatedItems.nextStored;

  merged = mergeEquipmentTemplatesWithDefaults(stored, 'ru');
  assert.equal(merged[0].name, 'Старт');
  assert.deepEqual(merged[0].items, ['ABS', 'Phares LED']);

  // Delete a default template (tombstoned) and a custom template (removed)
  stored = deleteEquipmentTemplateRecord(stored, 'tpl_eq_max', 'ru');
  assert.equal(hasDeletedDefaultEquipmentTemplates(stored), true);
  stored = deleteEquipmentTemplateRecord(stored, created.template.id, 'ru');

  merged = mergeEquipmentTemplatesWithDefaults(stored, 'ru');
  assert.deepEqual(
    merged.map((t) => t.id),
    ['tpl_eq_basic', 'tpl_eq_comfort']
  );

  // Restore defaults brings back tpl_eq_max without resurrecting deleted custom template
  stored = restoreDefaultEquipmentTemplatesRecord(stored);
  assert.equal(hasDeletedDefaultEquipmentTemplates(stored), false);
  merged = mergeEquipmentTemplatesWithDefaults(stored, 'ru');
  assert.equal(merged.length, 3);
});

test('custom equipment options persist into their chosen category and support filtering & deletion', () => {
  const added = addCustomEquipmentRecord([], 'Chauffage de pare-brise arrière', 'Extérieur');
  assert.equal(added.ok, true);
  if (!added.ok) return;

  assert.deepEqual(addCustomEquipmentRecord(added.nextStored, 'Phares LED', 'Extérieur'), {
    ok: false,
    error: 'duplicate_label',
  });
  assert.deepEqual(
    addCustomEquipmentRecord(added.nextStored, 'chauffage de pare-brise arriere', 'Extérieur'),
    {
      ok: false,
      error: 'duplicate_label',
    }
  );

  assert.equal(resolveEquipmentCategory('Chauffage de pare-brise arrière', added.nextStored), 'Extérieur');
  const subgroups = filterEquipmentSubgroupsByCategoryAndSearch(
    'Extérieur',
    'pare-brise',
    added.nextStored,
    'ru'
  );
  assert.ok(subgroups.some((g) => g.isCustom && g.items.includes('Chauffage de pare-brise arrière')));

  const grouped = groupEquipmentsByCategory(
    ['Chauffage de pare-brise arrière', 'ABS'],
    added.nextStored
  );
  assert.deepEqual(grouped, [
    { category: 'Extérieur', items: ['Chauffage de pare-brise arrière'] },
    { category: 'Sécurité', items: ['ABS'] },
  ]);

  const afterRemove = removeCustomEquipmentRecord(added.nextStored, 'Chauffage de pare-brise arrière');
  assert.equal(afterRemove.length, 0);
});
