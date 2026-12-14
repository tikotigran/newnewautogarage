import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Car,
  CreditCard,
  Edit3,
  ExternalLink,
  FileText,
  History,
  IdCard,
  Mail,
  MapPin,
  Navigation,
  Phone,
  Receipt,
  StickyNote,
  Trash2,
  User,
} from 'lucide-react';
import { BillingDocument, Client, Vehicle } from '../types/garage';
import {
  buildClientGoogleMapsUrl,
  formatClientDisplayName,
  formatClientFullAddress,
  getClientBillingDocuments,
  getClientInitials,
  getClientPurchasedVehicles,
  getClientTypeLabel,
  hasClientIdentityDetails,
  sanitizePhoneForTel,
} from '../utils/clients';
import {
  getIdentityDocTypeLabel,
  getPaymentMethodLabel,
  getSupplierCivilityLabel,
} from '../utils/suppliers';
import { formatDate, formatEuro } from '../utils/finance';
import { pickLocalized } from '../utils/i18nUtils';
import { useI18n } from '../i18n/I18nContext';
import { useVoDeskStatuses } from '../hooks/useVoDeskStatuses';
import { resolveVehicleStatusBadge } from '../utils/voStatusUtils';

interface ClientDetailPageProps {
  client: Client;
  vehicles: Vehicle[];
  billingDocuments?: BillingDocument[];
  activeGarageId: string | null;
  onBack: () => void;
  onEditClient: (client: Client) => void;
  onDeleteClient: (clientId: string) => Promise<void>;
  onSelectVehicle: (vehicle: Vehicle) => void;
}

function formatRecordDateTime(value: string | undefined, lang: string): string {
  if (!value) return '—';
  const trimmed = value.trim();
  if (!trimmed) return '—';
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return formatDate(trimmed.slice(0, 10)) || trimmed;
  }
  const localeMap: Record<string, string> = {
    fr: 'fr-FR',
    ru: 'ru-RU',
    hy: 'hy-AM',
    ka: 'ka-GE',
  };
  try {
    return new Intl.DateTimeFormat(localeMap[lang] || 'fr-FR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(parsed);
  } catch {
    return formatDate(trimmed.slice(0, 10)) || trimmed;
  }
}

