import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addExpenseTemplate,
  autoTranslateTemplateLabel,
  buildExpenseTemplateDraft,
  bulkAddExpenseTemplates,
  commitExpenseTemplateDraft,
  cyrillicToLatin,
  DEFAULT_EXPENSE_TEMPLATE_IDS,
  filterAndLimitExpenseTemplates,
  getDefaultExpenseTemplates,
  getTemplateDisplayLabel,
  inferCategoryFromHint,
  latinToCyrillic,
  MAX_EXPENSE_TEMPLATES,
  MAX_VISIBLE_QUICK_TEMPLATES,
  mergeExpenseTemplatesWithDefaults,
  normalizeExpenseTemplates,
  parseBulkExpenseTemplates,
  removeExpenseTemplate,
  resolveExpenseTemplates,
  TEMPLATE_TRANSLATION_LANGS,
  updateExpenseTemplateTranslations,
} from './expenseTemplatesUtils';
import { DEFAULT_DYNAMIC_EXPENSE_CATEGORIES } from './adminUtils';

test('getDefaultExpenseTemplates includes core and full multilingual automotive catalog in all 5 languages without preset prices', () => {
  const ruTemplates = getDefaultExpenseTemplates('ru');
  assert.equal(ruTemplates.length, DEFAULT_EXPENSE_TEMPLATE_IDS.size);
  assert.ok(ruTemplates.length >= 270);

  const fuel = ruTemplates.find((t) => t.id === 'tpl_fuel');
  assert.ok(fuel);
  assert.equal(fuel.label, 'Топливо');
  assert.equal(fuel.labels?.fr, 'Carburant');
  assert.equal(fuel.labels?.en, 'Fuel');

  const oilFilter = ruTemplates.find((t) => t.labels?.fr === 'Filtre à huile');
  assert.ok(oilFilter);
  assert.equal(oilFilter.category, 'parts_labor');
  assert.equal(oilFilter.label, 'Масляный фильтр');
  assert.equal(oilFilter.labels?.en, 'Oil filter');

  const engineOil = ruTemplates.find((t) => t.labels?.fr === 'Huile moteur');
  assert.ok(engineOil);
  assert.equal(engineOil.category, 'fluids');
  assert.equal(engineOil.labels?.ru, 'Моторное масло');

  const rims = ruTemplates.find((t) => t.labels?.fr === 'Jantes');
  assert.ok(rims);
  assert.equal(rims.category, 'other');
  assert.equal(rims.labels?.ru, 'Диск колёсный');

  for (const tpl of ruTemplates) {
    assert.equal(/дизель/i.test(tpl.label), false);
    assert.equal('defaultAmount' in (tpl as unknown as Record<string, unknown>), false);
    for (const langKey of TEMPLATE_TRANSLATION_LANGS) {
      const val = tpl.labels?.[langKey];
      assert.ok(val && val.trim().length > 0 && val.length <= 140, `Missing ${langKey} on ${tpl.id}`);
    }
  }
});

test('filterAndLimitExpenseTemplates filters entire base by letters and caps visible list to 10', () => {
  const base = getDefaultExpenseTemplates('ru');
  const extended = [
    ...base,
    { id: 'c1', label: 'Топливо (трасса)', category: 'fuel' },
    { id: 'c2', label: 'Полировка фар', category: 'detailing' },
    { id: 'c3', label: 'Замена сцепления', category: 'parts_labor' },
  ];

  const unfiltered = filterAndLimitExpenseTemplates(extended, '', 10);
  assert.equal(unfiltered.filtered.length, base.length + 3);
  assert.equal(unfiltered.visible.length, MAX_VISIBLE_QUICK_TEMPLATES);

  const fuelMatch = filterAndLimitExpenseTemplates(extended, 'топ', 10);
  assert.ok(fuelMatch.filtered.length >= 2);
  assert.equal(fuelMatch.visible.length, MAX_VISIBLE_QUICK_TEMPLATES);
  assert.ok(fuelMatch.filtered.some((t) => t.label === 'Топливо'));
  assert.ok(fuelMatch.filtered.some((t) => t.label === 'Топливо (трасса)'));

  const klaxonMatch = filterAndLimitExpenseTemplates(base, 'klaxon', 10);
  assert.ok(klaxonMatch.filtered.some((t) => t.labels?.fr === 'Klaxon'));
  const tormozMatch = filterAndLimitExpenseTemplates(base, 'tormoz', 10);
  assert.ok(tormozMatch.filtered.some((t) => t.labels?.fr === 'Plaquette de frein'));

  const clutchMatch = filterAndLimitExpenseTemplates(extended, 'сцеп', 10);
  assert.ok(clutchMatch.filtered.some((t) => t.label === 'Замена сцепления'));
  assert.ok(clutchMatch.visible.length >= 1 && clutchMatch.visible.length <= MAX_VISIBLE_QUICK_TEMPLATES);
});

