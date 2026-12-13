import React, { useEffect, useRef, useState } from 'react';
import {
  Car,
  BarChart3,
  FileText,
  Settings,
  ShieldCheck,
  ChevronsLeft,
  ChevronsRight,
  Building2,
  X,
  Handshake,
  DatabaseBackup,
  LogOut,
  User as UserIcon,
  ArrowLeft,
  Coins,
  Palette,
  ExternalLink,
  Crown,
  Archive,
  BookOpenCheck,
  Users,
  Receipt,
  Award,
  BellRing,
  Globe,
  ListFilter,
  Store,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  ActiveTeamSession,
  AppUserProfileType,
  FeatureFlagsConfig,
  GarageWorkspace,
  SubscriptionPlan,
  SubscriptionPlanId,
  TeamPermissions,
} from '../types/garage';
import { DEFAULT_FEATURE_FLAGS, getPlanBadgeLabel } from '../utils/adminUtils';
import { hasOpenGarageWorkspace } from '../utils/garageUtils';
import { DEFAULT_TEAM_PERMISSIONS, isEmployeeSession } from '../utils/teamAccess';
import { useI18n } from '../i18n/I18nContext';
import { ThemedSelect } from './ThemedSelect';
import { pickLocalized } from '../utils/i18nUtils';
import { resolveDisplayTab, type SettingsTab } from './Settings';
import { BrandLogo } from './BrandLogo';

export type SidebarNavTarget =
  | 'inventory'
  | 'sold_vehicles'
  | 'analytics'
  | 'suppliers'
  | 'clients'
  | 'billing'
  | 'warranty'
  | 'reminders'
  | 'documents'
  | 'police_book'
  | 'exports'
  | 'showroom'
  | 'settings'
  | 'admin'
  | 'landing';

