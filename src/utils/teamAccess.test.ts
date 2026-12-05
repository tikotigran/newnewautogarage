import assert from 'node:assert/strict';
import {
  DEFAULT_TEAM_PERMISSIONS,
  canSessionSeeOwnerFinances,
  filterExpensesForSession,
  hashTeamPassword,
  isValidEmployeeEmail,
  isValidEmployeePassword,
  normalizeTeamPermissions,
  resolveTeamNotificationText,
  verifyTeamPassword,
} from './teamAccess';
import { ActiveTeamSession, GeneralExpense, RepairTask, TeamActionNotification } from '../types/garage';

async function run() {
  // 1. Default permission defaults
  const normalized = normalizeTeamPermissions({});
  assert.equal(normalized.canAddVehicles, true);
  assert.equal(normalized.canEditAndSellVehicles, true);
  assert.equal(normalized.canDeleteVehicles, false);
  assert.equal(normalized.canCreateDocsAndWarranty, true);
  assert.equal(normalized.canUseChecklistAndReminders, true);
  assert.equal(normalized.canViewOwnerFinances, false);
  assert.deepEqual(normalized, DEFAULT_TEAM_PERMISSIONS);

  // 2. Email & password validation
  assert.equal(isValidEmployeeEmail('worker@garage.fr'), true);
  assert.equal(isValidEmployeeEmail('bad-email'), false);
  assert.equal(isValidEmployeePassword('12345'), false);
  assert.equal(isValidEmployeePassword('secret123'), true);

  // 3. Salted PBKDF2 password hashing & verification
  const hashA = await hashTeamPassword('GaragePass!2026');
  const hashB = await hashTeamPassword('GaragePass!2026');
  assert.ok(hashA.startsWith('pbkdf2_sha256$100000$'));
  assert.notEqual(hashA, hashB, 'Salted hashes for identical passwords must differ');
  assert.ok(!hashA.includes('GaragePass!2026'), 'Plaintext password must never appear in hash');
  assert.equal(await verifyTeamPassword('GaragePass!2026', hashA), true);
  assert.equal(await verifyTeamPassword('WrongPass', hashA), false);

  // 4. Financial visibility & expense isolation
  const employeeRestricted: ActiveTeamSession = {
    role: 'employee',
    memberId: 'emp_1',
    ownerUid: 'owner_1',
    garageId: 'default',
    employeeEmail: 'emp@garage.fr',
    employeeName: 'Alex',
    permissions: normalizeTeamPermissions({ canViewOwnerFinances: false }),
    loggedInAt: '2026-12-05T10:00:00Z',
  };

  const employeeWithFinance: ActiveTeamSession = {
    ...employeeRestricted,
    permissions: normalizeTeamPermissions({ canViewOwnerFinances: true }),
  };

  assert.equal(canSessionSeeOwnerFinances(null), true);
  assert.equal(canSessionSeeOwnerFinances(employeeRestricted), false);
  assert.equal(canSessionSeeOwnerFinances(employeeWithFinance), true);

  const expenses: GeneralExpense[] = [
    {
      id: 'exp_owner',
      vehicleId: 'v1',
      userId: 'owner_1',
      category: 'transport',
      description: 'Owner transport',
      amount: 350,
      date: '2026-12-01',
      createdByRole: 'owner',
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
    {
      id: 'exp_emp_1',
      vehicleId: 'v1',
      userId: 'owner_1',
      category: 'fuel',
      description: 'Fuel receipt',
      amount: 45,
      date: '2026-12-02',
      createdByRole: 'employee',
      createdByUserId: 'emp_1',
      createdByName: 'Alex',
      createdAt: '2026-12-02T00:00:00Z',
      updatedAt: '2026-12-02T00:00:00Z',
    },
    {
      id: 'exp_other_emp',
      vehicleId: 'v1',
      userId: 'owner_1',
      category: 'other',
      description: 'Other',
      amount: 20,
      date: '2026-12-03',
      createdByRole: 'employee',
      createdByUserId: 'emp_other',
      createdAt: '2026-12-03T00:00:00Z',
      updatedAt: '2026-12-03T00:00:00Z',
    },
  ];
  const repairs: RepairTask[] = [
    {
      id: 'rep_1',
      vehicleId: 'v1',
      userId: 'owner_1',
      title: 'Turbo repair',
      status: 'done',
      partsCost: 400,
      laborCost: 200,
      totalCost: 600,
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
  ];

  const restrictedFiltered = filterExpensesForSession(expenses, repairs, employeeRestricted);
  assert.equal(restrictedFiltered.visibleExpenses.length, 1);
  assert.equal(restrictedFiltered.visibleExpenses[0].id, 'exp_emp_1');
  assert.equal(restrictedFiltered.visibleRepairs.length, 0);

  const ownerFiltered = filterExpensesForSession(expenses, repairs, null);
  assert.equal(ownerFiltered.visibleExpenses.length, 3);
  assert.equal(ownerFiltered.visibleRepairs.length, 1);

  const financeAllowedFiltered = filterExpensesForSession(expenses, repairs, employeeWithFinance);
  assert.equal(financeAllowedFiltered.visibleExpenses.length, 3);
  assert.equal(financeAllowedFiltered.visibleRepairs.length, 1);

  // 5. Notification text resolution
  const notif: TeamActionNotification = {
    id: 'tn_1',
    ownerUid: 'owner_1',
    garageId: 'default',
    actorRole: 'employee',
    actorMemberId: 'emp_1',
    actorName: 'Alex',
    actorEmail: 'emp@garage.fr',
    actionType: 'expense_added',
    vehicleId: 'v1',
    vehicleLabel: 'Peugeot 308 (AA-123-BB)',
    amount: 75,
    details: 'Топливо',
    createdAt: '2026-12-05T10:00:00Z',
  };
  const ruNotif = resolveTeamNotificationText(notif, 'ru');
  assert.ok(ruNotif.title.includes('Alex'));
  assert.ok(ruNotif.title.includes('75 €'));
  assert.ok(ruNotif.description.includes('Peugeot 308'));

  console.log('teamAccess tests passed!');
}

run();