test('autoTranslateTemplateLabel translates Покрышка and compound automotive phrases across all languages', () => {
  const single = autoTranslateTemplateLabel('Покрышка', 'ru');
  assert.equal(single.sourceLang, 'ru');
  assert.equal(single.labels.ru, 'Покрышка');
  assert.equal(single.labels.fr, 'Pneu');
  assert.equal(single.labels.en, 'Tire');
  assert.equal(single.labels.hy, 'Անվադող');
  assert.equal(single.labels.ka, 'საბურավი');

  const compound = autoTranslateTemplateLabel('Замена покрышек', 'ru');
  assert.equal(compound.sourceLang, 'ru');
  assert.equal(compound.labels.ru, 'Замена покрышек');
  assert.match(compound.labels.fr, /remplacement/i);
  assert.match(compound.labels.fr, /pneu/i);
  assert.match(compound.labels.en, /replacement/i);
  assert.match(compound.labels.en, /tire/i);

  const french = autoTranslateTemplateLabel('Vidange', 'fr');
  assert.equal(french.sourceLang, 'fr');
  assert.equal(french.labels.fr, 'Vidange');
  assert.equal(french.labels.ru, 'Замена масла');
  assert.equal(french.labels.en, 'Oil change');
});

test('bidirectional transliteration & cross-language search find Покрышка from Latin po/pokr and display active UI language', () => {
  assert.equal(latinToCyrillic('pokryshka'), 'покрышка');
  assert.equal(cyrillicToLatin('Покрышка'), 'pokryshka');

  const base = getDefaultExpenseTemplates('ru');
  const added = addExpenseTemplate(base, {
    label: 'Покрышка',
    category: 'parts_labor',
    lang: 'ru',
  });
  assert.equal(added.ok, true);
  if (!added.ok) return;

  // Latin typing "pokr" finds "Покрышка"
  const pokrSearch = filterAndLimitExpenseTemplates(added.list, 'pokr', 10);
  assert.equal(pokrSearch.visible.length, 1);
  assert.equal(pokrSearch.visible[0].id, added.added.id);
  assert.equal(getTemplateDisplayLabel(pokrSearch.visible[0], 'ru'), 'Покрышка');
  assert.equal(getTemplateDisplayLabel(pokrSearch.visible[0], 'fr'), 'Pneu');
  assert.equal(getTemplateDisplayLabel(pokrSearch.visible[0], 'hy'), 'Անվադող');
  assert.equal(getTemplateDisplayLabel(pokrSearch.visible[0], 'ka'), 'საბურավი');

  // Latin typing "po" matches "Покрышка" (po -> по)
  const poSearch = filterAndLimitExpenseTemplates(added.list, 'po', 10);
  assert.ok(poSearch.filtered.some((item) => item.id === added.added.id));

  // Cross-language search: typing French "pneu" finds "Покрышка", while displaying in RU when UI is RU
  const frSearch = filterAndLimitExpenseTemplates(added.list, 'pneu', 10);
  assert.ok(frSearch.filtered.some((item) => item.id === added.added.id));
  assert.equal(
    getTemplateDisplayLabel(frSearch.filtered.find((t) => t.id === added.added.id)!, 'ru'),
    'Покрышка'
  );

  // Phonetic Latin typing of Russian words ("moyka", "evakuator", "toplivo")
  assert.ok(filterAndLimitExpenseTemplates(added.list, 'moyka', 10).filtered.some((t) => t.id === 'tpl_detailing'));
  assert.ok(filterAndLimitExpenseTemplates(added.list, 'evakuator', 10).filtered.some((t) => t.id === 'tpl_transport'));
  assert.ok(filterAndLimitExpenseTemplates(added.list, 'toplivo', 10).filtered.some((t) => t.id === 'tpl_fuel'));
});

