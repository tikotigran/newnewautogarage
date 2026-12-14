import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Car,
  CreditCard,
  Edit3,
  ExternalLink,
  Eye,
  FileCheck,
  FileText,
  History,
  IdCard,
  Mail,
  MapPin,
  MoreVertical,
  Navigation,
  Package,
  Phone,
  Plus,
  Store,
  Trash2,
  Truck,
  User,
  Award,
  Wrench,
} from 'lucide-react';
import { Purchase, Supplier, SupplierType, Vehicle } from '../types/garage';
import {
  buildSupplierGoogleMapsUrl,
  formatSupplierFullAddress,
  getIdentityDocTypeLabel,
  getPaymentMethodLabel,
  getPurchaseCategoryLabel,
  getSupplierCivilityLabel,
  getSupplierInitials,
  getSupplierLinkedVehiclesData,
  getSupplierTypeLabel,
  hasSupplierIdentityDetails,
  inferSupplierMode,
  SupplierSummary,
} from '../utils/suppliers';
import { sanitizePhoneForTel } from '../utils/clients';
import { computeFloatingMenuCoords } from '../utils/overlayLockUtils';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { isoToFrenchDate } from '../utils/frenchCompanyLookup';
import { formatEuro } from '../utils/finance';
import { pickLocalized } from '../utils/i18nUtils';
import { useI18n } from '../i18n/I18nContext';
import { useVoDeskStatuses } from '../hooks/useVoDeskStatuses';
import { resolveVehicleStatusBadge } from '../utils/voStatusUtils';

interface SupplierDetailPageProps {
  summary: SupplierSummary;
  purchases: Purchase[];
  vehicles: Vehicle[];
  activeGarageId: string | null;
  onBack: () => void;
  onEditSupplier: (supplier: Supplier) => void;
  onDeleteSupplier: (supplierId: string) => Promise<void>;
  onNewPurchase: (supplierId: string) => void;
  onEditPurchase: (purchase: Purchase) => void;
  onDeletePurchase: (purchaseId: string) => Promise<void>;
  onSelectVehicle: (vehicle: Vehicle) => void;
  onPreviewDocument: (doc: { name: string; url: string }) => void;
}

function getSupplierTypeIcon(type: SupplierType) {
  switch (type) {
    case 'private_seller':
      return <User className="w-3.5 h-3.5" />;
    case 'dealership':
      return <Building2 className="w-3.5 h-3.5" />;
    case 'auction':
      return <Award className="w-3.5 h-3.5" />;
    case 'parts_supplier':
      return <Package className="w-3.5 h-3.5" />;
    case 'workshop':
      return <Wrench className="w-3.5 h-3.5" />;
    case 'transport_company':
      return <Truck className="w-3.5 h-3.5" />;
    default:
      return <Store className="w-3.5 h-3.5" />;
  }
}

