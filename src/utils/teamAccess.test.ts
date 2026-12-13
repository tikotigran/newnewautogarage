import assert from 'node:assert/strict';
import {
  DEFAULT_TEAM_PERMISSIONS,
  buildSafeTeamMemberDocId,
  buildTeamAccessDocumentPayload,
  buildTeamMemberSubcollectionPayload,
  canSessionSeeOwnerFinances,
  canSessionViewExpenseRowAmount,
  filterExpensesForSession,
  formatAuthErrorMessage,
  getEffectiveTeamPermissions,
  hashTeamPassword,
  isExpenseCreatedByEmployee,
  isFirebaseCredentialErrorCode,
  isFirestorePermissionDeniedError,
  isTeamAccessRecordActive,
  isValidEmployeeEmail,
  isValidEmployeePassword,
  normalizeEmail,
  normalizeTeamPermissions,
  resolveAuditOwnerUid,
  resolveExpenseAuthorLabel,
  resolveTeamNotificationText,
  resolveTeamRecordOwnerUid,
  sanitizeMirrorForLocalStorage,
  verifyTeamPassword,
} from './teamAccess';
import { sortInventoryVehicles, sortInventoryVehiclesByColumn } from './inventoryUtils';
import {
  buildWorkspaceNotifications,
  countUnreadNotifications,
} from './headerUtils';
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

  // 4b. Row-level expense amount visibility (all rows shown, owner/other masked as •••• €, own shown)
  const expEmpByEmailOnly: GeneralExpense = {
    id: 'exp_emp_email',
    vehicleId: 'v1',
    userId: 'owner_1',
    category: 'wash',
    description: 'Car wash',
    amount: 25,
    date: '2026-12-04',
    createdByRole: 'employee',
    createdByUserId: 'different_uid',
    createdByEmail: '  EMP@Garage.FR ',
    createdAt: '2026-12-04T00:00:00Z',
    updatedAt: '2026-12-04T00:00:00Z',
  };
  assert.equal(isExpenseCreatedByEmployee(expEmpByEmailOnly, employeeRestricted), true);
  assert.equal(
    canSessionViewExpenseRowAmount({
      source: 'expense',
      expense: expenses[0],
      session: employeeRestricted,
    }),
    false,
    'Owner expense amount must be masked for restricted employee'
  );
  assert.equal(
    canSessionViewExpenseRowAmount({
      source: 'expense',
      expense: expenses[1],
      session: employeeRestricted,
    }),
    true,
    'Employee own expense (matching memberId) must be visible'
  );
  assert.equal(
    canSessionViewExpenseRowAmount({
      source: 'expense',
      expense: expEmpByEmailOnly,
      session: employeeRestricted,
    }),
    true,
    'Employee own expense (matching normalized email) must be visible'
  );
  assert.equal(
    canSessionViewExpenseRowAmount({
      source: 'expense',
      expense: expenses[2],
      session: employeeRestricted,
    }),
    false,
    'Other employee expense amount must be masked'
  );
  assert.equal(
    canSessionViewExpenseRowAmount({
      source: 'repair',
      expense: null,
      session: employeeRestricted,
    }),
    false,
    'Repair task cost must be masked for restricted employee'
  );
  assert.equal(
    canSessionViewExpenseRowAmount({
      source: 'expense',
      expense: expenses[0],
      session: employeeWithFinance,
    }),
    true
  );

  // 4c. Target sale price sorting for restricted employee inventory view
  const vLow = { id: 'v_low', targetSalePrice: 5500, createdAt: '2026-12-01' } as never;
  const vHigh = { id: 'v_high', targetSalePrice: 12900, createdAt: '2026-12-02' } as never;
  const sortedTarget = sortInventoryVehicles([vLow, vHigh], 'targetPrice');
  assert.equal(sortedTarget[0], vHigh);
  const sortedColAsc = sortInventoryVehiclesByColumn([vHigh, vLow], {
    column: 'targetSalePrice',
    direction: 'asc',
  });
  assert.equal(sortedColAsc[0], vLow);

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

  // 6. Expense author labels & effective permissions
  const ownerAuthor = resolveExpenseAuthorLabel(expenses[0], 'ru');
  assert.equal(ownerAuthor.role, 'owner');
  assert.equal(ownerAuthor.label, 'Владелец');

  const empAuthor = resolveExpenseAuthorLabel(expenses[1], 'ru');
  assert.equal(empAuthor.role, 'employee');
  assert.ok(empAuthor.label.includes('Alex'));

  const ownerEffective = getEffectiveTeamPermissions(null);
  assert.equal(ownerEffective.canDeleteVehicles, true);
  assert.equal(ownerEffective.canViewOwnerFinances, true);

  const empEffective = getEffectiveTeamPermissions(employeeRestricted);
  assert.equal(empEffective.canDeleteVehicles, false);
  assert.equal(empEffective.canViewOwnerFinances, false);

  // 7. Workspace notifications: Owner sees employee actions, Employee NEVER sees them
  const ownerNotifs = buildWorkspaceNotifications({
    vehicles: [],
    teamNotifications: [notif],
    isEmployee: false,
    lang: 'ru',
  });
  assert.equal(ownerNotifs.length, 1);
  assert.equal(ownerNotifs[0].kind, 'team_employee_action');
  assert.equal(ownerNotifs[0].badgeLabel, 'Сотрудник');
  assert.equal(countUnreadNotifications(ownerNotifs, new Set()), 1);

  const readOwnerNotifs = buildWorkspaceNotifications({
    vehicles: [],
    teamNotifications: [{ ...notif, read: true }],
    isEmployee: false,
    lang: 'ru',
  });
  assert.equal(countUnreadNotifications(readOwnerNotifs, new Set()), 0);

  const employeeNotifs = buildWorkspaceNotifications({
    vehicles: [],
    teamNotifications: [notif],
    isEmployee: true,
    lang: 'ru',
  });
  assert.equal(employeeNotifs.length, 0);

  // 8. Email normalization, Firebase credential fallback codes & Firestore permission-denied formatting
  assert.equal(normalizeEmail('  Employee.Test@Garage.FR  '), 'employee.test@garage.fr');
  assert.equal(isFirebaseCredentialErrorCode('auth/invalid-credential'), true);
  assert.equal(isFirebaseCredentialErrorCode('auth/user-not-found'), true);
  assert.equal(isFirebaseCredentialErrorCode('auth/wrong-password'), true);
  assert.equal(isFirebaseCredentialErrorCode('auth/network-request-failed'), false);

  assert.equal(isFirestorePermissionDeniedError({ code: 'permission-denied' }), true);
  assert.equal(
    isFirestorePermissionDeniedError(new Error('7 PERMISSION_DENIED: Missing or insufficient permissions.')),
    true
  );

  const permMsg = formatAuthErrorMessage({ code: 'permission-denied', message: 'Denied' }, 'ru');
  assert.ok(permMsg.message.includes('permission-denied'));
  assert.ok(permMsg.message.includes('team_access'));

  const credMsg = formatAuthErrorMessage({ code: 'auth/invalid-credential' }, 'ru');
  assert.ok(credMsg.message.includes('Неверный email или пароль'));

  const blockedMsg = formatAuthErrorMessage(new Error('EMPLOYEE_ACCESS_BLOCKED'), 'ru');
  assert.ok(blockedMsg.message.includes('заблокирован'));

  const popupBlockedMsg = formatAuthErrorMessage({ code: 'auth/popup-blocked' }, 'ru', {
    popupBlockedText: 'Браузер заблокировал окно входа Google. Разрешите всплывающие окна.',
  });
  assert.equal(popupBlockedMsg.isUnauthorizedDomain, false);
  assert.ok(popupBlockedMsg.message.includes('Разрешите всплывающие окна'));

  const popupClosedMsg = formatAuthErrorMessage({ code: 'auth/popup-closed-by-user' }, 'ru');
  assert.ok(popupClosedMsg.message.includes('Окно входа через Google'));

  // 9. Email-keyed team_access payload & owner subcollection team_members payload
  assert.equal(buildSafeTeamMemberDocId('Emp.One@Garage.FR', 'uid_abc_123'), 'uid_abc_123');
  assert.equal(buildSafeTeamMemberDocId('Emp.One@Garage.FR'), 'emp_emp_one_garage_fr');

  const { docId, payload } = buildTeamAccessDocumentPayload({
    email: '  Worker.Team@Garage.FR ',
    employeeUid: 'emp_uid_99',
    memberId: 'emp_uid_99',
    ownerUserId: 'owner_uid_1',
    garageId: 'default',
    name: '  Marc  ',
    blocked: false,
    permissions: { canAddVehicles: true, canViewOwnerFinances: false },
    updatedAt: '2026-12-06T00:00:00Z',
  });
  assert.equal(docId, 'worker.team@garage.fr');
  assert.equal(payload.email, 'worker.team@garage.fr');
  assert.equal(payload.employeeUid, 'emp_uid_99');
  assert.equal(payload.ownerUserId, 'owner_uid_1');
  assert.equal(payload.name, 'Marc');
  assert.equal(payload.status, 'active');
  assert.equal(payload.blocked, false);
  assert.equal(isTeamAccessRecordActive(payload), true);
  assert.equal(resolveTeamRecordOwnerUid(payload), 'owner_uid_1');

  const blockedPayload = buildTeamAccessDocumentPayload({
    email: 'worker@garage.fr',
    employeeUid: '',
    memberId: 'emp_worker_garage_fr',
    ownerUserId: 'owner_uid_1',
    garageId: 'default',
    name: 'Worker',
    blocked: true,
    updatedAt: '2026-12-06T00:00:00Z',
  });
  assert.equal(blockedPayload.payload.status, 'blocked');
  assert.equal(isTeamAccessRecordActive(blockedPayload.payload), false);
  assert.equal(isTeamAccessRecordActive({ status: 'blocked', blocked: false }), false);
  assert.equal(isTeamAccessRecordActive({ status: 'active', blocked: false }), true);

  const subPayload = buildTeamMemberSubcollectionPayload({
    id: 'emp_uid_99',
    ownerUid: 'owner_uid_1',
    garageId: 'default',
    email: 'Worker@Garage.FR',
    displayName: 'Marc',
    role: 'employee',
    passwordHash: hashA,
    employeeFirebaseUid: 'emp_uid_99',
    blocked: false,
    permissions: DEFAULT_TEAM_PERMISSIONS,
    createdAt: '2026-12-06T00:00:00Z',
    updatedAt: '2026-12-06T00:00:00Z',
  });
  assert.equal(subPayload.ownerUserId, 'owner_uid_1');
  assert.equal(subPayload.ownerUid, 'owner_uid_1');
  assert.equal(subPayload.email, 'worker@garage.fr');
  assert.equal(subPayload.status, 'active');
  assert.equal(subPayload.employeeUid, 'emp_uid_99');

  // 10. resolveAuditOwnerUid preserves explicit owner UID over employee auth UID
  assert.equal(
    resolveAuditOwnerUid({
      explicitUserId: 'owner_uid_1',
      activeEmployeeOwnerUid: 'owner_uid_2',
      authUid: 'emp_auth_uid',
    }),
    'owner_uid_1'
  );
  assert.equal(
    resolveAuditOwnerUid({
      explicitUserId: 'garage_pro_dealer',
      activeEmployeeOwnerUid: 'owner_uid_2',
      authUid: 'emp_auth_uid',
    }),
    'owner_uid_2'
  );
  assert.equal(
    resolveAuditOwnerUid({
      explicitUserId: '',
      activeEmployeeOwnerUid: '',
      authUid: 'owner_auth_uid',
    }),
    'owner_auth_uid'
  );

  // 11. sanitizeMirrorForLocalStorage strips heavy base64/data URIs without losing business data
  const hugeDataUri = `data:image/png;base64,${'A'.repeat(4000)}`;
  const sanitizedMirror = sanitizeMirrorForLocalStorage({
    ownerUid: 'owner_1',
    updatedAt: '2026-12-09T10:00:00Z',
    activeGarageId: 'default',
    vehicles: [
      {
        id: 'veh_1',
        userId: 'owner_1',
        make: 'Peugeot',
        model: '308',
        trim: 'GT',
        year: 2021,
        mileage: 45000,
        vin: 'VF30001',
        purchaseDate: '2026-10-01',
        purchasePrice: 12000,
        targetSalePrice: 15900,
        status: 'for_sale',
        photos: [hugeDataUri, 'https://cdn.example.fr/car.jpg'],
        documents: [
          { id: 'd1', name: 'CG.pdf', url: hugeDataUri, date: '2026-10-01', type: 'CG' },
          { id: 'd2', name: 'CT.pdf', url: 'https://cdn.example.fr/ct.pdf', date: '2026-10-01', type: 'CT' },
        ],
        repairCostTotal: 0,
        generalExpensesTotal: 0,
        totalExpenses: 0,
        totalInvested: 12000,
        netProfit: 0,
        marginPercentage: 0,
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-10-01T00:00:00Z',
      },
    ],
    repairs: [],
    expenses: [
      {
        id: 'exp_1',
        vehicleId: 'veh_1',
        userId: 'owner_1',
        category: 'fuel',
        description: 'Gazole',
        amount: 60,
        date: '2026-10-02',
        receiptUrl: hugeDataUri,
        createdAt: '2026-10-02T00:00:00Z',
        updatedAt: '2026-10-02T00:00:00Z',
      },
    ],
    garages: [],
    suppliers: [],
    purchases: [],
    clients: [],
    billingDocuments: [],
    billingCatalog: [],
    warranties: [],
    reminders: [],
    documents: [
      {
        id: 'gdoc_1',
        userId: 'owner_1',
        title: 'Facture',
        category: 'facture_vente',
        bindingType: 'vehicle',
        fileName: 'facture.pdf',
        fileUrl: hugeDataUri,
        fileSize: 50000,
        mimeType: 'application/pdf',
        documentDate: '2026-10-01',
        createdAt: '2026-10-01T00:00:00Z',
        updatedAt: '2026-10-01T00:00:00Z',
      },
    ],
    settingsByGarageId: {
      default: {
        name: 'Garage Test',
        siret: '123',
        streetNumber: '1',
        streetName: 'Rue',
        postalCode: '75001',
        city: 'Paris',
        phone: '0102030405',
        email: 'a@b.fr',
        logoDataUrl: hugeDataUri,
        signatureDataUrl: hugeDataUri,
      },
    },
  });

  assert.deepEqual(sanitizedMirror.vehicles[0].photos, ['https://cdn.example.fr/car.jpg']);
  assert.equal(sanitizedMirror.vehicles[0].documents[0].url, '#');
  assert.equal(sanitizedMirror.vehicles[0].documents[1].url, 'https://cdn.example.fr/ct.pdf');
  assert.equal(sanitizedMirror.vehicles[0].purchasePrice, 12000);
  assert.equal(sanitizedMirror.expenses[0].receiptUrl, undefined);
  assert.equal(sanitizedMirror.expenses[0].amount, 60);
  assert.equal(sanitizedMirror.documents[0].fileUrl, '');
  assert.equal(sanitizedMirror.settingsByGarageId.default.logoDataUrl, undefined);
  assert.equal(sanitizedMirror.settingsByGarageId.default.signatureDataUrl, undefined);
  assert.equal(sanitizedMirror.settingsByGarageId.default.name, 'Garage Test');

  console.log('teamAccess tests passed!');
}

run();