test('addExpenseTemplate, updateExpenseTemplateTranslations & removeExpenseTemplate maintain state cleanly', () => {
  const initial = getDefaultExpenseTemplates('ru');
  const emptyRes = addExpenseTemplate(initial, { label: '   ', category: 'fuel' });
  assert.equal(emptyRes.ok, false);
  if (!emptyRes.ok) assert.equal(emptyRes.errorCode, 'empty');

  const dupRes = addExpenseTemplate(initial, { label: '  топливо ', category: 'fuel' });
  assert.equal(dupRes.ok, false);
  if (!dupRes.ok) assert.equal(dupRes.errorCode, 'duplicate');

  const okRes = addExpenseTemplate(initial, {
    label: 'Развал-схождение',
    category: 'parts_labor',
    lang: 'ru',
  });
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.list[0].label, 'Развал-схождение');
    assert.equal(okRes.list[0].labels?.fr, 'Géométrie / Parallélisme');

    const edited = updateExpenseTemplateTranslations(okRes.list, okRes.added.id, {
      labels: { fr: 'Parallélisme complet' },
      activeLang: 'ru',
    });
    assert.equal(edited[0].labels?.fr, 'Parallélisme complet');
    assert.equal(edited[0].labels?.ru, 'Развал-схождение');

    const afterRemove = removeExpenseTemplate(edited, okRes.added.id);
    assert.equal(afterRemove.length, initial.length);
  }
});

test('mergeExpenseTemplatesWithDefaults merges cloud custom items, overrides, and deleted default tombstones', () => {
  const customAdded = addExpenseTemplate([], {
    label: 'Покрышка',
    category: 'parts_labor',
    lang: 'ru',
  });
  assert.equal(customAdded.ok, true);
  if (!customAdded.ok) return;

  const remote = [
    customAdded.added,
    { id: 'tpl_ct', label: 'Contrôle Technique (CT)', category: 'controle_technique', isDefault: true, isDeleted: true },
  ];

  const mergedFr = mergeExpenseTemplatesWithDefaults(remote, 'fr');
  assert.equal(mergedFr[0].id, customAdded.added.id);
  assert.equal(mergedFr[0].label, 'Pneu');
  assert.equal(mergedFr.some((t) => t.id === 'tpl_ct'), false);
  assert.equal(mergedFr.length, DEFAULT_EXPENSE_TEMPLATE_IDS.size); // 1 custom + (N - 1) remaining defaults

  const mergedRu = mergeExpenseTemplatesWithDefaults(remote, 'ru');
  assert.equal(mergedRu[0].label, 'Покрышка');
});

test('parseBulkExpenseTemplates & bulkAddExpenseTemplates parse multiline/CSV input cleanly and deduplicate', () => {
  const parsed = parseBulkExpenseTemplates(
    [
      'Название;Категория',
      '- Замена свечей зажигания;parts_labor',
      '• Химчистка потолка | Мойка',
      '1. Топливо до границы;Топливо',
      'Huile hydraulique ; fluids',
      'Pièce sans catégorie ;',
      'Коврики в салон',
    ].join('\n'),
    'other'
  );

  assert.deepEqual(parsed, [
    { label: 'Замена свечей зажигания', category: 'parts_labor' },
    { label: 'Химчистка потолка', category: 'detailing' },
    { label: 'Топливо до границы', category: 'fuel' },
    { label: 'Huile hydraulique', category: 'fluids' },
    { label: 'Pièce sans catégorie', category: 'other' },
    { label: 'Коврики в салон', category: 'other' },
  ]);

  const initial = getDefaultExpenseTemplates('ru');
  const imported = bulkAddExpenseTemplates(
    initial,
    'Топливо\nЗамена свечей\nЗамена свечей\nДоставка автовозом;transport',
    'other',
    'ru'
  );
  assert.equal(imported.addedCount, 2);
  assert.equal(imported.skippedDuplicates, 2);
  assert.equal(imported.list.length, initial.length + 2);
});