export const SupplierDetailPage: React.FC<SupplierDetailPageProps> = ({
  summary,
  purchases,
  vehicles,
  activeGarageId,
  onBack,
  onEditSupplier,
  onDeleteSupplier,
  onNewPurchase,
  onEditPurchase,
  onDeletePurchase,
  onSelectVehicle,
  onPreviewDocument,
}) => {
  const { lang, t } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });
  const { voStatuses } = useVoDeskStatuses(activeGarageId);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const mobileMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

  const [confirmDeleteSupplier, setConfirmDeleteSupplier] = useState(false);
  const [isDeletingSupplier, setIsDeletingSupplier] = useState(false);
  const [confirmDeletePurchaseId, setConfirmDeletePurchaseId] = useState<string | null>(null);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [mobileMenuCoords, setMobileMenuCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  useBodyScrollLock(isMobileMenuOpen);

  const updateMobileMenuCoords = useCallback(() => {
    if (!mobileMenuBtnRef.current) return;
    const rect = mobileMenuBtnRef.current.getBoundingClientRect();
    const menuWidth = mobileMenuRef.current?.offsetWidth || 192;
    const menuHeight = mobileMenuRef.current?.offsetHeight || 104;
    const next = computeFloatingMenuCoords({
      triggerRect: rect,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      menuWidth,
      menuHeight,
      align: 'right',
      offset: 6,
      margin: 8,
    });
    setMobileMenuCoords({ top: next.top, left: next.left });
  }, []);

  useLayoutEffect(() => {
    if (!isMobileMenuOpen) return;
    updateMobileMenuCoords();
  }, [isMobileMenuOpen, updateMobileMenuCoords]);

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMobileMenuOpen(false);
      }
    };
    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setIsMobileMenuOpen(false);
        return;
      }
      updateMobileMenuCoords();
    };
    window.addEventListener('resize', handleResize);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobileMenuOpen, updateMobileMenuCoords]);

  const { supplier, deals } = summary;

  useEffect(() => {
    setConfirmDeleteSupplier(false);
    setIsDeletingSupplier(false);
    setConfirmDeletePurchaseId(null);
    setIsMobileMenuOpen(false);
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
  }, [supplier.id]);

  const handleConfirmDeleteSupplier = async () => {
    try {
      setIsDeletingSupplier(true);
      await onDeleteSupplier(supplier.id);
    } finally {
      setIsDeletingSupplier(false);
    }
  };

  const initials = getSupplierInitials(supplier);
  const supplierMode = inferSupplierMode(supplier);
  const hasIdentity = hasSupplierIdentityDetails(supplier);
  const cleanTelPhone = sanitizePhoneForTel(supplier.phone);
  const fullAddress = formatSupplierFullAddress(supplier);
  const googleMapsUrl = buildSupplierGoogleMapsUrl(supplier);
  const headerLocality = [
    [supplier.postalCode, supplier.city].filter(Boolean).join(' '),
    supplier.country,
  ]
    .filter(Boolean)
    .join(', ');
  const mobileHeaderLocationText = headerLocality || fullAddress;
  const linkedVehiclesData = getSupplierLinkedVehiclesData({
    supplierId: supplier.id,
    purchases,
    vehicles,
  });
  const vehicleMap = new Map(vehicles.map((v) => [v.id, v]));

  const fullPersonLine = [
    getSupplierCivilityLabel(supplier.civility, lang),
    supplier.firstName?.trim(),
    supplier.lastName?.trim(),
  ]
    .filter(Boolean)
    .join(' ');

  const renderAttachmentChip = (
    name: string,
    url?: string,
    kind: 'invoice' | 'doc' = 'doc'
  ) => {
    const hasFile = Boolean(url && (url.startsWith('data:') || url.startsWith('http')));
    const Icon = kind === 'invoice' ? FileCheck : FileText;
    if (hasFile && url) {
      return (
        <button
          type="button"
          onClick={() => onPreviewDocument({ name, url })}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--primary)] hover:underline max-w-[200px] cursor-pointer"
          title={name}
        >
          <Icon className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{name}</span>
          <Eye className="w-3 h-3 shrink-0 opacity-80" />
        </button>
      );
    }
    return (
      <span
        className="inline-flex items-center gap-1.5 text-xs text-[var(--secondary-foreground)] max-w-[200px]"
        title={name}
      >
        <Icon className="w-3.5 h-3.5 shrink-0 text-[var(--muted-foreground)]" />
        <span className="truncate">{name}</span>
      </span>
    );
  };

  return (
    <div
      ref={rootRef}
      data-testid="supplier-detail-page"
      className="min-w-0 overflow-x-clip space-y-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:pb-0"
    >
      {/* Top Back Navigation */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          data-testid="supplier-detail-back-top"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--card)] border border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)]/60 transition cursor-pointer whitespace-nowrap min-w-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
          <span className="truncate">
            {L(
              'Retour à la liste des fournisseurs',
              'Назад к списку поставщиков',
              'Վերադառնալ մատակարարների ցանկ',
              'მომწოდებლების სიაში დაბრუნება'
            )}
          </span>
        </button>

        {/* Mobile-only 3-dots actions button (< 768px) */}
        <div className="md:hidden shrink-0">
          <button
            ref={mobileMenuBtnRef}
            type="button"
            data-testid="supplier-detail-mobile-menu-btn"
            aria-label={L('Actions', 'Действия', 'Գործողություններ', 'მოქმედებები')}
            aria-haspopup="menu"
            aria-expanded={isMobileMenuOpen}
            onClick={() => setIsMobileMenuOpen((prev) => !prev)}
            className="inline-flex items-center justify-center w-8 h-8 rounded-[var(--ag-button-radius)] bg-[var(--card)] border border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)]/60 transition cursor-pointer"
          >
            <MoreVertical className="w-4 h-4" />
          </button>
        </div>
      </div>

      {isMobileMenuOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              data-testid="supplier-detail-mobile-menu-backdrop"
              aria-hidden="true"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsMobileMenuOpen(false);
              }}
              className="fixed inset-0 z-[9990] bg-transparent"
            />
            <div
              ref={mobileMenuRef}
              role="menu"
              aria-label={L('Actions fournisseur', 'Действия с поставщиком', 'Մատակարարի գործողություններ', 'მომწოდებლის მოქმედებები')}
              data-testid="supplier-detail-mobile-menu"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'fixed',
                top: mobileMenuCoords.top,
                left: mobileMenuCoords.left,
              }}
              className="w-48 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-2xl p-1.5 z-[9991] space-y-0.5"
            >
              <button
                type="button"
                role="menuitem"
                data-testid="supplier-detail-mobile-menu-edit"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onEditSupplier(supplier);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer text-left"
              >
                <Edit3 className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                <span>{L('Modifier', 'Редактировать', 'Խմբագրել', 'რედაქტირება')}</span>
              </button>

              <button
                type="button"
                role="menuitem"
                data-testid="supplier-detail-mobile-menu-delete"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  setConfirmDeleteSupplier(true);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 transition cursor-pointer text-left"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>{L('Supprimer', 'Удалить', 'Ջնջել', 'წაშლა')}</span>
              </button>
            </div>
          </>,
          document.body
        )}

      {confirmDeleteSupplier && (
        <div
          data-testid="supplier-detail-mobile-delete-confirm"
          className="md:hidden flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--ag-card-radius)] bg-[var(--ag-expense-color)]/10 border border-[var(--ag-expense-color)]/30 text-xs"
        >
          <span className="font-semibold text-[var(--ag-expense-color)] truncate">
            {L(
              'Supprimer ce fournisseur ?',
              'Удалить поставщика?',
              'Ջնջե՞լ մատակարարին',
              'წავშალოთ მომწოდებელი?'
            )}
          </span>
          <div className="inline-flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="supplier-detail-mobile-confirm-delete-btn"
              disabled={isDeletingSupplier}
              onClick={() => void handleConfirmDeleteSupplier()}
              className="h-7 px-2.5 rounded-[var(--ag-button-radius)] text-[11px] font-bold bg-red-600 text-white hover:bg-red-500 transition cursor-pointer disabled:opacity-60"
            >
              {L('Confirmer', 'Удалить', 'Հաստատել', 'წაშლა')}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteSupplier(false)}
              className="h-7 px-2.5 rounded-[var(--ag-button-radius)] text-[11px] font-semibold bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] cursor-pointer"
            >
              {t('cancelBtn')}
            </button>
          </div>
        </div>
      )}

      {/* Header Card */}
      <section
        data-testid="supplier-detail-header"
        className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Mobile Header Info (< 768px only) */}
          <div className="flex md:hidden items-start gap-3.5 min-w-0">
            <div
              data-testid="supplier-detail-mobile-avatar"
              className="w-12 h-12 rounded-2xl bg-[var(--primary)]/15 border border-[var(--primary)]/35 text-[var(--primary)] flex items-center justify-center text-base font-extrabold shrink-0 select-none mt-0.5"
            >
              {initials}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold border bg-[var(--primary)]/12 text-[var(--primary)] border-[var(--primary)]/30 leading-tight">
                  {getSupplierTypeIcon(supplier.type)}
                  <span>{getSupplierTypeLabel(supplier.type, lang)}</span>
                </span>
                {supplier.isConsignor && (
                  <span
                    data-testid="supplier-detail-mobile-consignor-badge"
                    className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--warning)]/15 border border-[var(--warning)]/30 text-[var(--warning)] font-bold text-[11px] leading-tight"
                  >
                    {L('Déposant · Dépôt-vente', 'Комитент · Dépôt-vente', 'Կոմիտենտ · Dépôt-vente', 'კომიტენტი · Dépôt-vente')}
                  </span>
                )}
              </div>

              <h1
                data-testid="supplier-detail-mobile-name"
                className="text-lg font-extrabold tracking-tight text-[var(--foreground)] break-words leading-tight"
              >
                {supplier.name}
              </h1>

              {fullPersonLine && fullPersonLine.toLowerCase() !== supplier.name.trim().toLowerCase() && (
                <p className="text-xs text-[var(--secondary-foreground)] break-words">
                  {fullPersonLine}
                </p>
              )}

              {(mobileHeaderLocationText || supplier.siret || supplier.vatNumber) && (
                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-[var(--muted-foreground)] pt-0.5">
                  {mobileHeaderLocationText &&
                    (googleMapsUrl ? (
                      <a
                        href={googleMapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="supplier-detail-mobile-header-address-link"
                        className="inline-flex items-center gap-1.5 min-w-0 hover:text-[var(--primary)] transition"
                      >
                        <MapPin className="w-3.5 h-3.5 shrink-0 text-[var(--muted-foreground)]" />
                        <span className="break-words">{mobileHeaderLocationText}</span>
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        <MapPin className="w-3.5 h-3.5 shrink-0 text-[var(--muted-foreground)]" />
                        <span className="break-words">{mobileHeaderLocationText}</span>
                      </span>
                    ))}

                  {supplier.siret && (
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <span>SIRET {supplier.siret}</span>
                    </span>
                  )}

                  {supplier.vatNumber && (
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <span>TVA {supplier.vatNumber}</span>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Desktop Header Info (>= 768px untouched) */}
          <div className="hidden md:flex items-start sm:items-center gap-3.5 min-w-0">
            <div
              data-testid="supplier-detail-avatar"
              className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-[var(--primary)]/15 border border-[var(--primary)]/35 text-[var(--primary)] flex items-center justify-center text-base sm:text-lg font-extrabold shrink-0 select-none"
            >
              {initials}
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-[var(--primary)]">
                  {getSupplierTypeIcon(supplier.type)}
                  <span>{getSupplierTypeLabel(supplier.type, lang)}</span>
                </span>
                {(supplier.postalCode || supplier.city) && (
                  <>
                    <span className="text-[var(--muted-foreground)]" aria-hidden="true">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 text-[var(--muted-foreground)]">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {[
                          [supplier.postalCode, supplier.city].filter(Boolean).join(' '),
                          supplier.country,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </span>
                  </>
                )}
                {supplier.siret && (
                  <>
                    <span className="text-[var(--muted-foreground)]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[var(--muted-foreground)] tabular-nums">
                      SIRET {supplier.siret}
                    </span>
                  </>
                )}
                {supplier.vatNumber && (
                  <>
                    <span className="text-[var(--muted-foreground)]" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-[var(--muted-foreground)] tabular-nums">
                      TVA {supplier.vatNumber}
                    </span>
                  </>
                )}
                {supplier.isConsignor && (
                  <span
                    data-testid="supplier-detail-consignor-badge"
                    className="inline-flex items-center px-2 py-0.5 rounded-md bg-[var(--warning)]/15 border border-[var(--warning)]/30 text-[var(--warning)] font-bold text-[11px]"
                  >
                    {L('Déposant · Dépôt-vente', 'Комитент · Dépôt-vente', 'Կոմիտենտ · Dépôt-vente', 'კომიტენტი · Dépôt-vente')}
                  </span>
                )}
              </div>

              <h1
                data-testid="supplier-detail-name"
                className="text-xl sm:text-2xl font-extrabold tracking-tight text-[var(--foreground)] break-words"
              >
                {supplier.name}
              </h1>

              {fullPersonLine && fullPersonLine.toLowerCase() !== supplier.name.trim().toLowerCase() && (
                <p className="text-xs text-[var(--secondary-foreground)]">{fullPersonLine}</p>
              )}
            </div>
          </div>

          {/* Mobile Action Buttons (< 768px only): + New Purchase, Call, Route */}
          <div
            data-testid="supplier-detail-mobile-actions"
            className="md:hidden space-y-2.5 w-full"
          >
            <button
              type="button"
              data-testid="supplier-detail-mobile-new-purchase-btn"
              onClick={() => onNewPurchase(supplier.id)}
              className="w-full inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm hover:opacity-95 transition cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>{t('newPurchaseBtn')}</span>
            </button>

            <div className="grid grid-cols-2 gap-2.5 w-full">
              {cleanTelPhone ? (
                <a
                  href={`tel:${cleanTelPhone}`}
                  data-testid="supplier-detail-call-btn"
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] hover:border-[var(--primary)]/50 transition whitespace-nowrap"
                >
                  <Phone className="w-3.5 h-3.5 shrink-0 text-[var(--primary)]" />
                  <span>{L('Appeler', 'Позвонить', 'Զանգահարել', 'დარეკვა')}</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  data-testid="supplier-detail-call-btn"
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--muted-foreground)] border border-[var(--border)] opacity-50 cursor-not-allowed whitespace-nowrap"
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
                  data-testid="supplier-detail-route-btn"
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] hover:border-[var(--primary)]/50 transition whitespace-nowrap"
                >
                  <Navigation className="w-3.5 h-3.5 shrink-0 text-[var(--primary)]" />
                  <span>{L('Itinéraire', 'Маршрут', 'Երթուղի', 'მარშრუტი')}</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  data-testid="supplier-detail-route-btn"
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--muted-foreground)] border border-[var(--border)] opacity-50 cursor-not-allowed whitespace-nowrap"
                >
                  <Navigation className="w-3.5 h-3.5 shrink-0" />
                  <span>{L('Itinéraire', 'Маршрут', 'Երթուղի', 'მარშრუტი')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Desktop Quick Actions (>= 768px untouched) */}
          <div className="hidden md:flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="supplier-detail-back-btn"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] hover:opacity-90 transition cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{L('À la liste', 'К списку', 'Դեպի ցանկ', 'სიისკენ')}</span>
            </button>

            <button
              type="button"
              data-testid="supplier-detail-edit-btn"
              onClick={() => onEditSupplier(supplier)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] hover:border-[var(--primary)]/50 transition cursor-pointer whitespace-nowrap"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{L('Modifier', 'Изменить', 'Փոփոխել', 'შეცვლა')}</span>
            </button>

            <button
              type="button"
              data-testid="supplier-detail-new-purchase-btn"
              onClick={() => onNewPurchase(supplier.id)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm hover:opacity-95 transition cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('newPurchaseBtn')}</span>
            </button>

            {confirmDeleteSupplier ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="supplier-detail-confirm-delete-btn"
                  disabled={isDeletingSupplier}
                  onClick={() => void handleConfirmDeleteSupplier()}
                  className="h-9 px-3 rounded-[var(--ag-button-radius)] text-xs font-bold bg-red-600 text-white hover:bg-red-500 transition cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  {L('Confirmer', 'Удалить', 'Հաստատել', 'წაშლა')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteSupplier(false)}
                  className="h-9 px-2.5 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] cursor-pointer whitespace-nowrap"
                >
                  {t('cancelBtn')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-testid="supplier-detail-delete-btn"
                onClick={() => setConfirmDeleteSupplier(true)}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--ag-expense-color)]/10 text-[var(--ag-expense-color)] border border-[var(--ag-expense-color)]/30 hover:bg-[var(--ag-expense-color)]/20 transition cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{L('Supprimer', 'Удалить', 'Ջնջել', 'წაშლა')}</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Summary KPIs Block */}
      <section
        data-testid="supplier-detail-kpis"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3"
      >
        <div className="p-3.5 rounded-[var(--ag-card-radius)] bg-[var(--card)] border border-[var(--border)]">
          <div className="text-[11px] font-medium text-[var(--muted-foreground)]">
            {t('channelTotalSpend')}
          </div>
          <div
            data-testid="supplier-kpi-spent"
            className="mt-1 text-lg font-extrabold text-[var(--foreground)] tabular-nums"
          >
            {formatEuro(summary.totalSpent)}
          </div>
        </div>

        <div className="p-3.5 rounded-[var(--ag-card-radius)] bg-[var(--card)] border border-[var(--border)]">
          <div className="text-[11px] font-medium text-[var(--muted-foreground)]">
            {L('Transactions / achats', 'Сделок / закупок', 'Գործարքներ / գնումներ', 'გარიგებები / შესყიდვები')}
          </div>
          <div
            data-testid="supplier-kpi-purchases"
            className="mt-1 text-lg font-extrabold text-[var(--foreground)] tabular-nums"
          >
            {summary.purchasesCount}
          </div>
        </div>

        <div className="p-3.5 rounded-[var(--ag-card-radius)] bg-[var(--card)] border border-[var(--border)]">
          <div className="text-[11px] font-medium text-[var(--muted-foreground)]">
            {L('Véhicules liés (VO)', 'Связанные авто (VO)', 'Կապված մեքենաներ (VO)', 'დაკავშირებული ავტო (VO)')}
          </div>
          <div
            data-testid="supplier-kpi-vehicles"
            className="mt-1 text-lg font-extrabold text-[var(--foreground)] tabular-nums"
          >
            {linkedVehiclesData.counts.total}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--muted-foreground)] tabular-nums">
            {L('En vente', 'В продаже', 'Վաճառքում', 'გაყიდვაში')}: {linkedVehiclesData.counts.forSale}
            {' · '}
            {L('Vendus', 'Продано', 'Վաճառված', 'გაყიდული')}: {linkedVehiclesData.counts.sold}
          </div>
        </div>

        <div className="p-3.5 rounded-[var(--ag-card-radius)] bg-[var(--card)] border border-[var(--border)]">
          <div className="text-[11px] font-medium text-[var(--muted-foreground)]">
            {t('channelNetProfit')}
          </div>
          <div
            data-testid="supplier-kpi-profit"
            className={`mt-1 text-lg font-extrabold tabular-nums ${
              summary.soldVehiclesCount === 0
                ? 'text-[var(--muted-foreground)]'
                : summary.realizedNetProfit >= 0
                ? 'text-[var(--ag-profit-color)]'
                : 'text-[var(--ag-expense-color)]'
            }`}
          >
            {summary.soldVehiclesCount > 0 ? formatEuro(summary.realizedNetProfit) : '—'}
          </div>
        </div>

        <div className="p-3.5 rounded-[var(--ag-card-radius)] bg-[var(--card)] border border-[var(--border)] col-span-2 sm:col-span-1">
          <div className="text-[11px] font-medium text-[var(--muted-foreground)]">
            {t('channelRoi')}
          </div>
          <div
            data-testid="supplier-kpi-roi"
            className={`mt-1 text-lg font-extrabold tabular-nums ${
              summary.roiPercent === null
                ? 'text-[var(--muted-foreground)]'
                : summary.roiPercent >= 0
                ? 'text-[var(--ag-profit-color)]'
                : 'text-[var(--ag-expense-color)]'
            }`}
          >
            {summary.roiPercent !== null ? `${summary.roiPercent.toFixed(1)}%` : '—'}
          </div>
        </div>
      </section>

      {/* Details & Contacts + Individual / Identity Document Block */}
      <section
        data-testid="supplier-detail-info"
        className="grid grid-cols-1 lg:grid-cols-2 gap-4"
      >
        {/* Contacts & Business Details */}
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border)]">
            <h2 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[var(--primary)]" />
              <span>
                {L(
                  'Coordonnées & Informations',
                  'Реквизиты и контакты',
                  'Տվյալներ և կոնտակտներ',
                  'რეკვიზიტები და კონტაქტები'
                )}
              </span>
            </h2>
            <button
              type="button"
              onClick={() => onEditSupplier(supplier)}
              className="text-xs font-semibold text-[var(--primary)] hover:underline cursor-pointer"
            >
              {L('Éditer', 'Изменить', 'Խմբագրել', 'შეცვლა')}
            </button>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
            <div>
              <dt className="text-[11px] text-[var(--muted-foreground)]">{t('phone')}</dt>
              <dd className="mt-0.5 font-semibold text-[var(--foreground)] tabular-nums">
                {cleanTelPhone ? (
                  <a
                    href={`tel:${cleanTelPhone}`}
                    data-testid="supplier-detail-mobile-phone-link"
                    className="md:hidden inline-flex items-center gap-1.5 hover:text-[var(--primary)] break-all"
                  >
                    <Phone className="w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0" />
                    <span>{supplier.phone}</span>
                  </a>
                ) : (
                  <span className="md:hidden inline-flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0" />
                    <span>{supplier.phone || '—'}</span>
                  </span>
                )}
                <span className="hidden md:flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0" />
                  <span>{supplier.phone || '—'}</span>
                </span>
              </dd>
            </div>

            <div>
              <dt className="text-[11px] text-[var(--muted-foreground)]">{t('email')}</dt>
              <dd className="mt-0.5 font-semibold text-[var(--foreground)] flex items-center gap-1.5 min-w-0">
                <Mail className="w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0" />
                <span className="truncate">{supplier.email || '—'}</span>
              </dd>
            </div>

            <div>
              <dt className="text-[11px] text-[var(--muted-foreground)]">
                {t('supplierContactLabel')}
              </dt>
              <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
                {supplier.contactPerson || '—'}
              </dd>
            </div>

            <div>
              <dt className="text-[11px] text-[var(--muted-foreground)]">
                {supplier.vatNumber && !supplier.siret
                  ? L('N° TVA / Immatriculation', 'НДС / рег. номер', 'ԱԱՀ համար', 'დღგ ნომერი')
                  : t('supplierSiretLabel')}
              </dt>
              <dd className="mt-0.5 font-semibold text-[var(--foreground)] tabular-nums">
                {supplier.siret || supplier.vatNumber || '—'}
              </dd>
            </div>

            <div className="sm:col-span-2">
              <dt className="text-[11px] text-[var(--muted-foreground)]">
                {t('supplierAddressLabel')}
              </dt>
              <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
                {googleMapsUrl ? (
                  <a
                    href={googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="supplier-detail-mobile-address-link"
                    className="md:hidden inline-flex items-start gap-1.5 hover:text-[var(--primary)] break-words"
                  >
                    <MapPin className="w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0 mt-0.5" />
                    <span>{fullAddress}</span>
                  </a>
                ) : (
                  <span className="md:hidden">{fullAddress || '—'}</span>
                )}
                <span className="hidden md:inline">{fullAddress || '—'}</span>
              </dd>
            </div>

            <div className="sm:col-span-2 pt-2 border-t border-[var(--border)]">
              <dt className="text-[11px] text-[var(--muted-foreground)]">
                {t('supplierNotesLabel')}
              </dt>
              <dd className="mt-0.5 text-[var(--secondary-foreground)] whitespace-pre-wrap">
                {supplier.notes || '—'}
              </dd>
            </div>
          </dl>
        </div>

        {/* Private Person / Representative & Identity Document Block (Livre de police readiness) */}
        <div
          data-testid="supplier-detail-identity"
          className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border)]">
            <h2 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
              <IdCard className="w-4 h-4 text-[var(--primary)]" />
              <span>
                {supplierMode === 'professional'
                  ? L(
                      'Représentant & Pièce justificative',
                      'Представитель компании и документ',
                      'Ներկայացուցիչ և փաստաթուղթ',
                      'წარმომადგენელი და დოკუმენტი'
                    )
                  : L(
                      'Identité & Pièce justificative',
                      'Данные физлица и документ личности',
                      'Անձնական տվյալներ և փաստաթուղթ',
                      'პირადი მონაცემები და დოკუმენტი'
                    )}
              </span>
            </h2>
            <button
              type="button"
              onClick={() => onEditSupplier(supplier)}
              className="text-xs font-semibold text-[var(--primary)] hover:underline cursor-pointer"
            >
              {hasIdentity
                ? L('Modifier', 'Изменить', 'Փոփոխել', 'შეცვლა')
                : L('+ Renseigner', '+ Заполнить', '+ Լրացնել', '+ შევსება')}
            </button>
          </div>

          {hasIdentity ? (
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
              {supplierMode === 'individual' ? (
                <>
                  <div>
                    <dt className="text-[11px] text-[var(--muted-foreground)]">
                      {L('Civilité', 'Обращение', 'Դիմելաձև', 'მიმართვა')}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
                      {getSupplierCivilityLabel(supplier.civility, lang) || '—'}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] text-[var(--muted-foreground)]">
                      {L('Qualité / Profession', 'Качество / профессия', 'Կարգավիճակ / մասնագիտություն', 'სტატუსი / პროფესია')}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
                      {supplier.professionOrQuality || '—'}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] text-[var(--muted-foreground)]">
                      {L('Nom', 'Фамилия', 'Ազգանուն', 'გვარი')}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
                      {supplier.lastName || '—'}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] text-[var(--muted-foreground)]">
                      {L('Prénom', 'Имя', 'Անուն', 'სახელი')}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
                      {supplier.firstName || '—'}
                    </dd>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <dt className="text-[11px] text-[var(--muted-foreground)]">
                      {L('Nom du représentant', 'Фамилия представителя', 'Ներկայացուցչի ազգանունը', 'წარმომადგენლის გვარი')}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
                      {supplier.repLastName || '—'}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] text-[var(--muted-foreground)]">
                      {L('Prénom du représentant', 'Имя представителя', 'Ներկայացուցչի անունը', 'წარმომადგენლის სახელი')}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
                      {supplier.repFirstName || '—'}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] text-[var(--muted-foreground)]">
                      {L('Qualité / Fonction', 'Должность / качество', 'Պաշտոն / կարգավիճակ', 'თანამდებობა / სტატუსი')}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
                      {supplier.professionOrQuality || '—'}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-[11px] text-[var(--muted-foreground)]">
                      {L('Adresse du représentant', 'Адрес представителя', 'Ներկայացուցչի հասցեն', 'წარმომადგენლის მისამართი')}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
                      {supplier.repAddress || '—'}
                    </dd>
                  </div>
                </>
              )}

              <div>
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {L('Type de pièce', 'Вид документа', 'Փաստաթղթի տեսակ', 'დოკუმენტის ტიპი')}
                </dt>
                <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
                  {getIdentityDocTypeLabel(supplier.identityDocType, lang)}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {L('N° du document', 'Номер документа', 'Փաստաթղթի համար', 'დოკუმენტის ნომერი')}
                </dt>
                <dd className="mt-0.5 font-semibold text-[var(--foreground)] font-mono tabular-nums">
                  {supplier.identityDocNumber || '—'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {L('Date de délivrance', 'Дата выдачи', 'Տրման ամսաթիվ', 'გაცემის თარიღი')}
                </dt>
                <dd className="mt-0.5 font-semibold text-[var(--foreground)] tabular-nums">
                  {isoToFrenchDate(supplier.identityDocIssueDate) || '—'}
                </dd>
              </div>

              <div>
                <dt className="text-[11px] text-[var(--muted-foreground)]">
                  {L('Délivré par', 'Кем выдан', 'Ում կողմից է տրվել', 'გამცემი ორგანო')}
                </dt>
                <dd className="mt-0.5 font-semibold text-[var(--foreground)]">
                  {supplier.identityDocIssuer || '—'}
                </dd>
              </div>
            </dl>
          ) : (
            <div className="py-5 text-center space-y-2">
              <p className="text-xs text-[var(--muted-foreground)] max-w-sm mx-auto">
                {L(
                  'Aucune pièce d’identité ou qualité renseignée pour ce fournisseur (utile pour les vendeurs particuliers et le Livre de police).',
                  'Данные представителя / физлица и документ личности пока не заполнены (актуально для Livre de police).',
                  'Անձնական տվյալները և փաստաթուղթը դեռ լրացված չեն։',
                  'პირადი მონაცემები და პირადობის დოკუმენტი ჯერ შევსებული არ არის.'
                )}
              </p>
              <button
                type="button"
                onClick={() => onEditSupplier(supplier)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--primary)] border border-[var(--border)] hover:opacity-90 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>
                  {L(
                    'Ajouter ces informations',
                    'Заполнить данные документа',
                    'Ավելացնել տվյալները',
                    'მონაცემების დამატება'
                  )}
                </span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Linked Vehicles (VO) Section */}
      <section
        data-testid="supplier-detail-vehicles"
        className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Car className="w-4 h-4 text-[var(--primary)]" />
            <h2 className="text-sm font-bold text-[var(--foreground)]">
              {L(
                `Véhicules liés (${linkedVehiclesData.counts.total})`,
                `Связанные автомобили VO (${linkedVehiclesData.counts.total})`,
                `Կապված մեքենաներ (${linkedVehiclesData.counts.total})`,
                `დაკავშირებული ავტომობილები (${linkedVehiclesData.counts.total})`
              )}
            </h2>
          </div>
          {linkedVehiclesData.counts.total > 0 && (
            <span className="text-xs text-[var(--muted-foreground)] tabular-nums">
              {L('En vente', 'В продаже', 'Վաճառքում', 'გაყიდვაში')}: {linkedVehiclesData.counts.forSale}
              {' · '}
              {L('Vendus', 'Продано', 'Վաճառված', 'გაყიდული')}: {linkedVehiclesData.counts.sold}
              {linkedVehiclesData.counts.otherActive > 0
                ? ` · ${L('Préparation / Atelier', 'В работе', 'Աշխատանքի մեջ', 'მუშაობაში')}: ${linkedVehiclesData.counts.otherActive}`
                : ''}
            </span>
          )}
        </div>

        {linkedVehiclesData.vehicles.length === 0 ? (
          <div className="p-6 text-center space-y-2">
            <p className="text-xs text-[var(--muted-foreground)]">
              {L(
                'Aucun véhicule associé à ce fournisseur pour le moment.',
                'С этим поставщиком пока не связаны автомобили VO.',
                'Այս մատակարարին կապված մեքենաներ դեռ չկան։',
                'ამ მომწოდებელთან დაკავშირებული ავტომობილები ჯერ არ არის.'
              )}
            </p>
            <button
              type="button"
              onClick={() => onNewPurchase(supplier.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--primary)] border border-[var(--border)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('supplierNewDealHere')}</span>
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="block md:hidden divide-y divide-[var(--border)]">
              {linkedVehiclesData.vehicles.map((veh) => {
                const badge = resolveVehicleStatusBadge(veh.status, voStatuses, lang, (k) =>
                  t(k)
                );
                return (
                  <button
                    key={veh.id}
                    type="button"
                    data-testid={`supplier-vehicle-row-${veh.id}`}
                    onClick={() => onSelectVehicle(veh)}
                    className="w-full text-left p-3.5 hover:bg-[var(--ag-table-row-hover)] transition flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="font-bold text-xs text-[var(--foreground)] truncate">
                        {veh.make} {veh.model} ({veh.year})
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--muted-foreground)] tabular-nums">
                        <span className="font-mono font-semibold text-[var(--secondary-foreground)]">
                          {veh.registrationNumber || '—'}
                        </span>
                        <span>·</span>
                        <span>{badge.label}</span>
                      </div>
                    </div>
                    <div className="text-right shrink-0 flex items-center gap-2">
                      <span className="text-xs font-extrabold text-[var(--foreground)] tabular-nums">
                        {formatEuro(veh.purchasePrice)}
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
                    <th className="py-2.5 px-4 text-right whitespace-nowrap">
                      {t('thSupplierPurchasePrice')}
                    </th>
                    <th className="py-2.5 px-4 text-right whitespace-nowrap">
                      {L('Fiche', 'Карточка', 'Քարտ', 'ბარათი')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] text-xs">
                  {linkedVehiclesData.vehicles.map((veh) => {
                    const badge = resolveVehicleStatusBadge(veh.status, voStatuses, lang, (k) =>
                      t(k)
                    );
                    return (
                      <tr
                        key={veh.id}
                        data-testid={`supplier-vehicle-row-${veh.id}`}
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
                        <td className="py-2.5 px-4 text-right font-extrabold text-[var(--foreground)] tabular-nums whitespace-nowrap">
                          {formatEuro(veh.purchasePrice)}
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

      {/* Purchases & Transactions History Section */}
      <section
        data-testid="supplier-detail-purchases"
        className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[var(--primary)]" />
            <h2 className="text-sm font-bold text-[var(--foreground)]">
              {t('supplierDealHistoryTitle')} ({deals.length})
            </h2>
          </div>
          <button
            type="button"
            data-testid="supplier-detail-add-deal-inline"
            onClick={() => onNewPurchase(supplier.id)}
            className="text-xs font-bold text-[var(--primary)] hover:underline cursor-pointer"
          >
            {t('supplierNewDealHere')}
          </button>
        </div>

        {deals.length === 0 ? (
          <div className="p-8 text-center space-y-2.5">
            <p className="text-xs text-[var(--muted-foreground)]">{t('noPurchasesFound')}</p>
            <button
              type="button"
              onClick={() => onNewPurchase(supplier.id)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t('newPurchaseBtn')}</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {deals.map((deal) => {
              const veh = deal.vehicleId ? vehicleMap.get(deal.vehicleId) : undefined;
              const isConfirmingDelete = confirmDeletePurchaseId === deal.id;
              return (
                <div
                  key={deal.id}
                  data-testid={`supplier-detail-deal-${deal.id}`}
                  className="p-4 hover:bg-[var(--ag-table-row-hover)] transition-colors space-y-2"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="font-bold text-sm text-[var(--foreground)]">
                        {deal.description}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--muted-foreground)] tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          <span>{deal.date}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{getPurchaseCategoryLabel(deal.category, lang)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>{getPaymentMethodLabel(deal.paymentMethod, lang)}</span>
                        </span>
                        {deal.invoiceNumber && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[var(--foreground)]">
                              № {deal.invoiceNumber}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <span className="text-base font-extrabold text-[var(--foreground)] tabular-nums">
                        {formatEuro(deal.amount)}
                      </span>
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditPurchase(deal)}
                          aria-label={`${L('Modifier', 'Изменить', 'Փոփոխել', 'შეცვლა')} ${deal.description}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] hover:opacity-90 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>{L('Modifier', 'Изменить', 'Փոփոխել', 'შეცვლა')}</span>
                        </button>
                        {isConfirmingDelete ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeletePurchase(deal.id);
                                setConfirmDeletePurchaseId(null);
                              }}
                              className="px-2 py-1 rounded-lg text-xs font-bold bg-red-600 text-white hover:bg-red-500 cursor-pointer"
                            >
                              {L('Suppr.', 'Удалить', 'Ջնջել', 'წაშლა')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePurchaseId(null)}
                              className="px-2 py-1 rounded-lg text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] cursor-pointer"
                            >
                              {t('cancelBtn')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePurchaseId(deal.id)}
                            aria-label={`${t('deleteTooltip')} ${deal.description}`}
                            className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {(veh ||
                    deal.vehicleLabel ||
                    deal.invoiceProofName ||
                    (deal.vehicleDocuments && deal.vehicleDocuments.length > 0)) && (
                    <div className="pt-2 border-t border-[var(--border)]/60 flex flex-wrap items-center gap-3">
                      {veh ? (
                        <button
                          type="button"
                          onClick={() => onSelectVehicle(veh)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                        >
                          <Car className="w-3.5 h-3.5" />
                          <span>
                            {veh.make} {veh.model} ({veh.year})
                            {veh.registrationNumber ? ` · ${veh.registrationNumber}` : ''}
                          </span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      ) : deal.vehicleLabel ? (
                        <span className="text-xs text-[var(--secondary-foreground)]">
                          {deal.vehicleLabel}
                        </span>
                      ) : null}

                      {deal.invoiceProofName &&
                        renderAttachmentChip(deal.invoiceProofName, deal.invoiceProofUrl, 'invoice')}

                      {deal.vehicleDocuments?.map((docItem) => (
                        <React.Fragment key={docItem.id}>
                          {renderAttachmentChip(docItem.name, docItem.url, 'doc')}
                        </React.Fragment>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
