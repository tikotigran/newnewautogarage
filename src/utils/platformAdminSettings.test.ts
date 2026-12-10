import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdminUrlForTab,
  buildPlatformAuditEntry,
  canManagePlatformAdminSettings,
  computeFeatureFlagDiffs,
  computeTaxDefaultsDiffs,
  FEATURE_FLAG_CATALOG,
  getFeatureFlagsSummaryCounts,
  isAdminRoutePath,
  resolveAdminTabFromLocation,
  taxConfigToDraftStrings,
  validateFrenchTaxDefaultsDraft,
} from './platformAdminSettings';
import { DEFAULT_FEATURE_FLAGS } from './adminUtils';
import { createDefaultFrenchTaxConfig } from './frenchTaxEngine';

describe('Platform Admin routing helpers', () => {
  it('recognizes /admin and nested admin settings sub-routes', () => {
    assert.equal(isAdminRoutePath('/admin'), true);
    assert.equal(isAdminRoutePath('/admin/platform-settings/feature-flags'), true);
    assert.equal(isAdminRoutePath('/admin/settings/tax_defaults'), true);
    assert.equal(isAdminRoutePath('/admin/platform-settings/audit-log'), true);
    assert.equal(isAdminRoutePath('/', '?view=admin'), true);
    assert.equal(isAdminRoutePath('/', ''), false);
    assert.equal(isAdminRoutePath('/vehicles/new'), false);
  });

  it('resolves exact AdminTab from URL paths and query params', () => {
    assert.equal(
      resolveAdminTabFromLocation('/admin/platform-settings/feature-flags'),
      'features'
    );
    assert.equal(resolveAdminTabFromLocation('/admin/settings/tax_defaults'), 'tax_defaults');
    assert.equal(resolveAdminTabFromLocation('/admin/platform-settings/audit-log'), 'audit_log');
    assert.equal(resolveAdminTabFromLocation('/admin'), 'dashboard');
    assert.equal(resolveAdminTabFromLocation('/admin', '?tab=tax_defaults'), 'tax_defaults');
    assert.equal(resolveAdminTabFromLocation('/', '?view=admin&tab=feature-flags'), 'features');
  });

  it('builds canonical paths for feature flags, tax defaults, and audit log', () => {
    assert.equal(buildAdminUrlForTab('features'), '/admin/platform-settings/feature-flags');
    assert.equal(buildAdminUrlForTab('tax_defaults'), '/admin/settings/tax_defaults');
    assert.equal(buildAdminUrlForTab('audit_log'), '/admin/platform-settings/audit-log');
    assert.equal(buildAdminUrlForTab('dashboard'), '/admin');
  });
});

describe('Platform Admin RBAC guard', () => {
  it('allows superadmin and platform_owner and denies regular users and employees', () => {
    assert.equal(
      canManagePlatformAdminSettings({
        profile: { role: 'superadmin' },
        isEmployee: false,
      }),
      true
    );
    assert.equal(
      canManagePlatformAdminSettings({
        profile: { role: 'platform_owner' },
        isEmployee: false,
      }),
      true
    );
    assert.equal(
      canManagePlatformAdminSettings({
        email: 'regular@garage.fr',
        emailVerified: true,
        profile: { role: 'user' },
        isEmployee: false,
      }),
      false
    );
    assert.equal(
      canManagePlatformAdminSettings({
        email: 'blackproduction999@gmail.com',
        emailVerified: true,
        profile: { role: 'superadmin' },
        isEmployee: true,
      }),
      false
    );
  });
});

describe('Feature Flags catalog and audit diffing', () => {
  it('computes accurate diffs when feature flags are toggled', () => {
    assert.equal(FEATURE_FLAG_CATALOG.length, 8);
    const next = {
      ...DEFAULT_FEATURE_FLAGS,
      cerfaGenerator: false,
      suppliersModule: false,
    };
    const diffs = computeFeatureFlagDiffs(DEFAULT_FEATURE_FLAGS, next, 'ru');
    assert.equal(diffs.length, 2);
    assert.deepEqual(
      diffs.map((d) => ({ field: d.field, oldValue: d.oldValue, newValue: d.newValue })),
      [
        { field: 'suppliersModule', oldValue: 'active', newValue: 'disabled' },
        { field: 'cerfaGenerator', oldValue: 'active', newValue: 'disabled' },
      ]
    );
    const counts = getFeatureFlagsSummaryCounts(next);
    assert.deepEqual(counts, { active: 6, disabled: 2, total: 8 });
  });
});

