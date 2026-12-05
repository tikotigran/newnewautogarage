import { ReminderRecord, Vehicle } from '../types/garage';
import { DEFAULT_GARAGE_ID } from './garageUtils';
import { formatVehicleDisplayName } from './inventoryUtils';

export interface CalendarDayCell {
  isoDate: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
}

export function getTodayIsoDate(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseIsoDateParts(isoDate: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((isoDate || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isFinite(year) || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function toIsoDateFromUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return isoDate;
  const dt = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return toIsoDateFromUtc(dt);
}

export function diffDaysBetweenIso(fromIso: string, toIso: string): number | null {
  const a = parseIsoDateParts(fromIso);
  const b = parseIsoDateParts(toIso);
  if (!a || !b) return null;
  const msA = Date.UTC(a.year, a.month - 1, a.day);
  const msB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((msB - msA) / 86400000);
}

/**
 * Builds a Monday-first 42-cell (6x7) month grid for the specified year and 0-indexed month.
 */
export function buildMonthCalendarGrid(
  year: number,
  monthIndex0: number,
  todayIso: string = getTodayIsoDate()
): CalendarDayCell[] {
  const firstOfMonth = new Date(Date.UTC(year, monthIndex0, 1));
  const jsDay = firstOfMonth.getUTCDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const mondayOffset = (jsDay + 6) % 7; // 0 = Mon ... 6 = Sun
  const gridStart = new Date(Date.UTC(year, monthIndex0, 1 - mondayOffset));

  const cells: CalendarDayCell[] = [];
  for (let i = 0; i < 42; i++) {
    const cellDate = new Date(
      Date.UTC(
        gridStart.getUTCFullYear(),
        gridStart.getUTCMonth(),
        gridStart.getUTCDate() + i
      )
    );
    const isoDate = toIsoDateFromUtc(cellDate);
    cells.push({
      isoDate,
      dayNumber: cellDate.getUTCDate(),
      inCurrentMonth:
        cellDate.getUTCFullYear() === year && cellDate.getUTCMonth() === monthIndex0,
      isToday: isoDate === todayIso,
    });
  }
  return cells;
}

/**
 * Builds the 7 Monday–Sunday days containing the given anchor ISO date.
 */
export function buildWeekCalendarDays(
  anchorIsoDate: string,
  todayIso: string = getTodayIsoDate()
): CalendarDayCell[] {
  const parts = parseIsoDateParts(anchorIsoDate) || parseIsoDateParts(todayIso);
  if (!parts) return [];
  const anchor = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  const jsDay = anchor.getUTCDay();
  const mondayOffset = (jsDay + 6) % 7;
  const monday = new Date(Date.UTC(parts.year, parts.month - 1, parts.day - mondayOffset));

  const days: CalendarDayCell[] = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(
      Date.UTC(monday.getUTCFullYear(), monday.getUTCMonth(), monday.getUTCDate() + i)
    );
    const isoDate = toIsoDateFromUtc(dt);
    days.push({
      isoDate,
      dayNumber: dt.getUTCDate(),
      inCurrentMonth: dt.getUTCMonth() === parts.month - 1,
      isToday: isoDate === todayIso,
    });
  }
  return days;
}

export function isReminderOverdue(
  reminder: Pick<ReminderRecord, 'date' | 'completed'>,
  todayIso: string = getTodayIsoDate()
): boolean {
  if (reminder.completed) return false;
  return Boolean(reminder.date) && reminder.date < todayIso;
}

export function isReminderDueToday(
  reminder: Pick<ReminderRecord, 'date' | 'completed'>,
  todayIso: string = getTodayIsoDate()
): boolean {
  if (reminder.completed) return false;
  return reminder.date === todayIso;
}

export function sortRemindersByDateTime(list: ReminderRecord[]): ReminderRecord[] {
  return [...list].sort((a, b) => {
    if (a.completed !== b.completed) {
      return a.completed ? 1 : -1;
    }
    if (a.date !== b.date) {
      return a.completed ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
    }
    const timeA = a.time?.trim() || '99:99';
    const timeB = b.time?.trim() || '99:99';
    if (timeA !== timeB) {
      return timeA.localeCompare(timeB);
    }
    return (b.createdAt || '').localeCompare(a.createdAt || '');
  });
}

export function groupRemindersByDate(
  reminders: ReminderRecord[]
): Record<string, ReminderRecord[]> {
  const map: Record<string, ReminderRecord[]> = {};
  for (const r of reminders) {
    if (!r.date) continue;
    if (!map[r.date]) map[r.date] = [];
    map[r.date].push(r);
  }
  for (const key of Object.keys(map)) {
    map[key] = sortRemindersByDateTime(map[key]);
  }
  return map;
}

export function filterRemindersByGarage(
  reminders: ReminderRecord[],
  activeGarageId?: string | null
): ReminderRecord[] {
  if (!activeGarageId) return reminders;
  return reminders.filter((r) => (r.garageId || DEFAULT_GARAGE_ID) === activeGarageId);
}

export function formatReminderVehicleLabel(vehicle: Vehicle): string {
  const title = formatVehicleDisplayName(vehicle.make, vehicle.model);
  const plate = vehicle.registrationNumber?.trim();
  return plate ? `${title} · ${plate}` : title;
}
