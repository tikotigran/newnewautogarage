import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysIso,
  buildMonthCalendarGrid,
  buildWeekCalendarDays,
  diffDaysBetweenIso,
  filterRemindersByGarage,
  groupRemindersByDate,
  isReminderDueToday,
  isReminderOverdue,
  sortRemindersByDateTime,
} from './reminders';
import type { ReminderRecord } from '../types/garage';

const makeReminder = (overrides: Partial<ReminderRecord>): ReminderRecord => ({
  id: 'rem_1',
  userId: 'u1',
  garageId: 'default-garage',
  text: 'Passer le contrôle technique',
  date: '2026-12-10',
  completed: false,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

test('buildMonthCalendarGrid creates 42 Monday-first cells and marks today', () => {
  // December 2026: Dec 1 is Tuesday -> Monday Nov 30 is first cell
  const cells = buildMonthCalendarGrid(2026, 11, '2026-12-05');
  assert.equal(cells.length, 42);
  assert.equal(cells[0].isoDate, '2026-11-30');
  assert.equal(cells[0].inCurrentMonth, false);
  assert.equal(cells[1].isoDate, '2026-12-01');
  assert.equal(cells[1].inCurrentMonth, true);
  const todayCell = cells.find((c) => c.isoDate === '2026-12-05');
  assert.equal(todayCell?.isToday, true);
});

test('buildWeekCalendarDays returns Monday-Sunday range for anchor date', () => {
  // 2026-12-05 is Saturday -> Monday is 2026-11-30, Sunday is 2026-12-06
  const week = buildWeekCalendarDays('2026-12-05', '2026-12-05');
  assert.equal(week.length, 7);
  assert.equal(week[0].isoDate, '2026-11-30');
  assert.equal(week[6].isoDate, '2026-12-06');
  assert.equal(week[5].isToday, true);
});

test('overdue and due-today classification handles completed state accurately', () => {
  const today = '2026-12-05';
  assert.equal(isReminderOverdue(makeReminder({ date: '2026-12-04', completed: false }), today), true);
  assert.equal(isReminderOverdue(makeReminder({ date: '2026-12-04', completed: true }), today), false);
  assert.equal(isReminderDueToday(makeReminder({ date: '2026-12-05', completed: false }), today), true);
  assert.equal(isReminderDueToday(makeReminder({ date: '2026-12-05', completed: true }), today), false);
  assert.equal(addDaysIso('2026-12-05', 5), '2026-12-10');
  assert.equal(diffDaysBetweenIso('2026-12-05', '2026-12-20'), 15);
});

test('sortRemindersByDateTime, groupRemindersByDate, and filterRemindersByGarage order and scope items', () => {
  const list = [
    makeReminder({ id: 'r-done', date: '2026-12-04', completed: true, garageId: 'g1' }),
    makeReminder({ id: 'r-late', date: '2026-12-06', time: '14:00', completed: false, garageId: 'g1' }),
    makeReminder({ id: 'r-early', date: '2026-12-06', time: '09:00', completed: false, garageId: 'g2' }),
  ];

  const scoped = filterRemindersByGarage(list, 'g1');
  assert.equal(scoped.length, 2);

  const sorted = sortRemindersByDateTime(list);
  assert.deepEqual(
    sorted.map((r) => r.id),
    ['r-early', 'r-late', 'r-done']
  );

  const grouped = groupRemindersByDate(list);
  assert.equal(grouped['2026-12-06'].length, 2);
  assert.equal(grouped['2026-12-06'][0].id, 'r-early');
});
