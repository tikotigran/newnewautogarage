import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Car,
  Edit3,
  ExternalLink,
  IdCard,
  LayoutGrid,
  List,
  Mail,
  MapPin,
  Phone,
  Plus,
  Search,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import { BillingDocument, Client, ClientType, Vehicle } from '../types/garage';
import { deleteClient } from '../services/garageService';
import {
  filterClients,
  formatClientDisplayName,
  formatClientFullAddress,
  getClientInitials,
  getClientPurchasedVehicles,
  getClientTypeBadgeShort,
} from '../utils/clients';
import { getIdentityDocTypeLabel } from '../utils/suppliers';
import { getNoAutofillProps } from '../utils/formAutofillUtils';
import { formatDate, formatEuro } from '../utils/finance';
import { pickLocalized } from '../utils/i18nUtils';
import { useI18n } from '../i18n/I18nContext';
import { ClientFormPage } from './ClientFormPage';
import { ClientDetailPage } from './ClientDetailPage';

interface ClientsViewProps {
  clients: Client[];
  vehicles: Vehicle[];
  billingDocuments?: BillingDocument[];
  userId: string;
  activeGarageId: string | null;
  onSelectVehicle: (vehicle: Vehicle) => void;
  requestedCreateNonce?: number | null;
  onConsumeCreateRequest?: () => void;
  resetToListNonce?: number | null;
  pendingSaleReturnLabel?: string;
  onClientCreatedForSale?: (client: Client) => void;
  onCancelCreateForSale?: () => void;
  onValidationToast?: (message: string) => void;
}

type ClientViewMode = 'list' | 'grid';

