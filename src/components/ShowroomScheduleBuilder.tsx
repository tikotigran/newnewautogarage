import React from 'react';
import { Clock, Copy } from 'lucide-react';
import { DaySchedule, WeekdayKey, WeeklySchedule } from '../types/garage';
import { Language, pickLocalized } from '../utils/i18nUtils';
import {
  copyMondayToWeekdays,
  createDefaultWeeklySchedule,
  formatWeeklyScheduleSummaryFr,
  sanitizeDaySchedule,
  sanitizeWeeklySchedule,
  SCHEDULE_TIME_OPTIONS,
  WEEKDAY_KEYS,
} from '../utils/publicShowroomUtils';

interface ShowroomScheduleBuilderProps {
  schedule?: WeeklySchedule;
  legacyOpeningHours?: string;
  lang: Language;
  disabled?: boolean;
  onChange: (nextSchedule: WeeklySchedule, nextOpeningHoursSummary: string) => void;
}

const DAY_LABELS: Record<
  WeekdayKey,
  { fr: string; ru: string; hy: string; ka: string }
> = {
  mon: { fr: 'Lundi', ru: 'Понедельник', hy: 'Երկուշաբթի', ka: 'ორშაბათი' },
  tue: { fr: 'Mardi', ru: 'Вторник', hy: 'Երեքշաբթի', ka: 'სამშაბათი' },
  wed: { fr: 'Mercredi', ru: 'Среда', hy: 'Չորեքշաբթի', ka: 'ოთხშაბათი' },
  thu: { fr: 'Jeudi', ru: 'Четверг', hy: 'Հինգշաբթի', ka: 'ხუთშაბათი' },
  fri: { fr: 'Vendredi', ru: 'Пятница', hy: 'Ուրբաթ', ka: 'პარასკևი' },
  sat: { fr: 'Samedi', ru: 'Суббота', hy: 'Շաբաթ', ka: 'შაბათი' },
  sun: { fr: 'Dimanche', ru: 'Воскресенье', hy: 'Կիրակի', ka: 'կვირა' },
};