describe('French Tax Defaults validation and audit diffing', () => {
  it('accepts valid French statutory micro-entrepreneur rates and thresholds', () => {
    const base = createDefaultFrenchTaxConfig('micro_entreprise');
    const draft = taxConfigToDraftStrings(base);
    const res = validateFrenchTaxDefaultsDraft({
      draft,
      defaultProfileType: 'micro_entrepreneur',
      versementLiberatoireEnabled: true,
      vatRegime: 'franchise_base',
      previousConfig: base,
      lang: 'fr',
    });

    assert.equal(res.isValid, true);
    assert.deepEqual(res.errors, {});
    assert.ok(res.config);
    assert.equal(res.config.defaultProfileType, 'micro_entrepreneur');
    assert.equal(res.config.socialContributionRate, 12.3);
    assert.equal(res.config.microSocialRateServices, 21.2);
    assert.equal(res.config.microTurnoverLimitSales, 188700);
    assert.equal(res.config.microTurnoverLimitServices, 77700);
    assert.equal(res.config.vatFranchiseThresholdSales, 85000);
    assert.equal(res.config.vatFranchiseMajorThresholdSales, 93500);
    assert.equal(res.config.vatFranchiseThresholdServices, 37500);
    assert.equal(res.config.vatFranchiseMajorThresholdServices, 41250);
  });

  it('preserves Micro-entrepreneur rates when defaultProfileType is set to particulier', async () => {
    const { buildTaxDefaultsFirestorePayload, parseTaxDefaultsFirestoreData } = await import(
      './frenchTaxEngine'
    );
    const base = createDefaultFrenchTaxConfig('micro_entreprise');
    const draft = taxConfigToDraftStrings(base);
    draft.socialContributionRate = '12.5';
    draft.microTurnoverLimitSales = '190000';

    const res = validateFrenchTaxDefaultsDraft({
      draft,
      defaultProfileType: 'particulier',
      versementLiberatoireEnabled: true,
      vatRegime: 'franchise_base',
      previousConfig: base,
      lang: 'fr',
    });

    assert.equal(res.isValid, true);
    assert.ok(res.config);
    assert.equal(res.config.defaultProfileType, 'particulier');
    assert.equal(res.config.socialContributionRate, 12.5);
    assert.equal(res.config.microTurnoverLimitSales, 190000);

    const payload = buildTaxDefaultsFirestorePayload(res.config);
    const parsed = parseTaxDefaultsFirestoreData(payload);
    assert.equal(parsed.defaultProfileType, 'particulier');
    assert.equal(parsed.socialContributionRate, 12.5);
    assert.equal(parsed.microTurnoverLimitSales, 190000);

    const roundTripDraft = taxConfigToDraftStrings(parsed);
    assert.equal(roundTripDraft.socialContributionRate, '12.5');
    assert.equal(roundTripDraft.microTurnoverLimitSales, '190000');
  });

  it('rejects negative values, percentages > 100%, NaN/text, and majoré < base thresholds', () => {
    const base = createDefaultFrenchTaxConfig('micro_entreprise');
    const draft = taxConfigToDraftStrings(base);
    draft.socialContributionRate = '145';
    draft.microSocialRateServices = '-5';
    draft.microTurnoverLimitSales = 'abc';
    draft.vatFranchiseThresholdSales = '95000';
    draft.vatFranchiseMajorThresholdSales = '90000';
    draft.corporateTaxRateStandard = '';

    const res = validateFrenchTaxDefaultsDraft({
      draft,
      defaultProfileType: 'micro_entrepreneur',
      versementLiberatoireEnabled: true,
      vatRegime: 'franchise_base',
      previousConfig: base,
      lang: 'ru',
    });

    assert.equal(res.isValid, false);
    assert.equal(res.config, null);
    assert.ok(res.errors.socialContributionRate);
    assert.ok(res.errors.microSocialRateServices);
    assert.ok(res.errors.microTurnoverLimitSales);
    assert.ok(res.errors.vatFranchiseMajorThresholdSales);
    assert.ok(res.errors.corporateTaxRateStandard);
  });

  it('computes detailed before/after diffs and creates bounded audit log entries', () => {
    const prev = createDefaultFrenchTaxConfig('micro_entreprise');
    const next = createDefaultFrenchTaxConfig('micro_entreprise', {
      socialContributionRate: 12.8,
      microTurnoverLimitSales: 192000,
    });

    const diffs = computeTaxDefaultsDiffs(prev, next);
    assert.equal(diffs.length, 2);
    assert.equal(diffs[0].field, 'socialContributionRate');
    assert.equal(diffs[0].oldValue, '12.3 %');
    assert.equal(diffs[0].newValue, '12.8 %');

    const entry = buildPlatformAuditEntry({
      section: 'tax_defaults',
      actionType: 'tax_defaults_updated',
      actorUid: 'admin_1',
      actorEmail: 'admin@autogarage.fr',
      actorRole: 'superadmin',
      targetDoc: 'settings/tax_defaults',
      summary: 'Updated French tax defaults',
      changes: diffs,
      timestamp: '2026-12-10T12:00:00.000Z',
    });
    assert.equal(entry.section, 'tax_defaults');
    assert.equal(entry.changes.length, 2);
    assert.equal(entry.actorRole, 'superadmin');
  });
});