export const ClientsView: React.FC<ClientsViewProps> = ({
  clients,
  vehicles,
  billingDocuments = [],
  userId,
  activeGarageId,
  onSelectVehicle,
  requestedCreateNonce,
  onConsumeCreateRequest,
  resetToListNonce,
  pendingSaleReturnLabel,
  onClientCreatedForSale,
  onCancelCreateForSale,
  onValidationToast,
}) => {
  const { lang, t } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | ClientType>('all');
  const [viewMode, setViewMode] = useState<ClientViewMode>('list');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [openedClientId, setOpenedClientId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openedClient = useMemo(
    () => (openedClientId ? clients.find((c) => c.id === openedClientId) || null : null),
    [clients, openedClientId]
  );

  useEffect(() => {
    if (requestedCreateNonce) {
      setOpenedClientId(null);
      setEditingClient(null);
      setIsFormOpen(true);
      onConsumeCreateRequest?.();
    }
  }, [requestedCreateNonce, onConsumeCreateRequest]);

  useEffect(() => {
    if (resetToListNonce) {
      setConfirmDeleteId(null);
      setOpenedClientId(null);
      setEditingClient(null);
      setIsFormOpen(false);
    }
  }, [resetToListNonce]);

  const enrichedClients = useMemo(() => {
    const filtered = filterClients(clients, { searchQuery, typeFilter });
    return filtered.map((client) => ({
      client,
      displayName: formatClientDisplayName(client, true),
      fullAddress: formatClientFullAddress(client),
      purchases: getClientPurchasedVehicles(client, vehicles),
    }));
  }, [clients, vehicles, searchQuery, typeFilter]);

  const stats = useMemo(() => {
    let individuals = 0;
    let companies = 0;
    let totalBoughtVehicles = 0;
    for (const c of clients) {
      if (c.type === 'company') companies += 1;
      else individuals += 1;
      totalBoughtVehicles += getClientPurchasedVehicles(c, vehicles).count;
    }
    return {
      total: clients.length,
      individuals,
      companies,
      totalBoughtVehicles,
    };
  }, [clients, vehicles]);

  const openNewForm = () => {
    setOpenedClientId(null);
    setEditingClient(null);
    setIsFormOpen(true);
  };

  const openClientDetail = (client: Client) => {
    setConfirmDeleteId(null);
    setOpenedClientId(client.id);
  };

  const openEditForm = (client: Client) => {
    setConfirmDeleteId(null);
    setEditingClient(client);
    setIsFormOpen(true);
  };

  const handleFormCancel = () => {
    setIsFormOpen(false);
    setEditingClient(null);
    if (pendingSaleReturnLabel && onCancelCreateForSale) {
      onCancelCreateForSale();
    }
  };

  const handleFormSaved = (savedClient: Client, isEdit: boolean) => {
    setIsFormOpen(false);
    setEditingClient(null);
    if (!isEdit && pendingSaleReturnLabel && onClientCreatedForSale) {
      onClientCreatedForSale(savedClient);
    }
  };

  const handleDelete = async (clientId: string) => {
    await deleteClient(clientId);
    setConfirmDeleteId(null);
    if (openedClientId === clientId) {
      setOpenedClientId(null);
    }
  };

  if (isFormOpen) {
    return (
      <ClientFormPage
        editingClient={editingClient}
        userId={userId}
        activeGarageId={activeGarageId}
        existingClients={clients}
        returnTargetLabel={
          pendingSaleReturnLabel ||
          (openedClient
            ? L(
                `Retour à ${formatClientDisplayName(openedClient)}`,
                `Назад к карточке (${formatClientDisplayName(openedClient)})`,
                `Վերադառնալ (${formatClientDisplayName(openedClient)})`,
                `დაბრუნება (${formatClientDisplayName(openedClient)})`
              )
            : undefined)
        }
        onCancel={handleFormCancel}
        onOpenExistingClient={(existing) => {
          setEditingClient(existing);
          setIsFormOpen(true);
        }}
        onGoToExistingClientInList={(existing) => {
          setIsFormOpen(false);
          setEditingClient(null);
          setOpenedClientId(null);
          setTypeFilter('all');
          setSearchQuery(existing.siret || existing.companyName || existing.name || '');
        }}
        onValidationToast={onValidationToast}
        onSaved={handleFormSaved}
      />
    );
  }

  if (openedClient) {
    return (
      <ClientDetailPage
        client={openedClient}
        vehicles={vehicles}
        billingDocuments={billingDocuments}
        activeGarageId={activeGarageId}
        onBack={() => setOpenedClientId(null)}
        onEditClient={openEditForm}
        onDeleteClient={handleDelete}
        onSelectVehicle={onSelectVehicle}
      />
    );
  }

  return (
    <div data-testid="clients-view" className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/12 border border-[var(--primary)]/25 text-[var(--primary)] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--foreground)] tracking-tight">
              {L('Clients (Acquéreurs)', 'Клиенты (Покупатели)', 'Հաճախորդներ (Գնորդներ)', 'კლიენტები (მყიდველები)')}
            </h1>
            <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
              {L(
                'Répertoire des particuliers et professionnels, historique d’achats et données Cerfa / Livre de police',
                'База частных и корпоративных покупателей, история сделок и реквизиты для Cerfa и Livre de police',
                'Հաճախորդների բազա, գնումների պատմություն և Cerfa / Livre de police տվյալներ',
                'კლიენტების ბაზა, შესყიდვების ისტორია და Cerfa / Livre de police მონაცემები'
              )}
            </p>
          </div>
        </div>

        <button
          type="button"
          data-testid="new-client-btn"
          onClick={openNewForm}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-95 shadow-sm transition cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>{L('Nouveau client', 'Новый клиент', 'Նոր հաճախորդ', 'ახალი კლიენტი')}</span>
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            {L('Total clients', 'Всего клиентов', 'Ընդամենը հաճախորդներ', 'სულ კლიენტები')}
          </div>
          <div className="mt-1 text-xl font-black text-[var(--foreground)] tabular-nums">
            {stats.total}
          </div>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            {L('Particuliers', 'Частные лица', 'Անհատներ', 'ფიზიკური პირები')}
          </div>
          <div className="mt-1 text-xl font-black text-[var(--foreground)] tabular-nums">
            {stats.individuals}
          </div>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            {L('Entreprises (Pro)', 'Компании (Pro)', 'Կազմակերպություններ', 'კომპანიები (Pro)')}
          </div>
          <div className="mt-1 text-xl font-black text-[var(--foreground)] tabular-nums">
            {stats.companies}
          </div>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
            {L('Véhicules cédés', 'Куплено авто', 'Վաճառված մեքենաներ', 'გაყიდული ავტოები')}
          </div>
          <div className="mt-1 text-xl font-black text-[var(--foreground)] tabular-nums">
            {stats.totalBoughtVehicles}
          </div>
        </div>
      </div>

      {/* Filters & View Switcher Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          {/* Search Input */}
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-3.5 h-3.5 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              data-testid="clients-search-input"
              {...getNoAutofillProps('clients-search', 'standard')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={L(
                'Rechercher par nom, société, SIRET, téléphone, ville...',
                'Поиск по имени, компании, SIRET, телефону, email, городу...',
                'Որոնում՝ անուն, ընկերություն, SIRET, հեռախոս, քաղաք...',
                'ძიება: სახელი, კომპანია, SIRET, ტელეფონი, ქალაქი...'
              )}
              className="w-full pl-8 pr-3 py-2 rounded-[var(--ag-button-radius)] bg-[var(--card)] border border-[var(--border)] text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
            />
          </div>

          {/* Type Filter */}
          <div
            role="group"
            aria-label={L('Filtrer par type', 'Фильтр по типу', 'Ֆիլտրել ըստ տեսակի', 'ტიპის ფილტრი')}
            className="inline-flex items-center gap-1 bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-button-radius)] p-1"
          >
            {(
              [
                { id: 'all', label: L('Tous', 'Все', 'Բոլորը', 'ყველა') },
                {
                  id: 'individual',
                  label: L('Particuliers', 'Частные лица', 'Անհատներ', 'ფიზიკური პირები'),
                },
                {
                  id: 'company',
                  label: L('Entreprises', 'Компании', 'Կազմակերպություններ', 'კომპანიები'),
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`clients-filter-${opt.id}`}
                onClick={() => setTypeFilter(opt.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                  typeFilter === opt.id
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                    : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* View Mode Switcher: List (default) / Cards */}
        <div
          role="group"
          aria-label={L('Mode d’affichage', 'Режим отображения', 'Ցուցադրման ռեժիմ', 'ჩვენების რეჟიმი')}
          className="inline-flex items-center gap-1 bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-button-radius)] p-1 self-start lg:self-auto shrink-0"
        >
          <button
            type="button"
            data-testid="clients-view-list-btn"
            aria-pressed={viewMode === 'list'}
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              viewMode === 'list'
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            <span>{L('Liste', 'Список', 'Ցուցակ', 'სია')}</span>
          </button>
          <button
            type="button"
            data-testid="clients-view-grid-btn"
            aria-pressed={viewMode === 'grid'}
            onClick={() => setViewMode('grid')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              viewMode === 'grid'
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>{L('Cartes', 'Карточки', 'Քարտեր', 'ბარათები')}</span>
          </button>
        </div>
      </div>

      {/* Empty State */}
      {enrichedClients.length === 0 ? (
        <div
          data-testid="clients-empty-state"
          className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-8 text-center space-y-3"
        >
          <div className="w-12 h-12 rounded-2xl bg-[var(--primary)]/10 text-[var(--primary)] flex items-center justify-center mx-auto">
            <Users className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-[var(--foreground)]">
              {clients.length === 0
                ? L(
                    'Aucun client enregistré',
                    'Список клиентов пока пуст',
                    'Հաճախորդների ցուցակը դատարկ է',
                    'კლიენტების სია ცარიელია'
                  )
                : L(
                    'Aucun client ne correspond à votre recherche',
                    'По вашему запросу клиенты не найдены',
                    'Որոնման արդյունքներ չկան',
                    'ძიებით კლიენტები ვერ მოიძებნა'
                  )}
            </h3>
            <p className="text-xs text-[var(--muted-foreground)] max-w-md mx-auto">
              {L(
                'Ajoutez vos acheteurs particuliers ou professionnels ici, ou enregistrez-les automatiquement lors de la vente d’un véhicule.',
                'Добавляйте частных и корпоративных покупателей здесь или сохраняйте их автоматически при оформлении продажи автомобиля.',
                'Ավելացրեք հաճախորդներ այստեղ կամ պահպանեք ավտոմեքենայի վաճառքի ժամանակ։',
                'დაამატეთ კლიენტები აქ ან შეინახეთ ავტომობილის გაყიდვისას.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-95 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{L('Ajouter un client', 'Добавить клиента', 'Ավելացնել հաճախորդ', 'კლიენტის დამატება')}</span>
          </button>
        </div>
      ) : viewMode === 'list' ? (
        <>
          {/* Desktop Table View (Default) */}
          <div
            data-testid="clients-list-table"
            className="hidden md:block bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] overflow-hidden shadow-sm"
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[var(--ag-table-header-bg)] border-b border-[var(--border)] text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                    <th className="py-3 px-4">{L('Client / Société', 'Клиент / Компания', 'Հաճախորդ', 'კლიენტი')}</th>
                    <th className="py-3 px-3">{L('Type', 'Тип', 'Տիպ', 'ტიპი')}</th>
                    <th className="py-3 px-3">{L('Téléphone & Email', 'Контакты', 'Կոնտակտներ', 'კონტაქტები')}</th>
                    <th className="py-3 px-3">{L('Ville', 'Город', 'Քաղաք', 'ქალაქი')}</th>
                    <th className="py-3 px-3">{L('Achats / Véhicules', 'Купленные авто', 'Գնված մեքենաներ', 'შეძენილი ავტოები')}</th>
                    <th className="py-3 px-4 text-right">{L('Actions', 'Действия', 'Գործողություններ', 'მოქმედებები')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] text-xs">
                  {enrichedClients.map(({ client, displayName, purchases }) => {
                    const isConfirmingDelete = confirmDeleteId === client.id;
                    return (
                      <tr
                        key={client.id}
                        data-testid={`client-row-${client.id}`}
                        onClick={() => openClientDetail(client)}
                        className="hover:bg-[var(--ag-table-row-hover)] transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4 align-top">
                          <div className="flex items-start gap-2.5">
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center text-[11px] font-extrabold shrink-0 ${
                                client.type === 'company'
                                  ? 'bg-[var(--primary)]/15 text-[var(--primary)] border border-[var(--primary)]/30'
                                  : 'bg-[var(--ag-info-color)]/15 text-[var(--ag-info-color)] border border-[var(--ag-info-color)]/30'
                              }`}
                            >
                              {getClientInitials(client)}
                            </div>
                            <div className="min-w-0">
                              <button
                                type="button"
                                data-testid={`client-open-btn-${client.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openClientDetail(client);
                                }}
                                className="font-bold text-[var(--foreground)] hover:text-[var(--primary)] text-left transition cursor-pointer truncate block max-w-[240px]"
                              >
                                {displayName}
                              </button>
                              {client.type === 'individual' && (client.birthDate || client.identityDocNumber) && (
                                <div className="text-[11px] text-[var(--muted-foreground)] mt-0.5 tabular-nums">
                                  {[
                                    client.birthDate ? formatDate(client.birthDate) : '',
                                    client.identityDocNumber ? `ID: ${client.identityDocNumber}` : '',
                                  ]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </div>
                              )}
                              {client.type === 'company' && client.contactPerson && (
                                <div className="text-[11px] text-[var(--muted-foreground)] mt-0.5">
                                  {client.contactPerson}
                                  {client.repRole ? ` (${client.repRole})` : ''}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3 align-top whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                              client.type === 'company'
                                ? 'bg-[var(--primary)]/12 text-[var(--primary)] border-[var(--primary)]/30'
                                : 'bg-[var(--ag-info-color)]/10 text-[var(--ag-info-color)] border-[var(--ag-info-color)]/25'
                            }`}
                          >
                            {client.type === 'company' ? (
                              <Building2 className="w-3 h-3" />
                            ) : (
                              <User className="w-3 h-3" />
                            )}
                            <span>{getClientTypeBadgeShort(client.type, lang)}</span>
                          </span>
                          {client.type === 'company' && client.siret && (
                            <div className="text-[11px] font-mono text-[var(--muted-foreground)] mt-1 tabular-nums">
                              {client.siret}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 align-top space-y-0.5">
                          {client.phone && (
                            <div className="flex items-center gap-1.5 text-[var(--foreground)] tabular-nums">
                              <Phone className="w-3 h-3 text-[var(--muted-foreground)] shrink-0" />
                              <span>{client.phone}</span>
                            </div>
                          )}
                          {client.email && (
                            <div className="flex items-center gap-1.5 text-[var(--muted-foreground)]">
                              <Mail className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[180px]">{client.email}</span>
                            </div>
                          )}
                          {!client.phone && !client.email && (
                            <span className="text-[var(--muted-foreground)]">—</span>
                          )}
                        </td>

                        <td className="py-3 px-3 align-top text-[var(--secondary-foreground)]">
                          {client.postalCode || client.city ? (
                            <div className="flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-[var(--muted-foreground)] shrink-0" />
                              <span>{[client.postalCode, client.city].filter(Boolean).join(' ')}</span>
                            </div>
                          ) : (
                            <span className="text-[var(--muted-foreground)]">—</span>
                          )}
                        </td>

                        <td className="py-3 px-3 align-top">
                          {purchases.count === 0 ? (
                            <span className="text-[var(--muted-foreground)]">0</span>
                          ) : (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5 font-bold text-[var(--ag-profit-color)] tabular-nums">
                                <Car className="w-3.5 h-3.5 shrink-0" />
                                <span>{purchases.count}</span>
                                {purchases.totalSpent > 0 && (
                                  <span className="text-[11px] font-normal text-[var(--muted-foreground)]">
                                    ({formatEuro(purchases.totalSpent)})
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {purchases.vehicles.slice(0, 2).map((v) => (
                                  <button
                                    key={v.id}
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectVehicle(v);
                                    }}
                                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--surface-muted)] hover:border-[var(--primary)] border border-[var(--border)] text-[10px] font-semibold text-[var(--foreground)] cursor-pointer"
                                  >
                                    <span>
                                      {v.make} {v.model}
                                    </span>
                                    <ExternalLink className="w-2.5 h-2.5 text-[var(--primary)]" />
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </td>

                        <td
                          className="py-3 px-4 text-right whitespace-nowrap align-top"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {isConfirmingDelete ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                data-testid={`client-confirm-delete-${client.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleDelete(client.id);
                                }}
                                className="px-2 py-1 rounded-md text-[11px] font-bold bg-red-600 text-white hover:bg-red-500 cursor-pointer"
                              >
                                {L('Suppr.', 'Удалить', 'Ջնջել', 'წაშლა')}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 rounded-md text-[11px] font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] cursor-pointer"
                              >
                                {t('cancelBtn')}
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                data-testid={`client-edit-btn-${client.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditForm(client);
                                }}
                                title={L('Modifier', 'Редактировать', 'Խմբագրել', 'რედაქტირება')}
                                className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                data-testid={`client-delete-btn-${client.id}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setConfirmDeleteId(client.id);
                                }}
                                title={t('deleteTooltip')}
                                className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Compact List View */}
          <div className="md:hidden space-y-2.5">
            {enrichedClients.map(({ client, displayName, purchases }) => {
              const isConfirmingDelete = confirmDeleteId === client.id;
              return (
                <div
                  key={client.id}
                  data-testid={`client-mobile-row-${client.id}`}
                  onClick={() => openClientDetail(client)}
                  className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5 space-y-2.5 cursor-pointer hover:border-[var(--primary)]/50 transition"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <button
                        type="button"
                        data-testid={`client-mobile-open-btn-${client.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openClientDetail(client);
                        }}
                        className="font-bold text-sm text-[var(--foreground)] hover:text-[var(--primary)] text-left break-words block cursor-pointer"
                      >
                        {displayName}
                      </button>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-bold border ${
                            client.type === 'company'
                              ? 'bg-[var(--primary)]/12 text-[var(--primary)] border-[var(--primary)]/30'
                              : 'bg-[var(--ag-info-color)]/10 text-[var(--ag-info-color)] border-[var(--ag-info-color)]/25'
                          }`}
                        >
                          {getClientTypeBadgeShort(client.type, lang)}
                        </span>
                        {(client.postalCode || client.city) && (
                          <span className="text-[var(--muted-foreground)]">
                            {[client.postalCode, client.city].filter(Boolean).join(' ')}
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[var(--ag-profit-color)] tabular-nums shrink-0">
                      {purchases.count} {L('auto', 'авто', 'մեքենա', 'ავტო')}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)] text-xs">
                    <div className="text-[var(--muted-foreground)] space-x-2 min-w-0 break-all">
                      {client.phone && <span className="tabular-nums">{client.phone}</span>}
                      {client.email && <span>{client.email}</span>}
                    </div>
                    <div onClick={(e) => e.stopPropagation()} className="shrink-0">
                      {isConfirmingDelete ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            data-testid={`client-mobile-confirm-delete-${client.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDelete(client.id);
                            }}
                            className="px-2 py-1 rounded text-[11px] font-bold bg-red-600 text-white hover:bg-red-500 cursor-pointer"
                          >
                            {L('Suppr.', 'Удалить', 'Ջնջել', 'წაშლა')}
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-1 rounded text-[11px] bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] cursor-pointer"
                          >
                            {t('cancelBtn')}
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            data-testid={`client-mobile-edit-btn-${client.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditForm(client);
                            }}
                            aria-label={L('Modifier', 'Редактировать', 'Խմբագրել', 'რედაქტირება')}
                            title={L('Modifier', 'Редактировать', 'Խմբագրել', 'რედაქტირება')}
                            className="p-1.5 rounded-lg bg-[var(--surface-muted)] text-[var(--foreground)] hover:opacity-90 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            data-testid={`client-mobile-delete-btn-${client.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(client.id);
                            }}
                            aria-label={t('deleteTooltip')}
                            title={t('deleteTooltip')}
                            className="p-1.5 rounded-lg bg-[var(--surface-muted)] text-[var(--ag-expense-color)] hover:opacity-90 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        /* Grid / Cards View */
        <div
          data-testid="clients-grid-view"
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          {enrichedClients.map(({ client, displayName, fullAddress, purchases }) => {
            const isConfirmingDelete = confirmDeleteId === client.id;
            return (
              <article
                key={client.id}
                data-testid={`client-card-${client.id}`}
                onClick={() => openClientDetail(client)}
                className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 flex flex-col justify-between gap-3 shadow-sm hover:border-[var(--primary)]/50 transition cursor-pointer"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center text-xs font-extrabold shrink-0 ${
                          client.type === 'company'
                            ? 'bg-[var(--primary)]/15 text-[var(--primary)] border border-[var(--primary)]/30'
                            : 'bg-[var(--ag-info-color)]/15 text-[var(--ag-info-color)] border border-[var(--ag-info-color)]/30'
                        }`}
                      >
                        {getClientInitials(client)}
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-bold text-sm text-[var(--foreground)] truncate">
                          <button
                            type="button"
                            data-testid={`client-card-open-btn-${client.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              openClientDetail(client);
                            }}
                            className="font-bold text-sm text-[var(--foreground)] hover:text-[var(--primary)] text-left transition cursor-pointer truncate block max-w-full"
                          >
                            {displayName}
                          </button>
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                              client.type === 'company'
                                ? 'bg-[var(--primary)]/12 text-[var(--primary)] border-[var(--primary)]/30'
                                : 'bg-[var(--ag-info-color)]/10 text-[var(--ag-info-color)] border-[var(--ag-info-color)]/25'
                            }`}
                          >
                            {getClientTypeBadgeShort(client.type, lang)}
                          </span>
                          {client.type === 'company' && client.siret && (
                            <span className="text-[11px] font-mono text-[var(--muted-foreground)] tabular-nums">
                              SIRET: {client.siret}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs text-[var(--secondary-foreground)]">
                    {client.phone && (
                      <div className="flex items-center gap-2 tabular-nums">
                        <Phone className="w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0" />
                        <span>{client.phone}</span>
                      </div>
                    )}
                    {client.email && (
                      <div className="flex items-center gap-2">
                        <Mail className="w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0" />
                        <span className="truncate">{client.email}</span>
                      </div>
                    )}
                    {fullAddress && (
                      <div className="flex items-start gap-2">
                        <MapPin className="w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0 mt-0.5" />
                        <span>{fullAddress}</span>
                      </div>
                    )}
                    {client.type === 'individual' && client.identityDocType && (
                      <div className="flex items-center gap-2 text-[11px] text-[var(--muted-foreground)]">
                        <IdCard className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {getIdentityDocTypeLabel(client.identityDocType, lang)}
                          {client.identityDocNumber ? ` · N° ${client.identityDocNumber}` : ''}
                        </span>
                      </div>
                    )}
                  </div>

                  {purchases.count > 0 && (
                    <div className="pt-2 border-t border-[var(--border)]/70 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-[var(--ag-profit-color)] inline-flex items-center gap-1">
                          <Car className="w-3.5 h-3.5" />
                          <span>
                            {purchases.count}{' '}
                            {L('véhicule(s) acheté(s)', 'купл. авто', 'գնված մեքենա', 'შეძენილი ავტო')}
                          </span>
                        </span>
                        {purchases.totalSpent > 0 && (
                          <span className="font-bold text-[var(--foreground)] tabular-nums">
                            {formatEuro(purchases.totalSpent)}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {purchases.vehicles.slice(0, 3).map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectVehicle(v);
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--surface-muted)] hover:border-[var(--primary)] border border-[var(--border)] text-[11px] font-semibold text-[var(--foreground)] cursor-pointer"
                          >
                            <span>
                              {v.make} {v.model}
                            </span>
                            <ExternalLink className="w-3 h-3 text-[var(--primary)]" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div
                  onClick={(e) => e.stopPropagation()}
                  className="pt-2.5 border-t border-[var(--border)] flex items-center justify-end gap-2"
                >
                  {isConfirmingDelete ? (
                    <>
                      <button
                        type="button"
                        data-testid={`client-card-confirm-delete-${client.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleDelete(client.id);
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-red-600 text-white hover:bg-red-500 cursor-pointer"
                      >
                        {L('Confirmer', 'Удалить', 'Հաստատել', 'წაშლა')}
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteId(null);
                        }}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] cursor-pointer"
                      >
                        {t('cancelBtn')}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        data-testid={`client-card-edit-btn-${client.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditForm(client);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] hover:opacity-90 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{L('Modifier', 'Изменить', 'Փոփոխել', 'შეცვლა')}</span>
                      </button>
                      <button
                        type="button"
                        data-testid={`client-card-delete-btn-${client.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteId(client.id);
                        }}
                        className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 transition cursor-pointer"
                        title={t('deleteTooltip')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
