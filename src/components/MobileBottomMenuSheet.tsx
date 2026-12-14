import React, { useEffect, useState } from 'react';
import {
  Archive,
  Award,
  BarChart3,
  BellRing,
  BookOpenCheck,
  Car,
  ChevronDown,
  DatabaseBackup,
  ExternalLink,
  FileText,
  Handshake,
  Receipt,
  Settings,
  ShieldCheck,
  Store,
  Users,
  X,
} from 'lucide-react';
import { FeatureFlagsConfig, TeamPermissions } from '../types/garage';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import {
  isContactsActiveView,
  isDocsLegalActiveView,
  resolveSidebarSectionVisibility,
} from '../utils/sidebarNavUtils';
import type { SidebarNavTarget } from './Sidebar';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

interface MobileBottomMenuSheetProps {
  open: boolean;
  onClose: () => void;
  activeView: string;
  onNavigate: (target: SidebarNavTarget) => void;
  soldVehiclesCount?: number;
  garageTitle?: string;
  hasOpenedGarage: boolean;
  featureFlags: FeatureFlagsConfig;
  isEmployee: boolean;
  isSuperAdmin: boolean;
  canSeeOwnerFinances: boolean;
  permissions: TeamPermissions;
  publicShowroomUrl?: string | null;
  onOpenPublicShowroom?: () => void;
}