export const ShowroomScheduleBuilder: React.FC<ShowroomScheduleBuilderProps> = ({
  schedule,
  legacyOpeningHours,
  lang,
  disabled = false,
  onChange,
}) => {
  const L = (fr: string, ru: string, hy?: string, ka?: string) =>
    pickLocalized(lang, { fr, ru, hy, ka });

  const effectiveSchedule: WeeklySchedule =
    sanitizeWeeklySchedule(schedule) || createDefaultWeeklySchedule();

  const emitChange = (next: WeeklySchedule) => {
    const clean = sanitizeWeeklySchedule(next) || createDefaultWeeklySchedule();
    onChange(clean, formatWeeklyScheduleSummaryFr(clean));
  };

  const updateDay = (dayKey: WeekdayKey, patch: Partial<DaySchedule>) => {
    const currentDay = effectiveSchedule[dayKey];
    const nextDay = sanitizeDaySchedule(
      {
        ...currentDay,
        ...patch,
      },
      currentDay
    );
    emitChange({
      ...effectiveSchedule,
      [dayKey]: nextDay,
    });
  };

  const handleCopyMondayToWeekdays = () => {
    const next = copyMondayToWeekdays(effectiveSchedule);
    emitChange(next);
  };

  const summaryPreview = formatWeeklyScheduleSummaryFr(effectiveSchedule);

  const selectClass =
    'px-2 py-1.5 rounded-lg bg-[var(--input-bg)] border border-[var(--border)] text-xs font-medium text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/40 tabular-nums disabled:opacity-50';

  return (
    <div
      data-testid="showroom-weekly-schedule-builder"
      className="rounded-xl border border-[var(--border)] bg-[var(--muted)]/20 p-3.5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
          <span className="text-xs font-semibold text-[var(--foreground)]">
            {L(
              'Horaires d’ouverture (7 jours)',
              'Часы работы по дням недели',
              'Աշխատանքային ժամեր (7 օր)',
              'სამუშაო საათები (7 დღე)'
            )}
          </span>
        </div>

        <button
          type="button"
          data-testid="schedule-copy-mon-to-fri-btn"
          disabled={disabled}
          onClick={handleCopyMondayToWeekdays}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--card)] hover:bg-[var(--muted)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] transition-colors disabled:opacity-50 cursor-pointer"
        >
          <Copy className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
          <span>
            {L(
              'Copier Lun sur Lun–Ven',
              'Скопировать Пн на Пн–Пт',
              'Պատճենել Երկ.-ը Երկ.–Ուրբ.',
              'ორშ.-ის კოპირება ორშ.–პარ.'
            )}
          </span>
        </button>
      </div>

      {!schedule && legacyOpeningHours && (
        <p className="text-[11px] text-[var(--warning)] bg-[var(--warning)]/10 border border-[var(--warning)]/20 rounded-lg px-2.5 py-1.5">
          {L(
            `Ancien texte conservé : « ${legacyOpeningHours} » (modifiable dès que vous ajustez un jour ci-dessous).`,
            `Сохранён прежний текст: «${legacyOpeningHours}» (обновится при изменении любого дня ниже).`
          )}
        </p>
      )}

      <div className="space-y-2">
        {WEEKDAY_KEYS.map((dayKey) => {
          const day = effectiveSchedule[dayKey];
          const dayLabelObj = DAY_LABELS[dayKey];
          const dayLabel = L(dayLabelObj.fr, dayLabelObj.ru, dayLabelObj.hy, dayLabelObj.ka);
          const isOpen = day.isOpen;
          const hasLunch = Boolean(day.hasLunchBreak);

          return (
            <div
              key={dayKey}
              data-testid={`schedule-day-row-${dayKey}`}
              className={`rounded-lg border px-3 py-2 flex flex-col lg:flex-row lg:items-center gap-2.5 transition-colors ${
                isOpen
                  ? 'border-[var(--border)] bg-[var(--card)]'
                  : 'border-[var(--border)]/60 bg-[var(--muted)]/30 opacity-80'
              }`}
            >
              {/* Day name & Open/Closed toggle */}
              <div className="flex items-center justify-between sm:justify-start gap-3 lg:w-56 shrink-0">
                <span className="text-xs font-semibold text-[var(--foreground)] w-24 sm:w-28 shrink-0">
                  {dayLabel}
                </span>
                <button
                  type="button"
                  data-testid={`schedule-toggle-${dayKey}`}
                  aria-pressed={isOpen}
                  disabled={disabled}
                  onClick={() => updateDay(dayKey, { isOpen: !isOpen })}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition-colors cursor-pointer shrink-0 ${
                    isOpen
                      ? 'bg-[var(--ag-profit-color)]/15 text-[var(--ag-profit-color)] border-[var(--ag-profit-color)]/30 hover:bg-[var(--ag-profit-color)]/25'
                      : 'bg-[var(--surface-muted)] text-[var(--muted-foreground)] border-[var(--border)] hover:opacity-85'
                  }`}
                >
                  {isOpen
                    ? L('Ouvert', 'Открыто', 'Բաց է', 'ღიაა')
                    : L('Fermé', 'Выходной', 'Փակ է', 'დასვენება')}
                </button>
              </div>

              {/* Hours & Lunch Break controls */}
              {isOpen ? (
                <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <select
                      aria-label={`${dayLabel} — ${L('ouverture', 'открытие')}`}
                      data-testid={`schedule-open-${dayKey}`}
                      disabled={disabled}
                      value={day.openTime}
                      onChange={(e) => updateDay(dayKey, { openTime: e.target.value })}
                      className={selectClass}
                    >
                      {SCHEDULE_TIME_OPTIONS.map((tOpt) => (
                        <option key={tOpt} value={tOpt}>
                          {tOpt}
                        </option>
                      ))}
                    </select>
                    <span className="text-xs text-[var(--muted-foreground)]">–</span>
                    <select
                      aria-label={`${dayLabel} — ${L('fermeture', 'закрытие')}`}
                      data-testid={`schedule-close-${dayKey}`}
                      disabled={disabled}
                      value={day.closeTime}
                      onChange={(e) => updateDay(dayKey, { closeTime: e.target.value })}
                      className={selectClass}
                    >
                      {SCHEDULE_TIME_OPTIONS.map((tOpt) => (
                        <option key={tOpt} value={tOpt}>
                          {tOpt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-xs text-[var(--foreground)] cursor-pointer select-none ml-0 sm:ml-2">
                    <input
                      type="checkbox"
                      data-testid={`schedule-lunch-checkbox-${dayKey}`}
                      disabled={disabled}
                      checked={hasLunch}
                      onChange={(e) =>
                        updateDay(dayKey, {
                          hasLunchBreak: e.target.checked,
                          lunchStart: day.lunchStart || '12:00',
                          lunchEnd: day.lunchEnd || '14:00',
                        })
                      }
                      className="rounded border-[var(--border)] accent-[var(--primary)] cursor-pointer"
                    />
                    <span className="text-[11px] font-medium text-[var(--muted-foreground)]">
                      {L('Pause déjeuner', 'Обеденный перерыв', 'Ընդմիջում', 'შესვენება')}
                    </span>
                  </label>

                  {hasLunch && (
                    <div className="flex items-center gap-1.5">
                      <select
                        aria-label={`${dayLabel} — ${L('début pause', 'начало обеда')}`}
                        data-testid={`schedule-lunch-start-${dayKey}`}
                        disabled={disabled}
                        value={day.lunchStart || '12:00'}
                        onChange={(e) => updateDay(dayKey, { lunchStart: e.target.value })}
                        className={selectClass}
                      >
                        {SCHEDULE_TIME_OPTIONS.map((tOpt) => (
                          <option key={tOpt} value={tOpt}>
                            {tOpt}
                          </option>
                        ))}
                      </select>
                      <span className="text-xs text-[var(--muted-foreground)]">–</span>
                      <select
                        aria-label={`${dayLabel} — ${L('fin pause', 'конец обеда')}`}
                        data-testid={`schedule-lunch-end-${dayKey}`}
                        disabled={disabled}
                        value={day.lunchEnd || '14:00'}
                        onChange={(e) => updateDay(dayKey, { lunchEnd: e.target.value })}
                        className={selectClass}
                      >
                        {SCHEDULE_TIME_OPTIONS.map((tOpt) => (
                          <option key={tOpt} value={tOpt}>
                            {tOpt}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-[11px] text-[var(--muted-foreground)] italic">
                  {L(
                    'Fermé toute la journée',
                    'Выходной день — не работает',
                    'Փակ է ամբողջ օրը',
                    'დასვენების დღე'
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {summaryPreview && (
        <div
          data-testid="schedule-summary-preview"
          className="text-[11px] text-[var(--muted-foreground)] pt-1.5 border-t border-[var(--border)]/60 flex flex-wrap items-start gap-1.5"
        >
          <span className="font-semibold text-[var(--foreground)]">
            {L('Aperçu site (FR) :', 'На сайте (FR):')}
          </span>
          <span className="whitespace-pre-line leading-relaxed">{summaryPreview}</span>
        </div>
      )}
    </div>
  );
};