interface SidebarProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  activeView:
    | 'desktop'
    | 'sold_vehicles'
    | 'new_vehicle'
    | 'analytics'
    | 'suppliers'
    | 'clients'
    | 'billing'
    | 'warranty'
    | 'reminders'
    | 'documents'
    | 'police_book'
    | 'exports'
    | 'showroom'
    | 'settings'
    | 'admin';
  onNavigate: (target: SidebarNavTarget) => void;
  soldVehiclesCount?: number;
  garages?: GarageWorkspace[];
  activeGarageId?: string | null;
  onSelectGarage?: (garageId: string | null) => void;
  featureFlags?: FeatureFlagsConfig;
  isSuperAdmin?: boolean;
  theme: 'dark' | 'light';
  onThemeChange: (t: 'dark' | 'light') => void;
  user: User | null;
  activeSessionEmail?: string | null;
  onOpenAuthModal: () => void;
  onSignOut: () => void;
  activeSettingsTab?: SettingsTab;
  onSelectSettingsTab?: (tab: SettingsTab) => void;
  onExitSettings?: () => void;
  profileType?: AppUserProfileType;
  planId?: SubscriptionPlanId;
  plans?: SubscriptionPlan[];
  onOpenSubscription?: () => void;
  activeTeamSession?: ActiveTeamSession | null;
  teamPermissions?: TeamPermissions;
  canViewOwnerFinances?: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  isCollapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  activeView,
  onNavigate,
  soldVehiclesCount = 0,
  garages = [],
  activeGarageId = null,
  onSelectGarage,
  featureFlags = DEFAULT_FEATURE_FLAGS,
  isSuperAdmin = false,
  theme,
  onThemeChange,
  user,
  activeSessionEmail,
  onOpenAuthModal,
  onSignOut,
  activeSettingsTab = 'company',
  onSelectSettingsTab,
  onExitSettings,
  profileType,
  planId = 'starter',
  plans,
  onOpenSubscription,
  activeTeamSession = null,
  teamPermissions,
  canViewOwnerFinances,
}) => {
  const { lang, t, getTextStyle } = useI18n();
  const [desktopProfileOpen, setDesktopProfileOpen] = useState(false);
  const [mobileProfileOpen, setMobileProfileOpen] = useState(false);
  const [hoveredTooltip, setHoveredTooltip] = useState<{
    label: string;
    x: number;
    y: number;
  } | null>(null);
  const desktopProfileRef = useRef<HTMLDivElement | null>(null);
  const mobileProfileRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isCollapsed || desktopProfileOpen) {
      setHoveredTooltip(null);
    }
  }, [isCollapsed, desktopProfileOpen]);

  const showCollapsedTooltip = (
    e: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>,
    label: string,
    collapsed: boolean
  ) => {
    if (!collapsed || desktopProfileOpen) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setHoveredTooltip({
      label,
      x: rect.right + 12,
      y: rect.top + rect.height / 2,
    });
  };

  const hideCollapsedTooltip = () => {
    setHoveredTooltip(null);
  };

  useEffect(() => {
    if (!mobileOpen) {
      setMobileProfileOpen(false);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mobileProfileOpen) {
          setMobileProfileOpen(false);
        } else {
          onCloseMobile();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, mobileProfileOpen, onCloseMobile]);

  useEffect(() => {
    if (!desktopProfileOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (desktopProfileRef.current && !desktopProfileRef.current.contains(e.target as Node)) {
        setDesktopProfileOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDesktopProfileOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [desktopProfileOpen]);

  useEffect(() => {
    if (!mobileProfileOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (mobileProfileRef.current && !mobileProfileRef.current.contains(e.target as Node)) {
        setMobileProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [mobileProfileOpen]);

  const isEmployee = isEmployeeSession(activeTeamSession);
  const perms: TeamPermissions = isEmployee
    ? teamPermissions || activeTeamSession?.permissions || DEFAULT_TEAM_PERMISSIONS
    : {
        canAddVehicles: true,
        canEditAndSellVehicles: true,
        canDeleteVehicles: true,
        canCreateDocsAndWarranty: true,
        canUseChecklistAndReminders: true,
        canViewOwnerFinances: true,
      };
  const canSeeOwnerFinances =
    canViewOwnerFinances !== undefined
      ? canViewOwnerFinances
      : !isEmployee || Boolean(perms.canViewOwnerFinances);

  const profileBadgeLabel = isEmployee
    ? pickLocalized(lang, {
        fr: 'Accès Employé',
        ru: 'Сотрудник',
        hy: 'Աշխատակից',
        ka: 'თანამშრომელი',
      })
    : pickLocalized(lang, {
        fr: 'Gestion Parc Auto',
        ru: 'Управление автопарком',
        hy: 'Ավտոպարկի կառավարում',
        ka: 'ავტოპარკის მართვა',
      });
  const planBadgeLabel = getPlanBadgeLabel(planId, lang, plans);

  const signedInEmail = isEmployee
    ? activeTeamSession?.employeeEmail || user?.email || activeSessionEmail || null
    : user?.email || activeSessionEmail || null;
  const displayName = isEmployee
    ? activeTeamSession?.employeeName || signedInEmail || t('signIn')
    : user?.displayName || signedInEmail || t('signIn');
  const avatarInitial = (displayName || 'U').charAt(0).toUpperCase();

  const activeGarage = activeGarageId
    ? garages.find((g) => g.id === activeGarageId) || null
    : null;
  const hasOpenedGarage = hasOpenGarageWorkspace(featureFlags.multiGarage, activeGarageId);

  const navItems: {
    id: SidebarNavTarget;
    label: string;
    icon: React.ReactNode;
    active: boolean;
    visible: boolean;
    accentAdmin?: boolean;
    badgeCount?: number;
    badgeText?: string;
    dividerBefore?: boolean;
  }[] = [
    {
      id: 'inventory',
      label: t('navInventory'),
      icon: <Car className="w-4 h-4 shrink-0" />,
      active: activeView === 'desktop' || activeView === 'new_vehicle',
      visible: hasOpenedGarage,
    },
    {
      id: 'analytics',
      label: t('navAnalyticsPnl'),
      icon: <BarChart3 className="w-4 h-4 shrink-0" />,
      active: activeView === 'analytics',
      visible: hasOpenedGarage && featureFlags.expenseAnalytics && canSeeOwnerFinances,
    },
    {
      id: 'suppliers',
      label: t('navSuppliers'),
      icon: <Handshake className="w-4 h-4 shrink-0" />,
      active: activeView === 'suppliers',
      visible: hasOpenedGarage && featureFlags.suppliersModule && canSeeOwnerFinances,
    },
    {
      id: 'clients',
      label: t('navClients'),
      icon: <Users className="w-4 h-4 shrink-0" />,
      active: activeView === 'clients',
      visible: hasOpenedGarage,
    },
    {
      id: 'billing',
      label: t('navBilling'),
      icon: <Receipt className="w-4 h-4 shrink-0" />,
      active: activeView === 'billing',
      visible: hasOpenedGarage && perms.canCreateDocsAndWarranty,
    },
    {
      id: 'warranty',
      label: t('navWarranty'),
      icon: <Award className="w-4 h-4 shrink-0" />,
      active: activeView === 'warranty',
      visible: hasOpenedGarage && perms.canCreateDocsAndWarranty,
    },
    {
      id: 'reminders',
      label: t('navReminders'),
      icon: <BellRing className="w-4 h-4 shrink-0" />,
      active: activeView === 'reminders',
      visible: hasOpenedGarage && perms.canUseChecklistAndReminders,
    },
    {
      id: 'documents',
      label: t('navDocuments'),
      icon: <FileText className="w-4 h-4 shrink-0" />,
      active: activeView === 'documents',
      visible: hasOpenedGarage && featureFlags.documentsModule,
    },
    {
      id: 'police_book',
      label: t('navPoliceBook'),
      icon: <BookOpenCheck className="w-4 h-4 shrink-0" />,
      active: activeView === 'police_book',
      visible: hasOpenedGarage && canSeeOwnerFinances,
    },
    {
      id: 'exports',
      label: t('navExportsBackup'),
      icon: <DatabaseBackup className="w-4 h-4 shrink-0" />,
      active: activeView === 'exports',
      visible: hasOpenedGarage && featureFlags.exportsBackup && canSeeOwnerFinances,
    },
    {
      id: 'showroom',
      label: pickLocalized(lang, {
        fr: 'Site Vitrine',
        ru: 'Сайт-витрина',
        hy: 'Ցուցափեղկ կայք',
        ka: 'ვიტრინა საიტი',
      }),
      icon: <Store className="w-4 h-4 shrink-0" />,
      active: activeView === 'showroom',
      visible: hasOpenedGarage && (!isEmployee || Boolean(perms.canEditAndSellVehicles)),
    },
    {
      id: 'admin',
      label: t('navSuperAdmin'),
      icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
      active: activeView === 'admin',
      visible: isSuperAdmin && !isEmployee,
      accentAdmin: true,
    },
    {
      id: 'landing',
      label: 'Site Vitrine (Admin)',
      icon: <Globe className="w-4 h-4 shrink-0" />,
      active: false,
      visible: isSuperAdmin && !isEmployee,
      accentAdmin: true,
      badgeText: 'Draft',
    },
    {
      id: 'sold_vehicles',
      label: t('navSoldVehicles'),
      icon: <Archive className="w-4 h-4 shrink-0" />,
      active: activeView === 'sold_vehicles',
      visible: hasOpenedGarage,
      dividerBefore: true,
    },
  ];
  const visibleNavItems = navItems.filter((item) => item.visible);

  const handleItemClick = (target: SidebarNavTarget, isMobileDrawer: boolean) => {
    if (
      (isEmployee && (target === 'settings' || target === 'admin' || target === 'landing')) ||
      (isEmployee && target === 'showroom' && !perms.canEditAndSellVehicles) ||
      (!isSuperAdmin && target === 'landing')
    ) {
      onNavigate('inventory');
      if (isMobileDrawer) {
        onCloseMobile();
      }
      return;
    }
    onNavigate(target);
    if (isMobileDrawer) {
      onCloseMobile();
    }
  };

  const renderSidebarBody = (collapsed: boolean, isMobileDrawer: boolean) => {
    const profileOpen = isMobileDrawer ? mobileProfileOpen : desktopProfileOpen;
    const setProfileOpen = isMobileDrawer ? setMobileProfileOpen : setDesktopProfileOpen;
    const profileContainerRef = isMobileDrawer ? mobileProfileRef : desktopProfileRef;

    const iconHoverClass = 'hover:bg-[var(--ag-sidebar-text)]/10';
    const rowHoverClass = 'hover:bg-[var(--ag-sidebar-text)]/10';

    const logoutLabel = pickLocalized(lang, {
      fr: 'Se déconnecter',
      ru: 'Выйти из аккаунта',
      hy: 'Դուրս գալ հաշվից',
      ka: 'ანგარიშიდან გასვლა',
    });

    // Switch left sidebar into dedicated Settings Navigation mode when Settings view is active
    const isSettingsMode = activeView === 'settings' && !isEmployee;
    const normalizedSettingsTab = resolveDisplayTab(activeSettingsTab);

    const backToAppLabel = pickLocalized(lang, {
      fr: 'Retour à l’application',
      ru: 'Назад в приложение',
      hy: 'Վերադառնալ հավելված',
      ka: 'აპლიკაციაში დაბრუნება',
    });

    const settingsGroups: {
      id: string;
      label: string;
      items: {
        id: SettingsTab;
        label: string;
        icon: React.ReactNode;
      }[];
    }[] = [
      {
        id: 'garage-vitrine',
        label: pickLocalized(lang, {
          fr: 'GARAGE & PROFILS',
          ru: 'ГАРАЖ И ПРОФИЛИ',
          hy: 'ԱՎՏՈՍՐԱՀ ԵՎ ՊՐՈՖԻԼՆԵՐ',
          ka: 'გარაჟი და პროფილები',
        }),
        items: [
          {
            id: 'company',
            label: pickLocalized(lang, {
              fr: 'Entreprise & Profils',
              ru: 'Компания и профили',
              hy: 'Ընկերություն և պրոֆիլներ',
              ka: 'კომպանիა და პროფილები',
            }),
            icon: <Building2 className="w-4 h-4 shrink-0" />,
          },
          {
            id: 'branding',
            label: pickLocalized(lang, {
              fr: 'Couleurs, Marque & VO',
              ru: 'Цвета, бренд и статусы VO',
              hy: 'Գույներ, բրենդ և VO',
              ka: 'ფერები, ბრենდი და VO',
            }),
            icon: <Palette className="w-4 h-4 shrink-0" />,
          },
          {
            id: 'templates',
            label: pickLocalized(lang, {
              fr: 'Modèles de frais',
              ru: 'Шаблоны расходов',
              hy: 'Ծախսերի շաբլոններ',
              ka: 'ხარჯების შაბლონები',
            }),
            icon: <ListFilter className="w-4 h-4 shrink-0" />,
          },
        ],
      },
      {
        id: 'finance-backup',
        label: pickLocalized(lang, {
          fr: 'COMPTABILITÉ & TAXES',
          ru: 'УЧЁТ И НАЛОГИ',
          hy: 'ՀԱՇՎԱՊԱՀՈՒԹՅՈՒՆ ԵՎ ՀԱՐԿԵՐ',
          ka: 'ბუღალტერია და გადასახადები',
        }),
        items: [
          {
            id: 'accounting',
            label: pickLocalized(lang, {
              fr: 'Comptabilité & Export',
              ru: 'Учёт и экспорт',
              hy: 'Հաշվապահություն և արտահանում',
              ka: 'ბუღალტერია და ექსპორტი',
            }),
            icon: <Receipt className="w-4 h-4 shrink-0" />,
          },
          {
            id: 'taxes_backup',
            label: pickLocalized(lang, {
              fr: 'Taxes & Sauvegarde',
              ru: 'Налоги и бэкап',
              hy: 'Հարկեր և պահուստավորում',
              ka: 'გადასახადები და ასლი',
            }),
            icon: <Coins className="w-4 h-4 shrink-0" />,
          },
        ],
      },
      {
        id: 'team-subscription',
        label: pickLocalized(lang, {
          fr: 'ÉQUIPE & ABONNEMENT',
          ru: 'КОМАНДА И ТАРИФ',
          hy: 'ԹԻՄ ԵՎ ՍԱԿԱԳԻՆ',
          ka: 'გუნდი და ტარიფი',
        }),
        items: [
          {
            id: 'team',
            label: pickLocalized(lang, {
              fr: 'Équipe & Accès',
              ru: 'Команда / Доступ',
              hy: 'Թիմ / Մուտք',
              ka: 'გუნდი / წვდომა',
            }),
            icon: <Users className="w-4 h-4 shrink-0" />,
          },
          {
            id: 'subscription',
            label: pickLocalized(lang, {
              fr: 'Abonnement & Forfait',
              ru: 'Подписка и тариф',
              hy: 'Սակագին և բաժանորդագրություն',
              ka: 'ტარიფი და გამოწერა',
            }),
            icon: <Crown className="w-4 h-4 shrink-0" />,
          },
        ],
      },
    ];

    const backHoverClass = 'hover:bg-[var(--ag-sidebar-text)]/10';

    const handleOpenSubscriptionFromPopover = () => {
      setProfileOpen(false);
      if (isEmployee) {
        onNavigate('inventory');
        if (isMobileDrawer) {
          onCloseMobile();
        }
        return;
      }
      if (onOpenSubscription) {
        onOpenSubscription();
      } else {
        onSelectSettingsTab?.('subscription');
        onNavigate('settings');
      }
      if (isMobileDrawer) {
        onCloseMobile();
      }
    };

    const renderProfilePopover = (positionClass: string) => (
      <div
        role="menu"
        data-testid={
          isMobileDrawer ? 'sidebar-mobile-profile-popover' : 'sidebar-profile-popover'
        }
        className={`${positionClass} rounded-xl border border-[var(--border)]/60 bg-[var(--card)] text-[var(--foreground)] shadow-xl p-2 w-60 z-50`}
      >
        {/* Header: Clickable Subscription Plan Badge (Owner) or Employee Role Badge */}
        <div className="px-2 py-1.5 space-y-1">
          <div className="flex items-center justify-between gap-2">
            {isEmployee ? (
              <span
                data-testid={
                  isMobileDrawer ? 'sidebar-mobile-employee-badge' : 'sidebar-employee-badge'
                }
                className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ag-info-color)] bg-[var(--ag-info-color)]/15 border border-[var(--ag-info-color)]/30 px-2 py-0.5 rounded-md whitespace-nowrap"
              >
                <Users className="w-3 h-3 shrink-0" />
                <span>{profileBadgeLabel}</span>
              </span>
            ) : (
              <>
                <button
                  type="button"
                  data-testid={
                    isMobileDrawer ? 'sidebar-mobile-profile-badge' : 'sidebar-profile-badge'
                  }
                  onClick={handleOpenSubscriptionFromPopover}
                  title={pickLocalized(lang, {
                    fr: 'Gérer mon abonnement',
                    ru: 'Управление тарифом и подпиской',
                    hy: 'Կառավարել սակագինը',
                    ka: 'ტარიფის მართვა',
                  })}
                  className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--primary)] bg-[var(--primary)]/15 hover:bg-[var(--primary)]/25 px-2 py-0.5 rounded-md whitespace-nowrap transition cursor-pointer"
                >
                  <Crown className="w-3 h-3 shrink-0" />
                  <span>{planBadgeLabel}</span>
                </button>
                <span className="text-[9px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)] truncate">
                  {profileBadgeLabel}
                </span>
              </>
            )}
          </div>
          {(isEmployee ? activeTeamSession?.employeeName : user?.displayName) && (
            <p className="text-xs font-semibold text-[var(--foreground)] truncate">
              {isEmployee ? activeTeamSession?.employeeName : user?.displayName}
            </p>
          )}
          <p
            title={signedInEmail || undefined}
            className="text-xs text-[var(--muted-foreground)] truncate"
          >
            {signedInEmail}
          </p>
        </div>

        {/* Status line */}
        <div className="px-2 py-1 flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)]">
          <span className="w-2 h-2 rounded-full bg-[var(--success)] shrink-0" />
          <span className="truncate">{t('liveSync')}</span>
        </div>

        <div className="border-t border-[var(--border)] my-1.5" />

        {!isEmployee && (
          <button
            type="button"
            data-testid={
              isMobileDrawer ? 'sidebar-mobile-profile-settings-btn' : 'sidebar-profile-settings-btn'
            }
            onClick={() => {
              setProfileOpen(false);
              handleItemClick('settings', isMobileDrawer);
            }}
            className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer mb-0.5"
          >
            <Settings className="w-3.5 h-3.5 shrink-0 text-[var(--primary)]" />
            <span className="truncate">{t('navGarageSettings')}</span>
          </button>
        )}

        {/* Logout button */}
        <button
          type="button"
          data-testid={
            isMobileDrawer ? 'sidebar-mobile-signout-btn' : 'sidebar-signout-btn'
          }
          onClick={() => {
            setProfileOpen(false);
            onSignOut();
          }}
          className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs font-semibold text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 transition cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{logoutLabel}</span>
        </button>
      </div>
    );

    return (
      <div className="flex flex-col h-full">
        {/* Top Header inside Sidebar */}
        {isSettingsMode ? (
          <div
            data-testid={isMobileDrawer ? 'sidebar-mobile-top-header' : 'sidebar-top-header'}
            className={`h-16 flex items-center border-b border-[var(--ag-sidebar-border)] shrink-0 ${
              collapsed ? 'justify-center px-2' : 'justify-between px-2 gap-1'
            }`}
          >
            {!collapsed ? (
              <>
                <button
                  type="button"
                  data-testid={
                    isMobileDrawer ? 'sidebar-mobile-settings-back' : 'sidebar-settings-back'
                  }
                  onClick={() => {
                    onExitSettings?.();
                    if (isMobileDrawer) onCloseMobile();
                  }}
                  className={`flex-1 min-w-0 flex items-center gap-2 px-2.5 py-2 text-xs font-bold text-[var(--ag-sidebar-text)] bg-[var(--ag-sidebar-text)]/10 ${backHoverClass} border border-[var(--ag-sidebar-text)]/15 rounded-xl cursor-pointer transition text-left`}
                >
                  <ArrowLeft className="w-4 h-4 shrink-0 text-[var(--ag-sidebar-accent)]" />
                  <span className="truncate">{backToAppLabel}</span>
                </button>

                {isMobileDrawer ? (
                  <button
                    type="button"
                    onClick={onCloseMobile}
                    data-testid="sidebar-mobile-close"
                    aria-label={t('closeNavMenu')}
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] ${iconHoverClass} transition shrink-0`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onToggleCollapse}
                    data-testid="sidebar-collapse-toggle"
                    aria-label={t('collapseSidebar')}
                    title={t('collapseSidebar')}
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-[var(--ag-sidebar-text)]/75 hover:text-[var(--ag-sidebar-text)] ${iconHoverClass} transition shrink-0`}
                  >
                    <ChevronsLeft className="w-4 h-4" />
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={onToggleCollapse}
                data-testid="sidebar-collapse-toggle"
                onMouseEnter={(e) => showCollapsedTooltip(e, t('expandSidebar'), collapsed)}
                onMouseLeave={hideCollapsedTooltip}
                onFocus={(e) => showCollapsedTooltip(e, t('expandSidebar'), collapsed)}
                onBlur={hideCollapsedTooltip}
                aria-label={t('expandSidebar')}
                className={`w-9 h-9 rounded-full flex items-center justify-center text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] ${iconHoverClass} transition shrink-0 cursor-pointer`}
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            )}
          </div>
        ) : (
          <div
            data-testid={isMobileDrawer ? 'sidebar-mobile-top-header' : 'sidebar-top-header'}
            className={`h-16 flex items-center border-b border-[var(--ag-sidebar-border)] shrink-0 ${
              collapsed ? 'justify-center px-2' : 'justify-between px-3 gap-2'
            }`}
          >
            {!collapsed ? (
              <>
                <button
                  type="button"
                  onClick={() => handleItemClick('inventory', isMobileDrawer)}
                  className="flex items-center gap-2 min-w-0 text-left hover:opacity-90 transition-opacity focus:outline-none"
                  title={t('appName')}
                >
                  <BrandLogo
                    alt={t('appName')}
                    size="sm"
                    testId={isMobileDrawer ? 'sidebar-mobile-brand-logo' : 'sidebar-brand-logo'}
                  />
                  <div className="min-w-0">
                    <span
                      style={getTextStyle('appName')}
                      className="block font-extrabold text-sm leading-tight tracking-tight truncate text-[var(--ag-sidebar-text)]"
                    >
                      {t('appName')}
                    </span>
                    <span
                      data-testid="sidebar-brand-profile-badge"
                      className="block text-[9px] font-bold uppercase tracking-wider text-[var(--ag-sidebar-accent)] leading-tight truncate"
                    >
                      {profileBadgeLabel}
                    </span>
                  </div>
                </button>

                {isMobileDrawer ? (
                  <button
                    type="button"
                    onClick={onCloseMobile}
                    data-testid="sidebar-mobile-close"
                    aria-label={t('closeNavMenu')}
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] ${iconHoverClass} transition shrink-0`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onToggleCollapse}
                    data-testid="sidebar-collapse-toggle"
                    aria-label={t('collapseSidebar')}
                    title={t('collapseSidebar')}
                    className={`w-8 h-8 rounded-full flex items-center justify-center text-[var(--ag-sidebar-text)]/75 hover:text-[var(--ag-sidebar-text)] ${iconHoverClass} transition shrink-0`}
                  >
                    <ChevronsLeft className="w-4 h-4" />
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                onClick={onToggleCollapse}
                data-testid="sidebar-collapse-toggle"
                onMouseEnter={(e) => showCollapsedTooltip(e, t('expandSidebar'), collapsed)}
                onMouseLeave={hideCollapsedTooltip}
                onFocus={(e) => showCollapsedTooltip(e, t('expandSidebar'), collapsed)}
                onBlur={hideCollapsedTooltip}
                aria-label={t('expandSidebar')}
                className={`w-9 h-9 rounded-full flex items-center justify-center text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] ${iconHoverClass} transition shrink-0 cursor-pointer`}
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Tenant / Garage Switcher (Owner operational mode only) */}
        {!isSettingsMode && !isEmployee && featureFlags.multiGarage && garages.length > 0 && onSelectGarage && (
          <div className={`shrink-0 ${collapsed ? 'pt-2 pb-1 flex justify-center' : 'px-3 pt-2.5 pb-1'}`}>
            {collapsed ? (
              <button
                type="button"
                onClick={onToggleCollapse}
                onMouseEnter={(e) =>
                  showCollapsedTooltip(
                    e,
                    activeGarage
                      ? activeGarage.name?.trim() ||
                        pickLocalized(lang, {
                          fr: 'Mon espace',
                          ru: 'Мой профиль',
                          hy: 'Իմ պրոֆիլը',
                          ka: 'ჩემი პროფილი',
                        })
                      : t('allGarages'),
                    collapsed
                  )
                }
                onMouseLeave={hideCollapsedTooltip}
                onFocus={(e) =>
                  showCollapsedTooltip(
                    e,
                    activeGarage
                      ? activeGarage.name?.trim() ||
                        pickLocalized(lang, {
                          fr: 'Mon espace',
                          ru: 'Мой профиль',
                          hy: 'Իմ պրոֆիլը',
                          ka: 'ჩემი პროფილი',
                        })
                      : t('allGarages'),
                    collapsed
                  )
                }
                onBlur={hideCollapsedTooltip}
                aria-label={
                  activeGarage
                    ? activeGarage.name?.trim() ||
                      pickLocalized(lang, {
                        fr: 'Mon espace',
                        ru: 'Мой профиль',
                        hy: 'Իմ պրոֆիլը',
                        ka: 'ჩემი პროფილი',
                      })
                    : t('allGarages')
                }
                className={`w-9 h-9 rounded-full flex items-center justify-center text-[var(--ag-sidebar-accent)] ${iconHoverClass} transition`}
              >
                <Building2 className="w-4 h-4" />
              </button>
            ) : (
              <div className="rounded-xl bg-[var(--ag-sidebar-text)]/10 border border-[var(--ag-sidebar-text)]/15 p-2 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--ag-sidebar-text)]/70">
                    <Building2 className="w-3 h-3 text-[var(--ag-sidebar-accent)]" />
                    <span>{t('activeGarageLabel')}</span>
                  </span>
                  {activeGarage && (
                    <button
                      type="button"
                      data-testid={
                        isMobileDrawer ? 'sidebar-mobile-all-garages-btn' : 'sidebar-all-garages-btn'
                      }
                      onClick={() => {
                        onSelectGarage(null);
                        if (isMobileDrawer) onCloseMobile();
                      }}
                      title={t('allGarages')}
                      className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--ag-sidebar-accent)] hover:underline transition cursor-pointer shrink-0"
                    >
                      <ArrowLeft className="w-3 h-3" />
                      <span>{t('allGarages')}</span>
                    </button>
                  )}
                </div>
                <ThemedSelect
                  testId={isMobileDrawer ? 'sidebar-mobile-garage-select' : 'sidebar-garage-select'}
                  ariaLabel={t('switchGarageLabel')}
                  value={activeGarageId || ''}
                  onChange={(val) => {
                    onSelectGarage(val || null);
                    if (isMobileDrawer) onCloseMobile();
                  }}
                  options={[
                    { value: '', label: t('allGarages') },
                    ...garages.map((g) => ({
                      value: g.id,
                      label:
                        g.name?.trim() ||
                        pickLocalized(lang, {
                          fr: 'Mon espace',
                          ru: 'Мой профиль',
                          hy: 'Իմ պրոֆիլը',
                          ka: 'ჩემი პროფილი',
                        }),
                    })),
                  ]}
                  triggerClassName="w-full bg-[var(--card)] text-xs font-semibold text-[var(--foreground)] border border-[var(--border)] rounded-lg px-2.5 py-1.5"
                />
              </div>
            )}
          </div>
        )}

        {/* Primary Navigation OR Dedicated Settings Navigation */}
        {isSettingsMode ? (
          <nav
            aria-label={t('navGarageSettings')}
            data-testid={isMobileDrawer ? 'sidebar-mobile-settings-nav' : 'sidebar-settings-nav'}
            className={`flex-1 overflow-y-auto overflow-x-hidden no-scrollbar ${
              collapsed
                ? 'pl-2 pr-0 -mr-px py-4 flex flex-col items-stretch gap-1'
                : isMobileDrawer
                ? 'px-3 py-3 space-y-4'
                : 'pl-3 pr-0 -mr-px pt-3 pb-4 space-y-4'
            }`}
          >
            {collapsed && (
              <>
                <button
                  type="button"
                  data-testid="sidebar-settings-back"
                  onClick={() => {
                    hideCollapsedTooltip();
                    onExitSettings?.();
                  }}
                  onMouseEnter={(e) => showCollapsedTooltip(e, backToAppLabel, collapsed)}
                  onMouseLeave={hideCollapsedTooltip}
                  onFocus={(e) => showCollapsedTooltip(e, backToAppLabel, collapsed)}
                  onBlur={hideCollapsedTooltip}
                  aria-label={backToAppLabel}
                  className={`mx-auto w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-[var(--ag-sidebar-text)]/85 hover:text-[var(--ag-sidebar-text)] ${iconHoverClass} transition cursor-pointer`}
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <div className="mx-auto w-6 h-px bg-[var(--ag-sidebar-border)] my-1 shrink-0" />
              </>
            )}

            {settingsGroups.map((group, groupIndex) => (
              <div
                key={group.id}
                className={collapsed ? 'flex flex-col items-stretch gap-1 w-full' : 'space-y-1'}
              >
                {!collapsed ? (
                  <div className="px-2 pr-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ag-sidebar-text)]/60">
                    {group.label}
                  </div>
                ) : (
                  groupIndex > 0 && (
                    <div className="mx-auto w-6 h-px bg-[var(--ag-sidebar-border)] my-1 shrink-0" />
                  )
                )}

                {group.items.map((item) => {
                  const active = normalizedSettingsTab === item.id;
                  const settingsButtonClass = collapsed
                    ? active
                      ? 'ag-sidebar-tab-active z-10 w-full h-10 rounded-l-2xl rounded-r-none flex items-center justify-center shrink-0 transition-colors cursor-pointer'
                      : `mx-auto w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] ${iconHoverClass}`
                    : isMobileDrawer
                    ? `w-full flex items-center gap-2.5 rounded-[var(--ag-button-radius)] px-3 py-2 text-xs font-semibold transition-colors cursor-pointer text-left ${
                        active
                          ? 'bg-[var(--background)] text-[var(--foreground)] font-bold shadow-sm [&>svg]:text-[var(--primary)]'
                          : 'text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10'
                      }`
                    : active
                    ? 'ag-sidebar-tab-active z-10 w-full flex items-center gap-2.5 rounded-l-2xl rounded-r-none pl-3 pr-4 py-2 text-xs font-bold transition-colors cursor-pointer text-left'
                    : 'w-[calc(100%-0.75rem)] flex items-center gap-2.5 rounded-[var(--ag-button-radius)] px-3 py-2 text-xs font-semibold transition-colors cursor-pointer text-left text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10';

                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={
                        isMobileDrawer
                          ? `sidebar-mobile-settings-tab-${item.id}`
                          : `sidebar-settings-tab-${item.id}`
                      }
                      onClick={() => {
                        onSelectSettingsTab?.(item.id);
                        if (isMobileDrawer) onCloseMobile();
                      }}
                      onMouseEnter={(e) => showCollapsedTooltip(e, item.label, collapsed)}
                      onMouseLeave={hideCollapsedTooltip}
                      onFocus={(e) => showCollapsedTooltip(e, item.label, collapsed)}
                      onBlur={hideCollapsedTooltip}
                      aria-label={collapsed ? item.label : undefined}
                      className={settingsButtonClass}
                    >
                      {item.icon}
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </button>
                  );
                })}
              </div>
            ))}
          </nav>
        ) : (
          <nav
            aria-label={t('navSectionLabel')}
            className={`flex-1 overflow-y-auto overflow-x-hidden no-scrollbar ${
              collapsed
                ? 'pl-2 pr-0 -mr-px py-4 flex flex-col items-stretch gap-1'
                : isMobileDrawer
                ? 'px-3 py-2 space-y-0.5'
                : 'pl-3 pr-0 -mr-px pt-2 pb-4 space-y-0.5'
            }`}
          >
            {!collapsed && visibleNavItems.length > 0 && (
              <div className="px-2 pr-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ag-sidebar-text)]/60">
                {t('navSectionLabel')}
              </div>
            )}

            {visibleNavItems.map((item) => {
                if (item.id === 'admin') {
                  const adminTabHref =
                    typeof window !== 'undefined'
                      ? `${window.location.origin}/?view=admin`
                      : '/?view=admin';
                  const adminLinkClass = collapsed
                    ? item.active
                      ? 'ag-sidebar-tab-active z-10 w-full h-10 rounded-l-2xl rounded-r-none flex items-center justify-center shrink-0 transition-colors'
                      : `mx-auto w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors text-[var(--ag-sidebar-accent)] ${iconHoverClass}`
                    : isMobileDrawer
                    ? `w-full flex items-center gap-2.5 rounded-[var(--ag-button-radius)] px-3 py-2 text-xs font-semibold transition-colors ${
                        item.active
                          ? 'bg-[var(--background)] text-[var(--foreground)] font-bold shadow-sm [&>svg]:text-[var(--primary)]'
                          : 'text-[var(--ag-sidebar-accent)] hover:bg-[var(--ag-sidebar-text)]/10'
                      }`
                    : item.active
                    ? 'ag-sidebar-tab-active z-10 w-full flex items-center gap-2.5 rounded-l-2xl rounded-r-none pl-3 pr-4 py-2 text-xs font-bold transition-colors'
                    : 'w-[calc(100%-0.75rem)] flex items-center gap-2.5 rounded-[var(--ag-button-radius)] px-3 py-2 text-xs font-semibold transition-colors text-[var(--ag-sidebar-accent)] hover:bg-[var(--ag-sidebar-text)]/10';

                  return (
                    <a
                      key={item.id}
                      href={adminTabHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid={
                        isMobileDrawer ? `sidebar-mobile-nav-${item.id}` : `sidebar-nav-${item.id}`
                      }
                      onClick={() => {
                        hideCollapsedTooltip();
                        if (isMobileDrawer) onCloseMobile();
                      }}
                      onMouseEnter={(e) => showCollapsedTooltip(e, item.label, collapsed)}
                      onMouseLeave={hideCollapsedTooltip}
                      onFocus={(e) => showCollapsedTooltip(e, item.label, collapsed)}
                      onBlur={hideCollapsedTooltip}
                      aria-label={collapsed ? item.label : undefined}
                      className={adminLinkClass}
                    >
                      {item.icon}
                      {!collapsed && (
                        <>
                          <span className="truncate flex-1 text-left">{item.label}</span>
                          <ExternalLink className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
                        </>
                      )}
                    </a>
                  );
                }

                const tooltipLabel =
                  typeof item.badgeCount === 'number'
                    ? `${item.label} (${item.badgeCount})`
                    : item.label;

                const navButtonClass = collapsed
                  ? item.active
                    ? 'ag-sidebar-tab-active relative z-10 w-full h-10 rounded-l-2xl rounded-r-none flex items-center justify-center shrink-0 transition-colors cursor-pointer'
                    : `relative mx-auto w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] ${iconHoverClass}`
                  : isMobileDrawer
                  ? `w-full flex items-center gap-2.5 rounded-[var(--ag-button-radius)] px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                      item.active
                        ? 'bg-[var(--background)] text-[var(--foreground)] font-bold shadow-sm [&>svg]:text-[var(--primary)]'
                        : 'text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10'
                    }`
                  : item.active
                  ? 'ag-sidebar-tab-active z-10 w-full flex items-center gap-2.5 rounded-l-2xl rounded-r-none pl-3 pr-4 py-2 text-xs font-bold transition-colors cursor-pointer'
                  : 'w-[calc(100%-0.75rem)] flex items-center gap-2.5 rounded-[var(--ag-button-radius)] px-3 py-2 text-xs font-semibold transition-colors cursor-pointer text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10';

                return (
                  <React.Fragment key={item.id}>
                    {item.dividerBefore && (
                      <div
                        className={
                          collapsed
                            ? 'mx-auto w-6 border-t border-[var(--ag-sidebar-text)]/15 my-1.5'
                            : isMobileDrawer
                            ? 'border-t border-[var(--ag-sidebar-text)]/15 my-2 pt-1'
                            : 'mr-3 border-t border-[var(--ag-sidebar-text)]/15 my-2 pt-1'
                        }
                      />
                    )}
                    <button
                      type="button"
                      data-testid={
                        isMobileDrawer ? `sidebar-mobile-nav-${item.id}` : `sidebar-nav-${item.id}`
                      }
                      onClick={() => handleItemClick(item.id, isMobileDrawer)}
                      onMouseEnter={(e) => showCollapsedTooltip(e, tooltipLabel, collapsed)}
                      onMouseLeave={hideCollapsedTooltip}
                      onFocus={(e) => showCollapsedTooltip(e, tooltipLabel, collapsed)}
                      onBlur={hideCollapsedTooltip}
                      aria-label={collapsed ? tooltipLabel : undefined}
                      className={navButtonClass}
                    >
                      {item.icon}
                      {!collapsed && (
                        <span className="truncate flex-1 text-left">{item.label}</span>
                      )}
                      {item.badgeText && !collapsed && (
                        <span
                          data-testid={
                            isMobileDrawer
                              ? `sidebar-mobile-nav-tag-${item.id}`
                              : `sidebar-nav-tag-${item.id}`
                          }
                          className={`px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wider shrink-0 leading-none border ${
                            item.active
                              ? 'bg-[var(--primary)]/15 text-[var(--primary)] border-[var(--primary)]/30'
                              : 'bg-[var(--ag-sidebar-accent)]/15 text-[var(--ag-sidebar-accent)] border-[var(--ag-sidebar-accent)]/30'
                          }`}
                        >
                          {item.badgeText}
                        </span>
                      )}
                      {typeof item.badgeCount === 'number' && !collapsed && (
                        <span
                          data-testid={
                            isMobileDrawer
                              ? `sidebar-mobile-nav-badge-${item.id}`
                              : `sidebar-nav-badge-${item.id}`
                          }
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums shrink-0 leading-none ${
                            item.active
                              ? 'bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)]'
                              : 'bg-[var(--ag-sidebar-text)]/10 text-[var(--ag-sidebar-text)]/80 border border-[var(--ag-sidebar-text)]/15'
                          }`}
                        >
                          {item.badgeCount}
                        </span>
                      )}
                      {typeof item.badgeCount === 'number' &&
                        item.badgeCount > 0 &&
                        collapsed && (
                          <span
                            data-testid={
                              isMobileDrawer
                                ? `sidebar-mobile-nav-badge-${item.id}`
                                : `sidebar-nav-badge-${item.id}`
                            }
                            className={`absolute min-w-[15px] h-[15px] px-1 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] text-[9px] font-bold tabular-nums flex items-center justify-center leading-none border border-[var(--ag-sidebar-bg)] ${
                              item.active ? 'top-1 right-2' : '-top-0.5 -right-0.5'
                            }`}
                          >
                            {item.badgeCount}
                          </span>
                        )}
                    </button>
                  </React.Fragment>
                );
              })}
          </nav>
        )}

        {/* Sidebar Footer */}
        <div
          data-testid={isMobileDrawer ? 'sidebar-mobile-footer' : 'sidebar-footer'}
          className={`shrink-0 ${
            collapsed
              ? 'px-2 py-2.5 flex flex-col items-center gap-1.5'
              : 'px-3 py-2.5 flex items-center justify-between gap-1.5'
          }`}
        >
          {collapsed ? (
            <>
              {!isEmployee && (
                <button
                  type="button"
                  data-testid={
                    isMobileDrawer ? 'sidebar-mobile-settings-btn' : 'sidebar-settings-btn'
                  }
                  onClick={() => {
                    hideCollapsedTooltip();
                    handleItemClick('settings', isMobileDrawer);
                  }}
                  onMouseEnter={(e) => showCollapsedTooltip(e, t('navGarageSettings'), collapsed)}
                  onMouseLeave={hideCollapsedTooltip}
                  onFocus={(e) => showCollapsedTooltip(e, t('navGarageSettings'), collapsed)}
                  onBlur={hideCollapsedTooltip}
                  aria-label={t('navGarageSettings')}
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                    activeView === 'settings'
                      ? 'bg-[var(--background)] text-[var(--primary)] ring-1 ring-[var(--border)] shadow-sm'
                      : `text-[var(--ag-sidebar-text)]/70 hover:text-[var(--ag-sidebar-text)] ${iconHoverClass}`
                  }`}
                >
                  <Settings className="w-4 h-4" />
                </button>
              )}

              {signedInEmail ? (
                <div ref={profileContainerRef} className="relative flex justify-center">
                  <button
                    type="button"
                    data-testid={
                      isMobileDrawer
                        ? 'sidebar-mobile-profile-trigger'
                        : 'sidebar-profile-trigger'
                    }
                    onClick={() => {
                      hideCollapsedTooltip();
                      setProfileOpen((prev) => !prev);
                    }}
                    onMouseEnter={(e) => showCollapsedTooltip(e, displayName, collapsed)}
                    onMouseLeave={hideCollapsedTooltip}
                    onFocus={(e) => showCollapsedTooltip(e, displayName, collapsed)}
                    onBlur={hideCollapsedTooltip}
                    aria-haspopup="menu"
                    aria-expanded={profileOpen}
                    aria-label={displayName}
                    className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${iconHoverClass} transition`}
                  >
                    <span className="relative w-8 h-8 rounded-full bg-[var(--ag-sidebar-accent)]/20 text-[var(--ag-sidebar-accent)] flex items-center justify-center text-xs font-extrabold">
                      <span className="w-full h-full rounded-full overflow-hidden flex items-center justify-center">
                        {user?.photoURL ? (
                          <img
                            src={user.photoURL}
                            alt={displayName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>{avatarInitial}</span>
                        )}
                      </span>
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--success)] ring-2 ring-[var(--ag-sidebar-bg)]"
                      />
                    </span>
                  </button>

                  {profileOpen &&
                    renderProfilePopover('absolute left-full bottom-0 ml-3')}
                </div>
              ) : (
                <button
                  type="button"
                  data-testid={isMobileDrawer ? 'sidebar-mobile-signin-btn' : 'sidebar-signin-btn'}
                  onClick={() => {
                    onOpenAuthModal();
                    if (isMobileDrawer) onCloseMobile();
                  }}
                  onMouseEnter={(e) => showCollapsedTooltip(e, t('signIn'), collapsed)}
                  onMouseLeave={hideCollapsedTooltip}
                  onFocus={(e) => showCollapsedTooltip(e, t('signIn'), collapsed)}
                  onBlur={hideCollapsedTooltip}
                  aria-label={t('signIn')}
                  className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${iconHoverClass} transition`}
                >
                  <span className="relative w-8 h-8 rounded-full bg-[var(--ag-sidebar-text)]/15 text-[var(--ag-sidebar-text)]/80 flex items-center justify-center">
                    <UserIcon className="w-4 h-4" />
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--success)] ring-2 ring-[var(--ag-sidebar-bg)]"
                    />
                  </span>
                </button>
              )}
            </>
          ) : (
            <>
              {signedInEmail ? (
                <div ref={profileContainerRef} className="relative min-w-0 flex-1">
                  <button
                    type="button"
                    data-testid={
                      isMobileDrawer
                        ? 'sidebar-mobile-profile-trigger'
                        : 'sidebar-profile-trigger'
                    }
                    onClick={() => setProfileOpen((prev) => !prev)}
                    aria-haspopup="menu"
                    aria-expanded={profileOpen}
                    className={`w-full flex items-center gap-2.5 px-2 py-1.5 ${rowHoverClass} rounded-xl cursor-pointer text-left transition`}
                  >
                    <span className="relative w-8 h-8 rounded-full bg-[var(--ag-sidebar-accent)]/20 text-[var(--ag-sidebar-accent)] flex items-center justify-center text-xs font-extrabold shrink-0">
                      <span className="w-full h-full rounded-full overflow-hidden flex items-center justify-center">
                        {user?.photoURL ? (
                          <img
                            src={user.photoURL}
                            alt={displayName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span>{avatarInitial}</span>
                        )}
                      </span>
                      <span
                        aria-hidden="true"
                        className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--success)] ring-2 ring-[var(--ag-sidebar-bg)]"
                      />
                    </span>
                    <span className="text-sm font-medium text-[var(--ag-sidebar-text)] truncate min-w-0 flex-1">
                      {displayName}
                    </span>
                  </button>

                  {profileOpen &&
                    renderProfilePopover('absolute bottom-full left-0 mb-2')}
                </div>
              ) : (
                <button
                  type="button"
                  data-testid={isMobileDrawer ? 'sidebar-mobile-signin-btn' : 'sidebar-signin-btn'}
                  onClick={() => {
                    onOpenAuthModal();
                    if (isMobileDrawer) onCloseMobile();
                  }}
                  className={`min-w-0 flex-1 flex items-center gap-2.5 px-2 py-1.5 ${rowHoverClass} rounded-xl cursor-pointer text-left transition`}
                >
                  <span className="relative w-8 h-8 rounded-full bg-[var(--ag-sidebar-text)]/15 text-[var(--ag-sidebar-text)]/80 flex items-center justify-center shrink-0">
                    <UserIcon className="w-4 h-4" />
                    <span
                      aria-hidden="true"
                      className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[var(--success)] ring-2 ring-[var(--ag-sidebar-bg)]"
                    />
                  </span>
                  <span className="text-sm font-medium text-[var(--ag-sidebar-text)] truncate min-w-0 flex-1">
                    {t('signIn')}
                  </span>
                </button>
              )}

              {!isEmployee && (
                <button
                  type="button"
                  data-testid={
                    isMobileDrawer ? 'sidebar-mobile-settings-btn' : 'sidebar-settings-btn'
                  }
                  onClick={() => handleItemClick('settings', isMobileDrawer)}
                  aria-label={t('navGarageSettings')}
                  title={t('navGarageSettings')}
                  className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                    activeView === 'settings'
                      ? 'bg-[var(--background)] text-[var(--primary)] ring-1 ring-[var(--border)] shadow-sm'
                      : `text-[var(--ag-sidebar-text)]/70 hover:text-[var(--ag-sidebar-text)] ${iconHoverClass}`
                  }`}
                >
                  <Settings className="w-4 h-4" />
                </button>
              )}
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Left Collapsible Sidebar (>= lg / 1024px) */}
      <aside
        data-testid="desktop-sidebar"
        data-collapsed={isCollapsed ? 'true' : 'false'}
        className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-screen z-30 bg-[var(--ag-sidebar-bg)] text-[var(--ag-sidebar-text)] border-r border-[var(--ag-sidebar-border)] transition-all duration-200 ${
          isCollapsed ? 'w-[68px]' : 'w-64'
        }`}
      >
        {renderSidebarBody(isCollapsed, false)}
      </aside>

      {/* Custom Floating Pill Tooltip for Collapsed Mode */}
      {isCollapsed && hoveredTooltip && !desktopProfileOpen && (
        <div
          role="tooltip"
          data-testid="sidebar-collapsed-tooltip"
          style={{
            top: hoveredTooltip.y,
            left: hoveredTooltip.x,
          }}
          className="fixed -translate-y-1/2 z-50 pointer-events-none whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold shadow-lg bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)]"
        >
          {hoveredTooltip.label}
        </div>
      )}

      {/* Mobile & Tablet Slide-Out Drawer (< lg / 1024px) */}
      {mobileOpen && (
        <div
          data-testid="mobile-sidebar-overlay"
          className="lg:hidden fixed inset-0 z-50 flex"
        >
          <div
            onClick={onCloseMobile}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            aria-hidden="true"
          />
          <aside
            data-testid="mobile-sidebar-drawer"
            className="relative z-10 w-72 max-w-[85vw] h-full bg-[var(--ag-sidebar-bg)] text-[var(--ag-sidebar-text)] border-r border-[var(--ag-sidebar-border)] shadow-2xl"
          >
            {renderSidebarBody(false, true)}
          </aside>
        </div>
      )}
    </>
  );
};

