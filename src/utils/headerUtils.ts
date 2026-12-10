import {
  BillingDocument,
  GarageDocument,
  PublicInquiryRecord,
  ReminderRecord,
  TeamActionNotification,
  Vehicle,
  WarrantyRecord,
} from '../types/garage';
import { Language, pickLocalized } from './i18nUtils';
import { formatVehicleDisplayName } from './inventoryUtils';
import { diffDaysBetweenIso, getTodayIsoDate } from './reminders';
import { resolveTeamNotificationText } from './teamAccess';

export type HeaderLanguageBadge = 'FR' | 'RU' | 'AM' | 'GE';

export interface HeaderLanguageOption {
  code: Language;
  badge: HeaderLanguageBadge;
  nativeLabel: string;
}

export const HEADER_LANGUAGE_OPTIONS: HeaderLanguageOption[] = [
  { code: 'fr', badge: 'FR', nativeLabel: 'Français' },
  { code: 'ru', badge: 'RU', nativeLabel: 'Русский' },
  { code: 'hy', badge: 'AM', nativeLabel: 'Հայերեն' },
  { code: 'ka', badge: 'GE', nativeLabel: 'ქართული' },
];

export function getHeaderLanguageOption(lang: Language): HeaderLanguageOption {
  return (
    HEADER_LANGUAGE_OPTIONS.find((item) => item.code === lang) || HEADER_LANGUAGE_OPTIONS[0]
  );
}

export type WorkspaceNotificationKind =
  | 'public_inquiry'
  | 'team_employee_action'
  | 'reminder_due'
  | 'ct_expiring'
  | 'warranty_expiring'
  | 'unpaid_facture';

export interface WorkspaceNotificationItem {
  id: string;
  kind: WorkspaceNotificationKind;
  title: string;
  description: string;
  badgeLabel?: string;
  teamNotificationId?: string;
  publicInquiryId?: string;
  inquiryRecord?: PublicInquiryRecord;
  isReadFromCloud?: boolean;
  vehicleId?: string;
  reminderDate?: string;
  warrantyId?: string;
  billingDocId?: string;
  timestampMs: number;
  priority: number;
}