test('bulkAddExpenseTemplates supports 260+ items with fluids/parts_labor/other categories, populates all 5 languages, and has no preset prices', () => {
  assert.ok(MAX_EXPENSE_TEMPLATES >= 1000);
  assert.equal(inferCategoryFromHint('fluids', 'other'), 'fluids');
  assert.ok(DEFAULT_DYNAMIC_EXPENSE_CATEGORIES.some((c) => c.id === 'fluids' && (c.defaultAmount ?? 0) === 0));

  const frenchCatalogLines = [
    'Filtre à huile ; parts_labor',
    'Plaquette de frein ; parts_labor',
    'Disque de frein ; parts_labor',
    'Protection de disque de frein ; parts_labor',
    'Tambour de frein ; parts_labor',
    'Étrier de frein ; parts_labor',
    "Support d'étrier de frein ; parts_labor",
    "Piston d'étrier de frein ; parts_labor",
    'Câble de frein à main ; parts_labor',
    'Mâchoires de frein à main ; parts_labor',
    'Cylindre de roue ; parts_labor',
    'Flexible de frein ; parts_labor',
    'Tuyau de frein ; parts_labor',
    'Durite de dépression ; parts_labor',
    'Maître-cylindre ; parts_labor',
    'Réservoir de liquide de frein ; parts_labor',
    'Capteur ABS ; parts_labor',
    'Bloc ABS ; parts_labor',
    'Contacteur de feux stop ; parts_labor',
    'Pompe à vide de frein ; parts_labor',
    'Mastervac ; parts_labor',
    'Répartiteur de frein ; parts_labor',
    'Filtre à air ; parts_labor',
    "Filtre d'habitacle ; parts_labor",
    'Filtre à carburant ; parts_labor',
    'Filtre boite automatique ; parts_labor',
    'Huile moteur ; fluids',
    'Huile pour boîte de vitesse automatique ; fluids',
    'Huile boîte de vitesse ; fluids',
    'Huile direction assistée ; fluids',
    'Huile hydraulique ; fluids',
    'Liquide de refroidissement ; fluids',
    'Pièce personnalisée sans catégorie',
  ];

  // Add 230 more distinct synthetic lines so total exceeds 260
  for (let i = 1; i <= 230; i++) {
    frenchCatalogLines.push(`Capteur de pression #${i} ; parts_labor`);
  }

  const initial = getDefaultExpenseTemplates('ru');
  const res = bulkAddExpenseTemplates(
    initial,
    frenchCatalogLines.join('\n'),
    'other',
    'ru',
    'u_bulk'
  );

  assert.equal(res.limitTruncated, 0);
  assert.equal(res.skippedDuplicates, 32);
  assert.equal(res.addedCount, 231);
  assert.equal(res.list.length, initial.length + res.addedCount);

  // Verify every added item has all 5 languages, <= 140 chars, and NO defaultAmount
  for (const item of res.addedItems) {
    assert.equal('defaultAmount' in (item as unknown as Record<string, unknown>), false);
    for (const langKey of TEMPLATE_TRANSLATION_LANGS) {
      const val = item.labels?.[langKey];
      assert.ok(val && val.trim().length > 0 && val.length <= 140, `Missing ${langKey} on ${item.id}`);
    }
  }

  const oilFilter = res.list.find((t) => t.labels?.fr === 'Filtre à huile');
  assert.ok(oilFilter);
  assert.equal(oilFilter.category, 'parts_labor');
  assert.equal(oilFilter.label, 'Масляный фильтр');
  assert.equal(oilFilter.labels?.ru, 'Масляный фильтр');
  assert.equal(oilFilter.labels?.en, 'Oil filter');

  const brakeShield = res.list.find((t) => t.labels?.fr === 'Protection de disque de frein');
  assert.ok(brakeShield);
  assert.equal(brakeShield.labels?.ru, 'Защита тормозного диска (пыльник)');

  const atf = res.list.find((t) => t.labels?.fr === 'Huile pour boîte de vitesse automatique');
  assert.ok(atf);
  assert.equal(atf.category, 'fluids');
  assert.equal(atf.labels?.ru, 'Масло для АКПП (ATF)');

  const fallbackItem = res.addedItems.find((t) => t.labels?.fr === 'Pièce personnalisée sans catégorie');
  assert.ok(fallbackItem);
  assert.equal(fallbackItem.category, 'other');

  // Verify tricky terms translate cleanly without stem collisions
  const reg = autoTranslateTemplateLabel('Régulateur de pression du carburant', 'ru');
  assert.equal(reg.labels.ru, 'Регулятор давления топлива');
  assert.equal(reg.labels.en, 'Fuel pressure regulator');
  const silentTriangle = autoTranslateTemplateLabel('Silent bloc de triangle', 'ru');
  assert.equal(silentTriangle.labels.ru, 'Сайлентблок рычага подвески');
  const silentExhaust = autoTranslateTemplateLabel("Silent-bloc d'échappement", 'ru');
  assert.equal(silentExhaust.labels.ru, 'Резинка / подвес глушителя');
  const clamp = autoTranslateTemplateLabel("Collier de serrage d'échappement", 'ru');
  assert.equal(clamp.labels.ru, 'Хомут глушителя');
  const linkage = autoTranslateTemplateLabel('Tringlerie de boîte de vitesse', 'ru');
  assert.equal(linkage.labels.ru, 'Кулиса / тяги КПП');
  const interiorLight = autoTranslateTemplateLabel('Éclairage intérieur', 'ru');
  assert.equal(interiorLight.labels.ru, 'Салонное освещение (плафон)');
  const jantes = autoTranslateTemplateLabel('Jantes', 'ru');
  assert.equal(jantes.labels.ru, 'Диск колёсный');

  // Verify UTF-8 BOM + missing category fallback
  const bomParsed = parseBulkExpenseTemplates('\uFEFFEau distillée ; fluids\nJantes\n', 'parts_labor');
  assert.deepEqual(bomParsed, [
    { label: 'Eau distillée', category: 'fluids' },
    { label: 'Jantes', category: 'parts_labor' },
  ]);

  // Verify search works in RU and Latin transliteration across the 270+ items
  const maslResults = filterAndLimitExpenseTemplates(res.list, 'masl', 10);
  assert.ok(maslResults.filtered.some((t) => t.id === atf.id));
  const filtreResults = filterAndLimitExpenseTemplates(res.list, 'filtre', 10);
  assert.ok(filtreResults.filtered.some((t) => t.id === oilFilter.id));
});

