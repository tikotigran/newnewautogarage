import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  Building2,
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileWarning,
  Info,
  Printer,
  Search,
  User,
  Car,
} from 'lucide-react';
import {
  AppUserProfileType,
  Client,
  GarageSettings,
  Purchase,
  Supplier,
  Vehicle,
} from '../types/garage';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import { formatDate, formatEuro } from '../utils/finance';
import {
  buildPoliceBookEntries,
  filterPoliceBookEntries,
  getPoliceBookAvailableYears,
  PoliceBookEntry,
  PoliceBookStatusFilter,
} from '../utils/policeBook';
import { generateLivreDePolicePDF } from '../utils/pdfGenerator';
import { SensitiveAmount } from './SensitiveAmount';
import { ThemedSelect } from './ThemedSelect';
import { PoliceBookSupplierPickerModal } from './PoliceBookSupplierPickerModal';

interface PoliceBookViewProps {
  vehicles: Vehicle[];
  suppliers: Supplier[];
  purchases: Purchase[];
  clients?: Client[];
  garageSettings: GarageSettings;
  profileType?: AppUserProfileType;
  hideSensitivePrices?: boolean;
  userId?: string;
  activeGarageId?: string | null;
  onOpenVehicle: (vehicle: Vehicle) => void;
  onOpenSupplier: (supplierId?: string) => void;
  onLinkSupplier?: (vehicle: Vehicle, supplier: Supplier) => Promise<void> | void;
  onOpenSaleModal?: (vehicle: Vehicle) => void;
}

