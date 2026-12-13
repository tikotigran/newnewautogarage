import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applySystemThemeVariables,
  BRAND_THEME_PRESETS,
  CARD_PADDING_VALUES,
  cleanGlobalTextOverrides,
  commitSelectedPaletteOnSave,
  computeAdminDashboardMetrics,
  createBrandPaletteTemplate,
  DEFAULT_DARK_PALETTE,
  DEFAULT_DYNAMIC_EXPENSE_CATEGORIES,
  DEFAULT_LIGHT_PALETTE,
  DEFAULT_SUBSCRIPTION_PLANS,
  DEFAULT_SYSTEM_THEME_CONFIG,
  deleteCustomBrandPaletteTemplate,
  EXPENSE_CATEGORY_ICON_OPTIONS,
  EXPENSE_CATEGORY_ID_REGEX,
  getAppliedThemeCssSignature,
  getContrastForeground,
  getContrastRatio,
  getSystemThemeSignature,
  getTranslationKeyCategory,
  isSuperAdminUser,
  isViewAllowedByFeatureFlags,
  normalizeExpenseCategorySlug,
  normalizeFeatureFlags,
  normalizeGarageBrandPaletteId,
  renameBrandPaletteTemplate,
  resetSelectedPaletteToFactory,
  resolveBrandPalettes,
  resolveEffectiveSystemThemeForGarage,
  resolveLocalizedColor,
  resolveLocalizedLabel,
  resolveNewExpenseCategoryId,
  resolveSystemThemeConfig,
  selectBrandPaletteInDraft,
  sortExpenseCategories,
  SUPERADMIN_BOOTSTRAP_EMAIL,
  DEFAULT_FEATURE_FLAGS,
  updateDraftPaletteToken,
} from './adminUtils';
import { UserProfile } from '../types/garage';