test('resolveExpenseTemplates falls back to defaults when undefined and preserves explicit empty array', () => {
  assert.equal(resolveExpenseTemplates({ expenseTemplates: undefined }, 'ru').length, DEFAULT_EXPENSE_TEMPLATE_IDS.size);
  assert.equal(resolveExpenseTemplates({ expenseTemplates: [] }, 'ru').length, 0);
  const normalized = normalizeExpenseTemplates([
    { id: 'x1', label: 'Тест', category: 'fuel', labels: { ru: 'Тест', fr: 'Test' } },
    { id: 'x2', label: '   ', category: 'fuel' },
  ]);
  assert.equal(normalized?.length, 1);
  assert.equal(normalized?.[0].category, 'fuel');
  assert.equal(normalized?.[0].labels?.fr, 'Test');
});

test('buildExpenseTemplateDraft populates only source language without auto-translation, and commitExpenseTemplateDraft saves manual entries', () => {
  const initial = getDefaultExpenseTemplates('ru');

  const dupDraft = buildExpenseTemplateDraft(initial, {
    label: 'Топливо',
    category: 'fuel',
    lang: 'ru',
  });
  assert.equal(dupDraft.ok, false);
  if (!dupDraft.ok) assert.equal(dupDraft.errorCode, 'duplicate');

  const draftRes = buildExpenseTemplateDraft(initial, {
    label: 'Покрышка',
    category: 'parts_labor',
    lang: 'ru',
  });
  assert.equal(draftRes.ok, true);
  assert.equal(initial.length, DEFAULT_EXPENSE_TEMPLATE_IDS.size);
  if (!draftRes.ok) return;

  assert.equal(draftRes.draft.sourceLang, 'ru');
  assert.equal(draftRes.draft.labels.ru, 'Покрышка');
  assert.equal(draftRes.draft.labels.fr, '');
  assert.equal(draftRes.draft.labels.en, '');
  assert.equal(draftRes.draft.labels.hy, '');
  assert.equal(draftRes.draft.labels.ka, '');

  // Simulate user entering custom French translation manually and leaving others blank
  const commitRes = commitExpenseTemplateDraft(initial, {
    labels: {
      ...draftRes.draft.labels,
      fr: 'Pneu été',
    },
    category: 'other',
    sourceLang: draftRes.draft.sourceLang,
    lang: 'ru',
    userId: 'u_test',
  });
  assert.equal(commitRes.ok, true);
  if (!commitRes.ok) return;

  assert.equal(commitRes.list.length, initial.length + 1);
  assert.equal(commitRes.added.label, 'Покрышка');
  assert.equal(commitRes.added.labels?.ru, 'Покрышка');
  assert.equal(commitRes.added.labels?.fr, 'Pneu été');
  assert.equal(commitRes.added.labels?.en, undefined);
  assert.equal(commitRes.added.category, 'other');
  assert.equal('defaultAmount' in (commitRes.added as unknown as Record<string, unknown>), false);
});