export const PoliceBookView: React.FC<PoliceBookViewProps> = ({
  vehicles,
  suppliers,
  purchases,
  clients = [],
  garageSettings,
  profileType = 'micro_entrepreneur',
  hideSensitivePrices = false,
  userId = '',
  activeGarageId = null,
  onOpenVehicle,
  onOpenSupplier,
  onLinkSupplier,
  onOpenSaleModal,
}) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });

  const [statusFilter, setStatusFilter] = useState<PoliceBookStatusFilter>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showPrivateExcluded, setShowPrivateExcluded] = useState<boolean>(false);
  const [pickerVehicle, setPickerVehicle] = useState<Vehicle | null>(null);

  const policeBook = useMemo(
    () =>
      buildPoliceBookEntries({
        vehicles,
        suppliers,
        purchases,
        clients,
        profileType,
        lang,
      }),
    [vehicles, suppliers, purchases, clients, profileType, lang]
  );

  const availableYears = useMemo(
    () => getPoliceBookAvailableYears(policeBook.entries),
    [policeBook.entries]
  );

  const filteredEntries = useMemo(
    () =>
      filterPoliceBookEntries(policeBook.entries, {
        statusFilter,
        yearFilter,
        searchQuery,
      }),
    [policeBook.entries, statusFilter, yearFilter, searchQuery]
  );

  const statusFilterLabelFr = useMemo(() => {
    switch (statusFilter) {
      case 'incomplete':
        return 'Dossiers incomplets';
      case 'in_stock':
        return 'Véhicules en stock';
      case 'sold':
        return 'Véhicules vendus';
      default:
        return 'Toutes les inscriptions';
    }
  }, [statusFilter]);

  const handleExportPdf = (action: 'download' | 'print') => {
    generateLivreDePolicePDF({
      entries: filteredEntries,
      garageSettings,
      yearFilter,
      statusFilterLabelFr,
      action,
    });
  };

  const renderEntryCard = (entry: PoliceBookEntry, isExcludedPrivate = false) => {
    const orderDisplay =
      entry.orderNumber !== null
        ? `№ ${entry.orderNumber}`
        : L('Hors registre', 'Вне реестра', 'Գրանցամատյանից դուրս', 'რეესტრის გარეთ');

    return (
      <article
        key={entry.vehicle.id}
        data-testid={`police-book-entry-${entry.vehicle.id}`}
        className={`bg-[var(--card)] border rounded-[var(--ag-card-radius)] overflow-hidden shadow-sm transition ${
          isExcludedPrivate
            ? 'border-[var(--warning)]/40'
            : entry.isComplete
            ? 'border-[var(--border)]'
            : 'border-[var(--warning)]/45'
        }`}
      >
        {/* Top Row: N° d'ordre, Vehicle Identity, Legal Status */}
        <div className="px-4 sm:px-5 py-3.5 bg-[var(--background)]/65 border-b border-[var(--border)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <span
              className={`px-2.5 py-1 rounded-lg text-xs font-extrabold font-mono tabular-nums border shrink-0 ${
                isExcludedPrivate
                  ? 'bg-[var(--warning)]/10 border-[var(--warning)]/35 text-[var(--warning)]'
                  : 'bg-[var(--primary)]/12 border-[var(--primary)]/35 text-[var(--primary)]'
              }`}
            >
              {orderDisplay}
            </span>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <h3 className="text-sm sm:text-base font-bold text-[var(--foreground)] truncate">
                  {entry.vehicleDesignation || '—'}
                </h3>
                {entry.registrationNumber && (
                  <span className="font-mono text-xs font-bold text-[var(--ag-info-color)] uppercase">
                    {entry.registrationNumber}
                  </span>
                )}
                <span className="text-xs text-[var(--muted-foreground)] font-mono">
                  VIN: {entry.vin || '—'}
                </span>
              </div>
              <div className="text-[11px] text-[var(--muted-foreground)] tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                <span>
                  {L('1re MEC', '1-я рег.', '1-ին գրանցում', '1-ლი რეგ.')}:{' '}
                  {entry.firstRegistrationDate ? formatDate(entry.firstRegistrationDate) : '—'}
                </span>
                <span>·</span>
                <span>{entry.mileage.toLocaleString('fr-FR')} km</span>
                <span>·</span>
                <span>{entry.operationLabel}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isExcludedPrivate ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--warning)]/12 border border-[var(--warning)]/35 text-xs font-bold text-[var(--warning)]">
                <Info className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {L(
                    'Achat personnel (Particulier)',
                    'Личная покупка · Без N° d’ordre',
                    'Անձնական գնում · Առանց №',
                    'პირადი შესყიდვა · №-ის გარეშე'
                  )}
                </span>
              </span>
            ) : entry.isComplete ? (
              <span
                data-testid={`police-status-complete-${entry.vehicle.id}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--success)]/12 border border-[var(--success)]/35 text-xs font-bold text-[var(--success)]"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {L(
                    'Conforme (Complet)',
                    'Заполнено (Conforme)',
                    'Լրացված է (Conforme)',
                    'შევსებულია (Conforme)'
                  )}
                </span>
              </span>
            ) : (
              <span
                data-testid={`police-status-incomplete-${entry.vehicle.id}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--warning)]/15 border border-[var(--warning)]/40 text-xs font-bold text-[var(--warning)]"
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {L(
                    `Données incomplètes (${entry.missingFields.length})`,
                    `Неполные данные (${entry.missingFields.length})`,
                    `Անավարտ տվյալներ (${entry.missingFields.length})`,
                    `არასრული მონაცემები (${entry.missingFields.length})`
                  )}
                </span>
              </span>
            )}

            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-semibold tabular-nums ${
                entry.isSold
                  ? 'bg-[var(--primary)]/12 border-[var(--primary)]/35 text-[var(--primary)]'
                  : 'bg-[var(--surface-muted)] border-[var(--border)] text-[var(--secondary-foreground)]'
              }`}
            >
              {entry.isSold
                ? L(
                    `Vendu · ${entry.saleDate ? formatDate(entry.saleDate) : '—'}`,
                    `Продано · ${entry.saleDate ? formatDate(entry.saleDate) : '—'}`,
                    `Վաճառված · ${entry.saleDate ? formatDate(entry.saleDate) : '—'}`,
                    `გაყიდული · ${entry.saleDate ? formatDate(entry.saleDate) : '—'}`
                  )
                : L(
                    'En stock',
                    'На складе (En stock)',
                    'Պահեստում (En stock)',
                    'საწყობში (En stock)'
                  )}
            </span>
          </div>
        </div>

        {/* Two-Column Paired Body: 1. Entrée / Achat | 2. Sortie / Vente */}
        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border)]">
          {/* PART 1: ENTRÉE / ACHAT */}
          <div className="p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border)]/60">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--primary)]">
                {L(
                  '1. Entrée / Acquisition',
                  '1. Поступление (Entrée / Achat)',
                  '1. Մուտք / Գնում (Entrée)',
                  '1. შემოსვლა / შესყიდვა (Entrée)'
                )}
              </span>
              <span className="text-xs font-mono font-semibold text-[var(--foreground)] tabular-nums">
                {entry.entryDate ? formatDate(entry.entryDate) : '—'} · {entry.operationLabel}
              </span>
            </div>

            <dl className="space-y-2 text-xs">
              <div className="flex items-start justify-between gap-4">
                <dt className="text-[var(--muted-foreground)] shrink-0 flex items-center gap-1.5">
                  {entry.sellerMode === 'professional' ? (
                    <Building2 className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <User className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {L(
                      'Vendeur / Cédant',
                      'Продавец / Поставщик',
                      'Վաճառող / Մատակարար',
                      'გამყიდველი / მომწოდებელი'
                    )}
                  </span>
                </dt>
                <dd className="text-right font-semibold text-[var(--foreground)]">
                  {entry.sellerDisplayName || (
                    <span className="text-[var(--warning)]">
                      {L('Non renseigné', 'Не указан', 'Նշված չէ', 'არ არის მითითებული')}
                    </span>
                  )}
                  {entry.sellerProfessionOrQuality && entry.sellerMode === 'individual' && (
                    <span className="block text-[11px] font-normal text-[var(--muted-foreground)]">
                      {entry.sellerProfessionOrQuality}
                    </span>
                  )}
                  {entry.sellerSiretOrVat && (
                    <span className="block text-[11px] font-mono font-normal text-[var(--muted-foreground)]">
                      SIRET / TVA: {entry.sellerSiretOrVat}
                    </span>
                  )}
                </dd>
              </div>

              <div className="flex items-start justify-between gap-4">
                <dt className="text-[var(--muted-foreground)] shrink-0">
                  {L('Adresse complète', 'Полный адрес', 'Ամբողջական հասցե', 'სრული მისამართი')}
                </dt>
                <dd className="text-right text-[var(--secondary-foreground)] max-w-xs">
                  {entry.sellerAddressFull || (
                    <span className="text-[var(--warning)]">
                      {L('Manquante', 'Не указан', 'Բացակայում է', 'აკლია')}
                    </span>
                  )}
                </dd>
              </div>

              {entry.sellerMode === 'individual' && (
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-[var(--muted-foreground)] shrink-0">
                    {L(
                      "Pièce d'identité",
                      'Удостоверение личности',
                      'Անձնական փաստաթուղթ',
                      'პირადობის დოკუმენტი'
                    )}
                  </dt>
                  <dd className="text-right text-[var(--secondary-foreground)] max-w-xs">
                    {entry.sellerIdentityDocSummary || (
                      <span className="text-[var(--warning)]">
                        {L(
                          'Pièce ID manquante (Art. R321-3)',
                          'Не заполнена (ст. R321-3)',
                          'Պակասում է (Հոդվ. R321-3)',
                          'აკლია (მუხ. R321-3)'
                        )}
                      </span>
                    )}
                  </dd>
                </div>
              )}

              {entry.sellerMode === 'professional' && entry.sellerRepresentative && (
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-[var(--muted-foreground)] shrink-0">
                    {L('Représentant', 'Представитель', 'Ներկայացուցիչ', 'წარმომადგენელი')}
                  </dt>
                  <dd className="text-right text-[var(--secondary-foreground)]">
                    {entry.sellerRepresentative}
                  </dd>
                </div>
              )}

              <div className="pt-2 border-t border-[var(--border)]/50 flex items-center justify-between gap-4">
                <dt className="text-[var(--muted-foreground)] shrink-0">
                  {L(
                    "Prix d'achat & règlement",
                    'Цена покупки и способ оплаты',
                    'Գնման գին և վճարում',
                    'შესყიდვის ფასი და გადახდა'
                  )}
                </dt>
                <dd className="text-right font-bold text-[var(--foreground)] tabular-nums">
                  <SensitiveAmount hidden={hideSensitivePrices}>
                    {formatEuro(entry.purchasePrice)}
                  </SensitiveAmount>
                  <span className="text-[11px] font-normal text-[var(--muted-foreground)] ml-1.5">
                    ·{' '}
                    {entry.purchasePaymentLabel || (
                      <span className="text-[var(--warning)]">
                        {L('Règlement non précisé', 'Оплата не указана', 'Նշված չէ', 'არ არის მითითებული')}
                      </span>
                    )}
                  </span>
                </dd>
              </div>
            </dl>
          </div>

          {/* PART 2: SORTIE / VENTE */}
          <div className="p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border)]/60">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--ag-info-color)]">
                {L(
                  '2. Sortie / Cession',
                  '2. Выбытие (Sortie / Vente)',
                  '2. Դուրսգրում / Վաճառք (Sortie)',
                  '2. გასვლა / გაყიდვა (Sortie)'
                )}
              </span>
              <span className="text-xs font-mono font-semibold text-[var(--foreground)] tabular-nums">
                {entry.isSold
                  ? entry.saleDate
                    ? formatDate(entry.saleDate)
                    : '—'
                  : L('En stock', 'На складе', 'Պահեստում', 'საწყობში')}
              </span>
            </div>

            {entry.isSold ? (
              <dl className="space-y-2 text-xs">
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-[var(--muted-foreground)] shrink-0">
                    {L('Acquéreur', 'Покупатель', 'Գնորդ', 'მყიდველი')}
                  </dt>
                  <dd className="text-right font-semibold text-[var(--foreground)]">
                    {entry.buyerName || '—'}
                    {entry.buyerIsCompany && entry.buyerSiret && (
                      <span className="block text-[11px] font-mono font-normal text-[var(--muted-foreground)]">
                        SIRET: {entry.buyerSiret}
                      </span>
                    )}
                  </dd>
                </div>

                <div className="flex items-start justify-between gap-4">
                  <dt className="text-[var(--muted-foreground)] shrink-0">
                    {L('Adresse acquéreur', 'Адрес покупателя', 'Գնորդի հասցե', 'მყიდველის მისამართი')}
                  </dt>
                  <dd className="text-right text-[var(--secondary-foreground)] max-w-xs">
                    {entry.buyerAddress || '—'}
                  </dd>
                </div>

                {entry.buyerIdentitySummary && (
                  <div className="flex items-start justify-between gap-4">
                    <dt className="text-[var(--muted-foreground)] shrink-0">
                      {L("Pièce d'identité", 'Документ покупателя', 'Գնորդի փաստաթուղթ', 'მყიდველის დოკუმენტი')}
                    </dt>
                    <dd className="text-right text-[var(--secondary-foreground)] max-w-xs">
                      {entry.buyerIdentitySummary}
                    </dd>
                  </div>
                )}

                <div className="pt-2 border-t border-[var(--border)]/50 flex items-center justify-between gap-4">
                  <dt className="text-[var(--muted-foreground)] shrink-0">
                    {L(
                      'Prix de vente & règlement',
                      'Цена продажи и оплата',
                      'Վաճառքի գին և վճարում',
                      'გაყიდვის ფასი და გადახდა'
                    )}
                  </dt>
                  <dd className="text-right font-bold text-[var(--ag-profit-color)] tabular-nums">
                    {entry.salePrice !== null ? formatEuro(entry.salePrice) : '—'}
                    <span className="text-[11px] font-normal text-[var(--muted-foreground)] ml-1.5">
                      ·{' '}
                      {entry.salePaymentLabel ||
                        L('Non précisé', 'Не указана', 'Նշված չէ', 'არ არის მითითებული')}
                    </span>
                  </dd>
                </div>
              </dl>
            ) : (
              <div className="h-full min-h-[96px] flex flex-col items-center justify-center text-center px-4 py-3 rounded-xl bg-[var(--surface-muted)]/60 border border-[var(--border)]/70">
                <span className="text-xs font-semibold text-[var(--foreground)]">
                  {L(
                    'Véhicule actuellement en stock',
                    'Автомобиль находится на складе (En stock)',
                    'Ավտոմեքենան գտնվում է պահեստում',
                    'ავტომობილი იმყოფება საწყობში'
                  )}
                </span>
                <span className="text-[11px] text-[var(--muted-foreground)] mt-1">
                  {L(
                    'La partie Sortie sera complétée automatiquement lors de la vente.',
                    'Блок выбытия заполнится автоматически при оформлении продажи.',
                    'Դուրսգրման տվյալները կլրացվեն վաճառքի ձևակերպման ժամանակ։',
                    'გასვლის მონაცემები ავტომატურად შეივსება გაყიდვისას.'
                  )}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Missing Fields & Quick Actions Footer */}
        {(!entry.isComplete && !isExcludedPrivate) || isExcludedPrivate ? (
          <div className="px-4 sm:px-5 py-3 bg-[var(--surface-muted)]/55 border-t border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {isExcludedPrivate ? (
              <p className="text-xs text-[var(--muted-foreground)]">
                {L(
                  'Ce véhicule est marqué « À titre privé » et ne figure pas dans le Livre de police.',
                  'Авто оформлено на частное лицо и не попадает в нумерацию, проверку полноты и PDF-реестр.',
                  'Այս մեքենան գրանցված է որպես անձնական և չի ներառվում պաշտոնական գրանցամատյանում։',
                  'ეს ავტომობილი გაფორმებულია კერძო პირზე და არ შედის რეესტრში.'
                )}
              </p>
            ) : (
              <div className="flex items-start gap-2 min-w-0">
                <FileWarning className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
                <div className="text-xs text-[var(--secondary-foreground)]">
                  <span className="font-bold text-[var(--warning)] mr-1.5">
                    {L('Champs requis manquants :', 'Не хватает обязательных данных:', 'Պակասող տվյալներ՝', 'აკლია სავალდებულო ველები:')}
                  </span>
                  <span>{entry.missingFields.map((f) => f.label).join(' · ')}</span>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid={`police-open-vehicle-${entry.vehicle.id}`}
                onClick={() => onOpenVehicle(entry.vehicle)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--card)] hover:bg-[var(--background)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] transition cursor-pointer"
              >
                <Car className="w-3.5 h-3.5 text-[var(--primary)]" />
                <span>{L('Ouvrir véhicule', 'Открыть авто', 'Բացել մեքենան', 'ავტომობილის გახსნა')}</span>
              </button>

              {!isExcludedPrivate && (
                <button
                  type="button"
                  data-testid={`police-open-supplier-${entry.vehicle.id}`}
                  onClick={() => {
                    if (entry.supplier) {
                      onOpenSupplier(entry.supplier.id);
                    } else if (onLinkSupplier) {
                      setPickerVehicle(entry.vehicle);
                    } else {
                      onOpenSupplier(undefined);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--card)] hover:bg-[var(--background)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] transition cursor-pointer"
                >
                  {entry.supplier ? (
                    <ExternalLink className="w-3.5 h-3.5 text-[var(--primary)]" />
                  ) : (
                    <Building2 className="w-3.5 h-3.5 text-[var(--primary)]" />
                  )}
                  <span>
                    {entry.supplier
                      ? L('Ouvrir vendeur', 'Открыть поставщика', 'Բացել մատակարարին', 'მომწოდებლის გახსნა')
                      : L('Lier fournisseur', 'Выбрать поставщика', 'Կցել մատակարար', 'მომწოდებლის არჩევა')}
                  </span>
                </button>
              )}

              {!isExcludedPrivate &&
                entry.isSold &&
                onOpenSaleModal &&
                entry.missingFields.some((f) => f.target === 'sale') && (
                  <button
                    type="button"
                    onClick={() => onOpenSaleModal(entry.vehicle)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] text-xs font-semibold transition cursor-pointer"
                  >
                    <span>
                      {L('Compléter vente', 'Дополнить продажу', 'Լրացնել վաճառքը', 'გაყიდვის შევსება')}
                    </span>
                  </button>
                )}
            </div>
          </div>
        ) : (
          <div className="px-4 sm:px-5 py-2.5 bg-[var(--background)]/40 border-t border-[var(--border)] flex items-center justify-end gap-2">
            <button
              type="button"
              data-testid={`police-open-vehicle-${entry.vehicle.id}`}
              onClick={() => onOpenVehicle(entry.vehicle)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-[var(--surface-muted)] text-[11px] font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition cursor-pointer"
            >
              <span>{L('Voir fiche véhicule', 'Карточка авто', 'Ավտոմեքենայի քարտ', 'ავტომობილის ბარათი')}</span>
              <ExternalLink className="w-3 h-3" />
            </button>
            {entry.supplier && (
              <button
                type="button"
                data-testid={`police-open-supplier-${entry.vehicle.id}`}
                onClick={() => onOpenSupplier(entry.supplier?.id)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg hover:bg-[var(--surface-muted)] text-[11px] font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition cursor-pointer"
              >
                <span>{L('Fiche vendeur', 'Поставщик', 'Մատակարար', 'მომწოდებელი')}</span>
                <ExternalLink className="w-3 h-3" />
              </button>
            )}
          </div>
        )}
      </article>
    );
  };

  return (
    <div data-testid="police-book-view" className="space-y-5">
      {/* Header & Official PDF Export CTA */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-5 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 text-[var(--primary)] flex items-center justify-center shrink-0">
              <BookOpenCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-[var(--foreground)] tracking-tight">
                {L(
                  'Livre de police (Registre d’objets mobiliers)',
                  'Полицейская книжка (Livre de police)',
                  'Ոստիկանական գրանցամատյան (Livre de police)',
                  'პოლიციის რეესტრი (Livre de police)'
                )}
              </h1>
              <p className="text-xs text-[var(--muted-foreground)]">
                {L(
                  'Articles 321-7 et R321-1 à R321-6 du Code pénal — Suivi chronologique des entrées et sorties (activité pro)',
                  'Ст. 321-7 и R321-1 – R321-6 Уголовного кодекса Франции — хронологический учёт авто на фирму',
                  'Ֆրանսիայի քրեական օրենսգրքի 321-7 և R321-1–R321-6 հոդվածներ',
                  'საფრანგეთის სისხლის სამართლის კოდექსის 321-7 და R321-1–R321-6 მუხლები'
                )}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="police-book-print-pdf"
            onClick={() => handleExportPdf('print')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-[var(--ag-button-radius)] bg-[var(--surface-muted)] hover:bg-[var(--background)] border border-[var(--border)] text-xs font-bold text-[var(--foreground)] transition cursor-pointer"
          >
            <Printer className="w-4 h-4 text-[var(--primary)]" />
            <span>{L('Imprimer', 'Печать', 'Տպել', 'ბეჭდვა')}</span>
          </button>
          <button
            type="button"
            data-testid="police-book-export-pdf"
            onClick={() => handleExportPdf('download')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-[var(--ag-button-radius)] bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] text-xs font-bold shadow-sm transition cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>
              {L(
                'Exporter PDF (Livre de police)',
                'Экспорт / Печать PDF (Livre de police)',
                'Արտահանել PDF (Livre de police)',
                'PDF ექსպորტი (Livre de police)'
              )}
            </span>
          </button>
        </div>
      </div>

      {/* Private-Purchase Exclusion Informational Banner */}
      <div
        data-testid="police-book-exclusion-banner"
        className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
      >
        <div className="flex items-start sm:items-center gap-2.5 text-xs">
          <Info className="w-4 h-4 text-[var(--primary)] shrink-0 mt-0.5 sm:mt-0" />
          <p className="text-[var(--secondary-foreground)] leading-relaxed">
            {policeBook.excludedPrivateCount > 0
              ? L(
                  `${policeBook.excludedPrivateCount} véhicule(s) acheté(s) à titre privé (Particulier) sont exclus du Livre de police, sans N° d'ordre ni export PDF.`,
                  `Исключено из реестра: ${policeBook.excludedPrivateCount} авто (оформлены как частное лицо / Particulier и не вносятся в Livre de police и PDF-реестр).`,
                  `Գրանցամատյանից բացառված է ${policeBook.excludedPrivateCount} անձնական մեքենա (Particulier)։`,
                  `რეესტრიდან გამორიცხულია ${policeBook.excludedPrivateCount} კერძო ავტომობილი (Particulier).`
                )
              : L(
                  'Seuls les véhicules acquis pour l’activité professionnelle (Société / Pro) figurent dans ce registre officiel.',
                  'В Полицейскую книжку включаются только авто, купленные на фирму (Pro). Личные покупки (Particulier) автоматически исключаются.',
                  'Այս գրանցամատյանում ներառվում են միայն ընկերության անունով գնված մեքենաները։',
                  'ამ რეესტრში შედის მხოლოდ კომპანიაზე ნაყიდი ავტომობილები.'
                )}
          </p>
        </div>

        {policeBook.excludedPrivateCount > 0 && (
          <button
            type="button"
            data-testid="police-toggle-private-btn"
            onClick={() => setShowPrivateExcluded((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--surface-muted)] hover:bg-[var(--background)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] transition cursor-pointer shrink-0 self-start sm:self-auto"
          >
            {showPrivateExcluded ? (
              <EyeOff className="w-3.5 h-3.5 text-[var(--warning)]" />
            ) : (
              <Eye className="w-3.5 h-3.5 text-[var(--warning)]" />
            )}
            <span>
              {showPrivateExcluded
                ? L(
                    'Masquer les achats privés',
                    'Скрыть личные авто',
                    'Թաքցնել անձնական մեքենաները',
                    'პირადი ავტომობილების დამალვა'
                  )
                : L(
                    `Voir les achats privés (${policeBook.excludedPrivateCount})`,
                    `Показать личные авто (вне реестра · ${policeBook.excludedPrivateCount})`,
                    `Ցույց տալ անձնականները (${policeBook.excludedPrivateCount})`,
                    `პირადი ავტომობილების ნახვა (${policeBook.excludedPrivateCount})`
                  )}
            </span>
          </button>
        )}
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4">
          <span className="block text-[11px] font-semibold text-[var(--muted-foreground)]">
            {L('Inscriptions (Pro)', 'Всего в реестре (Pro)', 'Ընդամենը գրանցամատյանում', 'სულ რეესტრში')}
          </span>
          <span className="mt-1 block text-2xl font-extrabold text-[var(--foreground)] tabular-nums">
            {policeBook.entries.length}
          </span>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4">
          <span className="block text-[11px] font-semibold text-[var(--muted-foreground)]">
            {L('Dossiers conformes', 'Заполнено (Conforme)', 'Ամբողջական (Conforme)', 'სრული (Conforme)')}
          </span>
          <span className="mt-1 block text-2xl font-extrabold text-[var(--ag-profit-color)] tabular-nums">
            {policeBook.completeCount}
          </span>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4">
          <span className="block text-[11px] font-semibold text-[var(--muted-foreground)]">
            {L('Données manquantes', 'Неполные данные', 'Թերի տվյալներ', 'არასრული მონაცემები')}
          </span>
          <span
            className={`mt-1 block text-2xl font-extrabold tabular-nums ${
              policeBook.incompleteCount > 0 ? 'text-[var(--warning)]' : 'text-[var(--foreground)]'
            }`}
          >
            {policeBook.incompleteCount}
          </span>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4">
          <span className="block text-[11px] font-semibold text-[var(--muted-foreground)]">
            {L('En stock / Vendus', 'На складе / Продано', 'Պահեստում / Վաճառված', 'საწყობში / გაყიდული')}
          </span>
          <span className="mt-1 block text-2xl font-extrabold text-[var(--foreground)] tabular-nums">
            {policeBook.inStockCount}{' '}
            <span className="text-sm font-semibold text-[var(--muted-foreground)]">
              / {policeBook.soldCount}
            </span>
          </span>
        </div>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtres">
          {(
            [
              {
                id: 'all',
                label: L('Toutes', 'Все записи', 'Բոլորը', 'ყველა'),
                count: policeBook.entries.length,
              },
              {
                id: 'incomplete',
                label: L('Incomplètes', 'Только неполные', 'Թերի', 'არასრული'),
                count: policeBook.incompleteCount,
              },
              {
                id: 'in_stock',
                label: L('En stock', 'На складе', 'Պահեստում', 'საწყობში'),
                count: policeBook.inStockCount,
              },
              {
                id: 'sold',
                label: L('Vendus', 'Проданные', 'Վաճառված', 'გაყიდული'),
                count: policeBook.soldCount,
              },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`police-filter-${tab.id}`}
                aria-pressed={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5 ${
                  active
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                    : 'bg-[var(--surface-muted)] text-[var(--secondary-foreground)] hover:text-[var(--foreground)]'
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[11px] opacity-80 tabular-nums">{tab.count}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 lg:min-w-[420px]">
          <div className="sm:w-36">
            <ThemedSelect
              id="police-year-filter"
              testId="police-year-filter"
              ariaLabel={L('Année', 'Год', 'Տարի', 'წელი')}
              value={yearFilter}
              onChange={setYearFilter}
              options={[
                {
                  value: 'all',
                  label: L('Toutes années', 'Все годы', 'Բոլոր տարիները', 'ყველა წელი'),
                },
                ...availableYears.map((yr) => ({ value: yr, label: yr })),
              ]}
              triggerClassName="w-full px-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-[var(--ag-button-radius)] text-xs font-semibold text-[var(--foreground)]"
            />
          </div>

          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              data-testid="police-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={L(
                'N°, immatriculation, VIN, vendeur...',
                'Поиск: №, VIN, госномер, продавец...',
                'Որոնում՝ №, VIN, համար, վաճառող...',
                'ძიება: №, VIN, ნომერი, გამყიდველი...'
              )}
              className="w-full pl-9 pr-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-[var(--ag-button-radius)] text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
            />
          </div>
        </div>
      </div>

      {/* Optional Reference Section: Excluded Personal / Private Purchases */}
      {showPrivateExcluded && policeBook.excludedPrivateEntries.length > 0 && (
        <section
          data-testid="police-private-excluded-section"
          className="space-y-3 p-4 rounded-[var(--ag-card-radius)] bg-[var(--warning)]/8 border border-[var(--warning)]/30"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[var(--foreground)]">
                {L(
                  'Véhicules personnels hors Livre de police (à titre indicatif)',
                  'Личные автомобили (вне реестра Livre de police — справочно)',
                  'Անձնական ավտոմեքենաներ (գրանցամատյանից դուրս)',
                  'პირადი ავტომობილები (Livre de police-ის გარეთ)'
                )}
              </h2>
              <p className="text-xs text-[var(--muted-foreground)]">
                {L(
                  'Non numérotés et exclus de l’export PDF officiel.',
                  'Не получают сквозной номер, не проверяются по ст. R321-3 и не попадают в PDF-реестр.',
                  'Չունեն գրանցման համար և չեն արտահանվում PDF-ում։',
                  'არ აქვთ რეესტრის ნომერი და არ შედის PDF ექსպორტში.'
                )}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {policeBook.excludedPrivateEntries.map((entry) => renderEntryCard(entry, true))}
          </div>
        </section>
      )}

      {/* Official Register Entries */}
      {filteredEntries.length > 0 ? (
        <div className="space-y-3.5">
          {filteredEntries.map((entry) => renderEntryCard(entry, false))}
        </div>
      ) : (
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-10 text-center space-y-2">
          <BookOpenCheck className="w-8 h-8 text-[var(--muted-foreground)] mx-auto opacity-60" />
          <h3 className="text-sm font-bold text-[var(--foreground)]">
            {L(
              'Aucune inscription trouvée dans le Livre de police',
              'В Полицейской книжке нет записей по выбранным фильтрам',
              'Գրանցամատյանում գրառումներ չեն գտնվել',
              'რეესტრში ჩანაწერები ვერ მოიძებნა'
            )}
          </h3>
          <p className="text-xs text-[var(--muted-foreground)] max-w-md mx-auto">
            {L(
              'Les véhicules achetés sur la société (Pro) apparaîtront ici par ordre chronologique dès leur ajout.',
              'Автомобили, купленные на фирму (Professionnel), отображаются здесь в хронологическом порядке.',
              'Ընկերության անունով գնված մեքենաները կցուցադրվեն այստեղ ժամանակագրական կարգով։',
              'კომპანიაზე შეძენილი ავტომობილები აქ ქრონოლოგიურად გამოჩნდება.'
            )}
          </p>
        </div>
      )}

      {onLinkSupplier && (
        <PoliceBookSupplierPickerModal
          isOpen={Boolean(pickerVehicle)}
          vehicle={pickerVehicle}
          suppliers={suppliers}
          userId={userId}
          activeGarageId={activeGarageId}
          onSelectSupplier={onLinkSupplier}
          onClose={() => setPickerVehicle(null)}
        />
      )}
    </div>
  );
};
