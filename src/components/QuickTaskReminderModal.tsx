import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, ListChecks, Loader2, Plus, X } from 'lucide-react';
import { ActiveTeamSession, Vehicle } from '../types/garage';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';
import { FORM_NO_AUTOFILL_PROPS, getNoAutofillProps } from '../utils/formAutofillUtils';
import { buildQuickVehicleSelectOptions, formatQuickVehicleOptionLabel } from '../utils/mobileNavUtils';
import { formatReminderVehicleLabel, getTodayIsoDate } from '../utils/reminders';
import { addRepairTask } from '../services/garageService';
import { saveReminderRecord } from '../services/remindersService';
import { auth } from '../services/firebase';
import { isEmployeeSession } from '../utils/teamAccess';
import { recordEmployeePendingOp } from '../services/teamService';
import { ThemedSelect } from './ThemedSelect';
import { LocaleDateInput } from './LocaleDateInput';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

export type QuickTaskReminderMode = 'task' | 'reminder';

interface QuickTaskReminderModalProps {
  mode: QuickTaskReminderMode | null;
  vehicles: Vehicle[];
  initialVehicleId?: string | null;
  userId: string;
  activeGarageId?: string | null;
  activeTeamSession?: ActiveTeamSession | null;
  onClose: () => void;
  onSaved?: (result: {
    mode: QuickTaskReminderMode;
    vehicleId?: string;
    message: string;
  }) => void;
}

