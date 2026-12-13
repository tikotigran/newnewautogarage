import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearEquipmentCategory,
  EQUIPMENT_CATALOG,
  EQUIPMENT_CATEGORY_KEYS,
  filterEquipmentByCategoryAndSearch,
  getEquipmentCountByCategory,
  groupEquipmentsByCategory,
  sanitizeStringList,
  toggleEquipmentItem,
  VEHICLE_REPAIRS_OPTIONS,
  VEHICLE_SEAT_MATERIAL_OPTIONS,
} from './vehicleEquipmentCatalog';

test('EQUIPMENT_CATALOG covers all 6 categories without duplicate items', () => {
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
    const items = EQUIPMENT_CATALOG[category];
    assert.ok(items.length >= 6, `${category} should have standard items`);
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

test('getEquipmentCountByCategory, toggleEquipmentItem, and clearEquipmentCategory behave accurately', () => {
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
});

test('filterEquipmentByCategoryAndSearch performs accent-insensitive filtering and groupEquipmentsByCategory preserves canonical order', () => {
  const filtered = filterEquipmentByCategoryAndSearch('Extérieur', 'camera');
  assert.ok(filtered.includes('Caméra de recul'));
  assert.ok(filtered.includes('Caméra 360°'));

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