export const MobileBottomMenuSheet: React.FC<MobileBottomMenuSheetProps> = ({
  open,
  onClose,
  activeView,
  onNavigate,
  soldVehiclesCount = 0,
  garageTitle,
  hasOpenedGarage,
  featureFlags,
  isEmployee,
  isSuperAdmin,
  canSeeOwnerFinances,
  permissions,
  publicShowroomUrl,
  onOpenPublicShowroom,
}) => {
  const { t, lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });

  const [contactsOpen, setContactsOpen] = useState(() => isContactsActiveView(activeView));
  const [docsOpen, setDocsOpen] = useState(() => isDocsLegalActiveView(activeView));

  useEffect(() => {
    if (!open) return;
    setContactsOpen(isContactsActiveView(activeView));
    setDocsOpen(isDocsLegalActiveView(activeView));
  }, [open, activeView]);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    const mq = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 768px)')
      : null;
    const onBreakpointChange = (e: MediaQueryListEvent) => {
      if (e.matches) {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    mq?.addEventListener?.('change', onBreakpointChange);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      mq?.removeEventListener?.('change', onBreakpointChange);
    };
  }, [open, onClose]);

  if (!open) return null;

  const sectionVisibility = resolveSidebarSectionVisibility({
    hasOpenedGarage,
    featureFlags,
    isEmployee,
    isSuperAdmin,
    canSeeOwnerFinances,
    permissions,
  });

  const menuTitle = L('Menu', 'Меню', 'Մենյու', 'მენიუ');
  const contactsGroupLabel = L('Contacts', 'Контакты', 'Կոնտակտներ', 'კონტაქტები');
  const docsLegalLabel = L(
    'Documents & Loi',
    'Документы и закон',
    'Փաստաթղթեր և օրենք',
    'დოკუმენტები და კანონი'
  );
  const showroomNavLabel = L(
    'Site Vitrine',
    'Сайт-витрина',
    'Ցուցափեղկ կայք',
    'ვიტრინა საიტი'
  );
  const openShowroomLabel = L(
    'Ouvrir le site vitrine',
    'Открыть витрину',
    'Բացել կայքը',
    'საიტის გახსნა'
  );
  const closeLabel = L('Fermer', 'Закрыть', 'Փակել', 'დახურვა');

  const contactsSubItems = sectionVisibility.visibleContactsIds.map((id) =>
    id === 'clients'
      ? {
          id: 'clients' as SidebarNavTarget,
          label: t('navClients'),
          icon: <Users className="w-4 h-4 shrink-0" />,
          active: activeView === 'clients',
        }
      : {
          id: 'suppliers' as SidebarNavTarget,
          label: t('navSuppliers'),
          icon: <Handshake className="w-4 h-4 shrink-0" />,
          active: activeView === 'suppliers',
        }
  );

  const docsLegalSubItems = sectionVisibility.visibleDocsLegalIds.map((id) => {
    if (id === 'documents') {
      return {
        id: 'documents' as SidebarNavTarget,
        label: t('navDocuments'),
        icon: <FileText className="w-4 h-4 shrink-0" />,
        active: activeView === 'documents',
      };
    }
    if (id === 'police_book') {
      return {
        id: 'police_book' as SidebarNavTarget,
        label: t('navPoliceBook'),
        icon: <BookOpenCheck className="w-4 h-4 shrink-0" />,
        active: activeView === 'police_book',
      };
    }
    return {
      id: 'warranty' as SidebarNavTarget,
      label: t('navWarranty'),
      icon: <Award className="w-4 h-4 shrink-0" />,
      active: activeView === 'warranty',
    };
  });

  const handleSelect = (target: SidebarNavTarget) => {
    onNavigate(target);
    onClose();
  };

  const rowClass = (isActive: boolean) =>
    `w-full min-h-[44px] flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors cursor-pointer text-left ${
      isActive
        ? 'bg-[var(--background)] text-[var(--foreground)] font-bold shadow-sm ring-1 ring-[var(--border)] [&>svg]:text-[var(--primary)]'
        : 'text-[var(--ag-sidebar-text)]/85 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10 active:bg-[var(--ag-sidebar-text)]/15'
    }`;

  const subRowClass = (isActive: boolean) =>
    `w-full min-h-[42px] flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors cursor-pointer text-left ${
      isActive
        ? 'bg-[var(--background)] text-[var(--foreground)] font-bold shadow-sm ring-1 ring-[var(--border)] [&>svg]:text-[var(--primary)]'
        : 'text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10 active:bg-[var(--ag-sidebar-text)]/15'
    }`;

  const showAnalytics = hasOpenedGarage && featureFlags.expenseAnalytics && canSeeOwnerFinances;
  const showBilling = hasOpenedGarage && permissions.canCreateDocsAndWarranty;
  const showReminders = hasOpenedGarage && permissions.canUseChecklistAndReminders;
  const showExports = sectionVisibility.visibleGearMenuIds.includes('exports');
  const showAdmin = sectionVisibility.visibleGearMenuIds.includes('admin');
  const showSettings = sectionVisibility.visibleGearMenuIds.includes('settings');
  const hasSecondaryGroup = showExports || showAdmin || showSettings;

  return (
    <div
      data-testid="mobile-bottom-menu-overlay"
      className="md:hidden fixed inset-0 z-50 flex items-end justify-center"
    >
      {/* Dimmed Backdrop */}
      <div
        data-testid="mobile-bottom-menu-backdrop"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }}
        aria-hidden="true"
        className="ag-backdrop-fade-in fixed inset-0 bg-black/60 backdrop-blur-[2px]"
      />

      {/* Slide-Up Bottom Sheet */}
      <section
        role="dialog"
        aria-modal="true"
        aria-label={menuTitle}
        data-testid="mobile-bottom-menu-sheet"
        onClick={(e) => e.stopPropagation()}
        className="ag-sheet-slide-up relative z-10 w-full max-h-[84dvh] flex flex-col rounded-t-[20px] border-t border-[var(--ag-sidebar-border)] bg-[var(--ag-sidebar-bg)] text-[var(--ag-sidebar-text)] shadow-2xl"
      >
        {/* Handle + Header */}
        <div className="shrink-0 px-4 pt-2.5 pb-3 border-b border-[var(--ag-sidebar-border)]">
          <div
            aria-hidden="true"
            className="w-10 h-1 rounded-full bg-[var(--ag-sidebar-text)]/25 mx-auto mb-2.5"
          />
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-extrabold text-[var(--ag-sidebar-text)] leading-tight">
                {menuTitle}
              </h2>
              {garageTitle && (
                <p className="text-[11px] text-[var(--ag-sidebar-text)]/65 truncate mt-0.5">
                  {garageTitle}
                </p>
              )}
            </div>
            <button
              type="button"
              data-testid="mobile-bottom-menu-close-btn"
              onClick={onClose}
              aria-label={closeLabel}
              className="w-9 h-9 rounded-full flex items-center justify-center bg-[var(--ag-sidebar-text)]/10 hover:bg-[var(--ag-sidebar-text)]/20 text-[var(--ag-sidebar-text)] transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Items */}
        <nav
          aria-label={menuTitle}
          className="flex-1 min-h-0 overflow-y-auto px-3 pt-2.5 space-y-1 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
        >
          {/* Склад автомобилей */}
          {hasOpenedGarage && (
            <button
              type="button"
              data-testid="mobile-bottom-menu-item-inventory"
              onClick={() => handleSelect('inventory')}
              className={rowClass(activeView === 'desktop' || activeView === 'new_vehicle')}
            >
              <Car className="w-[18px] h-[18px] shrink-0" />
              <span className="truncate flex-1">{t('navInventory')}</span>
            </button>
          )}

          {/* Проданные авто */}
          {sectionVisibility.showSoldVehiclesItem && (
            <button
              type="button"
              data-testid="mobile-bottom-menu-item-sold_vehicles"
              onClick={() => handleSelect('sold_vehicles')}
              className={rowClass(activeView === 'sold_vehicles')}
            >
              <Archive className="w-[18px] h-[18px] shrink-0" />
              <span className="truncate flex-1">{t('navSoldVehicles')}</span>
              {soldVehiclesCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[var(--ag-sidebar-text)]/10 text-[var(--ag-sidebar-text)]/80 tabular-nums shrink-0">
                  {soldVehiclesCount}
                </span>
              )}
            </button>
          )}

          {/* Финансы */}
          {showAnalytics && (
            <button
              type="button"
              data-testid="mobile-bottom-menu-item-analytics"
              onClick={() => handleSelect('analytics')}
              className={rowClass(activeView === 'analytics')}
            >
              <BarChart3 className="w-[18px] h-[18px] shrink-0" />
              <span className="truncate flex-1">{t('navAnalyticsPnl')}</span>
            </button>
          )}

          {/* Контакты */}
          {sectionVisibility.showContactsGroup && (
            <div className="space-y-1">
              <button
                type="button"
                data-testid="mobile-bottom-menu-group-contacts"
                aria-expanded={contactsOpen}
                onClick={() => {
                  if (contactsSubItems.length === 1) {
                    handleSelect(contactsSubItems[0].id);
                  } else {
                    setContactsOpen((prev) => !prev);
                  }
                }}
                className={rowClass(isContactsActiveView(activeView))}
              >
                <Users className="w-[18px] h-[18px] shrink-0" />
                <span className="truncate flex-1">{contactsGroupLabel}</span>
                {contactsSubItems.length > 1 && (
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 opacity-75 transition-transform duration-200 ${
                      contactsOpen ? 'rotate-180' : ''
                    }`}
                  />
                )}
              </button>

              {contactsOpen && contactsSubItems.length > 1 && (
                <div
                  role="group"
                  aria-label={contactsGroupLabel}
                  className="ml-4 pl-3 border-l border-[var(--ag-sidebar-text)]/15 space-y-1 py-0.5"
                >
                  {contactsSubItems.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      data-testid={`mobile-bottom-menu-item-${sub.id}`}
                      onClick={() => handleSelect(sub.id)}
                      className={subRowClass(sub.active)}
                    >
                      {sub.icon}
                      <span className="truncate flex-1">{sub.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Сметы и счета */}
          {showBilling && (
            <button
              type="button"
              data-testid="mobile-bottom-menu-item-billing"
              onClick={() => handleSelect('billing')}
              className={rowClass(activeView === 'billing')}
            >
              <Receipt className="w-[18px] h-[18px] shrink-0" />
              <span className="truncate flex-1">{t('navBilling')}</span>
            </button>
          )}

          {/* Напоминания и календарь */}
          {showReminders && (
            <button
              type="button"
              data-testid="mobile-bottom-menu-item-reminders"
              onClick={() => handleSelect('reminders')}
              className={rowClass(activeView === 'reminders')}
            >
              <BellRing className="w-[18px] h-[18px] shrink-0" />
              <span className="truncate flex-1">{t('navReminders')}</span>
            </button>
          )}

          {/* Документы и закон */}
          {sectionVisibility.showDocsLegalGroup && (
            <div className="space-y-1">
              <button
                type="button"
                data-testid="mobile-bottom-menu-group-docs"
                aria-expanded={docsOpen}
                onClick={() => {
                  if (docsLegalSubItems.length === 1) {
                    handleSelect(docsLegalSubItems[0].id);
                  } else {
                    setDocsOpen((prev) => !prev);
                  }
                }}
                className={rowClass(isDocsLegalActiveView(activeView))}
              >
                <FileText className="w-[18px] h-[18px] shrink-0" />
                <span className="truncate flex-1">{docsLegalLabel}</span>
                {docsLegalSubItems.length > 1 && (
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 opacity-75 transition-transform duration-200 ${
                      docsOpen ? 'rotate-180' : ''
                    }`}
                  />
                )}
              </button>

              {docsOpen && docsLegalSubItems.length > 1 && (
                <div
                  role="group"
                  aria-label={docsLegalLabel}
                  className="ml-4 pl-3 border-l border-[var(--ag-sidebar-text)]/15 space-y-1 py-0.5"
                >
                  {docsLegalSubItems.map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      data-testid={`mobile-bottom-menu-item-${sub.id}`}
                      onClick={() => handleSelect(sub.id)}
                      className={subRowClass(sub.active)}
                    >
                      {sub.icon}
                      <span className="truncate flex-1">{sub.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Сайт-витрина */}
          {sectionVisibility.showShowroomItem && (
            <div className="relative flex items-center">
              <button
                type="button"
                data-testid="mobile-bottom-menu-item-showroom"
                onClick={() => handleSelect('showroom')}
                className={`${rowClass(activeView === 'showroom')} ${
                  onOpenPublicShowroom ? 'pr-12' : ''
                }`}
              >
                <Store className="w-[18px] h-[18px] shrink-0" />
                <span className="truncate flex-1">{showroomNavLabel}</span>
              </button>

              {onOpenPublicShowroom && (
                <a
                  href={publicShowroomUrl || '#showroom'}
                  data-testid="mobile-bottom-menu-item-showroom-open"
                  title={openShowroomLabel}
                  aria-label={openShowroomLabel}
                  onClick={(e) => {
                    if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                      e.preventDefault();
                      e.stopPropagation();
                      onOpenPublicShowroom();
                      onClose();
                    }
                  }}
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-lg flex items-center justify-center text-[var(--ag-sidebar-text)]/70 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/15 transition"
                >
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </a>
              )}
            </div>
          )}

          {hasSecondaryGroup && (
            <div className="border-t border-[var(--ag-sidebar-border)] my-2 pt-1.5 space-y-1">
              {/* Экспорт и Бэкап */}
              {showExports && (
                <button
                  type="button"
                  data-testid="mobile-bottom-menu-item-exports"
                  onClick={() => handleSelect('exports')}
                  className={rowClass(activeView === 'exports')}
                >
                  <DatabaseBackup className="w-[18px] h-[18px] shrink-0 text-[var(--ag-sidebar-accent)]" />
                  <span className="truncate flex-1">{t('navExportsBackup')}</span>
                </button>
              )}

              {/* Админ-панель */}
              {showAdmin && (
                <button
                  type="button"
                  data-testid="mobile-bottom-menu-item-admin"
                  onClick={() => handleSelect('admin')}
                  className={rowClass(activeView === 'admin')}
                >
                  <ShieldCheck className="w-[18px] h-[18px] shrink-0 text-[var(--ag-sidebar-accent)]" />
                  <span className="truncate flex-1">{t('navSuperAdmin')}</span>
                </button>
              )}

              {/* Настройки */}
              {showSettings && (
                <button
                  type="button"
                  data-testid="mobile-bottom-menu-item-settings"
                  onClick={() => handleSelect('settings')}
                  className={rowClass(activeView === 'settings')}
                >
                  <Settings className="w-[18px] h-[18px] shrink-0 text-[var(--ag-sidebar-accent)]" />
                  <span className="truncate flex-1">{t('navGarageSettings')}</span>
                </button>
              )}
            </div>
          )}
        </nav>
      </section>
    </div>
  );
};
