import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  Calendar as CalendarIcon,
  Car,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Edit3,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { ActiveTeamSession, ReminderRecord, Vehicle } from '../types/garage';
import { auth } from '../services/firebase';
import { isEmployeeSession } from '../utils/teamAccess';
import { recordEmployeePendingOp } from '../services/teamService';
import { useI18n } from '../i18n/I18nContext';
import { getIntlLocale, pickLocalized } from '../utils/i18nUtils';
import { ThemedSelect, ThemedSelectOption } from './ThemedSelect';
import { LocaleDateInput } from './LocaleDateInput';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';
import { FORM_NO_AUTOFILL_PROPS, getNoAutofillProps } from '../utils/formAutofillUtils';
import {
  addDaysIso,
  buildMonthCalendarGrid,
  buildWeekCalendarDays,
  formatReminderVehicleLabel,
  getTodayIsoDate,
  groupRemindersByDate,
  isReminderDueToday,
  isReminderOverdue,
  parseIsoDateParts,
  sortRemindersByDateTime,
} from '../utils/reminders';
import {
  deleteReminderRecord,
  saveReminderRecord,
  toggleReminderCompleted,
} from '../services/remindersService';

interface RemindersViewProps {
  reminders: ReminderRecord[];
  vehicles: Vehicle[];
  userId: string;
  activeGarageId?: string | null;
  activeTeamSession?: ActiveTeamSession | null;
  prefillVehicle?: Vehicle | null;
  prefillDate?: string | null;
  prefillNonce?: number;
  onConsumePrefill?: () => void;
  onOpenVehicle?: (vehicle: Vehicle) => void;
  onToast?: (message: string) => void;
}

type CalendarMode = 'month' | 'week';
type ListScope = 'selected_day' | 'upcoming' | 'overdue' | 'completed';

