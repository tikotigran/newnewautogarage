import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRepairTemplateRecord,
  deleteRepairTemplateRecord,
  formatCompletedRepairEntry,
  getDefaultRepairTemplates,
  hasDeletedDefaultRepairTemplates,
  isCompletedRepairSelected,
  mergeRepairTemplatesWithDefaults,
  parseCompletedRepairEntry,
  removeCompletedRepairEntry,
  renameRepairTemplateRecord,
  restoreDefaultRepairTemplatesRecord,
  sanitizeCompletedRepairsList,
  toggleCompletedRepairTemplate,
  updateCompletedRepairDate,
  upsertCompletedRepairEntry,
} from './completedRepairsUtils';

test('starter repair templates include requested core automotive works', () => {
  const defaults = getDefaultRepairTemplates();
  const names = defaults.map((t) => t.name);
  for (const expected of [
    'Kit distribution',
    'Disques et freins',
    'Vidange et filtres',
    'Batterie',
    'Embrayage',
    'Pneus',
  ]) {
    assert.ok(names.includes(expected), `Expected starter template ${expected}`);
  }
});

test('formatCompletedRepairEntry and parseCompletedRepairEntry support optional dates cleanly', () => {
  const withoutDate = formatCompletedRepairEntry('Batterie');
  assert.equal(withoutDate, 'Batterie');
  assert.deepEqual(parseCompletedRepairEntry(withoutDate, 'fr'), {
    raw: 'Batterie',
    label: 'Batterie',
  });

  const withDate = formatCompletedRepairEntry('Kit distribution', '2026-12-12');
  assert.equal(withDate, 'Kit distribution — 12/12/2026');

  const parsedFr = parseCompletedRepairEntry(withDate, 'fr');
  assert.equal(parsedFr.label, 'Kit distribution');
  assert.equal(parsedFr.dateIso, '2026-12-12');
  assert.equal(parsedFr.displayDate, '12/12/2026');

  const parsedRu = parseCompletedRepairEntry('Kit distribution — 12/12/2026', 'ru');
  assert.equal(parsedRu.label, 'Kit distribution');
  assert.equal(parsedRu.dateIso, '2026-12-12');
  assert.equal(parsedRu.displayDate, '12.12.2026');

  const parsedDot = parseCompletedRepairEntry('Vidange et filtres - 05.11.2026', 'fr');
  assert.equal(parsedDot.label, 'Vidange et filtres');
  assert.equal(parsedDot.dateIso, '2026-11-05');
  assert.equal(parsedDot.displayDate, '05/11/2026');
});

test('sanitizeCompletedRepairsList deduplicates by work title and preserves optional dates', () => {
  const cleaned = sanitizeCompletedRepairsList([
    '  Batterie ',
    'batterie',
    'Kit distribution — 2026-12-12',
    'kit distribution',
    '',
    null,
  ]);
  assert.deepEqual(cleaned, ['Batterie', 'Kit distribution — 12/12/2026']);
});

test('toggleCompletedRepairTemplate, upsertCompletedRepairEntry, updateCompletedRepairDate, and removeCompletedRepairEntry work seamlessly', () => {
  let list: string[] = [];
  list = toggleCompletedRepairTemplate(list, 'Batterie');
  assert.deepEqual(list, ['Batterie']);
  assert.equal(isCompletedRepairSelected(list, 'Batterie'), true);

  list = upsertCompletedRepairEntry(list, 'Kit distribution', '2026-12-12');
  assert.deepEqual(list, ['Batterie', 'Kit distribution — 12/12/2026']);

  // Attach date to an existing dateless entry
  list = updateCompletedRepairDate(list, 'Batterie', '2026-11-01');
  assert.deepEqual(list, ['Batterie — 01/11/2026', 'Kit distribution — 12/12/2026']);

  // Clear date back to dateless
  list = updateCompletedRepairDate(list, 'Kit distribution — 12/12/2026', '');
  assert.deepEqual(list, ['Batterie — 01/11/2026', 'Kit distribution']);

  // Toggle off template removes regardless of whether a date was attached
  list = toggleCompletedRepairTemplate(list, 'Batterie');
  assert.deepEqual(list, ['Kit distribution']);

  list = removeCompletedRepairEntry(list, 'Kit distribution');
  assert.deepEqual(list, []);
});

test('repair template CRUD supports creating, renaming, deleting (including defaults via tombstones), and restoring', () => {
  const created = createRepairTemplateRecord([], '  Remplacement turbo ');
  assert.equal(created.ok, true);
  if (!created.ok) return;

  assert.equal(created.template.name, 'Remplacement turbo');
  let stored = created.nextStored;

  const duplicate = createRepairTemplateRecord(stored, 'remplacement TURBO');
  assert.equal(duplicate.ok, false);
  if (!duplicate.ok) assert.equal(duplicate.error, 'duplicate_name');

  // Rename a default template
  const renamedDefault = renameRepairTemplateRecord(stored, 'tpl_rep_batterie', 'Batterie AGM');
  assert.equal(renamedDefault.ok, true);
  if (!renamedDefault.ok) return;
  stored = renamedDefault.nextStored;

  let merged = mergeRepairTemplatesWithDefaults(stored);
  assert.ok(merged.some((t) => t.id === 'tpl_rep_batterie' && t.name === 'Batterie AGM'));
  assert.ok(merged.some((t) => t.name === 'Remplacement turbo'));

  // Delete a default template (creates tombstone) and a custom template (removes)
  stored = deleteRepairTemplateRecord(stored, 'tpl_rep_pneus');
  assert.equal(hasDeletedDefaultRepairTemplates(stored), true);
  merged = mergeRepairTemplatesWithDefaults(stored);
  assert.equal(merged.some((t) => t.id === 'tpl_rep_pneus'), false);

  stored = deleteRepairTemplateRecord(stored, created.template.id);
  merged = mergeRepairTemplatesWithDefaults(stored);
  assert.equal(merged.some((t) => t.id === created.template.id), false);

  // Restore deleted defaults
  stored = restoreDefaultRepairTemplatesRecord(stored);
  assert.equal(hasDeletedDefaultRepairTemplates(stored), false);
  merged = mergeRepairTemplatesWithDefaults(stored);
  assert.ok(merged.some((t) => t.id === 'tpl_rep_pneus'));
});