export const ClientDetailPage: React.FC<ClientDetailPageProps> = ({
  client,
  vehicles,
  billingDocuments = [],
  activeGarageId,
  onBack,
  onEditClient,
  onDeleteClient,
  onSelectVehicle,
}) => {
  const { lang, t } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });
  const { voStatuses } = useVoDeskStatuses(activeGarageId);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
    setIsDeleting(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'auto' });
      let parent: HTMLElement | null = rootRef.current?.parentElement || null;
      while (parent) {
        const overflowY = window.getComputedStyle(parent).overflowY;
        if (overflowY === 'auto' || overflowY === 'scroll') {
          parent.scrollTo({ top: 0, behavior: 'auto' });
        }
        parent = parent.parentElement;
      }
    }
  }, [client.id]);

  const displayName = formatClientDisplayName(client, true) || client.name || '—';
  const fullAddress = formatClientFullAddress(client);
  const cleanTelPhone = sanitizePhoneForTel(client.phone);
  const googleMapsUrl = buildClientGoogleMapsUrl(client);
  const initials = getClientInitials(client);
  const hasIdentity = hasClientIdentityDetails(client);

  const purchases = useMemo(
    () => getClientPurchasedVehicles(client, vehicles),
    [client, vehicles]
  );

  const clientBillingDocs = useMemo(
    () => getClientBillingDocuments(client, billingDocuments),
    [client, billingDocuments]
  );

  const repFullName = [client.repFirstName?.trim(), client.repLastName?.trim()]
    .filter(Boolean)
    .join(' ');
  const repSummaryLine = [repFullName || client.contactPerson?.trim(), client.repRole?.trim()]
    .filter(Boolean)
    .join(' · ');

  const fullIndividualName = [
    getSupplierCivilityLabel(client.civility, lang),
    client.lastName?.trim(),
    client.firstName?.trim(),
  ]
    .filter(Boolean)
    .join(' ');

  const timelineEvents = useMemo(() => {
    const items: {
      id: string;
      sortKey: string;
      dateLabel: string;
      title: string;
      subtitle?: string;
      amount?: number;
      vehicle?: Vehicle;
    }[] = [];

    for (const veh of purchases.vehicles) {
      const saleDate = veh.buyerInfo?.saleDate || veh.updatedAt || veh.createdAt || '';
      const methodLabel = veh.buyerInfo?.paymentMethod
        ? getPaymentMethodLabel(veh.buyerInfo.paymentMethod, lang)
        : '';
      items.push({
        id: `sale-${veh.id}`,
        sortKey: saleDate,
        dateLabel: saleDate ? formatDate(saleDate.slice(0, 10)) : '—',
        title: `${L('Acquisition véhicule', 'Покупка автомобиля', 'Մեքենայի գնում', 'ავტომობილის შეძენა')}: ${veh.make} ${veh.model}`,
        subtitle: [
          veh.year ? String(veh.year) : '',
          veh.registrationNumber || '',
          methodLabel,
        ]
          .filter(Boolean)
          .join(' · '),
        amount:
          typeof veh.buyerInfo?.salePrice === 'number' && veh.buyerInfo.salePrice > 0
            ? veh.buyerInfo.salePrice
            : undefined,
        vehicle: veh,
      });
    }

    for (const doc of clientBillingDocs) {
      const docTypeLabel =
        doc.type === 'devis'
          ? L('Devis', 'Коммерческое предложение (Devis)', 'Գնառաջարկ (Devis)', 'შეთავაზება (Devis)')
          : doc.type === 'odr'
          ? L('Ordre de réparation', 'Заказ-наряд (OR)', 'Վերանորոգման պատվեր', 'შეკეთების ორდერი (OR)')
          : L('Facture', 'Счёт (Facture)', 'Հաշիվ-ապրանքագիր', 'ინვოისი (Facture)');
      items.push({
        id: `bill-${doc.id}`,
        sortKey: doc.issueDate || doc.createdAt || '',
        dateLabel: doc.issueDate ? formatDate(doc.issueDate.slice(0, 10)) : '—',
        title: `${docTypeLabel} № ${doc.docNumber}`,
        subtitle: [
          doc.vehicleLabel || [doc.vehicleMake, doc.vehicleModel].filter(Boolean).join(' '),
          doc.vehiclePlate || '',
        ]
          .filter(Boolean)
          .join(' · '),
        amount: doc.totalTtc > 0 ? doc.totalTtc : undefined,
      });
    }

    if (client.updatedAt && client.updatedAt !== client.createdAt) {
      items.push({
        id: 'client-updated',
        sortKey: client.updatedAt,
        dateLabel: formatRecordDateTime(client.updatedAt, lang),
        title: L(
          'Fiche client mise à jour',
          'Карточка клиента обновлена',
          'Հաճախորդի քարտը թարմացվել է',
          'კლიენტის ბარათი განახლდა'
        ),
      });
    }

    if (client.createdAt) {
      items.push({
        id: 'client-created',
        sortKey: client.createdAt,
        dateLabel: formatRecordDateTime(client.createdAt, lang),
        title: L(
          'Client ajouté au répertoire',
          'Клиент добавлен в базу',
          'Հաճախորդը ավելացվել է բազա',
          'კლიენტი დაემატა ბაზაში'
        ),
      });
    }

    return items.sort((a, b) => b.sortKey.localeCompare(a.sortKey));
  }, [purchases.vehicles, clientBillingDocs, client.updatedAt, client.createdAt, lang]);

  const handleConfirmDelete = async () => {
    try {
      setIsDeleting(true);
      await onDeleteClient(client.id);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div
      ref={rootRef}
      data-testid="client-detail-page"
      className="min-w-0 overflow-x-clip space-y-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:pb-0"
    >
      {/* Top Back Navigation */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          data-testid="client-detail-back-top"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--card)] border border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)]/60 transition cursor-pointer whitespace-nowrap min-w-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
          <span className="truncate">
            {L(
              'Retour à la liste des clients',
              'Назад к списку клиентов',
              'Վերադառնալ հաճախորդների ցանկ',
              'კლიენტების სიაში დაბრუნება'
            )}
          </span>
        </button>

        {/* Mobile-only Edit & Delete icon buttons (< 768px) */}
        <div className="md:hidden inline-flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            data-testid="client-detail-mobile-edit-btn"
            onClick={() => onEditClient(client)}
            aria-label={L('Modifier', 'Редактировать', 'Խմբագրել', 'რედაქტირება')}
            title={L('Modifier', 'Редактировать', 'Խմբագրել', 'რედაქტირება')}
            className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--ag-button-radius)] bg-[var(--card)] border border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)]/60 transition cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="client-detail-mobile-delete-btn"
            onClick={() => setConfirmDelete((prev) => !prev)}
            aria-label={L('Supprimer', 'Удалить', 'Ջնջել', 'წაშლა')}
            title={L('Supprimer', 'Удалить', 'Ջնջել', 'წაშლა')}
            className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--ag-button-radius)] bg-[var(--ag-expense-color)]/10 border border-[var(--ag-expense-color)]/30 text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/20 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {confirmDelete && (
        <div
          data-testid="client-detail-mobile-delete-confirm"
          className="md:hidden flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--ag-card-radius)] bg-[var(--ag-expense-color)]/10 border border-[var(--ag-expense-color)]/30 text-xs"
        >
          <span className="font-semibold text-[var(--ag-expense-color)] truncate">
            {L(
              'Supprimer ce client ?',
              'Удалить клиента?',
              'Ջնջե՞լ հաճախորդին',
              'წავშალოთ კლიენტი?'
            )}
          </span>
          <div className="inline-flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="client-detail-mobile-confirm-delete-btn"
              disabled={isDeleting}
              onClick={() => void handleConfirmDelete()}
              className="h-7 px-2.5 rounded-[var(--ag-button-radius)] text-[11px] font-bold bg-red-600 text-white hover:bg-red-500 transition cursor-pointer disabled:opacity-60"
            >
              {L('Confirmer', 'Удалить', 'Հաստատել', 'წაშლა')}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="h-7 px-2.5 rounded-[var(--ag-button-radius)] text-[11px] font-semibold bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] cursor-pointer"
            >
              {t('cancelBtn')}
            </button>
          </div>
        </div>
      )}

      {/* Header Card */}
      <section
        data-testid="client-detail-header"
        className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              data-testid="client-detail-avatar"
              className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center text-base sm:text-lg font-extrabold shrink-0 select-none border mt-0.5 ${
                client.type === 'company'
                  ? 'bg-[var(--primary)]/15 border-[var(--primary)]/35 text-[var(--primary)]'
                  : 'bg-[var(--ag-info-color)]/15 border-[var(--ag-info-color)]/35 text-[var(--ag-info-color)]'
              }`}
            >
              {initials}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold border leading-tight ${
                    client.type === 'company'
                      ? 'bg-[var(--primary)]/12 text-[var(--primary)] border-[var(--primary)]/30'
                      : 'bg-[var(--ag-info-color)]/10 text-[var(--ag-info-color)] border-[var(--ag-info-color)]/25'
                  }`}
                >
                  {client.type === 'company' ? (
                    <Building2 className="w-3 h-3 shrink-0" />
                  ) : (
                    <User className="w-3 h-3 shrink-0" />
                  )}
                  <span>{getClientTypeLabel(client.type, lang)}</span>
                </span>
              </div>

              <h1
                data-testid="client-detail-name"
                className="text-lg sm:text-2xl font-extrabold tracking-tight text-[var(--foreground)] break-words leading-tight"
              >
                {displayName}
              </h1>

              {((client.postalCode || client.city) ||
                (client.type === 'company' && (client.siret || client.vatNumber || repSummaryLine))) && (
                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-[var(--muted-foreground)] pt-0.5">
                  {(client.postalCode || client.city) && (
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <MapPin className="w-3.5 h-3.5 shrink-0 text-[var(--muted-foreground)]" />
                      <span className="break-words">
                        {[
                          [client.postalCode, client.city].filter(Boolean).join(' '),
                          client.country,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </span>
                  )}

                  {client.type === 'company' && client.siret && (
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <span>SIRET {client.siret}</span>
                    </span>
                  )}

                  {client.type === 'company' && client.vatNumber && (
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <span>TVA {client.vatNumber}</span>
                    </span>
                  )}

                  {client.type === 'company' && repSummaryLine && (
                    <span className="inline-flex items-center gap-1.5 text-[var(--secondary-foreground)] break-words">
                      <User className="w-3.5 h-3.5 shrink-0 text-[var(--muted-foreground)]" />
                      <span>
                        {L('Représentant', 'Представитель', 'Ներկայացուցիչ', 'წარმომადგენელი')}:{' '}
                        {repSummaryLine}
                      </span>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Mobile Action Buttons: Call & Route (< 768px only) */}
          <div
            data-testid="client-detail-mobile-actions"
            className="md:hidden grid grid-cols-2 gap-2.5 w-full"
          >
            {cleanTelPhone ? (
              <a
                href={`tel:${cleanTelPhone}`}
                data-testid="client-detail-call-btn"
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm hover:opacity-95 transition whitespace-nowrap"
              >
                <Phone className="w-3.5 h-3.5 shrink-0" />
                <span>{L('Appeler', 'Позвонить', 'Զանգահարել', 'დარეკვა')}</span>
              </a>
            ) : (
              <button
                type="button"
                disabled
                data-testid="client-detail-call-btn"
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--surface-muted)] text-[var(--muted-foreground)] border border-[var(--border)] opacity-50 cursor-not-allowed whitespace-nowrap"
              >
                <Phone className="w-3.5 h-3.5 shrink-0" />
                <span>{L('Appeler', 'Позвонить', 'Զանգահարել', 'დარეკვა')}</span>
              </button>
            )}

            {googleMapsUrl ? (
              <a
                href={googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="client-detail-route-btn"
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] hover:border-[var(--primary)]/50 transition whitespace-nowrap"
              >
                <Navigation className="w-3.5 h-3.5 shrink-0 text-[var(--primary)]" />
                <span>{L('Itinéraire', 'Маршрут', 'Երթուղի', 'მარშრუტი')}</span>
              </a>
            ) : (
              <button
                type="button"
                disabled
                data-testid="client-detail-route-btn"
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--muted-foreground)] border border-[var(--border)] opacity-50 cursor-not-allowed whitespace-nowrap"
              >
                <Navigation className="w-3.5 h-3.5 shrink-0" />
                <span>{L('Itinéraire', 'Маршрут', 'Երթուղի', 'მარშრუტი')}</span>
              </button>
            )}
          </div>

          {/* Desktop Action Buttons (>= 768px unchanged) */}
          <div className="hidden md:flex md:items-center lg:justify-end gap-2 w-auto shrink-0">
            <button
              type="button"
              data-testid="client-detail-edit-btn"
              onClick={() => onEditClient(client)}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm hover:opacity-95 transition cursor-pointer whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5 shrink-0" />
              <span>{L('Modifier', 'Редактировать', 'Խմբագրել', 'რედაქტირება')}</span>
            </button>

            {confirmDelete ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="client-detail-confirm-delete-btn"
                  disabled={isDeleting}
                  onClick={() => void handleConfirmDelete()}
                  className="inline-flex items-center justify-center h-9 px-3 rounded-[var(--ag-button-radius)] text-xs font-bold bg-red-600 text-white hover:bg-red-500 transition cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  {L('Confirmer', 'Удалить', 'Հաստատել', 'წაშლა')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="inline-flex items-center justify-center h-9 px-2.5 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] cursor-pointer whitespace-nowrap"
                >
                  {t('cancelBtn')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="client-detail-delete-btn"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--ag-expense-color)]/10 text-[var(--ag-expense-color)] border border-[var(--ag-expense-color)]/30 hover:bg-[var(--ag-expense-color)]/20 transition cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>{L('Supprimer', 'Удалить', 'Ջնջել', 'წაშლა')}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Summary KPIs */}
      <section
        data-testid="client-detail-kpis"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <div className="p-3.5 rounded-[var(--ag-card-radius)] bg-[var(--card)] border border-[var(--border)]">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            {L('Véhicules achetés', 'Куплено авто', 'Գնված մեքենաներ', 'შეძენილი ავტოები')}
          </div>
          <div
            data-testid="client-kpi-vehicles"
            className="mt-1 text-lg sm:text-xl font-black text-[var(--foreground)] tabular-nums"
          >
            {purchases.count}
          </div>
        </div>

        <div className="p-3.5 rounded-[var(--ag-card-radius)] bg-[var(--card)] border border-[var(--border)]">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            {L('Volume d’achats', 'Сумма покупок', 'Գնումների գումար', 'შესყიდვების ჯამი')}
          </div>
          <div
            data-testid="client-kpi-spent"
            className="mt-1 text-lg sm:text-xl font-black text-[var(--ag-profit-color)] tabular-nums"
          >
            {formatEuro(purchases.totalSpent)}
          </div>
        </div>

        <div className="p-3.5 rounded-[var(--ag-card-radius)] bg-[var(--card)] border border-[var(--border)]">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            {L('Dernier achat', 'Последняя сделка', 'Վերջին գործարք', 'ბოლო გარიგება')}
          </div>
          <div className="mt-1 text-base sm:text-lg font-extrabold text-[var(--foreground)] tabular-nums">
            {purchases.lastSaleDate ? formatDate(purchases.lastSaleDate.slice(0, 10)) : '—'}
          </div>
        </div>

        <div className="p-3.5 rounded-[var(--ag-card-radius)] bg-[var(--card)] border border-[var(--border)]">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            {L('Devis & Factures', 'Счета и деви', 'Հաշիվներ', 'ინვოისები')}
          </div>
          <div className="mt-1 text-lg sm:text-xl font-black text-[var(--foreground)] tabular-nums">
            {clientBillingDocs.length}
          </div>
        </div>
      </section>

      {/* Details Grid */}
      <section
        data-testid="client-detail-info"
        className="grid grid-cols-1 lg:grid-cols-2 gap-4"
      >
        {/* Contacts, Address & Notes */}
        <div
          data-testid="client-detail-contacts"
          className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border)]">
            <h2 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
              {client.type === 'company' ? (
                <Building2 className="w-4 h-4 text-[var(--primary)] shrink-0" />
              ) : (
                <Phone className="w-4 h-4 text-[var(--primary)] shrink-0" />
              )}
              <span>
                {L(
                  'Coordonnées & Adresse',
                  'Контакты, адрес и заметки',
                  'Կոնտակտներ և հասցե',
                  'კონტაქტები და მისამართი'
                )}
              </span>
            </h2>
            <button
              type="button"
              onClick={() => onEditClient(client)}
              className="text-xs font-semibold text-[var(--primary)] hover:underline cursor-pointer shrink-0"
            >
              {L('Modifier', 'Изменить', 'Փոփոխել', 'შეცვლა')}
            </button>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 text-xs">
            <div>
              <dt className="text-[11px] text-[var(--muted-foreground)]">
                {L('Type de client', 'Тип клиента', 'Հաճախորդի տիպ', 'კლიენტის ტიპი')}
              </dt>
              <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
                {getClientTypeLabel(client.type, lang)}
              </dd>
            </div>

            {client.type === 'company' ? (
              <div>
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {L('Raison sociale', 'Название компании', 'Կազմակերպության անվանում', 'კომპანიის დასახელება')}
                </dt>
                <dd className="mt-0.5 font-semibold text-[var(--foreground)] break-words">
                  {client.companyName || client.name || '—'}
                </dd>
              </div>
            ) : (
              <div>
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {L('Nom complet', 'ФИО', 'Անուն Ազգանուն', 'სრული სახელი')}
                </dt>
                <dd className="mt-0.5 font-semibold text-[var(--foreground)] break-words">
                  {fullIndividualName || client.name || '—'}
                </dd>
              </div>
            )}

            <div>
              <dt className="text-[11px] text-[var(--muted-foreground)]">{t('phone')}</dt>
              <dd className="mt-0.5 font-semibold text-[var(--foreground)] tabular-nums">
                {client.phone ? (
                  <a
                    href={`tel:${client.phone}`}
                    className="inline-flex items-center gap-1.5 hover:text-[var(--primary)] break-all"
                  >
                    <Phone className="w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0" />
                    <span>{client.phone}</span>
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0" />
                    <span>—</span>
                  </span>
                )}
              </dd>
            </div>

            <div>
              <dt className="text-[11px] text-[var(--muted-foreground)]">{t('email')}</dt>
              <dd className="mt-0.5 font-semibold text-[var(--foreground)] min-w-0">
                {client.email ? (
                  <a
                    href={`mailto:${client.email}`}
                    className="inline-flex items-start gap-1.5 hover:text-[var(--primary)] break-all"
                  >
                    <Mail className="w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0 mt-0.5" />
                    <span>{client.email}</span>
                  </a>
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0" />
                    <span>—</span>
                  </span>
                )}
              </dd>
            </div>

            {client.type === 'company' && (
              <>
                <div>
                  <dt className="text-[11px] text-[var(--muted-foreground)]">SIRET</dt>
                  <dd className="mt-0.5 font-semibold font-mono text-[var(--foreground)] tabular-nums break-all">
                    {client.siret || '—'}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] text-[var(--muted-foreground)]">
                    {L('N° TVA', 'Номер НДС (TVA)', 'ԱԱՀ (TVA)', 'დღგ (TVA)')}
                  </dt>
                  <dd className="mt-0.5 font-semibold font-mono text-[var(--foreground)] tabular-nums break-all">
                    {client.vatNumber || '—'}
                  </dd>
                </div>
              </>
            )}

            <div className="sm:col-span-2">
              <dt className="text-[11px] text-[var(--muted-foreground)]">
                {L('Adresse complète', 'Адрес', 'Հասցե', 'მისამართი')}
              </dt>
              <dd className="mt-0.5 font-semibold text-[var(--foreground)] flex items-start gap-1.5 break-words">
                <MapPin className="w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0 mt-0.5" />
                <span>{fullAddress || '—'}</span>
              </dd>
            </div>

            <div className="sm:col-span-2 pt-2 border-t border-[var(--border)]">
              <dt className="text-[11px] text-[var(--muted-foreground)] flex items-center gap-1">
                <StickyNote className="w-3 h-3 shrink-0" />
                <span>{L('Notes', 'Заметки', 'Նշումներ', 'შენიშვნები')}</span>
              </dt>
              <dd className="mt-1 text-[var(--secondary-foreground)] whitespace-pre-wrap break-words leading-relaxed">
                {client.notes || '—'}
              </dd>
            </div>
          </dl>
        </div>

        {/* Identity / Representative & Legal Readiness Block */}
        <div
          data-testid="client-detail-identity"
          className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border)]">
            <h2 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
              <IdCard className="w-4 h-4 text-[var(--primary)] shrink-0" />
              <span>
                {client.type === 'company'
                  ? L(
                      'Représentant & Identification légale',
                      'Представитель и реквизиты компании',
                      'Ներկայացուցիչ և կազմակերպության տվյալներ',
                      'წარმომადგენელი და იურიდიული რეკვიზიტები'
                    )
                  : L(
                      'Identité & Pièce justificative (Cerfa / Livre de police)',
                      'Личные данные и документ (Cerfa / Livre de police)',
                      'Անձնական տվյալներ և փաստաթուղթ',
                      'პირადი მონაცემები და დოკუმენტი'
                    )}
              </span>
            </h2>
            <button
              type="button"
              onClick={() => onEditClient(client)}
              className="text-xs font-semibold text-[var(--primary)] hover:underline cursor-pointer shrink-0"
            >
              {hasIdentity
                ? L('Modifier', 'Изменить', 'Փոփոխել', 'შეცვლა')
                : L('+ Renseigner', '+ Заполнить', '+ Լրացնել', '+ შევსება')}
            </button>
          </div>

          {client.type === 'individual' ? (
            hasIdentity ? (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 text-xs">
                <div>
                  <dt className="text-[11px] text-[var(--muted-foreground)]">
                    {L('Civilité', 'Обращение', 'Դիմելաձև', 'მიმართვა')}
                  </dt>
                  <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
                    {getSupplierCivilityLabel(client.civility, lang) || '—'}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] text-[var(--muted-foreground)]">
                    {L('Nom / Prénom', 'Фамилия и имя', 'Ազգանուն / Անուն', 'გვარი და სახელი')}
                  </dt>
                  <dd className="mt-0.5 font-semibold text-[var(--foreground)] break-words">
                    {[client.lastName, client.firstName].filter(Boolean).join(' ') || client.name || '—'}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] text-[var(--muted-foreground)]">
                    {L('Date de naissance', 'Дата рождения', 'Ծննդյան ամսաթիվ', 'დაბადების თარიღი')}
                  </dt>
                  <dd className="mt-0.5 font-semibold text-[var(--foreground)] tabular-nums">
                    {client.birthDate ? formatDate(client.birthDate.slice(0, 10)) : '—'}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] text-[var(--muted-foreground)]">
                    {L('Lieu de naissance', 'Место рождения', 'Ծննդավայր', 'დაბადების ადგილი')}
                  </dt>
                  <dd className="mt-0.5 font-semibold text-[var(--foreground)] break-words">
                    {client.birthPlace || '—'}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] text-[var(--muted-foreground)]">
                    {L('Type de pièce', 'Вид документа', 'Փաստաթղթի տեսակ', 'დოკუმენტის ტიპი')}
                  </dt>
                  <dd className="mt-0.5 font-semibold text-[var(--foreground)] break-words">
                    {client.identityDocType
                      ? getIdentityDocTypeLabel(client.identityDocType, lang)
                      : '—'}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] text-[var(--muted-foreground)]">
                    {L('N° du document', 'Номер документа', 'Փաստաթղթի համար', 'დოკუმენტის ნომერი')}
                  </dt>
                  <dd className="mt-0.5 font-semibold font-mono text-[var(--foreground)] tabular-nums break-all">
                    {client.identityDocNumber || '—'}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] text-[var(--muted-foreground)]">
                    {L('Date de délivrance', 'Дата выдачи', 'Տրման ամսաթիվ', 'გაცემის თარიღი')}
                  </dt>
                  <dd className="mt-0.5 font-semibold text-[var(--foreground)] tabular-nums">
                    {client.identityDocIssueDate
                      ? formatDate(client.identityDocIssueDate.slice(0, 10))
                      : '—'}
                  </dd>
                </div>

                <div>
                  <dt className="text-[11px] text-[var(--muted-foreground)]">
                    {L('Délivré par', 'Кем выдан', 'Ում կողմից է տրվել', 'გამცემი ორგანო')}
                  </dt>
                  <dd className="mt-0.5 font-semibold text-[var(--foreground)] break-words">
                    {client.identityDocIssuer || '—'}
                  </dd>
                </div>
              </dl>
            ) : (
              <div className="py-5 text-center space-y-2">
                <p className="text-xs text-[var(--muted-foreground)] max-w-sm mx-auto">
                  {L(
                    'Aucune pièce d’identité ou date de naissance renseignée (utile pour Cerfa 15776*02 et Livre de police).',
                    'Паспортные данные и дата рождения пока не заполнены (используются в Cerfa 15776*02 и Livre de police).',
                    'Անձնական տվյալները դեռ լրացված չեն։',
                    'პირადი მონაცემები ჯერ შევსებული არ არის.'
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => onEditClient(client)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--primary)] border border-[var(--border)] hover:opacity-90 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>
                    {L(
                      'Ajouter ces informations',
                      'Заполнить реквизиты',
                      'Ավելացնել տվյալները',
                      'მონაცემების დამატება'
                    )}
                  </span>
                </button>
              </div>
            )
          ) : (
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 text-xs">
              <div>
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {L('Nom du représentant', 'Фамилия представителя', 'Ներկայացուցչի ազգանունը', 'წარმომადგენლის გვარი')}
                </dt>
                <dd className="mt-0.5 font-semibold text-[var(--foreground)] break-words">
                  {client.repLastName || '—'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {L('Prénom du représentant', 'Имя представителя', 'Ներկայացուցչի անունը', 'წარმომადგენლის სახელი')}
                </dt>
                <dd className="mt-0.5 font-semibold text-[var(--foreground)] break-words">
                  {client.repFirstName || '—'}
                </dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {L('Qualité / Fonction', 'Должность / роль', 'Պաշտոն', 'თანამდებობა')}
                </dt>
                <dd className="mt-0.5 font-semibold text-[var(--foreground)] break-words">
                  {client.repRole || client.contactPerson || '—'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {L('Numéro SIRET', 'Номер SIRET', 'SIRET համար', 'SIRET ნომერი')}
                </dt>
                <dd className="mt-0.5 font-semibold font-mono text-[var(--foreground)] tabular-nums break-all">
                  {client.siret || '—'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {L('N° TVA intracommunautaire', 'Номер TVA', 'TVA համար', 'TVA ნომერი')}
                </dt>
                <dd className="mt-0.5 font-semibold font-mono text-[var(--foreground)] tabular-nums break-all">
                  {client.vatNumber || '—'}
                </dd>
              </div>
            </dl>
          )}
        </div>
      </section>

      {/* Linked Vehicles */}
      <section
        data-testid="client-detail-vehicles"
        className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Car className="w-4 h-4 text-[var(--primary)] shrink-0" />
            <h2 className="text-sm font-bold text-[var(--foreground)]">
              {L(
                `Véhicules liés (${purchases.count})`,
                `Связанные автомобили (${purchases.count})`,
                `Կապված մեքենաներ (${purchases.count})`,
                `დაკავშირებული ავტომობილები (${purchases.count})`
              )}
            </h2>
          </div>
          {purchases.count > 0 && purchases.totalSpent > 0 && (
            <span className="text-xs font-bold text-[var(--ag-profit-color)] tabular-nums">
              {L('Total:', 'Итого:', 'Ընդամենը՝', 'სულ:')}{' '}
              {formatEuro(purchases.totalSpent)}
            </span>
          )}
        </div>

        {purchases.vehicles.length === 0 ? (
          <div className="p-6 text-center">
            <p className="text-xs text-[var(--muted-foreground)]">
              {L(
                'Aucun véhicule associé à ce client pour le moment.',
                'С этим клиентом пока не связаны автомобили.',
                'Այս հաճախորդին կապված մեքենաներ դեռ չկան։',
                'ამ კლიენტთან დაკავშირებული ავტომობილები ჯერ არ არის.'
              )}
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="block md:hidden divide-y divide-[var(--border)]">
              {purchases.vehicles.map((veh) => {
                const badge = resolveVehicleStatusBadge(veh.status, voStatuses, lang, (k) =>
                  t(k)
                );
                const salePrice = Number(veh.buyerInfo?.salePrice);
                const saleDate = veh.buyerInfo?.saleDate;
                return (
                  <button
                    key={veh.id}
                    type="button"
                    data-testid={`client-vehicle-row-${veh.id}`}
                    onClick={() => onSelectVehicle(veh)}
                    className="w-full text-left p-3.5 hover:bg-[var(--ag-table-row-hover)] transition flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="font-bold text-xs text-[var(--foreground)] break-words">
                        {veh.make} {veh.model} ({veh.year})
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--muted-foreground)] tabular-nums">
                        <span className="font-mono font-semibold text-[var(--secondary-foreground)]">
                          {veh.registrationNumber || '—'}
                        </span>
                        <span>·</span>
                        <span>{badge.label}</span>
                        {saleDate && (
                          <>
                            <span>·</span>
                            <span>{formatDate(saleDate.slice(0, 10))}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0 flex items-center gap-2">
                      <span className="text-xs font-extrabold text-[var(--foreground)] tabular-nums">
                        {Number.isFinite(salePrice) && salePrice > 0
                          ? formatEuro(salePrice)
                          : '—'}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 text-[var(--primary)]" />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr
                    style={{ backgroundColor: 'var(--ag-table-header-bg)' }}
                    className="border-b border-[var(--border)] text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]"
                  >
                    <th className="py-2.5 px-4">{t('thVehicle')}</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">Immat</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">{t('thStatus')}</th>
                    <th className="py-2.5 px-4 whitespace-nowrap">
                      {L('Date de cession', 'Дата продажи', 'Վաճառքի ամսաթիվ', 'გაყიდვის თარიღი')}
                    </th>
                    <th className="py-2.5 px-4 text-right whitespace-nowrap">
                      {L('Prix de vente', 'Цена продажи', 'Վաճառքի գին', 'გაყიდვის ფასი')}
                    </th>
                    <th className="py-2.5 px-4 text-right whitespace-nowrap">
                      {L('Fiche', 'Карточка', 'Քարտ', 'ბარათი')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] text-xs">
                  {purchases.vehicles.map((veh) => {
                    const badge = resolveVehicleStatusBadge(veh.status, voStatuses, lang, (k) =>
                      t(k)
                    );
                    const salePrice = Number(veh.buyerInfo?.salePrice);
                    const saleDate = veh.buyerInfo?.saleDate;
                    return (
                      <tr
                        key={veh.id}
                        data-testid={`client-vehicle-row-${veh.id}`}
                        className="hover:bg-[var(--ag-table-row-hover)] transition-colors"
                      >
                        <td className="py-2.5 px-4 font-bold text-[var(--foreground)]">
                          {veh.make} {veh.model}{' '}
                          <span className="font-normal text-[var(--muted-foreground)] tabular-nums">
                            ({veh.year})
                          </span>
                        </td>
                        <td className="py-2.5 px-4 font-mono font-semibold text-[var(--secondary-foreground)] tabular-nums whitespace-nowrap">
                          {veh.registrationNumber || '—'}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${badge.bg}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-[var(--muted-foreground)] tabular-nums whitespace-nowrap">
                          {saleDate ? formatDate(saleDate.slice(0, 10)) : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-extrabold text-[var(--foreground)] tabular-nums whitespace-nowrap">
                          {Number.isFinite(salePrice) && salePrice > 0
                            ? formatEuro(salePrice)
                            : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onSelectVehicle(veh)}
                            className="inline-flex items-center gap-1 font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                          >
                            <span>{L('Ouvrir', 'Открыть', 'Բացել', 'გახსნა')}</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Billing Documents (Devis / Factures) if any */}
      {clientBillingDocs.length > 0 && (
        <section
          data-testid="client-detail-billing"
          className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] overflow-hidden"
        >
          <div className="px-4 py-3 border-b border-[var(--border)] flex items-center gap-2">
            <Receipt className="w-4 h-4 text-[var(--primary)] shrink-0" />
            <h2 className="text-sm font-bold text-[var(--foreground)]">
              {L(
                `Devis & Factures (${clientBillingDocs.length})`,
                `Счета и деви (${clientBillingDocs.length})`,
                `Հաշիվներ (${clientBillingDocs.length})`,
                `ინვოისები (${clientBillingDocs.length})`
              )}
            </h2>
          </div>

          <div className="divide-y divide-[var(--border)]">
            {clientBillingDocs.map((doc) => {
              const docTypeLabel =
                doc.type === 'devis'
                  ? 'Devis'
                  : doc.type === 'odr'
                  ? 'Ordre de réparation'
                  : 'Facture';
              return (
                <div
                  key={doc.id}
                  className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 font-bold text-[var(--foreground)]">
                        <FileText className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                        <span>
                          {docTypeLabel} № {doc.docNumber}
                        </span>
                      </span>
                      {doc.issueDate && (
                        <span className="text-[11px] text-[var(--muted-foreground)] tabular-nums">
                          {formatDate(doc.issueDate.slice(0, 10))}
                        </span>
                      )}
                    </div>
                    {(doc.vehicleLabel || doc.vehiclePlate) && (
                      <div className="text-[11px] text-[var(--muted-foreground)] break-words">
                        {[doc.vehicleLabel, doc.vehiclePlate].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    {doc.paymentMethod && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[var(--muted-foreground)]">
                        <CreditCard className="w-3 h-3" />
                        <span>{getPaymentMethodLabel(doc.paymentMethod, lang)}</span>
                      </span>
                    )}
                    <span className="text-sm font-extrabold text-[var(--foreground)] tabular-nums">
                      {formatEuro(doc.totalTtc)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* History Timeline */}
      <section
        data-testid="client-detail-history"
        className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-[var(--border)] flex items-center gap-2">
          <History className="w-4 h-4 text-[var(--primary)] shrink-0" />
          <h2 className="text-sm font-bold text-[var(--foreground)]">
            {L(
              'Historique du client',
              'История клиента',
              'Հաճախորդի պատմություն',
              'კლიენტის ისტორია'
            )}
          </h2>
        </div>

        {timelineEvents.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--muted-foreground)]">
            {L(
              'Aucun événement enregistré.',
              'Записей в истории пока нет.',
              'Պատմության մեջ գրառումներ չկան։',
              'ისტორიაში ჩანაწერები ჯერ არ არის.'
            )}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {timelineEvents.map((ev) => (
              <div
                key={ev.id}
                className="p-3.5 sm:px-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-semibold text-[var(--foreground)] break-words">
                    {ev.title}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--muted-foreground)] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3 h-3 shrink-0" />
                      <span>{ev.dateLabel}</span>
                    </span>
                    {ev.subtitle && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="break-words">{ev.subtitle}</span>
                      </>
                    )}
                  </div>
                </div>

                {(typeof ev.amount === 'number' || ev.vehicle) && (
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    {typeof ev.amount === 'number' && (
                      <span className="font-extrabold text-[var(--foreground)] tabular-nums">
                        {formatEuro(ev.amount)}
                      </span>
                    )}
                    {ev.vehicle && (
                      <button
                        type="button"
                        onClick={() => onSelectVehicle(ev.vehicle!)}
                        className="inline-flex items-center gap-1 font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                      >
                        <span>{L('Ouvrir', 'Открыть', 'Բացել', 'გახსნა')}</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