export const QuickTaskReminderModal: React.FC<QuickTaskReminderModalProps> = ({
  mode,
  vehicles,
  initialVehicleId = null,
  userId,
  activeGarageId = null,
  activeTeamSession = null,
  onClose,
  onSaved,
}) => {
  const { t, lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });

  const [vehicleId, setVehicleId] = useState<string>('');
  const [title, setTitle] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [reminderDate, setReminderDate] = useState<string>(() => getTodayIsoDate());
  const [reminderTime, setReminderTime] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const primaryInputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);

  useBodyScrollLock(Boolean(mode));

  useEffect(() => {
    if (!mode) return;
    const validInitial =
      initialVehicleId && vehicles.some((v) => v.id === initialVehicleId)
        ? initialVehicleId
        : '';
    setVehicleId(validInitial);
    setTitle('');
    setNotes('');
    setReminderDate(getTodayIsoDate());
    setReminderTime('');
    setErrorMsg(null);
    setIsSaving(false);

    const timer = window.setTimeout(() => {
      primaryInputRef.current?.focus();
    }, 40);
    return () => window.clearTimeout(timer);
  }, [mode, initialVehicleId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!mode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mode, onClose]);

  const vehicleMap = useMemo(() => {
    const map = new Map<string, Vehicle>();
    for (const v of vehicles) {
      map.set(v.id, v);
    }
    return map;
  }, [vehicles]);

  const unlinkedLabel =
    mode === 'task'
      ? L(
          '— Sans véhicule (tâche générale) —',
          '— Без привязки к авто (общая задача) —',
          '— Առանց մեքենայի (ընդհանուր առաջադրանք) —',
          '— ავტომობილის გარეშე (ზოგადი დავალება) —'
        )
      : L(
          '— Sans véhicule (rappel général) —',
          '— Без привязки к авто (общее напоминание) —',
          '— Առանց մեքենայի (ընդհանուր հիշեցում) —',
          '— ავტომობილის გარეშե (ზოგადი შეხსენება) —'
        );

  const vehicleOptions = useMemo(
    () => buildQuickVehicleSelectOptions(vehicles, unlinkedLabel),
    [vehicles, unlinkedLabel]
  );

  if (!mode) return null;

  const isTask = mode === 'task';
  const selectedVehicle = vehicleId ? vehicleMap.get(vehicleId) : undefined;

  const modalTitle = isTask
    ? L('Nouvelle tâche', 'Новая задача', 'Նոր առաջադրանք', 'ახალი დავალება')
    : L('Nouveau rappel', 'Новое напоминание', 'Նոր հիշեցում', 'ახალი შეხსენება');

  const modalSubtitle = isTask
    ? L(
        'Ajoutez une tâche à un véhicule ou créez une tâche générale.',
        'Добавьте задачу к автомобилю или создайте общую задачу без привязки.',
        'Ավելացրեք առաջադրանք մեքենային կամ ստեղծեք ընդհանուր առաջադրանք։',
        'დაამატეთ დავალება ავტომობილზე ან შექმენით ზოგადი დავალება.'
      )
    : L(
        'Planifiez un rappel lié à un véhicule ou sans véhicule.',
        'Запланируйте напоминание по автомобилю или без привязки к авто.',
        'Պլանավորեք հիշեցում մեքենայի համար կամ առանց մեքենայի։',
        'დაგეგმეთ შეხსენება ავტომობილზე ან მის გარეშე.'
      );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg(
        isTask
          ? L(
              'Veuillez saisir l’intitulé de la tâche.',
              'Введите название задачи.',
              'Մուտքագրեք առաջադրանքի անվանումը։',
              'შეიყვანეთ დავალების დასახელება.'
            )
          : L(
              'Veuillez saisir le texte du rappel.',
              'Введите текст напоминания.',
              'Մուտքագրեք հիշեցման տեքստը։',
              'შეიყვანეთ შეხსენების ტექსტი.'
            )
      );
      return;
    }

    if (!isTask && !reminderDate.trim()) {
      setErrorMsg(
        L(
          'Veuillez sélectionner une date.',
          'Выберите дату напоминания.',
          'Ընտրեք ամսաթիվը։',
          'აირჩიეთ თარიღი.'
        )
      );
      return;
    }

    setErrorMsg(null);
    setIsSaving(true);
    try {
      if (isTask) {
        const cleanNotes = notes.trim();
        if (selectedVehicle) {
          const repairId = await addRepairTask(selectedVehicle.id, userId, {
            title: cleanTitle.slice(0, 160),
            status: 'todo',
            partsCost: 0,
            laborCost: 0,
            notes: cleanNotes || undefined,
          });

          if (isEmployeeSession(activeTeamSession) && !auth.currentUser) {
            const nowIso = new Date().toISOString();
            recordEmployeePendingOp(activeTeamSession.ownerUid, {
              kind: 'repair_upsert',
              id: repairId,
              vehicleId: selectedVehicle.id,
              payload: {
                id: repairId,
                vehicleId: selectedVehicle.id,
                userId,
                title: cleanTitle.slice(0, 160),
                status: 'todo',
                partsCost: 0,
                laborCost: 0,
                totalCost: 0,
                notes: cleanNotes || undefined,
                createdAt: nowIso,
                updatedAt: nowIso,
              },
              timestamp: nowIso,
            });
          }

          const vehLabel = formatQuickVehicleOptionLabel(selectedVehicle);
          onSaved?.({
            mode: 'task',
            vehicleId: selectedVehicle.id,
            message: L(
              `Tâche ajoutée (${vehLabel}).`,
              `Задача добавлена к авто (${vehLabel}).`,
              `Առաջադրանքը ավելացվեց (${vehLabel})։`,
              `დავალება დაემატა (${vehLabel}).`
            ),
          });
          onClose();
          return;
        }

        const generalText = cleanNotes
          ? `${cleanTitle} — ${cleanNotes}`
          : cleanTitle;
        const saved = await saveReminderRecord({
          userId,
          garageId: activeGarageId || DEFAULT_GARAGE_ID,
          text: generalText,
          date: getTodayIsoDate(),
          completed: false,
        });

        if (isEmployeeSession(activeTeamSession) && !auth.currentUser) {
          recordEmployeePendingOp(activeTeamSession.ownerUid, {
            kind: 'reminder_upsert',
            id: saved.id,
            payload: saved,
            timestamp: saved.updatedAt,
          });
        }

        onSaved?.({
          mode: 'task',
          message: L(
            'Tâche générale enregistrée.',
            'Общая задача сохранена.',
            'Ընդհանուր առաջադրանքը պահպանվեց։',
            'ზოგადი დავალება შენახულია.'
          ),
        });
        onClose();
        return;
      }

      const vehicleLabel = selectedVehicle
        ? formatReminderVehicleLabel(selectedVehicle)
        : undefined;

      const saved = await saveReminderRecord({
        userId,
        garageId: activeGarageId || DEFAULT_GARAGE_ID,
        text: cleanTitle,
        date: reminderDate,
        time: reminderTime.trim() || undefined,
        vehicleId: selectedVehicle?.id || undefined,
        vehicleLabel,
        completed: false,
      });

      if (isEmployeeSession(activeTeamSession) && !auth.currentUser) {
        recordEmployeePendingOp(activeTeamSession.ownerUid, {
          kind: 'reminder_upsert',
          id: saved.id,
          payload: saved,
          timestamp: saved.updatedAt,
        });
      }

      onSaved?.({
        mode: 'reminder',
        vehicleId: selectedVehicle?.id,
        message: L(
          'Rappel enregistré.',
          'Напоминание создано.',
          'Հիշեցումը ստեղծվել է։',
          'შეხსენება შეიქმნა.'
        ),
      });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : L(
              'Erreur lors de l’enregistrement.',
              'Ошибка сохранения.',
              'Պահպանման սխալ։',
              'შენახვის შეცდომა.'
            )
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      data-testid="quick-task-reminder-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) e.stopPropagation();
      }}
      onClick={(e) => e.stopPropagation()}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-task-reminder-title"
        data-testid={`quick-${mode}-modal`}
        onClick={(e) => e.stopPropagation()}
        className="ag-sheet-slide-up sm:animate-none w-full sm:max-w-lg bg-[var(--ag-modal-bg)] border border-[var(--border)] rounded-t-[20px] sm:rounded-[var(--ag-modal-radius)] shadow-2xl overflow-hidden flex flex-col max-h-[90dvh]"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--border)] bg-[var(--card)]/75 flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 text-[var(--primary)] flex items-center justify-center shrink-0">
              {isTask ? (
                <ListChecks className="w-4 h-4" />
              ) : (
                <BellRing className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="quick-task-reminder-title"
                className="text-sm sm:text-base font-extrabold text-[var(--foreground)] leading-snug"
              >
                {modalTitle}
              </h2>
              <p className="text-xs text-[var(--muted-foreground)] mt-0.5 leading-snug">
                {modalSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-testid="quick-task-reminder-close-btn"
            onClick={onClose}
            aria-label={L('Fermer', 'Закрыть', 'Փակել', 'დახურვა')}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          {...FORM_NO_AUTOFILL_PROPS}
          className="p-4 sm:p-5 space-y-3.5 overflow-y-auto pb-[calc(1rem+env(safe-area-inset-bottom))] sm:pb-5"
        >
          {errorMsg && (
            <div
              data-testid="quick-task-reminder-error"
              className="px-3 py-2 rounded-lg bg-[var(--ag-expense-color)]/15 border border-[var(--ag-expense-color)]/35 text-xs text-[var(--ag-expense-color)] font-medium"
            >
              {errorMsg}
            </div>
          )}

          {/* Vehicle Selector (with unlinked option) */}
          <div>
            <label
              htmlFor="quick-task-reminder-vehicle-select"
              className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1"
            >
              {L(
                'Véhicule (marque, modèle et plaque)',
                'Автомобиль (марка, модель и номер)',
                'Ավտոմեքենա (մակնիշ, մոդել և համարանիշ)',
                'ავტომობილი (მარკა, მოდელი და ნომერი)'
              )}
            </label>
            <ThemedSelect<string>
              id="quick-task-reminder-vehicle-select"
              testId="quick-task-reminder-vehicle-select"
              ariaLabel={L(
                'Sélectionner un véhicule',
                'Выбрать автомобиль',
                'Ընտրել մեքենա',
                'აირჩიეთ ავტომობილი'
              )}
              value={vehicleId}
              onChange={setVehicleId}
              options={vehicleOptions}
              triggerClassName="w-full h-10 px-3 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-xs font-medium text-[var(--foreground)]"
            />
            {isTask && (
              <p className="text-[11px] text-[var(--muted-foreground)] mt-1">
                {selectedVehicle
                  ? L(
                      'Sera ajoutée à la checklist du véhicule sélectionné.',
                      'Задача появится в чек-листе выбранного автомобиля.',
                      'Կավելացվի ընտրված մեքենայի չեք-լիստում։',
                      'დაემატება არჩეული ავტომობილის ჩეკ-ლისტში.'
                    )
                  : L(
                      'Sans véhicule : enregistrée dans « Rappels & Calendrier ».',
                      'Без привязки к авто: сохранится в разделе «Напоминания и календарь».',
                      'Առանց մեքենայի՝ կպահպանվի «Հիշեցումներ» բաժնում։',
                      'ავტომობილის გარეშე: შეინახება «შეხსენებები» განყოფილებაში.'
                    )}
              </p>
            )}
          </div>

          {isTask ? (
            <>
              <div>
                <label
                  htmlFor="quick-task-title-input"
                  className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1"
                >
                  {t('taskTitleLabel')}
                </label>
                <input
                  ref={(el) => {
                    primaryInputRef.current = el;
                  }}
                  id="quick-task-title-input"
                  data-testid="quick-task-title-input"
                  type="text"
                  required
                  maxLength={160}
                  {...getNoAutofillProps('quick-task-title-input', 'standard')}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder={t('taskTitlePlaceholder')}
                  className="w-full h-10 px-3 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              <div>
                <label
                  htmlFor="quick-task-notes-input"
                  className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1"
                >
                  {t('taskNotesLabel')}
                </label>
                <input
                  id="quick-task-notes-input"
                  data-testid="quick-task-notes-input"
                  type="text"
                  {...getNoAutofillProps('quick-task-notes-input', 'standard')}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={t('taskNotesPlaceholder')}
                  className="w-full h-10 px-3 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                />
              </div>
            </>
          ) : (
            <>
              <div>
                <label
                  htmlFor="quick-reminder-text-input"
                  className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1"
                >
                  {L(
                    'Texte du rappel *',
                    'Текст напоминания *',
                    'Հիշեցման տեքստ *',
                    'შეხსენების ტექსტი *'
                  )}
                </label>
                <textarea
                  ref={(el) => {
                    primaryInputRef.current = el;
                  }}
                  id="quick-reminder-text-input"
                  data-testid="quick-reminder-text-input"
                  rows={2}
                  required
                  {...getNoAutofillProps('quick-reminder-text-input', 'standard')}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder={L(
                    'Ex: Appeler client, passer le CT, commander pièces...',
                    'Например: Позвонить клиенту, пройти техосмотр, заказать детали...',
                    'Օր.՝ զանգահարել հաճախորդին, անցնել տեխզննում...',
                    'მაგ: დაურეკეთ კლიენტს, გაიარეთ ტექდათვალიერება...'
                  )}
                  className="w-full px-3 py-2 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)] resize-y"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="quick-reminder-date-input"
                    className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1"
                  >
                    {L('Date *', 'Дата *', 'Ամսաթիվ *', 'თარიღი *')}
                  </label>
                  <LocaleDateInput
                    id="quick-reminder-date-input"
                    testId="quick-reminder-date-input"
                    value={reminderDate}
                    onChange={setReminderDate}
                    required
                    ariaLabel={L('Date', 'Дата', 'Ամսաթիվ', 'თარიღი')}
                    className="w-full h-10 px-3 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-sm text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="quick-reminder-time-input"
                    className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1"
                  >
                    {L(
                      'Heure (optionnel)',
                      'Время (необязательно)',
                      'Ժամ (ոչ պարտադիր)',
                      'დრო (არასავალდებულო)'
                    )}
                  </label>
                  <input
                    id="quick-reminder-time-input"
                    data-testid="quick-reminder-time-input"
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    className="w-full h-10 px-3 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-sm text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>
            </>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
            <button
              type="button"
              data-testid="quick-task-reminder-cancel-btn"
              onClick={onClose}
              className="px-3.5 py-2 rounded-[var(--ag-button-radius)] text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition cursor-pointer"
            >
              {L('Annuler', 'Отмена', 'Չեղարկել', 'გაუქმება')}
            </button>
            <button
              type="submit"
              data-testid="quick-task-reminder-submit-btn"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--ag-button-radius)] bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-bold shadow-sm hover:opacity-95 disabled:opacity-60 transition cursor-pointer"
            >
              {isSaving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5" />
              )}
              <span>
                {isTask
                  ? L('Ajouter la tâche', 'Создать задачу', 'Ստեղծել առաջադրանք', 'შექმნა')
                  : L('Créer le rappel', 'Создать напоминание', 'Ստեղծել հիշեցում', 'შექმნა')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