export const RemindersView: React.FC<RemindersViewProps> = ({
  reminders,
  vehicles,
  userId,
  activeGarageId = null,
  activeTeamSession = null,
  prefillVehicle = null,
  prefillDate = null,
  prefillNonce = 0,
  onConsumePrefill,
  onOpenVehicle,
  onToast,
}) => {
  const { lang } = useI18n();
  const L = (fr: string, ru: string, hy?: string, ka?: string) =>
    pickLocalized(lang, { fr, ru, hy: hy || fr, ka: ka || fr });

  const todayIso = getTodayIsoDate();
  const todayParts = parseIsoDateParts(todayIso) || {
    year: new Date().getFullYear(),
    month: new Date().getMonth() + 1,
    day: new Date().getDate(),
  };

  const [calendarMode, setCalendarMode] = useState<CalendarMode>('month');
  const [viewYear, setViewYear] = useState<number>(todayParts.year);
  const [viewMonth0, setViewMonth0] = useState<number>(todayParts.month - 1);
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [listScope, setListScope] = useState<ListScope>('selected_day');

  // Form state
  const [isFormOpen, setIsFormOpen] = useState<boolean>(Boolean(prefillVehicle));
  const [editingReminder, setEditingReminder] = useState<ReminderRecord | null>(null);
  const [formText, setFormText] = useState<string>('');
  const [formDate, setFormDate] = useState<string>(todayIso);
  const [formTime, setFormTime] = useState<string>('');
  const [formVehicleId, setFormVehicleId] = useState<string>(() => prefillVehicle?.id || '');
  const [formCompleted, setFormCompleted] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (prefillNonce > 0) {
      if (prefillDate) {
        const parts = parseIsoDateParts(prefillDate);
        if (parts) {
          setViewYear(parts.year);
          setViewMonth0(parts.month - 1);
          setSelectedDate(prefillDate);
          setListScope('selected_day');
        }
      }
      if (prefillVehicle) {
        setEditingReminder(null);
        setFormText('');
        setFormDate(prefillDate || selectedDate || todayIso);
        setFormTime('');
        setFormVehicleId(prefillVehicle.id);
        setFormCompleted(false);
        setFormError(null);
        setIsFormOpen(true);
      }
      onConsumePrefill?.();
    }
  }, [prefillNonce]); // eslint-disable-line react-hooks/exhaustive-deps

  const vehicleMap = useMemo(() => {
    const map = new Map<string, Vehicle>();
    for (const v of vehicles) {
      map.set(v.id, v);
    }
    return map;
  }, [vehicles]);

  const vehicleOptions: ThemedSelectOption<string>[] = useMemo(() => {
    const base: ThemedSelectOption<string>[] = [
      {
        value: '',
        label: L(
          '— Général (aucun véhicule lié) —',
          '— Общее напоминание (без авто) —',
          '— Ընդհանուր հիշեցում (առանց մեքենայի) —',
          '— ზოგადი შეხსენება (ავტომობილის გარეშე) —'
        ),
      },
    ];
    for (const v of vehicles) {
      base.push({
        value: v.id,
        label: formatReminderVehicleLabel(v),
      });
    }
    return base;
  }, [vehicles, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  const groupedByDate = useMemo(() => groupRemindersByDate(reminders), [reminders]);

  const overdueReminders = useMemo(
    () => sortRemindersByDateTime(reminders.filter((r) => isReminderOverdue(r, todayIso))),
    [reminders, todayIso]
  );

  const dueTodayReminders = useMemo(
    () => sortRemindersByDateTime(reminders.filter((r) => isReminderDueToday(r, todayIso))),
    [reminders, todayIso]
  );

  const upcomingReminders = useMemo(
    () =>
      sortRemindersByDateTime(
        reminders.filter((r) => !r.completed && r.date >= todayIso)
      ),
    [reminders, todayIso]
  );

  const completedReminders = useMemo(
    () => sortRemindersByDateTime(reminders.filter((r) => r.completed)),
    [reminders]
  );

  const selectedDayReminders = useMemo(
    () => groupedByDate[selectedDate] || [],
    [groupedByDate, selectedDate]
  );

  const calendarCells = useMemo(() => {
    if (calendarMode === 'week') {
      return buildWeekCalendarDays(selectedDate, todayIso);
    }
    return buildMonthCalendarGrid(viewYear, viewMonth0, todayIso);
  }, [calendarMode, selectedDate, viewYear, viewMonth0, todayIso]);

  const weekdayHeaders = useMemo(() => {
    const locale = getIntlLocale(lang);
    // Start Monday 2026-11-30
    return Array.from({ length: 7 }, (_, i) => {
      const dt = new Date(Date.UTC(2026, 10, 30 + i));
      return new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }).format(dt);
    });
  }, [lang]);

  const calendarTitle = useMemo(() => {
    const locale = getIntlLocale(lang);
    if (calendarMode === 'week' && calendarCells.length === 7) {
      const firstParts = parseIsoDateParts(calendarCells[0].isoDate);
      const lastParts = parseIsoDateParts(calendarCells[6].isoDate);
      if (firstParts && lastParts) {
        const d1 = new Date(Date.UTC(firstParts.year, firstParts.month - 1, firstParts.day));
        const d2 = new Date(Date.UTC(lastParts.year, lastParts.month - 1, lastParts.day));
        const fmt = new Intl.DateTimeFormat(locale, {
          day: 'numeric',
          month: 'short',
          timeZone: 'UTC',
        });
        return `${fmt.format(d1)} — ${fmt.format(d2)} ${lastParts.year}`;
      }
    }
    const monthDate = new Date(Date.UTC(viewYear, viewMonth0, 1));
    const formatted = new Intl.DateTimeFormat(locale, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(monthDate);
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }, [calendarMode, calendarCells, viewYear, viewMonth0, lang]);

  const formatShortDate = (iso: string): string => {
    const parts = parseIsoDateParts(iso);
    if (!parts) return iso;
    const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
    return new Intl.DateTimeFormat(getIntlLocale(lang), {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(dt);
  };

  const handlePrevPeriod = () => {
    if (calendarMode === 'week') {
      const prevAnchor = addDaysIso(selectedDate, -7);
      setSelectedDate(prevAnchor);
      const p = parseIsoDateParts(prevAnchor);
      if (p) {
        setViewYear(p.year);
        setViewMonth0(p.month - 1);
      }
      return;
    }
    if (viewMonth0 === 0) {
      setViewYear((y) => y - 1);
      setViewMonth0(11);
    } else {
      setViewMonth0((m) => m - 1);
    }
  };

  const handleNextPeriod = () => {
    if (calendarMode === 'week') {
      const nextAnchor = addDaysIso(selectedDate, 7);
      setSelectedDate(nextAnchor);
      const p = parseIsoDateParts(nextAnchor);
      if (p) {
        setViewYear(p.year);
        setViewMonth0(p.month - 1);
      }
      return;
    }
    if (viewMonth0 === 11) {
      setViewYear((y) => y + 1);
      setViewMonth0(0);
    } else {
      setViewMonth0((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    const p = parseIsoDateParts(todayIso);
    if (p) {
      setViewYear(p.year);
      setViewMonth0(p.month - 1);
    }
    setSelectedDate(todayIso);
    setListScope('selected_day');
  };

  const handleOpenNewForm = (dateOverride?: string) => {
    setEditingReminder(null);
    setFormText('');
    setFormDate(dateOverride || selectedDate || todayIso);
    setFormTime('');
    setFormVehicleId('');
    setFormCompleted(false);
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleStartEdit = (reminder: ReminderRecord) => {
    setEditingReminder(reminder);
    setFormText(reminder.text);
    setFormDate(reminder.date);
    setFormTime(reminder.time || '');
    setFormVehicleId(reminder.vehicleId || '');
    setFormCompleted(reminder.completed);
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleCloseForm = () => {
    setIsFormOpen(false);
    setEditingReminder(null);
    setFormError(null);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formText.trim()) {
      setFormError(
        L(
          'Veuillez saisir le texte du rappel.',
          'Введите текст напоминания.',
          'Մուտքագրեք հիշեցման տեքստը։',
          'შეიყვანეთ შეხსენების ტექსტი.'
        )
      );
      return;
    }
    if (!formDate.trim()) {
      setFormError(
        L(
          'Veuillez sélectionner une date.',
          'Выберите дату напоминания.',
          'Ընտրեք ամսաթիվը։',
          'აირჩიეთ თარიღი.'
        )
      );
      return;
    }

    setFormError(null);
    setIsSaving(true);
    try {
      const selectedVehicleObj = formVehicleId ? vehicleMap.get(formVehicleId) : undefined;
      const vehicleLabel = selectedVehicleObj
        ? formatReminderVehicleLabel(selectedVehicleObj)
        : editingReminder?.vehicleId === formVehicleId
        ? editingReminder.vehicleLabel
        : undefined;

      const saved = await saveReminderRecord({
        id: editingReminder?.id,
        userId,
        garageId: activeGarageId || editingReminder?.garageId || DEFAULT_GARAGE_ID,
        text: formText.trim(),
        date: formDate,
        time: formTime.trim() || undefined,
        vehicleId: formVehicleId || undefined,
        vehicleLabel,
        completed: formCompleted,
        createdAt: editingReminder?.createdAt,
      });

      if (isEmployeeSession(activeTeamSession) && !auth.currentUser) {
        recordEmployeePendingOp(activeTeamSession.ownerUid, {
          kind: 'reminder_upsert',
          id: saved.id,
          payload: saved,
          timestamp: saved.updatedAt,
        });
      }

      const savedParts = parseIsoDateParts(saved.date);
      if (savedParts) {
        setViewYear(savedParts.year);
        setViewMonth0(savedParts.month - 1);
      }
      setSelectedDate(saved.date);
      setListScope('selected_day');
      setIsFormOpen(false);
      setEditingReminder(null);
      setFormText('');
      setFormTime('');
      setFormVehicleId('');
      setFormCompleted(false);

      onToast?.(
        editingReminder
          ? L('Rappel mis à jour.', 'Напоминание обновлено.', 'Հիշեցումը թարմացվել է։', 'შეხსენება განახლდა.')
          : L('Rappel enregistré.', 'Напоминание создано.', 'Հիշեցումը ստեղծվել է։', 'შეხსენება შეიქმნა.')
      );
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : L('Erreur lors de l’enregistrement.', 'Ошибка сохранения.', 'Պահպանման սխալ։', 'შენახვის შეცდომა.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleComplete = async (reminder: ReminderRecord) => {
    if (togglingId) return;
    setTogglingId(reminder.id);
    try {
      await toggleReminderCompleted(reminder, !reminder.completed);
      if (isEmployeeSession(activeTeamSession) && !auth.currentUser) {
        const nowIso = new Date().toISOString();
        recordEmployeePendingOp(activeTeamSession.ownerUid, {
          kind: 'reminder_upsert',
          id: reminder.id,
          payload: { ...reminder, completed: !reminder.completed, updatedAt: nowIso },
          timestamp: nowIso,
        });
      }
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteReminderRecord(id);
      if (isEmployeeSession(activeTeamSession) && !auth.currentUser) {
        recordEmployeePendingOp(activeTeamSession.ownerUid, {
          kind: 'reminder_delete',
          id,
          timestamp: new Date().toISOString(),
        });
      }
      if (editingReminder?.id === id) {
        handleCloseForm();
      }
      setConfirmDeleteId(null);
      onToast?.(
        L('Rappel supprimé.', 'Напоминание удалено.', 'Հիշեցումը ջնջվել է։', 'შეხსენება წაიშალა.')
      );
    } finally {
      setDeletingId(null);
    }
  };

  const displayedList = useMemo(() => {
    if (listScope === 'selected_day') return selectedDayReminders;
    if (listScope === 'overdue') return overdueReminders;
    if (listScope === 'completed') return completedReminders;
    return upcomingReminders;
  }, [listScope, selectedDayReminders, overdueReminders, completedReminders, upcomingReminders]);

  const renderReminderCard = (reminder: ReminderRecord) => {
    const overdue = isReminderOverdue(reminder, todayIso);
    const dueToday = isReminderDueToday(reminder, todayIso);
    const linkedVehicle = reminder.vehicleId ? vehicleMap.get(reminder.vehicleId) : undefined;
    const isConfirmingDelete = confirmDeleteId === reminder.id;

    return (
      <div
        key={reminder.id}
        data-testid={`reminder-item-${reminder.id}`}
        className={`rounded-xl border p-3 transition ${
          reminder.completed
            ? 'bg-[var(--surface-muted)]/35 border-[var(--border)] opacity-75'
            : overdue
            ? 'bg-[var(--ag-expense-color)]/10 border-[var(--ag-expense-color)]/45 shadow-sm'
            : dueToday
            ? 'bg-[var(--warning)]/10 border-[var(--warning)]/40'
            : 'bg-[var(--surface-muted)]/55 border-[var(--border)]'
        }`}
      >
        <div className="flex items-start gap-2.5">
          <button
            type="button"
            data-testid={`reminder-toggle-${reminder.id}`}
            disabled={togglingId === reminder.id}
            onClick={() => handleToggleComplete(reminder)}
            aria-label={
              reminder.completed
                ? L('Marquer comme non terminé', 'Отметить как невыполненное', 'Նշել չավարտված', 'მონიშვნა შეუსრულებლად')
                : L('Marquer comme terminé', 'Отметить как выполненное', 'Նշել ավարտված', 'მონიშვნა შესრულებულად')
            }
            className={`mt-0.5 shrink-0 w-5 h-5 rounded-md border flex items-center justify-center transition cursor-pointer ${
              reminder.completed
                ? 'bg-[var(--primary)]/20 border-[var(--primary)]/50 text-[var(--primary)]'
                : overdue
                ? 'border-[var(--ag-expense-color)]/70 text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/20'
                : 'border-[var(--border)] text-[var(--muted-foreground)] hover:border-[var(--primary)] hover:text-[var(--primary)]'
            }`}
          >
            {togglingId === reminder.id ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : reminder.completed ? (
              <Check className="w-3.5 h-3.5" />
            ) : null}
          </button>

          <div className="min-w-0 flex-1 space-y-1.5">
            <p
              className={`text-xs font-semibold leading-snug break-words ${
                reminder.completed
                  ? 'line-through text-[var(--muted-foreground)]'
                  : 'text-[var(--foreground)]'
              }`}
            >
              {reminder.text}
            </p>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium tabular-nums ${
                  overdue
                    ? 'bg-[var(--ag-expense-color)]/15 text-[var(--ag-expense-color)] border border-[var(--ag-expense-color)]/35'
                    : dueToday
                    ? 'bg-[var(--warning)]/15 text-[var(--warning)] border border-[var(--warning)]/35'
                    : 'bg-[var(--background)]/80 text-[var(--muted-foreground)] border border-[var(--border)]'
                }`}
              >
                <CalendarIcon className="w-3 h-3 shrink-0" />
                <span>{formatShortDate(reminder.date)}</span>
                {overdue && (
                  <span className="font-bold">
                    · {L('En retard', 'Просрочено', 'Ժամկետանց', 'ვადაგასული')}
                  </span>
                )}
              </span>

              {reminder.time && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--background)]/80 border border-[var(--border)] text-[var(--secondary-foreground)] font-mono tabular-nums">
                  <Clock className="w-3 h-3 shrink-0 text-[var(--primary)]" />
                  <span>{reminder.time}</span>
                </span>
              )}

              {(linkedVehicle || reminder.vehicleLabel) && (
                <button
                  type="button"
                  onClick={() => {
                    if (linkedVehicle && onOpenVehicle) {
                      onOpenVehicle(linkedVehicle);
                    }
                  }}
                  disabled={!linkedVehicle || !onOpenVehicle}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--primary)]/12 border border-[var(--primary)]/30 text-[var(--primary)] font-semibold max-w-full truncate ${
                    linkedVehicle && onOpenVehicle
                      ? 'hover:bg-[var(--primary)]/20 cursor-pointer'
                      : 'cursor-default'
                  }`}
                >
                  <Car className="w-3 h-3 shrink-0" />
                  <span className="truncate">
                    {linkedVehicle
                      ? formatReminderVehicleLabel(linkedVehicle)
                      : reminder.vehicleLabel}
                  </span>
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid={`reminder-edit-${reminder.id}`}
              onClick={() => handleStartEdit(reminder)}
              title={L('Modifier', 'Редактировать', 'Խմբագրել', 'რედაქტირება')}
              className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
            </button>

            {isConfirmingDelete ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  data-testid={`reminder-delete-confirm-${reminder.id}`}
                  disabled={deletingId === reminder.id}
                  onClick={() => handleConfirmDelete(reminder.id)}
                  className="px-2 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[10px] font-bold transition cursor-pointer"
                >
                  {deletingId === reminder.id ? '...' : L('Oui', 'Да', 'Այո', 'დიახ')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="p-1 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid={`reminder-delete-${reminder.id}`}
                onClick={() => setConfirmDeleteId(reminder.id)}
                title={L('Supprimer', 'Удалить', 'Ջնջել', 'წაშლა')}
                className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div data-testid="reminders-page" className="space-y-4">
      {/* Top Header */}
      <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[var(--primary)]/15 text-[var(--primary)] border border-[var(--primary)]/30 flex items-center justify-center shrink-0">
              <BellRing className="w-4 h-4" />
            </span>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-[var(--foreground)] tracking-tight">
                {L('Rappels & Calendrier', 'Напоминания и календарь', 'Հիշեցումներ և օրացույց', 'შეხსენებები და კალენდარი')}
              </h1>
              <p className="text-xs text-[var(--muted-foreground)]">
                {L(
                  'Planifiez vos tâches garage, rendez-vous clients et échéances véhicules',
                  'Планируйте задачи по автомобилям, звонки клиентам и важные даты',
                  'Պլանավորեք ավտոմեքենաների և հաճախորդների կարևոր հիշեցումները',
                  'დაგეგმეთ ავტომობილებისა და კლიენტების მნიშვნელოვანი შეხსენებები'
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs">
            {overdueReminders.length > 0 && (
              <button
                type="button"
                onClick={() => setListScope('overdue')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--ag-expense-color)]/15 border border-[var(--ag-expense-color)]/40 text-[var(--ag-expense-color)] font-bold cursor-pointer hover:bg-[var(--ag-expense-color)]/25 transition"
              >
                <AlertCircle className="w-3.5 h-3.5" />
                <span>
                  {L('En retard', 'Просрочено', 'Ժամկետանց', 'ვადაგასული')}: {overdueReminders.length}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleJumpToday}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--foreground)] font-semibold cursor-pointer hover:border-[var(--primary)]/50 transition"
            >
              <span>
                {L("Aujourd'hui", 'Сегодня', 'Այսօր', 'დღეს')}: {dueTodayReminders.length}
              </span>
            </button>
          </div>

          <button
            type="button"
            data-testid="reminders-new-btn"
            onClick={() => handleOpenNewForm()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--ag-button-radius)] bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-bold shadow-sm hover:opacity-95 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>
              {L('Nouveau rappel', 'Новое напоминание', 'Նոր հիշեցում', 'ახალი შეხსენება')}
            </span>
          </button>
        </div>
      </div>

      {/* Main Split Grid: Calendar (Left 7 cols) + Form & Task List (Right 5 cols) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Interactive Calendar */}
        <div className="xl:col-span-7 bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 shadow-sm space-y-4">
          {/* Calendar Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="reminders-cal-prev"
                onClick={handlePrevPeriod}
                aria-label={L('Période précédente', 'Предыдущий период', 'Նախորդ', 'წინა')}
                className="w-8 h-8 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] flex items-center justify-center text-[var(--foreground)] hover:border-[var(--primary)]/50 transition cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <h2
                data-testid="reminders-cal-title"
                className="text-sm sm:text-base font-bold text-[var(--foreground)] min-w-[165px] text-center px-2"
              >
                {calendarTitle}
              </h2>
              <button
                type="button"
                data-testid="reminders-cal-next"
                onClick={handleNextPeriod}
                aria-label={L('Période suivante', 'Следующий период', 'Հաջորդ', 'შემდეგი')}
                className="w-8 h-8 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] flex items-center justify-center text-[var(--foreground)] hover:border-[var(--primary)]/50 transition cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                data-testid="reminders-cal-today"
                onClick={handleJumpToday}
                className="ml-1 px-2.5 py-1.5 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-semibold text-[var(--secondary-foreground)] hover:text-[var(--foreground)] transition cursor-pointer"
              >
                {L("Aujourd'hui", 'Сегодня', 'Այսօր', 'დღეს')}
              </button>
            </div>

            {/* Month / Week Toggle */}
            <div
              role="group"
              aria-label={L('Vue calendrier', 'Режим календаря', 'Օրացույցի տեսք', 'კალენდრის ხედი')}
              className="inline-flex rounded-xl bg-[var(--background)] border border-[var(--border)] p-0.5"
            >
              <button
                type="button"
                data-testid="reminders-view-month"
                onClick={() => setCalendarMode('month')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  calendarMode === 'month'
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                    : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                }`}
              >
                {L('Mois', 'Месяц', 'Ամիս', 'თვე')}
              </button>
              <button
                type="button"
                data-testid="reminders-view-week"
                onClick={() => setCalendarMode('week')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  calendarMode === 'week'
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                    : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                }`}
              >
                {L('Semaine', 'Неделя', 'Շաբաթ', 'კვირა')}
              </button>
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {weekdayHeaders.map((dayName, idx) => (
              <div
                key={idx}
                className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] py-1"
              >
                {dayName}
              </div>
            ))}
          </div>

          {/* Calendar Cells */}
          <div
            data-testid="reminders-calendar-grid"
            className="grid grid-cols-7 gap-1.5"
          >
            {calendarCells.map((cell) => {
              const dayItems = groupedByDate[cell.isoDate] || [];
              const overdueCount = dayItems.filter((r) => isReminderOverdue(r, todayIso)).length;
              const pendingCount = dayItems.filter(
                (r) => !r.completed && !isReminderOverdue(r, todayIso)
              ).length;
              const completedCount = dayItems.filter((r) => r.completed).length;
              const isSelected = cell.isoDate === selectedDate;

              return (
                <button
                  key={cell.isoDate}
                  type="button"
                  data-testid={`reminders-day-${cell.isoDate}`}
                  onClick={() => {
                    setSelectedDate(cell.isoDate);
                    setListScope('selected_day');
                    if (!editingReminder && isFormOpen) {
                      setFormDate(cell.isoDate);
                    }
                  }}
                  className={`group relative rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                    calendarMode === 'week' ? 'min-h-[135px] p-2' : 'min-h-[68px] sm:min-h-[78px] p-1.5 sm:p-2'
                  } ${
                    isSelected
                      ? 'bg-[var(--primary)]/15 border-[var(--primary)] ring-1 ring-[var(--primary)]/50'
                      : cell.isToday
                      ? 'bg-[var(--surface-muted)] border-[var(--primary)]/45'
                      : cell.inCurrentMonth || calendarMode === 'week'
                      ? 'bg-[var(--background)]/75 border-[var(--border)] hover:border-[var(--primary)]/40 hover:bg-[var(--surface-muted)]/60'
                      : 'bg-[var(--background)]/30 border-[var(--border)]/45 opacity-45 hover:opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 w-full">
                    <span
                      className={`text-xs font-bold tabular-nums ${
                        cell.isToday
                          ? 'inline-flex items-center justify-center w-6 h-6 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)]'
                          : isSelected
                          ? 'text-[var(--primary)]'
                          : 'text-[var(--foreground)]'
                      }`}
                    >
                      {cell.dayNumber}
                    </span>

                    {dayItems.length > 0 && (
                      <span className="text-[10px] font-bold tabular-nums text-[var(--muted-foreground)]">
                        {dayItems.length}
                      </span>
                    )}
                  </div>

                  {/* Week view inline previews */}
                  {calendarMode === 'week' && dayItems.length > 0 && (
                    <div className="mt-1.5 space-y-1 w-full">
                      {dayItems.slice(0, 3).map((item) => {
                        const itemOverdue = isReminderOverdue(item, todayIso);
                        return (
                          <div
                            key={item.id}
                            className={`text-[10px] leading-tight px-1.5 py-1 rounded-md truncate border ${
                              item.completed
                                ? 'bg-[var(--success)]/10 border-[var(--success)]/25 text-[var(--muted-foreground)] line-through'
                                : itemOverdue
                                ? 'bg-[var(--ag-expense-color)]/15 border-[var(--ag-expense-color)]/35 text-[var(--ag-expense-color)] font-semibold'
                                : 'bg-[var(--primary)]/12 border-[var(--primary)]/30 text-[var(--foreground)] font-medium'
                            }`}
                          >
                            {item.time ? `${item.time} ` : ''}
                            {item.text}
                          </div>
                        );
                      })}
                      {dayItems.length > 3 && (
                        <div className="text-[10px] font-semibold text-[var(--primary)] pl-1">
                          +{dayItems.length - 3}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Month view status indicator dots */}
                  {calendarMode === 'month' && dayItems.length > 0 && (
                    <div className="flex items-center gap-1 mt-1 flex-wrap">
                      {overdueCount > 0 && (
                        <span
                          title={`${overdueCount}`}
                          className="h-1.5 min-w-[14px] px-1 rounded-full bg-[var(--ag-expense-color)]"
                        />
                      )}
                      {pendingCount > 0 && (
                        <span
                          title={`${pendingCount}`}
                          className="h-1.5 min-w-[14px] px-1 rounded-full bg-[var(--primary)]"
                        />
                      )}
                      {completedCount > 0 && (
                        <span
                          title={`${completedCount}`}
                          className="h-1.5 min-w-[10px] rounded-full bg-[var(--success)]"
                        />
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Calendar Legend */}
          <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[var(--border)] text-[11px] text-[var(--muted-foreground)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--ag-expense-color)]" />
              <span>{L('En retard', 'Просроченные', 'Ժամկետանց', 'ვადაგასული')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--primary)]" />
              <span>{L('À venir / Aujourd’hui', 'Активные / Сегодня', 'Առաջիկա / Այսօր', 'დაგეგმილი / დღეს')}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--success)]" />
              <span>{L('Terminé', 'Выполненные', 'Ավարտված', 'შესრულებული')}</span>
            </span>
          </div>
        </div>

        {/* Right Panel: Create/Edit Form + Overdue Alerts + Task List */}
        <div className="xl:col-span-5 space-y-4">
          {/* Create / Edit Reminder Form */}
          {isFormOpen && (
            <form
              data-testid="reminders-form"
              onSubmit={handleSubmitForm}
              {...FORM_NO_AUTOFILL_PROPS}
              className="bg-[var(--card)] border border-[var(--primary)]/50 rounded-[var(--ag-card-radius)] p-4 shadow-lg space-y-3.5"
            >
              <div className="flex items-center justify-between border-b border-[var(--border)] pb-2.5">
                <h3 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
                  <BellRing className="w-4 h-4 text-[var(--primary)]" />
                  <span>
                    {editingReminder
                      ? L('Modifier le rappel', 'Редактировать напоминание', 'Խմբագրել հիշեցումը', 'შეხსენების რედაქტირება')
                      : L('Nouveau rappel', 'Новое напоминание', 'Նոր հիշեցում', 'ახალი შეხსენება')}
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={handleCloseForm}
                  className="p-1 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {formError && (
                <div className="px-3 py-2 rounded-lg bg-[var(--ag-expense-color)]/15 border border-[var(--ag-expense-color)]/35 text-xs text-[var(--ag-expense-color)] font-medium">
                  {formError}
                </div>
              )}

              <div>
                <label
                  htmlFor="reminder-text-input"
                  className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1"
                >
                  {L('Texte du rappel *', 'Текст напоминания *', 'Հիշեցման տեքստ *', 'შეხსენების ტექსტი *')}
                </label>
                <textarea
                  id="reminder-text-input"
                  data-testid="reminder-text-input"
                  rows={2}
                  required
                  {...getNoAutofillProps('reminder-text-input', 'standard')}
                  value={formText}
                  onChange={(e) => setFormText(e.target.value)}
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
                    htmlFor="reminder-date-input"
                    className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1"
                  >
                    {L('Date *', 'Дата *', 'Ամսաթիվ *', 'თარიღი *')}
                  </label>
                  <LocaleDateInput
                    id="reminder-date-input"
                    testId="reminder-date-input"
                    value={formDate}
                    onChange={setFormDate}
                    required
                    ariaLabel={L('Date', 'Дата', 'Ամսաթիվ', 'თარიღი')}
                    className="w-full px-3 py-2 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-sm text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="reminder-time-input"
                    className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1"
                  >
                    {L('Heure (optionnel)', 'Время (необязательно)', 'Ժամ (ոչ պարտադիր)', 'დრო (არასავალდებულო)')}
                  </label>
                  <input
                    id="reminder-time-input"
                    data-testid="reminder-time-input"
                    type="time"
                    value={formTime}
                    onChange={(e) => setFormTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-sm text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="reminder-vehicle-select"
                  className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1"
                >
                  {L(
                    'Véhicule associé (optionnel)',
                    'Привязать автомобиль (необязательно)',
                    'Կցել ավտոմեքենա (ոչ պարտադիր)',
                    'ავტომობილის მიბმა (არასავალდებულო)'
                  )}
                </label>
                <ThemedSelect<string>
                  id="reminder-vehicle-select"
                  testId="reminder-vehicle-select"
                  ariaLabel={L('Véhicule associé', 'Автомобиль', 'Ավտոմեքենա', 'ავტომობილი')}
                  value={formVehicleId}
                  onChange={setFormVehicleId}
                  options={vehicleOptions}
                  triggerClassName="w-full px-3 py-2 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-xs font-medium text-[var(--foreground)]"
                />
              </div>

              <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-[var(--foreground)] cursor-pointer select-none pt-0.5">
                <input
                  type="checkbox"
                  data-testid="reminder-completed-checkbox"
                  checked={formCompleted}
                  onChange={(e) => setFormCompleted(e.target.checked)}
                  className="w-4 h-4 rounded border-[var(--border)] accent-[var(--primary)] cursor-pointer"
                />
                <span>
                  {L('Marquer comme terminé', 'Выполнено', 'Կատարված է', 'შესრულებულია')}
                </span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={handleCloseForm}
                  className="px-3.5 py-2 rounded-[var(--ag-button-radius)] text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition cursor-pointer"
                >
                  {L('Annuler', 'Отмена', 'Չեղարկել', 'გაუქმება')}
                </button>
                <button
                  type="submit"
                  data-testid="reminder-submit-btn"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--ag-button-radius)] bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-bold shadow-sm hover:opacity-95 disabled:opacity-60 transition cursor-pointer"
                >
                  {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    {editingReminder
                      ? L('Enregistrer', 'Сохранить', 'Պահպանել', 'შენახვა')
                      : L('Créer le rappel', 'Создать', 'Ստեղծել', 'შექმნა')}
                  </span>
                </button>
              </div>
            </form>
          )}

          {/* Overdue Dedicated Alert Block */}
          {overdueReminders.length > 0 && listScope !== 'overdue' && (
            <div
              data-testid="reminders-overdue-panel"
              className="bg-[var(--ag-expense-color)]/10 border border-[var(--ag-expense-color)]/40 rounded-[var(--ag-card-radius)] p-4 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--ag-expense-color)] flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-[var(--ag-expense-color)] shrink-0" />
                  <span>
                    {L('Rappels en retard', 'Просроченные напоминания', 'Ժամկետանց հիշեցումներ', 'ვადაგასული შეხსენებები')} ({overdueReminders.length})
                  </span>
                </h3>
                <button
                  type="button"
                  onClick={() => setListScope('overdue')}
                  className="text-[11px] font-bold text-[var(--ag-expense-color)] hover:underline cursor-pointer"
                >
                  {L('Voir tout', 'Показать все', 'Տեսնել բոլորը', 'ყველას ნახვა')}
                </button>
              </div>
              <div className="space-y-2">
                {overdueReminders.slice(0, 3).map((item) => renderReminderCard(item))}
              </div>
            </div>
          )}

          {/* Task List Panel */}
          <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 shadow-sm space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    {
                      id: 'selected_day',
                      label:
                        selectedDate === todayIso
                          ? L("Aujourd'hui", 'Сегодня', 'Այսօր', 'დღეს')
                          : formatShortDate(selectedDate),
                      count: selectedDayReminders.length,
                    },
                    {
                      id: 'upcoming',
                      label: L('À venir', 'Ближайшие', 'Առաջիկա', 'უახლოესი'),
                      count: upcomingReminders.length,
                    },
                    {
                      id: 'overdue',
                      label: L('En retard', 'Просроченные', 'Ժամկետանց', 'ვადაგასული'),
                      count: overdueReminders.length,
                    },
                    {
                      id: 'completed',
                      label: L('Terminés', 'Выполненные', 'Ավարտված', 'შესრულებული'),
                      count: completedReminders.length,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`reminders-scope-${tab.id}`}
                    onClick={() => setListScope(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer inline-flex items-center gap-1 ${
                      listScope === tab.id
                        ? tab.id === 'overdue'
                          ? 'bg-[var(--ag-expense-color)]/15 text-[var(--ag-expense-color)] border border-[var(--ag-expense-color)]/45'
                          : 'bg-[var(--primary)]/15 text-[var(--primary)] border border-[var(--primary)]/40'
                        : 'bg-[var(--surface-muted)]/60 text-[var(--muted-foreground)] border border-[var(--border)] hover:text-[var(--foreground)]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="tabular-nums opacity-80">({tab.count})</span>
                  </button>
                ))}
              </div>

              {!isFormOpen && (
                <button
                  type="button"
                  onClick={() => handleOpenNewForm(selectedDate)}
                  className="text-xs font-bold text-[var(--primary)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{L('Ajouter ce jour', 'Добавить на день', 'Ավելացնել', 'დამატება')}</span>
                </button>
              )}
            </div>

            {displayedList.length === 0 ? (
              <div
                data-testid="reminders-empty-state"
                className="py-8 px-4 text-center space-y-2 border border-dashed border-[var(--border)] rounded-xl bg-[var(--background)]/40"
              >
                {listScope === 'completed' ? (
                  <CheckCircle2 className="w-7 h-7 text-[var(--muted-foreground)] mx-auto opacity-50" />
                ) : (
                  <Circle className="w-7 h-7 text-[var(--muted-foreground)] mx-auto opacity-50" />
                )}
                <p className="text-xs font-bold text-[var(--foreground)]">
                  {listScope === 'selected_day'
                    ? L(
                        'Aucun rappel pour cette journée',
                        'На выбранный день напоминаний нет',
                        'Ընտրված օրվա համար հիշեցումներ չկան',
                        'არჩეული დღისთვის შეხსენებები არ არის'
                      )
                    : listScope === 'overdue'
                    ? L(
                        'Aucun rappel en retard',
                        'Просроченных напоминаний нет',
                        'Ժամկետանց հիշեցումներ չկան',
                        'ვადაგასული შეხსენებები არ არის'
                      )
                    : listScope === 'completed'
                    ? L(
                        'Aucun rappel terminé',
                        'Нет выполненных напоминаний',
                        'Ավարտված հիշեցումներ չկան',
                        'შესრულებული შეხსენებები არ არის'
                      )
                    : L(
                        'Aucun rappel à venir',
                        'Нет предстоящих напоминаний',
                        'Առաջիկա հիշեցումներ չկան',
                        'დაგეგმილი შეხსენებები არ არის'
                      )}
                </p>
                {listScope !== 'completed' && listScope !== 'overdue' && (
                  <button
                    type="button"
                    onClick={() => handleOpenNewForm(selectedDate)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--primary)]/15 text-[var(--primary)] border border-[var(--primary)]/35 text-xs font-bold hover:bg-[var(--primary)]/25 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {L('Planifier un rappel', 'Создать напоминание', 'Ստեղծել հիշեցում', 'შეხსენების დამატება')}
                    </span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-2 max-h-[520px] overflow-y-auto pr-0.5">
                {displayedList.map((item) => renderReminderCard(item))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