const mockAccounts: UserProfile[] = [
  {
    uid: 'u1',
    email: SUPERADMIN_BOOTSTRAP_EMAIL,
    displayName: 'Admin',
    garageName: 'AutoGarage HQ',
    role: 'superadmin',
    planId: 'enterprise',
    vehicleLimit: 9999,
    activeVehiclesCount: 12,
    subscriptionStatus: 'active',
    mrrAmount: 79,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  },
  {
    uid: 'u2',
    email: 'garage.lyon@example.fr',
    displayName: 'Marc Dupont',
    garageName: 'Lyon Auto Select',
    role: 'user',
    planId: 'pro',
    vehicleLimit: 50,
    activeVehiclesCount: 18,
    subscriptionStatus: 'active',
    mrrAmount: 39,
    createdAt: '2026-03-10T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  },
  {
    uid: 'u3',
    email: 'paris.vo@example.fr',
    displayName: 'Sophie Martin',
    garageName: 'Paris VO',
    role: 'user',
    planId: 'starter',
    vehicleLimit: 5,
    activeVehiclesCount: 3,
    subscriptionStatus: 'trial',
    mrrAmount: 0,
    createdAt: '2026-10-15T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  },
  {
    uid: 'u4',
    email: 'late@example.fr',
    displayName: 'Luc Bernard',
    garageName: 'Sud Occasion',
    role: 'user',
    planId: 'pro',
    vehicleLimit: 50,
    activeVehiclesCount: 7,
    subscriptionStatus: 'past_due',
    mrrAmount: 39,
    createdAt: '2026-05-01T00:00:00Z',
    updatedAt: '2026-11-01T00:00:00Z',
  },
];

test('isSuperAdminUser strictly enforces superadmin role or verified bootstrap email', () => {
  assert.equal(isSuperAdminUser({ email: 'user@example.com', profile: { role: 'user' } }), false);
  assert.equal(isSuperAdminUser({ email: null, profile: null }), false);
  assert.equal(isSuperAdminUser({ email: SUPERADMIN_BOOTSTRAP_EMAIL, emailVerified: false, profile: { role: 'user' } }), false);
  assert.equal(isSuperAdminUser({ email: SUPERADMIN_BOOTSTRAP_EMAIL, emailVerified: true, profile: { role: 'user' } }), true);
  assert.equal(isSuperAdminUser({ email: 'victoria.leroy456@gmail.com', emailVerified: true, profile: { role: 'user' } }), true);
  assert.equal(isSuperAdminUser({ email: 'tikjan1983@gmail.com', emailVerified: true, profile: { role: 'user' } }), true);
  assert.equal(isSuperAdminUser({ email: 'other@example.com', profile: { role: 'superadmin' } }), true);
});

test('computeAdminDashboardMetrics calculates totalUsers, activeGarages, and MRR accurately', () => {
  const metrics = computeAdminDashboardMetrics(mockAccounts, DEFAULT_SUBSCRIPTION_PLANS);
  assert.equal(metrics.totalUsers, 4);
  assert.equal(metrics.activeGarages, 3); // 2 active + 1 trial
  assert.equal(metrics.monthlyRevenueMRR, 118); // 79 + 39 (past_due excluded from active MRR)
  assert.equal(metrics.totalActiveVehicles, 40);
  assert.equal(metrics.trialAccounts, 1);
  assert.equal(metrics.pastDueAccounts, 1);
  assert.equal(metrics.planCounts.enterprise, 1);
  assert.equal(metrics.planCounts.pro, 2);
  assert.equal(metrics.planCounts.starter, 1);
});

test('sortExpenseCategories sorts categories by order ascending', () => {
  const reversed = [...DEFAULT_DYNAMIC_EXPENSE_CATEGORIES].reverse();
  const sorted = sortExpenseCategories(reversed);
  assert.equal(sorted[0].id, 'parts_labor');
  assert.ok(sorted.some((c) => c.id === 'fluids'));
  assert.equal(sorted[sorted.length - 1].id, 'other');
});

test('resolveLocalizedLabel returns override when set and falls back to baseText', () => {
  const overrides = { appName: { fr: 'Mon Garage Pro', ru: 'Мой Автосалон' } };
  assert.equal(resolveLocalizedLabel('appName', 'fr', 'AutoGarage Manager', overrides), 'Mon Garage Pro');
  assert.equal(resolveLocalizedLabel('appName', 'ru', 'AutoGarage Manager', overrides), 'Мой Автосалон');
  assert.equal(resolveLocalizedLabel('newVehicle', 'fr', 'Nouveau Véhicule', overrides), 'Nouveau Véhicule');
});

test('resolveLocalizedColor returns trimmed hex override when present and undefined when blank or absent', () => {
  const overrides = {
    pnlBannerTitle: { fr: 'Bilan', ru: 'Баланс', color: ' #38bdf8 ' },
    saleReportTitle: { fr: 'Rapport', ru: 'Отчёт', color: '   ' },
  };
  assert.equal(resolveLocalizedColor('pnlBannerTitle', overrides), '#38bdf8');
  assert.equal(resolveLocalizedColor('saleReportTitle', overrides), undefined);
  assert.equal(resolveLocalizedColor('missingKey', overrides), undefined);
});

test('getContrastForeground selects readable dark or white ink based on background luminance', () => {
  assert.equal(getContrastForeground('#f59e0b'), '#0f172a');
  assert.equal(getContrastForeground('#ffffff'), '#0f172a');
  assert.equal(getContrastForeground('#2563eb'), '#ffffff');
  assert.equal(getContrastForeground('#0f172a'), '#ffffff');
});

test('resolveSystemThemeConfig hydrates legacy single-accent configs into dual light & dark palettes', () => {
  const resolved = resolveSystemThemeConfig({
    primaryAccentColor: '#2563eb',
    cardBorderRadius: '12px',
  });
  assert.equal(resolved.lightPalette?.primary, '#2563eb');
  assert.equal(resolved.lightPalette?.primaryForeground, '#ffffff');
  assert.equal(resolved.lightPalette?.background, DEFAULT_LIGHT_PALETTE.background);
  assert.equal(resolved.darkPalette?.primary, '#2563eb');
  assert.equal(resolved.darkPalette?.background, DEFAULT_DARK_PALETTE.background);
  assert.equal(resolved.cardBorderRadius, '12px');
});

test('applySystemThemeVariables injects mode-specific CSS custom properties onto documentElement', () => {
  const store = new Map<string, string>();
  const prevDoc = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = {
    documentElement: {
      classList: { contains: () => false },
      style: {
        setProperty: (k: string, v: string) => store.set(k, v),
      },
    },
  };

  try {
    const preset = BRAND_THEME_PRESETS.find((p) => p.id === 'cobalt_executive')!;
    const customConfig = {
      ...DEFAULT_SYSTEM_THEME_CONFIG,
      primaryAccentColor: preset.primaryHex,
      cardBorderRadius: '24px' as const,
      lightPalette: preset.lightPalette,
      darkPalette: preset.darkPalette,
    };

    applySystemThemeVariables(customConfig, 'light');
    assert.equal(store.get('--background'), preset.lightPalette.background);
    assert.equal(store.get('--card'), preset.lightPalette.card);
    assert.equal(store.get('--primary'), preset.lightPalette.primary);
    assert.equal(store.get('--ag-card-radius'), '24px');
    assert.equal(store.get('--ag-header-bg'), preset.lightPalette.headerBg);
    assert.equal(store.get('--ag-sidebar-bg'), preset.lightPalette.sidebarBg);
    assert.equal(store.get('--ag-sidebar-text'), preset.lightPalette.sidebarText);
    assert.equal(store.get('--ag-nav-active-bg'), preset.lightPalette.navActiveBg);
    assert.equal(store.get('--ag-detail-bg'), preset.lightPalette.detailContainerBg);
    assert.equal(store.get('--ag-metric-bg'), preset.lightPalette.metricBoxBg);
    assert.equal(store.get('--ag-receipt-bg'), preset.lightPalette.saleReceiptBg);
    assert.equal(store.get('--ag-profit-color'), preset.lightPalette.profitColor);
    assert.equal(store.get('--ag-expense-color'), preset.lightPalette.expenseColor);
    assert.equal(store.get('--ag-table-header-bg'), preset.lightPalette.tableHeaderBg);
    assert.equal(store.get('--ag-modal-bg'), preset.lightPalette.modalBg);

    applySystemThemeVariables(customConfig, 'dark');
    assert.equal(store.get('--background'), preset.darkPalette.background);
    assert.equal(store.get('--card'), preset.darkPalette.card);
    assert.equal(store.get('--primary'), preset.darkPalette.primary);
    assert.equal(store.get('--ag-header-bg'), preset.darkPalette.headerBg);
    assert.equal(store.get('--ag-sidebar-bg'), preset.darkPalette.sidebarBg);
    assert.equal(store.get('--ag-sidebar-text'), preset.darkPalette.sidebarText);
    assert.equal(store.get('--ag-nav-active-bg'), preset.darkPalette.navActiveBg);
    assert.equal(store.get('--ag-detail-bg'), preset.darkPalette.detailContainerBg);
    assert.equal(store.get('--ag-metric-bg'), preset.darkPalette.metricBoxBg);
    assert.equal(store.get('--ag-receipt-bg'), preset.darkPalette.saleReceiptBg);
    assert.equal(store.get('--ag-detail-heading'), preset.darkPalette.detailHeadingColor);
    assert.equal(store.get('--ag-chart-accent'), preset.darkPalette.chartAccent);

    assert.equal(DEFAULT_LIGHT_PALETTE.sidebarBg, '#f8fafc');
    assert.equal(DEFAULT_LIGHT_PALETTE.sidebarText, '#0f172a');
    assert.equal(DEFAULT_DARK_PALETTE.sidebarBg, '#0a1814');
    assert.equal(DEFAULT_DARK_PALETTE.sidebarText, '#f8fafc');

    const layoutConfig = {
      ...customConfig,
      buttonBorderRadius: '16px' as const,
      cardPadding: 'spacious' as const,
      sectionGap: '32px' as const,
    };
    applySystemThemeVariables(layoutConfig, 'light');
    assert.equal(store.get('--ag-button-radius'), '16px');
    assert.equal(store.get('--ag-card-padding'), CARD_PADDING_VALUES.spacious);
    assert.equal(store.get('--ag-section-gap'), '32px');
  } finally {
    (globalThis as { document?: unknown }).document = prevDoc;
  }
});

test('each brand palette edits and saves independently without overwriting other palettes', () => {
  // 1. Select palette #1 (cobalt_executive), edit --ag-sidebar-bg & save
  let config = resolveSystemThemeConfig(DEFAULT_SYSTEM_THEME_CONFIG);
  config = selectBrandPaletteInDraft(config, 'cobalt_executive');
  config = updateDraftPaletteToken(config, 'light', 'sidebarBg', '#1e293b', 'light');
  config = updateDraftPaletteToken(config, 'dark', 'sidebarBg', '#0f1c2e', 'dark');
  config = commitSelectedPaletteOnSave(config, '2026-12-12T10:50:00Z');
  assert.equal(config.activePresetId, 'cobalt_executive');

  // 2. Select palette #2 (bordeaux_prestige), edit --ag-sidebar-bg & --ag-sidebar-text & save
  config = selectBrandPaletteInDraft(config, 'bordeaux_prestige');
  assert.equal(config.activePresetId, 'bordeaux_prestige');
  config = updateDraftPaletteToken(config, 'light', 'sidebarBg', '#2b1318', 'light');
  config = updateDraftPaletteToken(config, 'light', 'sidebarText', '#fff1f2', 'light');
  config = commitSelectedPaletteOnSave(config, '2026-12-12T10:52:00Z');

  // 3. Reload from JSON (simulates Firestore/localStorage round-trip) and verify both kept their own edits
  const reloaded = resolveSystemThemeConfig(JSON.parse(JSON.stringify(config)));
  const palettes = resolveBrandPalettes(reloaded.brandPalettes);
  const cobalt = palettes.find((p) => p.id === 'cobalt_executive')!;
  const bordeaux = palettes.find((p) => p.id === 'bordeaux_prestige')!;

  assert.equal(cobalt.lightPalette.sidebarBg, '#1e293b');
  assert.equal(cobalt.darkPalette.sidebarBg, '#0f1c2e');
  assert.equal(bordeaux.lightPalette.sidebarBg, '#2b1318');
  assert.equal(bordeaux.lightPalette.sidebarText, '#fff1f2');

  // 4. Switch back to palette #1 -> loads palette #1 saved colors cleanly
  const backToCobalt = selectBrandPaletteInDraft(reloaded, 'cobalt_executive');
  assert.equal(backToCobalt.lightPalette?.sidebarBg, '#1e293b');
  assert.equal(backToCobalt.darkPalette?.sidebarBg, '#0f1c2e');
  assert.equal(backToCobalt.lightPalette?.primary, '#2563eb');

  // 5. Resetting only the active palette restores cobalt_executive to factory without touching bordeaux_prestige
  const afterResetCobalt = resetSelectedPaletteToFactory(backToCobalt);
  assert.equal(afterResetCobalt.lightPalette?.sidebarBg, '#f8fafc');
  const bordeauxAfterReset = afterResetCobalt.brandPalettes?.find(
    (p) => p.id === 'bordeaux_prestige'
  )!;
  assert.equal(bordeauxAfterReset.lightPalette.sidebarBg, '#2b1318');
  assert.equal(bordeauxAfterReset.lightPalette.sidebarText, '#fff1f2');
});

test('BRAND_THEME_PRESETS defines the 5 requested palettes and cleanly migrates retired preset IDs to cobalt_executive', () => {
  assert.deepEqual(
    BRAND_THEME_PRESETS.map((p) => p.id),
    [
      'cobalt_executive',
      'emerald_atelier',
      'bordeaux_prestige',
      'graphite_titanium',
      'dark_amber',
    ]
  );

  const bordeaux = BRAND_THEME_PRESETS.find((p) => p.id === 'bordeaux_prestige')!;
  assert.equal(bordeaux.nameRu, 'Бордо Престиж');
  assert.equal(bordeaux.lightPalette.primary, '#881337');
  assert.equal(bordeaux.darkPalette.primary, '#be123c');
  assert.equal(bordeaux.lightPalette.sidebarBg, '#1c0d12');
  assert.equal(bordeaux.darkPalette.sidebarBg, '#1c0d12');
  assert.equal(bordeaux.lightPalette.sidebarText, '#f8fafc');
  assert.equal(bordeaux.lightPalette.background, '#faf7f8');
  assert.equal(bordeaux.darkPalette.background, '#0f080a');

  const graphite = BRAND_THEME_PRESETS.find((p) => p.id === 'graphite_titanium')!;
  assert.equal(graphite.nameRu, 'Графит Титан');
  assert.equal(graphite.lightPalette.primary, '#334155');
  assert.equal(graphite.darkPalette.primary, '#475569');
  assert.equal(graphite.lightPalette.sidebarBg, '#181b20');
  assert.equal(graphite.darkPalette.sidebarBg, '#181b20');
  assert.equal(graphite.lightPalette.sidebarText, '#f8fafc');
  assert.equal(graphite.lightPalette.background, '#f4f6f8');
  assert.equal(graphite.darkPalette.background, '#0d0f12');

  const darkAmber = BRAND_THEME_PRESETS.find((p) => p.id === 'dark_amber')!;
  assert.equal(darkAmber.nameRu, 'Тёмный Янтарь');
  assert.equal(darkAmber.lightPalette.primary, '#c2410c');
  assert.equal(darkAmber.darkPalette.primary, '#ea580c');
  assert.equal(darkAmber.lightPalette.sidebarBg, '#1a120e');
  assert.equal(darkAmber.darkPalette.sidebarBg, '#1a120e');
  assert.equal(darkAmber.lightPalette.sidebarText, '#f8fafc');
  assert.equal(darkAmber.lightPalette.background, '#fbf8f6');
  assert.equal(darkAmber.darkPalette.background, '#100b08');

  // Legacy Firestore payload containing retired built-in IDs + 1 custom user palette
  const legacyResolved = resolveSystemThemeConfig({
    activePresetId: 'stock_amber',
    primaryAccentColor: '#f59e0b',
    lightPalette: DEFAULT_LIGHT_PALETTE,
    darkPalette: DEFAULT_DARK_PALETTE,
    brandPalettes: [
      { id: 'stock_amber', nameFr: 'Old', nameRu: 'Стандарт (Amber)', nameHy: 'Old', nameKa: 'Old', primaryHex: '#f59e0b', lightPalette: DEFAULT_LIGHT_PALETTE, darkPalette: DEFAULT_DARK_PALETTE },
      { id: 'crimson_motorsport', nameFr: 'Old', nameRu: 'Спорт Карбон', nameHy: 'Old', nameKa: 'Old', primaryHex: '#e11d48', lightPalette: DEFAULT_LIGHT_PALETTE, darkPalette: DEFAULT_DARK_PALETTE },
      { id: 'violet_studio', nameFr: 'Old', nameRu: 'Фиолетовая Студия', nameHy: 'Old', nameKa: 'Old', primaryHex: '#7c3aed', lightPalette: DEFAULT_LIGHT_PALETTE, darkPalette: DEFAULT_DARK_PALETTE },
      { id: 'custom_garage_vip', nameFr: 'VIP', nameRu: 'VIP Гараж', nameHy: 'VIP', nameKa: 'VIP', primaryHex: '#0ea5e9', lightPalette: DEFAULT_LIGHT_PALETTE, darkPalette: DEFAULT_DARK_PALETTE, isCustom: true },
    ],
  });

  assert.equal(legacyResolved.activePresetId, 'cobalt_executive');
  assert.equal(legacyResolved.lightPalette?.primary, '#2563eb');
  assert.equal(legacyResolved.brandPalettes?.some((p) => p.id === 'stock_amber'), false);
  assert.equal(legacyResolved.brandPalettes?.some((p) => p.id === 'crimson_motorsport'), false);
  assert.equal(legacyResolved.brandPalettes?.some((p) => p.id === 'violet_studio'), false);
  assert.equal(legacyResolved.brandPalettes?.some((p) => p.id === 'custom_garage_vip'), true);
  assert.equal(legacyResolved.brandPalettes?.length, 6);

  // Garage saved with any removed old preset ID switches cleanly to cobalt_executive
  for (const retiredId of ['stock_amber', 'crimson_motorsport', 'violet_studio']) {
    assert.equal(
      normalizeGarageBrandPaletteId(retiredId, legacyResolved.brandPalettes),
      'cobalt_executive'
    );
    const effective = resolveEffectiveSystemThemeForGarage(
      selectBrandPaletteInDraft(legacyResolved, 'emerald_atelier'),
      retiredId
    );
    assert.equal(effective.activePresetId, 'cobalt_executive');
    assert.equal(effective.lightPalette?.primary, '#2563eb');
  }
});

test('custom brand palettes can be created, renamed, deleted, and resolved for client garages', () => {
  let config = resolveSystemThemeConfig(DEFAULT_SYSTEM_THEME_CONFIG);
  config = updateDraftPaletteToken(config, 'light', 'sidebarBg', '#112233', 'light');
  config = createBrandPaletteTemplate(config, 'Atelier Bleu', '2026-12-12T11:00:00Z');
  const createdId = config.activePresetId!;
  assert.ok(createdId.startsWith('custom_'));
  assert.equal(config.brandPalettes?.some((p) => p.id === createdId && p.isCustom), true);

  config = renameBrandPaletteTemplate(config, createdId, 'Atelier Bleu Pro', '2026-12-12T11:01:00Z');
  const renamed = config.brandPalettes?.find((p) => p.id === createdId)!;
  assert.equal(renamed.nameRu, 'Atelier Bleu Pro');
  assert.equal(renamed.nameFr, 'Atelier Bleu Pro');
  assert.equal(renamed.lightPalette.sidebarBg, '#112233');

  // Client garage picks custom palette while global default is emerald_atelier
  const globalSaved = commitSelectedPaletteOnSave(
    selectBrandPaletteInDraft(config, 'emerald_atelier'),
    '2026-12-12T11:02:00Z'
  );
  const effectiveForClient = resolveEffectiveSystemThemeForGarage(globalSaved, createdId);
  assert.equal(effectiveForClient.activePresetId, createdId);
  assert.equal(effectiveForClient.lightPalette?.sidebarBg, '#112233');

  const store = new Map<string, string>();
  const prevDoc = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = {
    documentElement: {
      classList: { contains: () => false },
      style: { setProperty: (k: string, v: string) => store.set(k, v) },
    },
  };
  try {
    applySystemThemeVariables(effectiveForClient, 'light');
    assert.equal(store.get('--ag-sidebar-bg'), '#112233');
  } finally {
    (globalThis as { document?: unknown }).document = prevDoc;
  }

  // Empty client selection falls back to platform global theme
  const fallbackClient = resolveEffectiveSystemThemeForGarage(globalSaved, '');
  assert.equal(fallbackClient.activePresetId, 'emerald_atelier');
  assert.equal(fallbackClient.lightPalette?.primary, '#059669');

  // Deleting custom palette removes it; built-in presets cannot be deleted
  const afterDeleteCustom = deleteCustomBrandPaletteTemplate(globalSaved, createdId);
  assert.equal(afterDeleteCustom.brandPalettes?.some((p) => p.id === createdId), false);
  const afterTryDeleteBuiltin = deleteCustomBrandPaletteTemplate(afterDeleteCustom, 'emerald_atelier');
  assert.equal(afterTryDeleteBuiltin.brandPalettes?.some((p) => p.id === 'emerald_atelier'), true);
});

test('getTranslationKeyCategory classifies keys into expected UI customization categories', () => {
  assert.equal(getTranslationKeyCategory('saleReportTitle'), 'sale_report');
  assert.equal(getTranslationKeyCategory('saleReportNetProfit'), 'sale_report');
  assert.equal(getTranslationKeyCategory('pnlBannerTitle'), 'vehicle_detail');
  assert.equal(getTranslationKeyCategory('tabOverview'), 'vehicle_detail');
  assert.equal(getTranslationKeyCategory('headerTotalInStock'), 'navigation');
  assert.equal(getTranslationKeyCategory('analyticsRevenueTitle'), 'analytics');
  assert.equal(getTranslationKeyCategory('statusForSale'), 'statuses');
  assert.equal(getTranslationKeyCategory('searchPlaceholder'), 'inventory');
});

test('normalizeFeatureFlags merges partial Firestore documents safely with defaults and ignores metadata fields', () => {
  const normalized = normalizeFeatureFlags({
    multiGarage: false,
    suppliersModule: false,
    updatedAt: { seconds: 12345 },
    updatedBy: 'uid_admin',
  });
  assert.equal(normalized.multiGarage, false);
  assert.equal(normalized.suppliersModule, false);
  assert.equal(normalized.cerfaGenerator, true);
  assert.equal(normalized.documentsModule, true);
  assert.equal(normalized.exportsBackup, true);
  assert.equal(Object.keys(normalized).length, Object.keys(DEFAULT_FEATURE_FLAGS).length);
});

test('isViewAllowedByFeatureFlags blocks disabled module views and permits enabled ones', () => {
  const restricted = {
    ...DEFAULT_FEATURE_FLAGS,
    expenseAnalytics: false,
    suppliersModule: false,
    documentsModule: false,
    exportsBackup: false,
  };
  assert.equal(isViewAllowedByFeatureFlags('desktop', restricted), true);
  assert.equal(isViewAllowedByFeatureFlags('settings', restricted), true);
  assert.equal(isViewAllowedByFeatureFlags('admin', restricted), true);
  assert.equal(isViewAllowedByFeatureFlags('analytics', restricted), false);
  assert.equal(isViewAllowedByFeatureFlags('suppliers', restricted), false);
  assert.equal(isViewAllowedByFeatureFlags('documents', restricted), false);
  assert.equal(isViewAllowedByFeatureFlags('exports', restricted), false);
});

import {
  computePlanPricing,
  getPlanBadgeLabel,
  getPlanCapabilities,
  getPlanRank,
  normalizeSubscriptionPlans,
  resolveEffectiveFeatureFlagsForPlan,
} from './adminUtils';

test('normalizeSubscriptionPlans preserves custom names, prices, null unlimited limit, modules, isPopular, and bullet features', () => {
  const normalized = normalizeSubscriptionPlans([
    {
      id: 'starter',
      name: 'Start Free',
      priceMonthly: 0,
      vehicleLimit: 8,
      isPopular: true,
      modules: {
        cerfaAutofill: false,
        suppliers: true,
        analytics: true,
        exportsBackup: false,
        multiGarage: false,
      },
      featuresRu: ['До 8 авто', 'Поставщики включены'],
    },
    {
      id: 'pro',
      name: 'Pro Studio',
      priceMonthly: 45,
      vehicleLimit: 15,
      isPopular: false,
    },
    {
      id: 'enterprise',
      name: 'Business Fleet',
      priceMonthly: 99,
      vehicleLimit: null,
      isPopular: false,
    },
  ]);
  assert.equal(normalized.length, 3);
  assert.equal(normalized[0].id, 'starter');
  assert.equal(normalized[0].name, 'Start Free');
  assert.equal(normalized[0].vehicleLimit, 8);
  assert.equal(normalized[0].isPopular, true);
  assert.equal(normalized[0].modules?.suppliers, true);
  assert.deepEqual(normalized[0].featuresRu, ['До 8 авто', 'Поставщики включены']);

  assert.equal(normalized[1].id, 'pro');
  assert.equal(normalized[1].name, 'Pro Studio');
  assert.equal(normalized[1].priceMonthly, 45);
  assert.equal(normalized[1].vehicleLimit, 15);
  assert.equal(normalized[1].isPopular, false);

  assert.equal(normalized[2].id, 'enterprise');
  assert.equal(normalized[2].name, 'Business Fleet');
  assert.equal(normalized[2].priceMonthly, 99);
  assert.equal(normalized[2].vehicleLimit, null);
});

test('computePlanPricing applies 20% discount for annual billing and exact savings', () => {
  const monthlyPro = computePlanPricing(39, 'monthly');
  assert.equal(monthlyPro.effectiveMonthly, 39);
  assert.equal(monthlyPro.billedAmount, 39);
  assert.equal(monthlyPro.annualSavings, 0);

  const annualPro = computePlanPricing(39, 'annual');
  assert.equal(annualPro.effectiveMonthly, 31.2);
  assert.equal(annualPro.billedAmount, 374.4);
  assert.equal(annualPro.annualSavings, 93.6);
  assert.equal(annualPro.discountPercent, 20);

  const annualStarter = computePlanPricing(0, 'annual');
  assert.equal(annualStarter.effectiveMonthly, 0);
  assert.equal(annualStarter.billedAmount, 0);
  assert.equal(annualStarter.annualSavings, 0);
});

test('getPlanBadgeLabel returns updated tier names dynamically from plans', () => {
  assert.equal(getPlanBadgeLabel('starter', 'ru'), 'STARTER');
  assert.equal(getPlanBadgeLabel('pro', 'ru'), 'PRO');
  assert.equal(getPlanBadgeLabel('enterprise', 'ru'), 'BUSINESS');

  const customPlans = normalizeSubscriptionPlans([
    { id: 'pro', name: 'Pro Plus' },
    { id: 'enterprise', name: 'Fleet Max' },
  ]);
  assert.equal(getPlanBadgeLabel('pro', 'ru', customPlans), 'PRO PLUS');
  assert.equal(getPlanBadgeLabel('enterprise', 'fr', customPlans), 'FLEET MAX');
});

test('getPlanCapabilities and resolveEffectiveFeatureFlagsForPlan dynamically follow editable plan modules & quotas', () => {
  assert.equal(getPlanRank('starter'), 0);
  assert.equal(getPlanRank('pro'), 1);
  assert.equal(getPlanRank('enterprise'), 2);

  assert.equal(DEFAULT_SUBSCRIPTION_PLANS[0].name, 'Starter');
  assert.equal(DEFAULT_SUBSCRIPTION_PLANS[0].priceMonthly, 0);
  assert.equal(DEFAULT_SUBSCRIPTION_PLANS[1].name, 'Pro');
  assert.equal(DEFAULT_SUBSCRIPTION_PLANS[1].priceMonthly, 39);
  assert.equal(DEFAULT_SUBSCRIPTION_PLANS[1].vehicleLimit, null);
  assert.equal(DEFAULT_SUBSCRIPTION_PLANS[2].name, 'Business');
  assert.equal(DEFAULT_SUBSCRIPTION_PLANS[2].priceMonthly, 79);
  assert.equal(DEFAULT_SUBSCRIPTION_PLANS[2].vehicleLimit, null);

  const starterCaps = getPlanCapabilities('starter', DEFAULT_SUBSCRIPTION_PLANS);
  assert.equal(starterCaps.vehicleLimit, 5);
  assert.equal(starterCaps.rawVehicleLimit, 5);
  assert.equal(starterCaps.isUnlimitedVehicles, false);
  assert.equal(starterCaps.canUseCerfaAutofillAll, false);
  assert.equal(starterCaps.canUseSuppliers, false);
  assert.equal(starterCaps.canUseExportsBackup, false);
  assert.equal(starterCaps.canUseMultiGarage, false);

  const proCaps = getPlanCapabilities('pro', DEFAULT_SUBSCRIPTION_PLANS);
  assert.equal(proCaps.isUnlimitedVehicles, true);
  assert.equal(proCaps.rawVehicleLimit, null);
  assert.equal(proCaps.canUseCerfaAutofillAll, true);
  assert.equal(proCaps.canUseSuppliers, true);
  assert.equal(proCaps.canUseAdvancedAnalytics, true);
  assert.equal(proCaps.canUseExportsBackup, true);
  assert.equal(proCaps.canUseMultiGarage, false);

  const businessCaps = getPlanCapabilities('enterprise', DEFAULT_SUBSCRIPTION_PLANS);
  assert.equal(businessCaps.isUnlimitedVehicles, true);
  assert.equal(businessCaps.canUseMultiGarage, true);
  assert.equal(businessCaps.canUseAdvancedAnalytics, true);

  // Dynamic edits made by Superadmin in Subscription Plans editor propagate immediately
  const editedPlans = normalizeSubscriptionPlans([
    {
      id: 'starter',
      vehicleLimit: 12,
      modules: {
        cerfaAutofill: true,
        suppliers: true,
        analytics: false,
        exportsBackup: false,
        multiGarage: false,
      },
    },
    {
      id: 'pro',
      vehicleLimit: 25,
      modules: {
        cerfaAutofill: true,
        suppliers: false,
        analytics: true,
        exportsBackup: true,
        multiGarage: true,
      },
    },
  ]);

  const editedStarterCaps = getPlanCapabilities('starter', editedPlans);
  assert.equal(editedStarterCaps.isUnlimitedVehicles, false);
  assert.equal(editedStarterCaps.vehicleLimit, 12);
  assert.equal(editedStarterCaps.canUseSuppliers, true);
  assert.equal(editedStarterCaps.canUseCerfaAutofillAll, true);

  const editedStarterFlags = resolveEffectiveFeatureFlagsForPlan(
    DEFAULT_FEATURE_FLAGS,
    'starter',
    false,
    editedPlans
  );
  assert.equal(editedStarterFlags.suppliersModule, true);
  assert.equal(editedStarterFlags.expenseAnalytics, false);

  const editedProCaps = getPlanCapabilities('pro', editedPlans);
  assert.equal(editedProCaps.isUnlimitedVehicles, false);
  assert.equal(editedProCaps.vehicleLimit, 25);
  const editedProFlags = resolveEffectiveFeatureFlagsForPlan(
    DEFAULT_FEATURE_FLAGS,
    'pro',
    false,
    editedPlans
  );
  assert.equal(editedProFlags.suppliersModule, false);
  assert.equal(editedProFlags.multiGarage, true);

  // Global Superadmin killswitch remains enforced even on Business
  const disabledSuppliersGlobal = { ...DEFAULT_FEATURE_FLAGS, suppliersModule: false };
  assert.equal(
    resolveEffectiveFeatureFlagsForPlan(disabledSuppliersGlobal, 'enterprise', true, DEFAULT_SUBSCRIPTION_PLANS).suppliersModule,
    false
  );
});

test('normalizeExpenseCategorySlug and resolveNewExpenseCategoryId enforce Firestore slug compatibility and uniqueness', () => {
  assert.equal(normalizeExpenseCategorySlug('  Diagnostic & Contrôle '), 'Diagnostic_Controle');
  assert.equal(normalizeExpenseCategorySlug('pieces-rechange'), 'pieces-rechange');
  assert.ok(EXPENSE_CATEGORY_ICON_OPTIONS.some((i) => i.id === 'Wrench'));
  assert.ok(EXPENSE_CATEGORY_ICON_OPTIONS.some((i) => i.id === 'Activity'));

  // Explicit valid ID
  const validExplicit = resolveNewExpenseCategoryId({
    rawId: 'diag_moteur',
    fallbackLabel: 'Diagnostic',
    existingIds: ['transport', 'fuel'],
  });
  assert.equal(validExplicit.error, undefined);
  assert.equal(validExplicit.id, 'diag_moteur');
  assert.ok(EXPENSE_CATEGORY_ID_REGEX.test(validExplicit.id));

  // Explicit ID with spaces/accents gets normalized cleanly
  const normalizedExplicit = resolveNewExpenseCategoryId({
    rawId: 'Pièces Moteur',
    fallbackLabel: 'Pièces',
    existingIds: ['transport'],
  });
  assert.equal(normalizedExplicit.error, undefined);
  assert.equal(normalizedExplicit.id, 'Pieces_Moteur');
  assert.ok(EXPENSE_CATEGORY_ID_REGEX.test(normalizedExplicit.id));

  // Empty rawId auto-generates unique <=64 char valid slug
  const autoGen = resolveNewExpenseCategoryId({
    rawId: '',
    fallbackLabel: 'Une très longue catégorie pour tester la limite de 64 caractères maximum dans Firestore',
    existingIds: ['transport'],
    suffix: '1234',
  });
  assert.equal(autoGen.error, undefined);
  assert.ok(autoGen.id.length <= 64);
  assert.ok(EXPENSE_CATEGORY_ID_REGEX.test(autoGen.id));

  // Collision on auto-generated ID produces deduplicated slug
  const deduped = resolveNewExpenseCategoryId({
    rawId: '',
    fallbackLabel: 'Diagnostic',
    existingIds: ['diagnostic_4321'],
    suffix: '4321',
  });
  assert.equal(deduped.id, 'diagnostic_4321_1');

  // Duplicate explicit ID returns duplicate_id error
  const duplicate = resolveNewExpenseCategoryId({
    rawId: 'transport',
    fallbackLabel: 'Transport',
    existingIds: ['transport'],
  });
  assert.equal(duplicate.error, 'duplicate_id');

  // Non-ASCII / symbols-only ID returns invalid_id error
  const invalidOnly = resolveNewExpenseCategoryId({
    rawId: 'Диагностика!!!',
    fallbackLabel: 'Diagnostic',
    existingIds: [],
  });
  assert.equal(invalidOnly.error, 'invalid_id');

  // >64 chars explicit ID returns too_long error
  const tooLong = resolveNewExpenseCategoryId({
    rawId: 'a'.repeat(65),
    fallbackLabel: 'Diagnostic',
    existingIds: [],
  });
  assert.equal(tooLong.error, 'too_long');
});

test('Pro plan descriptions advertise only Cerfa 15776*02 and sanitize legacy 13750/DA bullets', () => {
  const proDefault = DEFAULT_SUBSCRIPTION_PLANS.find((p) => p.id === 'pro')!;
  const allDefaultBullets = [
    ...proDefault.featuresFr,
    ...proDefault.featuresRu,
    ...(proDefault.featuresHy || []),
    ...(proDefault.featuresKa || []),
  ];
  for (const item of allDefaultBullets) {
    assert.equal(/13750|13751|\bDA\b/.test(item), false, `Unexpected unsupported form in: ${item}`);
  }
  assert.ok(proDefault.featuresFr.some((f) => f.includes('15776*02')));
  assert.ok(proDefault.featuresRu.some((f) => f.includes('15776*02')));

  const normalizedLegacy = normalizeSubscriptionPlans([
    {
      id: 'pro',
      featuresFr: [
        'Stock de véhicules illimité',
        'Auto-remplissage & export PDF de tous les Cerfa (15776*02, 13750*07, DA)',
      ],
      featuresRu: [
        'Безлимитный склад авто',
        'Автозаполнение и PDF-экспорт всех бланков Cerfa (15776*02, 13750*07, DA)',
      ],
    },
  ]);
  const proNormalized = normalizedLegacy.find((p) => p.id === 'pro')!;
  assert.equal(
    proNormalized.featuresFr[1],
    'Auto-remplissage & export PDF Cerfa 15776*02 (cession officielle)'
  );
  assert.equal(
    proNormalized.featuresRu[1],
    'Автозаполнение и PDF-экспорт Cerfa 15776*02 (акт передачи ТС)'
  );
});

test('resolveEffectiveFeatureFlagsForPlan grants SuperAdmin full module access regardless of assigned planId', () => {
  for (const assignedPlan of ['starter', 'pro', 'enterprise'] as const) {
    const adminFlags = resolveEffectiveFeatureFlagsForPlan(
      DEFAULT_FEATURE_FLAGS,
      assignedPlan,
      true,
      DEFAULT_SUBSCRIPTION_PLANS
    );
    assert.deepEqual(adminFlags, DEFAULT_FEATURE_FLAGS);
    assert.equal(adminFlags.multiGarage, true);
    assert.equal(adminFlags.suppliersModule, true);
    assert.equal(adminFlags.exportsBackup, true);
    assert.equal(adminFlags.expenseAnalytics, true);
  }

  // Non-superadmin users remain restricted by starter/pro plan locks
  const starterUserFlags = resolveEffectiveFeatureFlagsForPlan(
    DEFAULT_FEATURE_FLAGS,
    'starter',
    false,
    DEFAULT_SUBSCRIPTION_PLANS
  );
  assert.equal(starterUserFlags.multiGarage, false);
  assert.equal(starterUserFlags.suppliersModule, false);
  assert.equal(starterUserFlags.exportsBackup, false);
  assert.equal(starterUserFlags.expenseAnalytics, false);

  const proUserFlags = resolveEffectiveFeatureFlagsForPlan(
    DEFAULT_FEATURE_FLAGS,
    'pro',
    false,
    DEFAULT_SUBSCRIPTION_PLANS
  );
  assert.equal(proUserFlags.multiGarage, false);
  assert.equal(proUserFlags.suppliersModule, true);
  assert.equal(proUserFlags.exportsBackup, true);
  assert.equal(proUserFlags.expenseAnalytics, true);
});

test('cleanGlobalTextOverrides preserves FR, RU, HY, KA and color fields while stripping empty rows', () => {
  const cleaned = cleanGlobalTextOverrides({
    appName: { fr: '', ru: '', hy: 'Իմ Ավտոսրահը', ka: '' },
    newVehicle: { fr: '', ru: '', hy: '', ka: 'ახალი ავტო', color: ' #f59e0b ' },
    emptyKey: { fr: '  ', ru: '', hy: '', ka: '', color: '   ' },
  });
  assert.equal(cleaned.appName?.hy, 'Իմ Ավտոսրահը');
  assert.equal(cleaned.newVehicle?.ka, 'ახალი ავტო');
  assert.equal(cleaned.newVehicle?.color, '#f59e0b');
  assert.equal(cleaned.emptyKey, undefined);

  assert.equal(resolveLocalizedLabel('appName', 'hy', 'AutoGarage Manager', cleaned), 'Իմ Ավտոսրահը');
  assert.equal(resolveLocalizedLabel('newVehicle', 'ka', 'Nouveau Véhicule', cleaned), 'ახალი ავტო');
});

test('BRAND_THEME_PRESETS and normalizeSubscriptionPlans support all 4 languages cleanly', () => {
  for (const preset of BRAND_THEME_PRESETS) {
    assert.ok(preset.nameFr.trim().length > 0);
    assert.ok(preset.nameRu.trim().length > 0);
    assert.ok(preset.nameHy.trim().length > 0);
    assert.ok(preset.nameKa.trim().length > 0);
  }

  const normalized = normalizeSubscriptionPlans([
    {
      id: 'starter',
      name: 'Starter',
      nameHy: 'Ստարտ',
      nameKa: 'სტარტი',
      taglineHy: 'Սկսնակների համար',
      taglineKa: 'დამწყებთათვის',
      featuresHy: ['Մինչև 5 մեքենա'],
      featuresKa: ['5 ავტომობილამდე'],
    },
  ]);
  assert.equal(normalized[0].nameHy, 'Ստարտ');
  assert.equal(normalized[0].nameKa, 'სტარტი');
  assert.equal(normalized[0].taglineHy, 'Սկսնակների համար');
  assert.equal(normalized[0].taglineKa, 'დამწყებთათვის');
  assert.deepEqual(normalized[0].featuresHy, ['Մինչև 5 մեքենա']);
  assert.deepEqual(normalized[0].featuresKa, ['5 ავტომობილამდე']);
});

test('resolveSystemThemeConfig(null) initializes with cobalt_executive instead of green #0a1814 fallback', () => {
  const fresh = resolveSystemThemeConfig(null);
  const cobalt = BRAND_THEME_PRESETS.find((p) => p.id === 'cobalt_executive')!;
  assert.equal(fresh.activePresetId, 'cobalt_executive');
  assert.equal(fresh.lightPalette?.primary, cobalt.lightPalette.primary);
  assert.equal(fresh.darkPalette?.sidebarBg, cobalt.darkPalette.sidebarBg);
  assert.notEqual(fresh.darkPalette?.sidebarBg, '#0a1814');

  const presetOnly = resolveSystemThemeConfig({ activePresetId: 'dark_amber' });
  const darkAmber = BRAND_THEME_PRESETS.find((p) => p.id === 'dark_amber')!;
  assert.equal(presetOnly.activePresetId, 'dark_amber');
  assert.equal(presetOnly.darkPalette?.sidebarBg, darkAmber.darkPalette.sidebarBg);
  assert.equal(presetOnly.lightPalette?.primary, darkAmber.lightPalette.primary);
});

test('selecting Dark Amber or Bordeaux Prestige preserves all CSS tokens across reload and light/dark switching', () => {
  const store = new Map<string, string>();
  const prevDoc = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = {
    documentElement: {
      classList: { contains: () => false },
      style: {
        setProperty: (k: string, v: string) => store.set(k, v),
      },
    },
  };

  try {
    let config = resolveSystemThemeConfig(null);
    config = selectBrandPaletteInDraft(config, 'dark_amber');
    config = commitSelectedPaletteOnSave(config, '2026-12-12T12:00:00Z');
    const persistedDarkAmber = resolveSystemThemeConfig(JSON.parse(JSON.stringify(config)));
    assert.equal(persistedDarkAmber.activePresetId, 'dark_amber');

    applySystemThemeVariables(persistedDarkAmber, 'dark');
    assert.equal(store.get('--ag-sidebar-bg'), '#1a120e');
    assert.equal(store.get('--primary'), '#ea580c');
    assert.equal(store.get('--background'), '#100b08');

    let nextConfig = selectBrandPaletteInDraft(persistedDarkAmber, 'bordeaux_prestige');
    nextConfig = commitSelectedPaletteOnSave(nextConfig, '2026-12-12T12:05:00Z');
    const persistedBordeaux = resolveSystemThemeConfig(JSON.parse(JSON.stringify(nextConfig)));
    assert.equal(persistedBordeaux.activePresetId, 'bordeaux_prestige');

    applySystemThemeVariables(persistedBordeaux, 'light');
    assert.equal(store.get('--ag-sidebar-bg'), '#1c0d12');
    assert.equal(store.get('--primary'), '#881337');
    assert.equal(store.get('--card'), '#ffffff');
    // Dark sidebar in Light mode receives contrast-safe accent (>= 4.5) and dark-toned sidebar border
    assert.ok(getContrastRatio(store.get('--ag-sidebar-accent') || '', '#1c0d12') >= 4.5);
    assert.notEqual(store.get('--ag-sidebar-border'), '#e5d4da');

    let nextGraphite = selectBrandPaletteInDraft(persistedBordeaux, 'graphite_titanium');
    nextGraphite = commitSelectedPaletteOnSave(nextGraphite, '2026-12-12T12:10:00Z');
    applySystemThemeVariables(nextGraphite, 'light');
    assert.equal(store.get('--ag-sidebar-bg'), '#181b20');
    assert.ok(getContrastRatio(store.get('--ag-sidebar-accent') || '', '#181b20') >= 4.5);
    assert.notEqual(store.get('--ag-sidebar-border'), '#d5dce4');
  } finally {
    (globalThis as { document?: unknown }).document = prevDoc;
  }
});

test('getSystemThemeSignature and getAppliedThemeCssSignature ignore volatile metadata while catching palette/mode/layout changes', () => {
  const base = resolveSystemThemeConfig(DEFAULT_SYSTEM_THEME_CONFIG);
  const withDifferentMeta = {
    ...base,
    updatedAt: '2026-12-12T14:00:00Z',
    updatedBy: 'superadmin_uid_1',
  };
  assert.equal(getSystemThemeSignature(base), getSystemThemeSignature(withDifferentMeta));
  assert.equal(
    getAppliedThemeCssSignature(base, 'dark'),
    getAppliedThemeCssSignature(withDifferentMeta, 'dark')
  );

  // Mode toggle changes CSS signature
  assert.notEqual(
    getAppliedThemeCssSignature(base, 'dark'),
    getAppliedThemeCssSignature(base, 'light')
  );

  // Switching palette changes both signatures
  const darkAmber = commitSelectedPaletteOnSave(
    selectBrandPaletteInDraft(base, 'dark_amber'),
    '2026-12-12T14:01:00Z'
  );
  assert.notEqual(getSystemThemeSignature(base), getSystemThemeSignature(darkAmber));
  assert.notEqual(
    getAppliedThemeCssSignature(base, 'dark'),
    getAppliedThemeCssSignature(darkAmber, 'dark')
  );

  // Changing layout radius changes both signatures
  const rounded = { ...darkAmber, cardBorderRadius: '24px' as const };
  assert.notEqual(getSystemThemeSignature(darkAmber), getSystemThemeSignature(rounded));
  assert.notEqual(
    getAppliedThemeCssSignature(darkAmber, 'light'),
    getAppliedThemeCssSignature(rounded, 'light')
  );

  // Changing non-visual cerfaAdjustments does not mutate CSS signature
  const withCerfa = {
    ...darkAmber,
    cerfaAdjustments: {
      offsetX: 2,
      offsetY: -1,
      fontSizeDelta: 0.5,
      defaultTemplate: 'cerfa_15776_02',
    },
  };
  assert.equal(
    getAppliedThemeCssSignature(darkAmber, 'dark'),
    getAppliedThemeCssSignature(withCerfa, 'dark')
  );
});

test('palette selection and garage resolution stay idempotent across admin/garage round-trips', () => {
  const base = resolveSystemThemeConfig(DEFAULT_SYSTEM_THEME_CONFIG);
  const selected = selectBrandPaletteInDraft(base, 'bordeaux_prestige');
  const saved = commitSelectedPaletteOnSave(selected, '2026-12-12T14:10:00Z');
  const reselected = selectBrandPaletteInDraft(saved, 'bordeaux_prestige');

  assert.equal(getSystemThemeSignature(saved), getSystemThemeSignature(reselected));
  assert.equal(
    getAppliedThemeCssSignature(saved, 'dark'),
    getAppliedThemeCssSignature(reselected, 'dark')
  );

  // Garage without explicit palette inherits global activePresetId seamlessly
  const garageDefault = resolveEffectiveSystemThemeForGarage(saved, undefined);
  assert.equal(garageDefault.activePresetId, 'bordeaux_prestige');
  assert.equal(
    getAppliedThemeCssSignature(saved, 'light'),
    getAppliedThemeCssSignature(garageDefault, 'light')
  );

  // Garage with explicit palette overrides cleanly and idempotently
  const garageEmeraldA = resolveEffectiveSystemThemeForGarage(saved, 'emerald_atelier');
  const garageEmeraldB = resolveEffectiveSystemThemeForGarage(saved, 'emerald_atelier');
  assert.equal(garageEmeraldA.activePresetId, 'emerald_atelier');
  assert.equal(
    getAppliedThemeCssSignature(garageEmeraldA, 'dark'),
    getAppliedThemeCssSignature(garageEmeraldB, 'dark')
  );
  assert.notEqual(
    getAppliedThemeCssSignature(saved, 'dark'),
    getAppliedThemeCssSignature(garageEmeraldA, 'dark')
  );
});

