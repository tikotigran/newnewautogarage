import React, { useState, useCallback, useMemo } from 'react';
import { Check, RotateCcw, Loader2, Sliders, Save } from 'lucide-react';
import { Cerfa15776FormData } from '../utils/cerfa15776';
import {
  CERFA_ALIGNER_FIELDS,
  Cerfa15776Config,
  CerfaEditableFieldValues,
  cloneCerfaConfig,
  getCerfa15776FieldAtPath,
  updateCerfa15776FieldAtPath,
} from '../utils/cerfaConfig';
import { buildCerfa15776PdfBytes } from '../utils/pdfGenerator';
import { CerfaLivePreviewSheet } from './CerfaLivePreviewSheet';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import { SELECT_NO_AUTOFILL_PROPS, getNoAutofillProps } from '../utils/formAutofillUtils';

interface CerfaAlignerPanelProps {
  formData: Cerfa15776FormData;
  config: Cerfa15776Config;
  onConfigChange: (next: Cerfa15776Config) => void;
  onSaveCalibration?: (cfg: Cerfa15776Config) => Promise<void>;
  isSavingCalibration?: boolean;
  saveNotice?: string | null;
}

export const CerfaAlignerPanel: React.FC<CerfaAlignerPanelProps> = ({
  formData,
  config,
  onConfigChange,
  onSaveCalibration,
  isSavingCalibration = false,
  saveNotice = null,
}) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });
  const [selectedPath, setSelectedPath] = useState<string>(CERFA_ALIGNER_FIELDS[0].path);
  const [copied, setCopied] = useState(false);

  const activeField = getCerfa15776FieldAtPath(config, selectedPath);
  const activeFieldMeta = useMemo(
    () => CERFA_ALIGNER_FIELDS.find((f) => f.path === selectedPath),
    [selectedPath]
  );

  const generatePdfBytes = useCallback(
    () =>
      buildCerfa15776PdfBytes(formData, config, {
        highlightedFieldPath: selectedPath,
        showCalibrationPlaceholderForSelected: true,
      }),
    [formData, config, selectedPath]
  );

  const previewDependencyKey = useMemo(
    () => JSON.stringify({ formData, config, selectedPath }),
    [formData, config, selectedPath]
  );

  const updateActiveField = (patch: Partial<CerfaEditableFieldValues>) => {
    onConfigChange(updateCerfa15776FieldAtPath(config, selectedPath, patch));
  };

  const nudge = (axis: 'x' | 'y', delta: number) => {
    const currentVal = activeField[axis];
    const nextVal = Math.round((currentVal + delta) * 10) / 10;
    updateActiveField({ [axis]: nextVal });
  };

  const handleCopyConfig = async () => {
    const tsPayload = `export const CERFA_15776_CONFIG = ${JSON.stringify(config, null, 2)} as const;`;
    try {
      await navigator.clipboard.writeText(tsPayload);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback if clipboard API is restricted
      console.log(tsPayload);
    }
  };

  const sections = Array.from(new Set(CERFA_ALIGNER_FIELDS.map((f) => f.section)));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[68vh] min-h-[480px]">
      {/* Left: Interactive Coordinate Controls */}
      <div className="lg:col-span-4 bg-[var(--card)] border border-[var(--border)] rounded-2xl p-4 flex flex-col justify-between overflow-y-auto space-y-4">
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
            <div className="flex items-center gap-2 text-[var(--primary)]">
              <Sliders className="w-4 h-4" />
              <span className="text-xs font-bold uppercase tracking-wider">
                {L('Calibration des champs (pt)', 'Калибровка полей (pt)', 'Դաշտերի չափագրում (pt)', 'ველების კალიბრაცია (pt)')}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onConfigChange(cloneCerfaConfig())}
              className="text-[11px] font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)]"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{L('Réinitialiser', 'Сбросить', 'Վերականգնել', 'განულება')}</span>
            </button>
          </div>

          {/* Field Selector */}
          <div>
            <label htmlFor="aligner-field-select" className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1.5">
              {L('Champ Cerfa 15776*02', 'Выберите поле Cerfa 15776*02', 'Ընտրեք Cerfa 15776*02 դաշտը', 'აირჩიეთ Cerfa 15776*02 ველი')}
            </label>
            <select
              id="aligner-field-select"
              {...SELECT_NO_AUTOFILL_PROPS}
              value={selectedPath}
              onChange={(e) => setSelectedPath(e.target.value)}
              className="w-full bg-[var(--card)] border border-[var(--border)] rounded-xl px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
            >
              {sections.map((sec) => (
                <optgroup key={sec} label={sec}>
                  {CERFA_ALIGNER_FIELDS.filter((f) => f.section === sec).map((f) => (
                    <option key={f.path} value={f.path}>
                      {f.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>

          {/* X Coordinate */}
          <div className="bg-[var(--surface-muted)]/70 border border-[var(--border)] rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="aligner-x-input" className="text-xs font-bold text-[var(--foreground)]">
                {L('Position X (horizontal)', 'Позиция X (горизонталь)', 'X դիրք (հորիզոնական)', 'X პოზიცია (ჰორიზონტ.)')}
              </label>
              <input
                id="aligner-x-input"
                type="number"
                step={0.5}
                {...getNoAutofillProps('aligner-x-input', 'standard')}
                value={activeField.x}
                onChange={(e) => updateActiveField({ x: Number(e.target.value) || 0 })}
                className="w-20 bg-[var(--background)] border border-[var(--border)] rounded-lg px-2 py-1 text-xs text-right font-mono text-[var(--primary)]"
              />
            </div>
            <input
              type="range"
              min={0}
              max={595}
              step={0.5}
              autoComplete="off"
              value={activeField.x}
              onChange={(e) => updateActiveField({ x: Number(e.target.value) })}
              aria-label={L('Curseur X', 'Слайдер X', 'X սլայդեր', 'X სლაიდერი')}
              className="w-full accent-[var(--primary)]"
            />
            <div className="grid grid-cols-4 gap-1.5">
              {[-5, -1, 1, 5].map((delta) => (
                <button
                  key={`x-${delta}`}
                  type="button"
                  onClick={() => nudge('x', delta)}
                  className="py-1.5 rounded-lg text-xs font-mono font-bold bg-[var(--card)] hover:bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] transition"
                >
                  {delta > 0 ? `+${delta}` : delta}
                </button>
              ))}
            </div>
          </div>

          {/* Y Coordinate */}
          <div className="bg-[var(--surface-muted)]/70 border border-[var(--border)] rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between">
              <label htmlFor="aligner-y-input" className="text-xs font-bold text-[var(--foreground)]">
                {L('Position Y (vertical)', 'Позиция Y (вертикаль)', 'Y դիրք (ուղղահայաց)', 'Y პოზიცია (ვერტიკ.)')}
              </label>
              <input
                id="aligner-y-input"
                type="number"
                step={0.5}
                {...getNoAutofillProps('aligner-y-input', 'standard')}
                value={activeField.y}
                onChange={(e) => updateActiveField({ y: Number(e.target.value) || 0 })}
                className="w-20 bg-[var(--background)] border border-[var(--border)] rounded-lg px-2 py-1 text-xs text-right font-mono text-[var(--ag-info-color)]"
              />
            </div>
            <input
              type="range"
              min={0}
              max={842}
              step={0.5}
              autoComplete="off"
              value={activeField.y}
              onChange={(e) => updateActiveField({ y: Number(e.target.value) })}
              aria-label={L('Curseur Y', 'Слайдер Y', 'Y սլայդեր', 'Y სლაიდერი')}
              className="w-full accent-[var(--ag-info-color)]"
            />
            <div className="grid grid-cols-4 gap-1.5">
              {[-5, -1, 1, 5].map((delta) => (
                <button
                  key={`y-${delta}`}
                  type="button"
                  onClick={() => nudge('y', delta)}
                  className="py-1.5 rounded-lg text-xs font-mono font-bold bg-[var(--card)] hover:bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] transition"
                >
                  {delta > 0 ? `+${delta}` : delta}
                </button>
              ))}
            </div>
          </div>

          {/* Font Size & Comb stepX */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-[var(--surface-muted)]/70 border border-[var(--border)] rounded-xl p-2.5">
              <label htmlFor="aligner-size-input" className="block text-[11px] font-semibold text-[var(--muted-foreground)] mb-1">
                {L('Taille police (pt)', 'Размер шрифта (pt)', 'Տառաչափ (pt)', 'შრიფტის ზომა (pt)')}
              </label>
              <input
                id="aligner-size-input"
                type="number"
                step={0.5}
                min={5}
                max={16}
                {...getNoAutofillProps('aligner-size-input', 'standard')}
                value={activeField.size}
                onChange={(e) => updateActiveField({ size: Number(e.target.value) || 8 })}
                className="w-full bg-[var(--background)] border border-[var(--border)] rounded-lg px-2 py-1 text-xs font-mono text-[var(--foreground)]"
              />
            </div>
            {typeof activeField.stepX === 'number' && (
              <div className="bg-[var(--surface-muted)]/70 border border-[var(--border)] rounded-xl p-2.5">
                <label htmlFor="aligner-stepx-input" className="block text-[11px] font-semibold text-[var(--muted-foreground)] mb-1">
                  {L('Pas des cases (stepX)', 'Шаг ячеек (stepX)', 'Վանդակների քայլ (stepX)', 'უჯრების ბიჯი (stepX)')}
                </label>
                <input
                  id="aligner-stepx-input"
                  type="number"
                  step={0.1}
                  min={5}
                  max={30}
                  {...getNoAutofillProps('aligner-stepx-input', 'standard')}
                  value={activeField.stepX}
                  onChange={(e) => updateActiveField({ stepX: Number(e.target.value) || 12 })}
                  className="w-full bg-[var(--background)] border border-[var(--border)] rounded-lg px-2 py-1 text-xs font-mono text-[var(--foreground)]"
                />
              </div>
            )}
          </div>
        </div>

        {/* Save to Cloud (SuperAdmin) + Copy Config */}
        <div className="space-y-2 pt-2">
          {saveNotice && (
            <div className="px-3 py-2 rounded-xl bg-[var(--success)]/15 border border-[var(--success)]/30 text-[var(--success)] text-[11px] font-semibold flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{saveNotice}</span>
            </div>
          )}
          {onSaveCalibration && (
            <button
              type="button"
              data-testid="aligner-save-cloud-btn"
              disabled={isSavingCalibration}
              onClick={() => void onSaveCalibration(config)}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 disabled:opacity-60 text-[var(--primary-foreground)] transition flex items-center justify-center gap-2 shadow-lg cursor-pointer"
            >
              {isSavingCalibration ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{L('Enregistrer', 'Сохранить', 'Պահպանել', 'შენახვა')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleCopyConfig}
            className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-[var(--surface-muted)] hover:opacity-90 text-[var(--foreground)] border border-[var(--border)] transition flex items-center justify-center gap-2 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" />
                <span>{L('Config copiée !', 'Конфиг скопирован!', 'Կարգավորումը պատճենվեց', 'კონფიგურაცია დაკოპირდა!')}</span>
              </>
            ) : (
              <span>{L('Copier la config (JSON)', 'Копировать конфиг (JSON)', 'Պատճենել կարգավորումը (JSON)', 'კონფიგურაციის კოპირება (JSON)')}</span>
            )}
          </button>
        </div>
      </div>

      {/* Right: Real-time Live PDF Preview (pdfjs canvas rendered — iframe-safe) */}
      <div className="lg:col-span-8 min-h-0 flex flex-col">
        <CerfaLivePreviewSheet
          title={L('Aperçu en direct Cerfa N° 15776*02', 'Живой предпросмотр Cerfa N° 15776*02', 'Cerfa N° 15776*02 ուղիղ նախադիտում', 'Cerfa N° 15776*02 ცოცხალი გადახედვა')}
          activeFieldLabel={activeFieldMeta?.label}
          generatePdfBytes={generatePdfBytes}
          dependencyKey={previewDependencyKey}
          testIdPrefix="cerfa-aligner"
          heightClassName="h-full min-h-[480px]"
        />
      </div>
    </div>
  );
};