function toTimestampMs(value?: string | number | null): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function addTwoYearsIso(isoDate: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((isoDate || '').trim());
  if (!match) return null;
  const year = Number(match[1]) + 2;
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (!Number.isFinite(dt.getTime())) return null;
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

function resolveVehicleLabel(vehicle: Vehicle): string {
  const name = formatVehicleDisplayName(vehicle.make, vehicle.model);
  const plate = vehicle.registrationNumber?.trim();
  return plate ? `${name} (${plate})` : name;
}

function resolveVehicleCtExpiry(vehicle: Vehicle, documents: GarageDocument[]): string | null {
  if (vehicle.ctExpiryDate?.trim()) {
    return vehicle.ctExpiryDate.trim().slice(0, 10);
  }
  const ctDocs = documents
    .filter((d) => d.vehicleId === vehicle.id && d.category === 'controle_technique' && d.documentDate)
    .sort((a, b) => (b.documentDate || '').localeCompare(a.documentDate || ''));
  if (ctDocs.length > 0) {
    return addTwoYearsIso(ctDocs[0].documentDate);
  }
  return null;
}

export function buildWorkspaceNotifications(params: {
  vehicles: Vehicle[];
  reminders?: ReminderRecord[];
  warranties?: WarrantyRecord[];
  billingDocuments?: BillingDocument[];
  documents?: GarageDocument[];
  teamNotifications?: TeamActionNotification[];
  publicInquiries?: PublicInquiryRecord[];
  isEmployee?: boolean;
  lang: Language;
  todayIso?: string;
  maxItems?: number;
}): WorkspaceNotificationItem[] {
  const {
    vehicles,
    reminders = [],
    warranties = [],
    billingDocuments = [],
    documents = [],
    teamNotifications = [],
    publicInquiries = [],
    isEmployee = false,
    lang,
    todayIso = getTodayIsoDate(),
    maxItems = 20,
  } = params;

  const items: WorkspaceNotificationItem[] = [];
  const seenIds = new Set<string>();
  const vehicleById = new Map<string, Vehicle>();
  for (const v of vehicles) {
    vehicleById.set(v.id, v);
  }

  const pushUnique = (item: WorkspaceNotificationItem) => {
    if (seenIds.has(item.id)) return;
    seenIds.add(item.id);
    items.push(item);
  };

  // -1. Public Showroom Client Inquiries (Visible ONLY to Owner)
  if (!isEmployee && publicInquiries.length > 0) {
    const inquiryBadge = pickLocalized(lang, {
      fr: 'Demande',
      ru: 'Заявка',
      hy: 'Հարցում',
      ka: 'მოთხოვნა',
    });
    for (const inq of publicInquiries) {
      const priceText =
        inq.sellingPrice > 0 ? `${Math.round(inq.sellingPrice).toLocaleString('fr-FR')} €` : '';
      const vehicleSummary = [
        `${inq.brand} ${inq.model}`.trim(),
        inq.year ? String(inq.year) : '',
        priceText,
      ]
        .filter(Boolean)
        .join(' · ');
      const senderName = `${inq.firstName} ${inq.lastName}`.trim();
      const snippet = inq.message.trim().slice(0, 90);
      const descriptionParts = [inq.phone, snippet].filter(Boolean).join(' — ');

      pushUnique({
        id: `inq-${inq.id}`,
        kind: 'public_inquiry',
        title: `${senderName}${vehicleSummary ? ` · ${vehicleSummary}` : ''}`,
        description: descriptionParts,
        badgeLabel: inquiryBadge,
        publicInquiryId: inq.id,
        inquiryRecord: inq,
        isReadFromCloud: Boolean(inq.read),
        vehicleId: inq.vehicleId || undefined,
        timestampMs: toTimestampMs(inq.createdAt),
        priority: inq.read ? 6 : 0,
      });
    }
  }

  // 0. Employee Action Notifications (Visible ONLY to Owner, NEVER to Employee)
  if (!isEmployee && teamNotifications.length > 0) {
    const empBadge = pickLocalized(lang, {
      fr: 'Employé',
      ru: 'Сотрудник',
      hy: 'Աշխատակից',
      ka: 'თანამშრომელი',
    });
    for (const notif of teamNotifications) {
      if (notif.actorRole !== 'employee') continue;
      const { title, description } = resolveTeamNotificationText(notif, lang);
      pushUnique({
        id: `team-${notif.id}`,
        kind: 'team_employee_action',
        title,
        description,
        badgeLabel: empBadge,
        teamNotificationId: notif.id,
        isReadFromCloud: Boolean(notif.read),
        vehicleId: notif.vehicleId,
        warrantyId: notif.warrantyId,
        billingDocId: notif.billingDocId,
        timestampMs: toTimestampMs(notif.createdAt),
        priority: notif.read ? 6 : 0,
      });
    }
  }

  // 1. Calendar Reminders due today or overdue (incomplete only)
  for (const reminder of reminders) {
    if (reminder.completed || !reminder.date) continue;
    const reminderDate = reminder.date.slice(0, 10);
    if (reminderDate > todayIso) continue;

    const isOverdue = reminderDate < todayIso;
    const linkedVehicle = reminder.vehicleId ? vehicleById.get(reminder.vehicleId) : undefined;
    const vehicleLabel = linkedVehicle
      ? resolveVehicleLabel(linkedVehicle)
      : reminder.vehicleLabel?.trim() || '';

    const dueLabel = isOverdue
      ? pickLocalized(lang, {
          fr: `Rappel en retard (${reminderDate})`,
          ru: `Просроченное напоминание (${reminderDate})`,
          hy: `Ժամկետանց հիշեցում (${reminderDate})`,
          ka: `ვადაგასული შეხსენება (${reminderDate})`,
        })
      : pickLocalized(lang, {
          fr: "Rappel pour aujourd'hui",
          ru: 'Напоминание на сегодня',
          hy: 'Այսօրվա հիշեցում',
          ka: 'დღევანდელი შეხსენება',
        });

    const parts = [dueLabel];
    if (reminder.time?.trim()) {
      parts.push(reminder.time.trim());
    }
    if (vehicleLabel) {
      parts.push(vehicleLabel);
    }

    pushUnique({
      id: `rem-${reminder.id}`,
      kind: 'reminder_due',
      title: reminder.text.trim(),
      description: parts.join(' · '),
      vehicleId: reminder.vehicleId,
      reminderDate,
      timestampMs: toTimestampMs(reminder.date) || toTimestampMs(reminder.updatedAt),
      priority: isOverdue ? 1 : 2,
    });
  }

  // 2. Expiring Contrôle Technique (< 30 days) for in-stock vehicles
  for (const vehicle of vehicles) {
    if (vehicle.status === 'sold') continue;
    const ctExpiry = resolveVehicleCtExpiry(vehicle, documents);
    if (!ctExpiry) continue;
    const daysLeft = diffDaysBetweenIso(todayIso, ctExpiry);
    if (daysLeft === null || daysLeft >= 30) continue;

    const label = resolveVehicleLabel(vehicle);
    const description =
      daysLeft < 0
        ? pickLocalized(lang, {
            fr: `Contrôle technique expiré (${ctExpiry})`,
            ru: `Срок техосмотра (CT) истёк (${ctExpiry})`,
            hy: `Տեխզննման (CT) ժամկետն ավարտվել է (${ctExpiry})`,
            ka: `ტექდათვალიერების (CT) ვადა ამოიწურა (${ctExpiry})`,
          })
        : daysLeft === 0
        ? pickLocalized(lang, {
            fr: "Le contrôle technique expire aujourd'hui",
            ru: 'Срок техосмотра (CT) истекает сегодня',
            hy: 'Տեխզննման (CT) ժամկետն ավարտվում է այսօր',
            ka: 'ტექდათვალიერების (CT) ვადა იწურება დღეს',
          })
        : pickLocalized(lang, {
            fr: `Contrôle technique expire dans ${daysLeft} j. (${ctExpiry})`,
            ru: `Техосмотр (CT) истекает через ${daysLeft} дн. (${ctExpiry})`,
            hy: `Տեխզննումը (CT) ավարտվում է ${daysLeft} օրից (${ctExpiry})`,
            ka: `ტექდათვალიერება (CT) იწურება ${daysLeft} დღეში (${ctExpiry})`,
          });

    pushUnique({
      id: `ct-${vehicle.id}`,
      kind: 'ct_expiring',
      title: label,
      description,
      vehicleId: vehicle.id,
      timestampMs: toTimestampMs(ctExpiry),
      priority: daysLeft < 0 ? 2 : 3,
    });
  }

  // 3. Issued Warranties approaching expiration (< 30 days)
  for (const warranty of warranties) {
    const endDate = warranty.endDate?.slice(0, 10);
    if (!endDate) continue;
    const daysLeft = diffDaysBetweenIso(todayIso, endDate);
    if (daysLeft === null || daysLeft < 0 || daysLeft >= 30) continue;

    const vehText = [warranty.vehicleMake, warranty.vehicleModel, warranty.vehiclePlate]
      .filter(Boolean)
      .join(' ')
      .trim();

    const title = pickLocalized(lang, {
      fr: `Garantie N° ${warranty.docNumber}${vehText ? ` — ${vehText}` : ''}`,
      ru: `Гарантия № ${warranty.docNumber}${vehText ? ` — ${vehText}` : ''}`,
      hy: `Երաշխիք № ${warranty.docNumber}${vehText ? ` — ${vehText}` : ''}`,
      ka: `გარანტია № ${warranty.docNumber}${vehText ? ` — ${vehText}` : ''}`,
    });

    const expiryText =
      daysLeft === 0
        ? pickLocalized(lang, {
            fr: "La garantie expire aujourd'hui",
            ru: 'Срок выданной гарантии истекает сегодня',
            hy: 'Տրված երաշխիքի ժամկետն ավարտվում է այսօր',
            ka: 'გაცემული გარანტიის ვადა იწურება დღეს',
          })
        : pickLocalized(lang, {
            fr: `La garantie expire dans ${daysLeft} j. (${endDate})`,
            ru: `Гарантия заканчивается через ${daysLeft} дн. (${endDate})`,
            hy: `Երաշխիքը ավարտվում է ${daysLeft} օրից (${endDate})`,
            ka: `გარანტია იწურება ${daysLeft} დღეში (${endDate})`,
          });

    const description = warranty.buyerName?.trim()
      ? `${expiryText} · ${warranty.buyerName.trim()}`
      : expiryText;

    pushUnique({
      id: `war-${warranty.id}`,
      kind: 'warranty_expiring',
      title,
      description,
      warrantyId: warranty.id,
      vehicleId: warranty.vehicleId,
      timestampMs: toTimestampMs(endDate),
      priority: 4,
    });
  }

  // 4. Unpaid Invoices (Facture)
  for (const doc of billingDocuments) {
    if (doc.type !== 'facture') continue;
    if (doc.paymentStatus === 'paid' || doc.status === 'paid') continue;

    const amountStr = `${Math.round((Number(doc.totalTtc) || 0) * 100) / 100} €`;
    const title = pickLocalized(lang, {
      fr: `Facture N° ${doc.docNumber}${doc.clientName ? ` · ${doc.clientName}` : ''}`,
      ru: `Счёт № ${doc.docNumber}${doc.clientName ? ` · ${doc.clientName}` : ''}`,
      hy: `Հաշիվ-ապրանքագիր № ${doc.docNumber}${doc.clientName ? ` · ${doc.clientName}` : ''}`,
      ka: `ინვოისი № ${doc.docNumber}${doc.clientName ? ` · ${doc.clientName}` : ''}`,
    });

    const unpaidStatus =
      doc.paymentStatus === 'partial'
        ? pickLocalized(lang, {
            fr: `Paiement partiel · Solde TTC : ${amountStr}`,
            ru: `Частично оплачен · Сумма: ${amountStr}`,
            hy: `Մասնակի վճարված · Գումար՝ ${amountStr}`,
            ka: `ნაწილობრივ გადახდილი · თანხა: ${amountStr}`,
          })
        : pickLocalized(lang, {
            fr: `Facture impayée · ${amountStr}`,
            ru: `Счёт не оплачен · ${amountStr}`,
            hy: `Չվճարված հաշիվ · ${amountStr}`,
            ka: `გადაუხდელი ინვოისი · ${amountStr}`,
          });

    const description = doc.vehicleLabel?.trim()
      ? `${unpaidStatus} · ${doc.vehicleLabel.trim()}`
      : unpaidStatus;

    pushUnique({
      id: `fac-${doc.id}`,
      kind: 'unpaid_facture',
      title,
      description,
      billingDocId: doc.id,
      vehicleId: doc.vehicleId,
      timestampMs: toTimestampMs(doc.dueDate) || toTimestampMs(doc.issueDate) || toTimestampMs(doc.updatedAt),
      priority: 5,
    });
  }

  items.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    if (
      (a.kind === 'team_employee_action' || a.kind === 'public_inquiry') &&
      (b.kind === 'team_employee_action' || b.kind === 'public_inquiry')
    ) {
      return b.timestampMs - a.timestampMs;
    }
    return a.timestampMs - b.timestampMs;
  });

  return items.slice(0, maxItems);
}

export function countUnreadNotifications(
  items: WorkspaceNotificationItem[],
  readIds: ReadonlySet<string>
): number {
  let count = 0;
  for (const item of items) {
    if (!item.isReadFromCloud && !readIds.has(item.id)) count += 1;
  }
  return count;
}
