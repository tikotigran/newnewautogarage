import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Calculator,
  Check,
  History,
  Info,
  Loader2,
  Percent,
  RotateCcw,
  User as UserIcon,
} from 'lucide-react';
import { AppUserProfileType, FrenchTaxConfiguration, VatRegime } from '../types/garage';
import { getNoAutofillProps } from '../utils/formAutofillUtils';
import { createDefaultFrenchTaxConfig } from '../utils/frenchTaxEngine';
import {
  TaxDefaultsDraftStrings,
  TaxDefaultsFieldKey,
  taxConfigToDraftStrings,
  validateFrenchTaxDefaultsDraft,
} from '../utils/platformAdminSettings';
import { pickLocalized } from '../utils/i18nUtils';
import { useI18n } from '../i18n/I18nContext';
import { ThemedSelect } from './ThemedSelect';

interface AdminTaxDefaultsSectionProps {
  savedConfig: FrenchTaxConfiguration;
  onSaveValidConfig: (nextConfig: FrenchTaxConfiguration) => Promise<void>;
  onResetDefaults: () => Promise<void>;
  onValidationError: (message: string) => void;
  onOpenAuditLog: () => void;
}

export const AdminTaxDefaultsSection: React.FC<AdminTaxDefaultsSectionProps> = ({
  savedConfig,
  onSaveValidConfig,
  onResetDefaults,
  onValidationError,
  onOpenAuditLog,
}) => {
  const { lang, t } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T): T => pickLocalized(lang, { fr, ru, hy, ka });

  const resolvedSavedMode: AppUserProfileType =
    savedConfig.defaultProfileType === 'particulier' || savedConfig.legalStatus === 'particulier'
      ? 'particulier'
      : 'micro_entrepreneur';

  const [defaultProfileType, setDefaultProfileType] = useState<AppUserProfileType>(resolvedSavedMode);
  const [vlEnabled, setVlEnabled] = useState<boolean>(
    resolvedSavedMode === 'particulier' ? false : Boolean(savedConfig.versementLiberatoireEnabled)
  );
  const [vatRegime, setVatRegime] = useState<VatRegime>(savedConfig.vatRegime || 'franchise_base');
  const [draftStrings, setDraftStrings] = useState<TaxDefaultsDraftStrings>(() =>
    taxConfigToDraftStrings(savedConfig)
  );
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<TaxDefaultsFieldKey, string>>>({});
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const mode: AppUserProfileType =
      savedConfig.defaultProfileType === 'particulier' || savedConfig.legalStatus === 'particulier'
        ? 'particulier'
        : 'micro_entrepreneur';
    setDefaultProfileType(mode);
    setVlEnabled(Boolean(savedConfig.versementLiberatoireEnabled));
    setVatRegime(savedConfig.vatRegime || 'franchise_base');
    setDraftStrings(taxConfigToDraftStrings(savedConfig));
    setFieldErrors({});
  }, [savedConfig]);

  const handleFieldChange = (key: TaxDefaultsFieldKey, value: string) => {
    setDraftStrings((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSelectProfileMode = (nextMode: AppUserProfileType) => {
    setDefaultProfileType(nextMode);
    setFieldErrors({});
  };

  const handleSave = async () => {
    const validation = validateFrenchTaxDefaultsDraft({
      draft: draftStrings,
      defaultProfileType,
      versementLiberatoireEnabled: vlEnabled,
      vatRegime,
      previousConfig: savedConfig,
      lang,
    });

    if (!validation.isValid || !validation.config) {
      setFieldErrors(validation.errors);
      onValidationError(
        L(
          'Corrigez les valeurs numériques invalides avant d’enregistrer.',
          'Исправьте ошибки валидации числовых полей перед сохранением.',
          'Շտկեք սխալ թվային արժեքները պահպանելուց առաջ։',
          'შეასწორეთ არასწორი რიცხვითი ველები შენახვამდე.'
        )
      );
      return;
    }

    setFieldErrors({});
    setIsSaving(true);
    try {
      await onSaveValidConfig(validation.config);
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = async () => {
    setFieldErrors({});
    setIsSaving(true);
    try {
      await onResetDefaults();
    } finally {
      setIsSaving(false);
    }
  };

  const renderNumberInput = (params: {
    keyName: TaxDefaultsFieldKey;
    label: string;
    hint?: string;
    unit: '%' | '€';
    testId: string;
    disabled?: boolean;
  }) => {
    const errorMsg = fieldErrors[params.keyName];
    return (
      <div className="space-y-1.5">
        <label
          htmlFor={params.testId}
          className="block text-[11px] font-semibold text-[var(--secondary-foreground)]"
        >
          {params.label}
        </label>
        <div className="relative">
          <input
            id={params.testId}
            data-testid={params.testId}
            type="text"
            inputMode="decimal"
            disabled={params.disabled}
            {...getNoAutofillProps(params.testId, 'standard')}
            value={draftStrings[params.keyName]}
            onChange={(e) => handleFieldChange(params.keyName, e.target.value)}
            aria-invalid={Boolean(errorMsg)}
            className={`w-full pl-3 pr-8 py-2 rounded-xl bg-[var(--background)] border text-xs font-bold text-[var(--foreground)] tabular-nums focus:outline-none transition disabled:opacity-50 ${
              errorMsg
                ? 'border-[var(--ag-expense-color)] focus:border-[var(--ag-expense-color)] ring-1 ring-[var(--ag-expense-color)]/30'
                : 'border-[var(--border)] focus:border-[var(--primary)]'
            }`}
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[var(--muted-foreground)]">
            {params.unit}
          </span>
        </div>
        {errorMsg ? (
          <p
            data-testid={`${params.testId}-error`}
            className="text-[11px] font-semibold text-[var(--ag-expense-color)] flex items-center gap-1"
          >
            <AlertCircle className="w-3 h-3 shrink-0" />
            <span>{errorMsg}</span>
          </p>
        ) : params.hint ? (
          <p className="text-[10px] text-[var(--muted-foreground)]">{params.hint}</p>
        ) : null}
      </div>
    );
  };

  const isParticulier = defaultProfileType === 'particulier';
  const errorCount = Object.keys(fieldErrors).length;

  return (
    <div data-testid="admin-tax-defaults-section" className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--primary)]/10 text-[var(--primary)] border border-[var(--primary)]/25 text-[11px] font-bold">
              <Percent className="w-3.5 h-3.5" />
              <span>/admin/settings/tax_defaults</span>
            </span>
            <span className="text-[11px] font-mono text-[var(--muted-foreground)]">
              settings/tax_defaults
            </span>
          </div>
          <h1 className="text-xl font-bold text-[var(--foreground)] mt-2">
            {L(
              'Paramètres Fiscaux France par Défaut',
              'Налоговые настройки Франции (French Tax Defaults)',
              'Ֆրանսիայի լռելյայն հարկային կարգավորումներ',
              'საფრანგეთის ნაგულისხმევი საგადასახადო პარამეტრები'
            )}
          </h1>
          <p className="text-xs text-[var(--muted-foreground)] mt-1">
            {L(
              'Définissez le profil par défaut des nouveaux utilisateurs, les taux URSSAF / Micro-BIC et les seuils légaux français.',
              'Единая база налоговых ставок, лимитов оборота и порогов TVA (Франция) для новых пользователей и калькуляторов.',
              'Սահմանեք նոր օգտատերերի լռելյայն պրոֆիլը, URSSAF / Micro-BIC դրույքները և Ֆրանսիայի հարկային շեմերը։',
              'განსაზღვრეთ ახალი მომხმარებლების ნაგულისხმევი პროფილი, URSSAF / Micro-BIC განაკვეთები და ზღვრები.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            data-testid="admin-open-audit-from-tax-btn"
            onClick={onOpenAuditLog}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--card)] hover:bg-[var(--surface-muted)] text-[var(--secondary-foreground)] border border-[var(--border)] transition"
          >
            <History className="w-3.5 h-3.5" />
            <span>{L('Journal d’audit', 'Журнал аудита', 'Աուդիտի մատյան', 'აუდიტის ჟურნალი')}</span>
          </button>
          <button
            type="button"
            data-testid="admin-reset-tax-defaults-btn"
            onClick={handleReset}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[var(--surface-muted)] hover:opacity-90 text-[var(--foreground)] border border-[var(--border)] transition disabled:opacity-60"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{L('Barèmes France 2026', 'Сброс к нормам РФ/FR', 'Վերականգնել', 'განულება')}</span>
          </button>
          <button
            type="button"
            data-testid="admin-save-tax-defaults-btn"
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] shadow-sm transition disabled:opacity-60"
          >
            {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            <span>{L('Enregistrer barèmes', 'Сохранить тарифы', 'Պահպանել դրույքները', 'განაკვეთების შენახვა')}</span>
          </button>
        </div>
      </div>

      {errorCount > 0 && (
        <div
          data-testid="admin-tax-validation-summary"
          className="p-3.5 rounded-2xl bg-[var(--ag-expense-color)]/10 border border-[var(--ag-expense-color)]/35 text-[var(--ag-expense-color)] text-xs font-semibold flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            {L(
              `Validation bloquée : ${errorCount} champ(s) invalide(s) détecté(s).`,
              `Сохранение заблокировано: исправьте ${errorCount} неверно заполненных полей.`,
              `Պահպանումը կասեցված է․ հայտնաբերվել է ${errorCount} սխալ դաշտ։`,
              `შენახვა დაბლოკილია: აღმოჩენილია ${errorCount} არასწორი ველი.`
            )}
          </span>
        </div>
      )}

      {/* Block 1: Default Profile Mode for New Users */}
      <div className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
        <div className="border-b border-[var(--border)] pb-3">
          <h2 className="text-sm font-bold text-[var(--foreground)]">
            {L(
              '1. Profil par défaut pour les nouveaux utilisateurs',
              '1. Профиль по умолчанию для новых пользователей',
              '1. Նոր օգտատերերի լռելյայն պրոֆիլ',
              '1. ახალი მომხმარებლების ნაგულისხმევი პროფილი'
            )}
          </h2>
          <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
            {L(
              'Appliqué automatiquement à la création de compte et des nouveaux espaces de travail sans choix explicite.',
              'Автоматически назначается новым аккаунтам и рабочим пространствам при регистрации.',
              'Ավտոմատ կիրառվում է նոր գրանցված օգտատերերի համար։',
              'ავტომატურად ენიჭება ახალ ანგარიშებს რეგისტრაციისას.'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button
            type="button"
            data-testid="admin-tax-profile-micro"
            onClick={() => handleSelectProfileMode('micro_entrepreneur')}
            className={`p-4 rounded-xl border text-left transition flex items-start gap-3 ${
              !isParticulier
                ? 'bg-[var(--primary)]/10 border-[var(--primary)] text-[var(--foreground)]'
                : 'bg-[var(--background)] border-[var(--border)] text-[var(--secondary-foreground)] hover:border-[var(--primary)]/50'
            }`}
          >
            <Briefcase className="w-5 h-5 text-[var(--primary)] shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-bold">Micro-entrepreneur (Achat / Revente)</div>
              <p className="text-[11px] text-[var(--muted-foreground)] mt-1">
                {L(
                  'Régime micro-BIC par défaut avec URSSAF, Versement libératoire et franchise en base de TVA.',
                  'Коммерческий режим Micro-BIC по умолчанию: URSSAF на оборот, Versement libératoire и без НДС (Art. 293 B).',
                  'Micro-BIC ռեժիմ՝ URSSAF և ԱԱՀ-ից ազատում (Art. 293 B)։',
                  'Micro-BIC რეჟიმი: URSSAF ბრუნვაზე და დღგ-სგან გათავისუფლება (Art. 293 B).'
                )}
              </p>
            </div>
          </button>

          <button
            type="button"
            data-testid="admin-tax-profile-particulier"
            onClick={() => handleSelectProfileMode('particulier')}
            className={`p-4 rounded-xl border text-left transition flex items-start gap-3 ${
              isParticulier
                ? 'bg-[var(--primary)]/10 border-[var(--primary)] text-[var(--foreground)]'
                : 'bg-[var(--background)] border-[var(--border)] text-[var(--secondary-foreground)] hover:border-[var(--primary)]/50'
            }`}
          >
            <UserIcon className="w-5 h-5 text-[var(--ag-info-color)] shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-bold">Particulier (Non professionnel)</div>
              <p className="text-[11px] text-[var(--muted-foreground)] mt-1">
                {L(
                  'Aucune cotisation URSSAF, aucun Versement libératoire ni TVA (0 € de fiscalité pro).',
                  'Частное лицо: налоги URSSAF, Versement libératoire и НДС отключены (0 €).',
                  'Անհատ․ URSSAF, Versement libératoire և ԱԱՀ հաշվարկները անջատված են (0 €)։',
                  'ფიზიკური პირი: URSSAF, Versement libératoire და დღგ გამორთულია (0 €).'
                )}
              </p>
            </div>
          </button>
        </div>

        {isParticulier && (
          <div className="rounded-xl bg-[var(--ag-info-color)]/10 border border-[var(--ag-info-color)]/25 px-3.5 py-2.5 text-xs text-[var(--ag-info-color)] flex items-center gap-2">
            <Info className="w-4 h-4 shrink-0" />
            <span>
              {L(
                'Mode Particulier actif par défaut : les taux URSSAF et VL appliqués aux nouveaux comptes Particulier sont à 0 %. Les seuils légaux ci-dessous restent configurables pour les utilisateurs Micro-entrepreneur et sociétés.',
                'Выбран режим Particulier по умолчанию: для новых частных аккаунтов налоги = 0 €. Лимиты Micro-entrepreneur и IS ниже продолжают действовать для бизнес-аккаунтов.',
                'Ընտրված է Particulier ռեժիմը․ նոր անհատական հաշիվների հարկը = 0 €։ Ստորև նշված շեմերը կիրառվում են բիզնես հաշիվների համար։',
                'არჩეულია Particulier რეჟიმი: ახალი პირადი ანგარიშების გადასახადი = 0 €. ქვემოთ მოცემული ზღვრები მოქმედებს ბიზნეს ანგარიშებზე.'
              )}
            </span>
          </div>
        )}
      </div>

      {/* Block 2: Micro-entrepreneur Rates, Turnover Caps & TVA Franchise Thresholds */}
      <div className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-5 space-y-5">
        <div className="border-b border-[var(--border)] pb-3">
          <h2 className="text-sm font-bold text-[var(--foreground)]">
            {L(
              '2. Taux Micro-entrepreneur & Seuils légaux France (URSSAF, CA, Franchise TVA)',
              '2. Ставки Micro-entrepreneur и лимиты Франции (URSSAF, лимиты оборота, пороги TVA)',
              '2. Micro-entrepreneur դրույքներ և Ֆրանսիայի շեմեր (URSSAF, շրջանառություն, TVA)',
              '2. Micro-entrepreneur განაკვეთები და საფრანგეთის ლიმიტები (URSSAF, ბრუნვა, TVA)'
            )}
          </h2>
          <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
            {L(
              'Cotisations sociales URSSAF, Versement libératoire, plafonds de chiffre d’affaires et seuils de franchise en base de TVA.',
              'Ставки социальных взносов URSSAF, Versement libératoire, пределы годового CA и пороги освобождения от НДС.',
              'URSSAF սոցիալական վճարներ, Versement libératoire, տարեկան շրջանառության և ԱԱՀ շեմեր։',
              'URSSAF სოციალური შენატანები, Versement libératoire, წლიური ბრუნვისა და დღგ-ს ზღვრები.'
            )}
          </p>
        </div>

        {/* URSSAF + Versement Liberatoire */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {renderNumberInput({
            keyName: 'socialContributionRate',
            label: L(
              'URSSAF Achat / Revente (BIC Ventes)',
              'URSSAF Торговля / Перепродажа авто (%)',
              'URSSAF Առևտուր / Վերավաճառք (%)',
              'URSSAF ვაჭრობა / გადაყიდვა (%)'
            ),
            hint: L('Barème légal : 12,3 %', 'Стандарт во Франции: 12.3%', 'Ստանդարտ՝ 12.3%', 'სტანდარტი: 12.3%'),
            unit: '%',
            testId: 'admin-tax-social-rate',
          })}

          {renderNumberInput({
            keyName: 'microSocialRateServices',
            label: L(
              'URSSAF Prestations de services (Atelier)',
              'URSSAF Услуги сервиса / Ремонт (%)',
              'URSSAF Սպասարկման ծառայություններ (%)',
              'URSSAF სერვისი / შეკეთება (%)'
            ),
            hint: L('Barème légal : 21,2 %', 'Стандарт во Франции: 21.2%', 'Ստանդարտ՝ 21.2%', 'სტანდარტი: 21.2%'),
            unit: '%',
            testId: 'admin-tax-social-services-rate',
          })}

          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold text-[var(--secondary-foreground)]">
              Versement libératoire (IR)
            </label>
            <div className="flex items-start gap-2">
              <button
                type="button"
                data-testid="admin-tax-vl-toggle"
                onClick={() => setVlEnabled((prev) => !prev)}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition shrink-0 ${
                  vlEnabled
                    ? 'bg-[var(--primary)]/15 text-[var(--primary)] border-[var(--primary)]/40'
                    : 'bg-[var(--background)] text-[var(--muted-foreground)] border-[var(--border)]'
                }`}
              >
                {vlEnabled ? 'ON' : 'OFF'}
              </button>
              <div className="flex-1 min-w-0">
                <div className="relative">
                  <input
                    data-testid="admin-tax-versement-rate"
                    type="text"
                    inputMode="decimal"
                    disabled={!vlEnabled}
                    {...getNoAutofillProps('admin-tax-versement-rate', 'standard')}
                    value={draftStrings.versementLiberatoireRate}
                    onChange={(e) => handleFieldChange('versementLiberatoireRate', e.target.value)}
                    aria-invalid={Boolean(fieldErrors.versementLiberatoireRate)}
                    className={`w-full pl-3 pr-8 py-2 rounded-xl bg-[var(--background)] border text-xs font-bold text-[var(--foreground)] tabular-nums focus:outline-none disabled:opacity-50 ${
                      fieldErrors.versementLiberatoireRate
                        ? 'border-[var(--ag-expense-color)] ring-1 ring-[var(--ag-expense-color)]/30'
                        : 'border-[var(--border)] focus:border-[var(--primary)]'
                    }`}
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-[var(--muted-foreground)]">
                    %
                  </span>
                </div>
                {fieldErrors.versementLiberatoireRate ? (
                  <p
                    data-testid="admin-tax-versement-rate-error"
                    className="text-[11px] font-semibold text-[var(--ag-expense-color)] flex items-center gap-1 mt-1"
                  >
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span>{fieldErrors.versementLiberatoireRate}</span>
                  </p>
                ) : (
                  <p className="text-[10px] text-[var(--muted-foreground)] mt-1">
                    {L('Barème ventes : 1,0 %', 'Стандарт для торговли: 1.0%', 'Ստանդարտ՝ 1.0%', 'სტანდარტი: 1.0%')}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Turnover Limits & VAT Franchise Thresholds */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2 border-t border-[var(--border)]">
          {renderNumberInput({
            keyName: 'microTurnoverLimitSales',
            label: L(
              'Plafond CA Micro-BIC Ventes (€)',
              'Лимит годового оборота: Торговля (€)',
              'Տարեկան շրջանառության շեմ․ Առևտուր (€)',
              'წლიური ბრუნვის ლიმიტი: ვაჭრობა (€)'
            ),
            hint: L('Plafond légal : 188 700 €', 'Стандарт во Франции: 188 700 €', 'Ստանդարտ՝ 188 700 €', 'სტანდარტი: 188 700 €'),
            unit: '€',
            testId: 'admin-tax-turnover-sales',
          })}

          {renderNumberInput({
            keyName: 'microTurnoverLimitServices',
            label: L(
              'Plafond CA Micro-BIC Services (€)',
              'Лимит годового оборота: Услуги (€)',
              'Տարեկան շրջանառության շեմ․ Ծառայություններ (€)',
              'წლიური ბრუნვის ლიმიტი: სერვისი (€)'
            ),
            hint: L('Plafond légal : 77 700 €', 'Стандарт во Франции: 77 700 €', 'Ստանդարտ՝ 77 700 €', 'სტანდარტი: 77 700 €'),
            unit: '€',
            testId: 'admin-tax-turnover-services',
          })}

          {renderNumberInput({
            keyName: 'vatFranchiseThresholdSales',
            label: L(
              'Franchise TVA Ventes — Seuil de base (€)',
              'Порог НДС (TVA) Торговля — базовый (€)',
              'ԱԱՀ (TVA) շեմ Առևտուր — բազային (€)',
              'დღგ-ს (TVA) ზღვარი ვაჭრობა — საბაზისო (€)'
            ),
            hint: L('Référence : 85 000 €', 'Стандарт: 85 000 €', 'Ստանդարտ՝ 85 000 €', 'სტანდარტი: 85 000 €'),
            unit: '€',
            testId: 'admin-tax-vat-sales-base',
          })}

          {renderNumberInput({
            keyName: 'vatFranchiseMajorThresholdSales',
            label: L(
              'Franchise TVA Ventes — Seuil majoré (€)',
              'Порог НДС (TVA) Торговля — повышенный (€)',
              'ԱԱՀ (TVA) շեմ Առևտուր — բարձրացված (€)',
              'დღგ-ს (TVA) ზღვარი ვაჭრობა — გაზრდილი (€)'
            ),
            hint: L('Référence : 93 500 €', 'Стандарт: 93 500 €', 'Ստանդարտ՝ 93 500 €', 'სტანდარტი: 93 500 €'),
            unit: '€',
            testId: 'admin-tax-vat-sales-major',
          })}

          {renderNumberInput({
            keyName: 'vatFranchiseThresholdServices',
            label: L(
              'Franchise TVA Services — Seuil de base (€)',
              'Порог НДС (TVA) Услуги — базовый (€)',
              'ԱԱՀ (TVA) շեմ Ծառայություններ — բազային (€)',
              'დღგ-ს (TVA) ზღვარი სერვისი — საბაზისო (€)'
            ),
            hint: L('Référence : 37 500 €', 'Стандарт: 37 500 €', 'Ստանդարտ՝ 37 500 €', 'სტანდარტი: 37 500 €'),
            unit: '€',
            testId: 'admin-tax-vat-services-base',
          })}

          {renderNumberInput({
            keyName: 'vatFranchiseMajorThresholdServices',
            label: L(
              'Franchise TVA Services — Seuil majoré (€)',
              'Порог НДС (TVA) Услуги — повышенный (€)',
              'ԱԱՀ (TVA) շեմ Ծառայություններ — բարձրացված (€)',
              'დღგ-ს (TVA) ზღვარი სერვისი — გაზრდილი (€)'
            ),
            hint: L('Référence : 41 250 €', 'Стандарт: 41 250 €', 'Ստանդարտ՝ 41 250 €', 'სტანდარტი: 41 250 €'),
            unit: '€',
            testId: 'admin-tax-vat-services-major',
          })}
        </div>
      </div>

      {/* Block 3: Preliminary Calculator & Corporate IS Constants */}
      <div className="bg-[var(--card)] border border-[var(--border)] rounded-2xl p-5 space-y-4">
        <div className="border-b border-[var(--border)] pb-3 flex items-center gap-2">
          <Calculator className="w-4 h-4 text-[var(--primary)]" />
          <div>
            <h2 className="text-sm font-bold text-[var(--foreground)]">
              {L(
                '3. Constantes du calculateur prévisionnel (Micro-BIC & IS Sociétés)',
                '3. Базовые параметры калькуляторов (Micro-BIC IR, IS и TVA)',
                '3. Կանխատեսման հաշվիչի պարամետրեր (Micro-BIC և IS)',
                '3. კალკულატორის საბაზისო პარამეტრები (Micro-BIC და IS)'
              )}
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {renderNumberInput({
            keyName: 'microBicAbattementPercent',
            label: L('Abattement forfaitaire Micro-BIC (%)', 'Вычет Micro-BIC (Abattement %)', 'Micro-BIC նվազեցում (%)', 'Micro-BIC გამოქვითვა (%)'),
            hint: L('Ventes BIC : 71 %', 'Для торговли: 71%', 'Առևտուր՝ 71%', 'ვაჭრობა: 71%'),
            unit: '%',
            testId: 'admin-tax-micro-abattement',
          })}

          {renderNumberInput({
            keyName: 'microBicIncomeTaxRate',
            label: L('Taux IR Micro-BIC estimé (%)', 'Оценочный IR Micro-BIC (%)', 'Գնահատված IR Micro-BIC (%)', 'შეფასებითი IR Micro-BIC (%)'),
            hint: L('Si Versement libératoire = OFF (défaut 11 %)', 'Если VL = OFF (по умолчанию 11%)', 'Եթե VL = OFF (11%)', 'თუ VL = OFF (11%)'),
            unit: '%',
            testId: 'admin-tax-micro-ir-rate',
          })}

          {renderNumberInput({
            keyName: 'corporateTaxRateReduced',
            label: L('IS Taux Réduit PME (%)', 'Налог IS льготная ставка PME (%)', 'IS նվազեցված դրույք (%)', 'IS შემცირებული განაკვეთი (%)'),
            hint: L('Standard : 15 %', 'Стандарт: 15%', 'Ստանդարտ՝ 15%', 'სტანდარტი: 15%'),
            unit: '%',
            testId: 'admin-tax-is-reduced',
          })}

          {renderNumberInput({
            keyName: 'corporateTaxRateStandard',
            label: L('IS Taux Normal (%)', 'Налог IS стандартная ставка (%)', 'IS ստանդարտ դրույք (%)', 'IS სტანდარტული განაკვეთი (%)'),
            hint: L('Standard : 25 %', 'Стандарт: 25%', 'Ստանդարտ՝ 25%', 'სტანდარტი: 25%'),
            unit: '%',
            testId: 'admin-tax-is-standard',
          })}

          {renderNumberInput({
            keyName: 'reducedIsThreshold',
            label: L('Plafond IS Taux Réduit (€)', 'Порог льготной ставки IS (€)', 'IS նվազեցված շեմ (€)', 'IS შემცირებული ზღვარი (€)'),
            hint: L('Plafond légal : 42 500 €', 'Стандарт: 42 500 €', 'Ստանդարտ՝ 42 500 €', 'სტანდარტი: 42 500 €'),
            unit: '€',
            testId: 'admin-tax-is-threshold',
          })}

          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold text-[var(--secondary-foreground)]">
              {L('Régime TVA par défaut', 'Режим НДС (TVA) по умолчанию', 'ԱԱՀ (TVA) լռելյայն ռեժիմ', 'დღგ-ს (TVA) ნაგულისხმევი რეჟიმი')}
            </label>
            {isParticulier || defaultProfileType === 'micro_entrepreneur' ? (
              <div className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs font-semibold text-[var(--secondary-foreground)]">
                Franchise en base (0% · Art. 293 B CGI)
              </div>
            ) : (
              <ThemedSelect<VatRegime>
                testId="admin-tax-vat-regime"
                ariaLabel={L('Régime TVA par défaut', 'Режим НДС (TVA) по умолчанию', 'ԱԱՀ լռելյայն ռեժիմ', 'დღგ-ს რეჟიმი')}
                value={vatRegime}
                onChange={(val) => setVatRegime(val)}
                options={[
                  { value: 'franchise_base', label: 'Franchise en base (0%)' },
                  { value: 'tva_marge', label: 'TVA sur la marge (Art. 297 A)' },
                  { value: 'tva_total', label: 'TVA sur le prix total (20%)' },
                ]}
                triggerClassName="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)]"
              />
            )}
            <p className="text-[10px] text-[var(--muted-foreground)]">
              {L(
                'Micro-entrepreneur : exonération TVA Art. 293 B jusqu’aux seuils ci-dessus.',
                'Для Micro-entrepreneur действует Franchise en base (0%) в пределах порогов выше.',
                'Micro-entrepreneur-ի համար գործում է ԱԱՀ-ից ազատում (0%)։',
                'Micro-entrepreneur-ისთვის მოქმედებს დღგ-სგან გათავისუფლება (0%).'
              )}
            </p>
          </div>
        </div>

        <p className="text-[11px] text-[var(--muted-foreground)] bg-[var(--background)] border border-[var(--border)] rounded-xl px-3.5 py-2.5">
          {t('taxAccountantDisclaimer')}
        </p>
      </div>
    </div>
  );
};
